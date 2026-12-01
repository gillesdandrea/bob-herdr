// JSON edits for bob-shim: Bob's hook settings and the Herdr app's
// programs.json. Node is always there: Bob runs on it.
//
//   node config.mjs hooks-add <settings.json> <command>
//   node config.mjs hooks-remove <settings.json>
//   node config.mjs hooks-count <settings.json>
//   node config.mjs program-add <programs.json> <icon> <tint> <bob path>
//   node config.mjs program-remove <programs.json>
//   node config.mjs program-show <programs.json>

import fs from "node:fs";
import path from "node:path";

// bob-herdr is this project's former name: its hooks and app entry are
// recognised too, so that install replaces them.
const OURS = /bob-(shim|herdr)"? hook\b/;
// The events bob-shim reports on, with the matcher of those that need one.
const EVENTS = [
  ["SessionStart", "^(clear|resume|compact)$"],
  ["UserPromptSubmit"],
  ["PreToolUse", "^ask_followup_question$"],
  ["PostToolUse", "^ask_followup_question$"],
  ["PermissionRequest"],
  ["PermissionResolved"],
  ["Stop"],
];
const ICON_DIR = "bob-shim/";
const OLD_ICON_DIR = "bob-herdr/";
const oursIcon = (icon) => icon?.startsWith(ICON_DIR) || icon?.startsWith(OLD_ICON_DIR);

function read(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (e) {
    if (e.code === "ENOENT") return {};
    throw new Error(`${file}: ${e.message}`);
  }
}

// Written beside the file, then renamed over it: an interrupted write never
// leaves a half-written settings file. A symlinked file is written at its
// target, so the link stays a link, and the file keeps its permissions.
function write(file, data) {
  let target = file;
  let mode = 0o644;
  try {
    target = fs.realpathSync(file);
    mode = fs.statSync(target).mode & 0o777;
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const tmp = `${target}.bob-shim-${process.pid}`;
  fs.writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`, { mode });
  fs.chmodSync(tmp, mode);
  fs.renameSync(tmp, target);
}

const ours = (h) => OURS.test(h?.command ?? "");
const groupsOf = (groups) => (Array.isArray(groups) ? groups : []);
const hooksOf = (group) => (Array.isArray(group?.hooks) ? group.hooks : []);
const eventsOf = (hooks) => (hooks && typeof hooks === "object" && !Array.isArray(hooks) ? Object.entries(hooks) : []);

// Drops our hooks, then any matcher group or event they leave empty (Bob's
// schema wants at least one hook per group). Anything else, valid or not,
// stays as it was.
function withoutOurs(hooks) {
  const out = {};
  for (const [event, groups] of eventsOf(hooks)) {
    if (!Array.isArray(groups)) {
      out[event] = groups;
      continue;
    }
    const kept = groups
      .map((g) => (Array.isArray(g?.hooks) && g.hooks.some(ours) ? { ...g, hooks: g.hooks.filter((h) => !ours(h)) } : g))
      .filter((g) => !Array.isArray(g?.hooks) || g.hooks.length > 0);
    if (kept.length > 0) out[event] = kept;
  }
  return out;
}

// Our hooks on the events and matchers this version wants: an earlier
// install may have the right number on an older matcher.
function countCurrent(hooks) {
  const groups = Object.fromEntries(eventsOf(hooks));
  return EVENTS.filter(([event, matcher]) =>
    groupsOf(groups[event]).some((g) => g?.matcher === matcher && hooksOf(g).some(ours)),
  ).length;
}

function countOurs(hooks) {
  return eventsOf(hooks)
    .flatMap(([, groups]) => groupsOf(groups))
    .flatMap(hooksOf)
    .filter(ours).length;
}

const [cmd, file, ...args] = process.argv.slice(2);

switch (cmd) {
  case "hooks-add": {
    const settings = read(file);
    const hook = { type: "command", command: args[0], timeout: 10 };
    // Drops the hooks of an earlier install first, on whatever events.
    const hooks = withoutOurs(settings.hooks);
    for (const [event, matcher] of EVENTS) {
      hooks[event] = [...groupsOf(hooks[event]), { ...(matcher && { matcher }), hooks: [hook] }];
    }
    write(file, { ...settings, hooks });
    break;
  }
  case "hooks-remove": {
    if (!fs.existsSync(file)) break;
    const settings = read(file);
    if (countOurs(settings.hooks) === 0) break;
    write(file, { ...settings, hooks: withoutOurs(settings.hooks) });
    break;
  }
  case "hooks-count": {
    const { hooks } = read(file);
    const current = countCurrent(hooks);
    const stale = current < EVENTS.length && countOurs(hooks) > 0 ? ", from an older bob-shim: run enable again" : "";
    // A hook whose script is gone, such as after `npm uninstall` without
    // `bob-shim disable`, makes Bob run a missing command on every event.
    const missing = eventsOf(hooks)
      .flatMap(([, groups]) => groupsOf(groups).flatMap(hooksOf))
      .filter(ours)
      .filter((h) => {
        const m = /^"([^"]+)"|^(\S+)/.exec(h.command);
        const script = m?.[1] ?? m?.[2];
        return script && !fs.existsSync(script);
      }).length;
    const gone = missing > 0 ? `, ${missing} run a missing file: run enable again, or disable` : "";
    console.log(`${current} of ${EVENTS.length}${stale}${gone}`);
    break;
  }
  case "program-add": {
    const table = read(file);
    const [icon, tint, bob] = args;
    const programs = { ...(table.programs ?? {}) };
    const existing = programs.bob ?? {};
    // Fields already in the entry win, so a reinstall keeps your own `run`
    // or name; only the icon is always ours. A `run` of plain ["bob"], from
    // an older bob-shim, becomes the shim's full path.
    const run = !Array.isArray(existing.run) || (existing.run.length === 1 && existing.run[0] === "bob") ? [bob] : existing.run;
    programs.bob = {
      name: "IBM Bob",
      tile: "#1c1d21",
      color: "#ffffff",
      match: ["bob", "bob.js"],
      ...existing,
      run,
      icon,
      tint: tint === "true",
    };
    write(file, { ...table, programs });
    break;
  }
  case "program-remove": {
    if (!fs.existsSync(file)) break;
    const table = read(file);
    if (!oursIcon(table.programs?.bob?.icon)) break;
    const { bob, ...programs } = table.programs;
    write(file, { ...table, programs });
    break;
  }
  case "program-show": {
    const bob = read(file).programs?.bob;
    console.log(oursIcon(bob?.icon) ? JSON.stringify(bob) : "");
    break;
  }
  default:
    console.error(`config.mjs: unknown command ${cmd}`);
    process.exit(2);
}
