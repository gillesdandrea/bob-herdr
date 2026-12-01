# bob-shim

bob-shim makes your terminal show what IBM Bob is doing: waiting for your
next prompt, working, blocked until you answer it, or done. It works in:

- the [Herdr](https://herdr.dev) app, and
  [herdr-core](https://herdr.dev/core/), the server that runs the app's
  terminals and provides the `hc` command;
- [Rex](https://superlogical.com/rex/);
- any other terminal that reads
  [OSC 7501](https://superlogical.com/rex/docs/build/program-status), the
  Program Status Protocol, with `BOB_SHIM_STATUS=1`.

These terminals show an agent's status in their tabs and sidebars, from the
OSC 7501 reports the agent sends. Bob 2.1.0 does not send them, so they run
Bob but cannot tell what it is doing.

bob-shim sends the status for Bob, through Bob's hooks and a shim: a small
script that stands in for the `bob` command and runs the real one. The shim
also tells the terminal how to bring Bob back, on its task, after the
terminal restarts, and can start Bob with `--auto-approve` or give it its
API key. In the Herdr app, bob-shim adds Bob to the **Start an agent** menu.

In a terminal other than herdr-core and Rex, everything in the table below
works except idle at launch and the trust and sign-in questions, which the
shim finds on Bob's screen through `hc` or `rex`. Herdr TUI, the original
Herdr terminal app, is a separate program and is not covered.

bob-shim was called bob-herdr until version 0.4.0: see
[Upgrade from bob-herdr](#upgrade-from-bob-herdr).

bob-shim is unofficial and is not an IBM product.

## What works

| When Bob | Status | Detail |
|---|---|---|
| waits for your prompt, at launch and after `/clear` | idle | |
| works on a prompt | working | |
| asks you to approve a command or a file change | blocked | kind `permission`, with the tool and its command or file |
| asks you a question | blocked | kind `question`, with the question |
| asks whether to trust the folder | blocked | kind `permission` |
| shows its sign-in screen | blocked | kind `auth` |
| finishes a turn | done | the first line of its reply |
| exits | cleared | |

In the Herdr app, a Bob in its own tab is listed under Idle, Working, Needs
you or Done to match, and the app raises a notification when Bob needs you
and when it finishes. **+ → Start an agent** lists IBM Bob, and its tab
carries Bob's name and icon.

The app shows the status, not the detail. `hc get <terminal>` prints both,
so an agent that drives Bob can read why Bob is blocked without reading its
screen. See [Drive Bob with hc](docs/driving-bob.md).

## What does not work

| When | What you see | Why |
|---|---|---|
| You cancel a turn with Esc or Ctrl-C | working, until your next prompt | Bob runs no hook when a turn is cancelled |
| A turn fails | working | Bob runs no hook when a turn fails |
| An MCP server opens a form or asks you to open a link | working | Bob runs no hook when the dialog opens |
| Bob runs in a folder you chose not to trust | never working, blocked or done | Bob runs none of its settings hooks in that folder |
| Bob takes long to start, for example when its service is slow to answer | no status until its input box appears | bob-shim reports nothing before Bob is ready |
| A [template](docs/driving-bob.md#give-bob-a-fixed-role-with-a-template) starts Bob, and Bob first asks whether to trust the folder, shows its sign-in screen, or needs more than 60 seconds to start | the template's text and task are not typed in | herdr-core drops a template's first message when Bob's first status is blocked, or when no status comes within about 60 seconds |
| You look for the reason Bob is blocked, or its reply, in the app | the status only | The app does not display the detail; `hc get` does |
| Bob was started from another terminal with `hc run` | a row under that terminal that looks idle once Bob is done, with no notification | The app shows rows under another terminal that way, for any agent |
| You reject an approval | done, with a detail that can read as if the command ran | The detail is Bob's last line, written before it asked |

bob-shim has been run on macOS only. Linux is untested.

## Resume after a restart

A terminal that supports the
[Program Resume Protocol](https://superlogical.com/rex/docs/build/program-resume)
(OSC 7577) can start a program again after the terminal restarts, for an
update, a crash or a reboot. It sets `OSC7577_TOKEN` for the programs it
starts, and bob-shim reports to it whenever that variable is set, whatever
`BOB_SHIM_STATUS` says.

| When Bob | The terminal would run |
|---|---|
| starts, or runs `/clear` or `/new` | `bob` with your options |
| has a task: after its first prompt, or once you pick one with `-r` | `bob` with your options and `-r <task id>` |
| exits because you quit it | nothing: the record is removed |
| is ended by the terminal closing or restarting | the last command above |

`bob` here is the shim, by the path it was started with, so the resumed Bob
reports its status too. Your options are kept, such as `--mode plan`; a
prompt is not, so it never runs twice. The working directory is Bob's.

The terminal decides whether and when to resume; bob-shim only reports.
Bob and the commands it runs do not get `OSC7577_TOKEN`: a command Bob runs
can at most change which task the record names, never the command.

bob-shim reports nothing for a Bob started with an option it does not
know, because it cannot tell that option's value from a prompt. Run
`enable` again after an update of Bob.

Two parts depend on text that Bob prints, and break if a Bob release changes
it: finding Bob's input box, and finding its trust and sign-in questions.
[Settings](docs/settings.md) lists the variables that adjust them.

## Requirements

- [Bob](https://www.npmjs.com/package/@ibm/bob) 2.1.0 or later on your
  `PATH`, installed with `bun add -g @ibm/bob` or `npm install -g @ibm/bob`.
  Earlier versions do not take a first prompt as an argument, and `enable`
  skips its hooks for them.
- [herdr-core](https://herdr.dev/core/) (`hc`), or Rex with its `rex`
  command on your `PATH`. The Herdr app is optional.
- Node, which Bob also needs, and [bun](https://bun.sh) to install
  bob-shim.
- macOS 13 or later, or Linux. The scripts call `realpath`, which older macOS
  versions do not have.

## Install

```sh
bun add -g bob-shim
bob-shim enable
```

Install it with bun, not npm. The hooks and links point into the installed
package. bun keeps global packages in `~/.bun/install/global`, whatever
the Node version. npm under a version manager such as mise or asdf installs
them for one Node version, so a Node upgrade would break the hooks. Do not
use `bunx` or `npx` either: they run a temporary copy, and `enable`
refuses it.

`enable` makes four changes, and one more each with `--auto-approve` (see
[Approve without asking](#approve-without-asking)) and `--api-key-command`
(see [Give Bob its API key](#give-bob-its-api-key)). Running it again is
safe: it only reads Bob's options afresh, and keeps your auto-approve and
API key command choices.

1. It links `bob-shim` and the `bob` shim into `~/.local/bin`. That folder
   must come before the real `bob` on your `PATH`: see
   [Troubleshooting](docs/troubleshooting.md#the-shim-is-not-the-bob-that-runs).
2. It adds seven hook entries to `~/.bob/settings/settings.json`. Your other
   hooks stay as they are.
3. It records which of Bob's options take a value and which take none,
   read from `bob --help`, in `~/.config/bob-shim/value-options`, or under `$XDG_CONFIG_HOME` when
   that is set.
4. If the Herdr app is installed, it adds a `bob` entry to
   `~/.config/herdr-app/programs.json` and copies an icon to
   `~/.config/herdr-app/bob-shim/`.

```sh
bob-shim status    # what is enabled, which bob runs, and Bob's version
bob-shim disable   # remove the links, the hooks, the options and the app entry
```

`install` and `uninstall` still work, as other names for `enable` and
`disable`.

To update, run `bun add -g bob-shim@latest`, then `bob-shim enable`. Run
`enable` again after an update of Bob too: it adds hook entries that a new
version needs, and reads Bob's options again.

To remove bob-shim, run `bob-shim disable` first, then
`bun remove -g bob-shim`. bun does not run `disable` for you. Without it,
Bob's hooks still point to the removed package, and Bob runs a missing
command on every event.

### From a clone

To work on bob-shim, or to run it without a package manager:

```sh
git clone https://github.com/gillesdandrea/bob-shim.git
bob-shim/bin/bob-shim enable
```

The links and the hooks then point into the clone, so `git pull` updates
them. Run `enable` again after each pull.

### Upgrade from bob-herdr

Install the package as above and run `bob-shim enable`, or keep your
clone: `git pull` still works, since GitHub forwards the old address, then
run `bin/bob-shim enable`. Either way, `enable` moves your settings from
`~/.config/bob-herdr/` to `~/.config/bob-shim/`, and replaces the
`bob-herdr` link, the `bob` link, the hooks and the Herdr app's icon
folder. `bob-shim status` lists anything still left from bob-herdr. Once
you use the package, you can delete the old clone.

Rename any `BOB_HERDR_*` variable you set to `BOB_SHIM_*`, for example
`BOB_HERDR_STATUS=1` to `BOB_SHIM_STATUS=1`. The old names are not read.

## Use

In the Herdr app, open a pane and run Bob as usual:

```sh
bob
bob "fix the failing test in src/x.ts"
bob --mode plan "outline the refactor"
```

Or choose **+ → Start an agent → IBM Bob** and type a task.

From another terminal, or from another agent, start Bob with `hc`:

```sh
hc run --bg --name fix ~/.local/bin/bob "fix the failing test in x.ts"
hc wait fix     # until Bob is done or needs you
hc get fix      # its status, and why it is blocked
```

[Drive Bob with hc](docs/driving-bob.md) covers this use in full.

`bob-shim run` takes Bob's arguments and runs Bob through the shim, as the
`bob` link does. Use it where a bare `bob` would find the real Bob first:

```sh
hc run --bg --name fix ~/.local/bin/bob-shim run "fix the failing test in x.ts"
```

## Approve without asking

Bob asks you to approve each command and file change unless it starts with
`--auto-approve`. Bob has no setting for this, so bob-shim can add the flag
for you:

```sh
bob-shim enable --auto-approve      # on
bob-shim enable --no-auto-approve   # off, the default
```

With it on, the shim starts every interactive Bob with `--auto-approve`.
It reads the choice from `~/.config/bob-shim/auto-approve`, next to Bob's
options, on every launch. So it also holds for a Bob that `hc run`, a
template, the app's menu or another Bob starts, whose environment is not
your shell's.

To have one Bob ask as usual, start it with `--no-auto-approve`:

```sh
bob --no-auto-approve "refactor the auth module"
```

The shim removes that option before it runs Bob, which does not know it.
A Bob resumed after a restart keeps it.

The flag is added only where Bob takes it: `bob` and `bob chat`, not
`bob -p`, `bob run`, `bob mcp`, `bob extension`, `bob acp`, `--help` or
`--list-tasks`. Bob approves only what its safety rules allow, and in a
folder you do not trust it still asks.

## Give Bob its API key

The shim can fetch Bob's API key from a command, so that every Bob has it,
however it is started:

```sh
bob-shim enable --api-key-command 'op read "op://Private/IBM Bob/credential"'
bob-shim enable --no-api-key-command    # off, the default
```

Bob reads its key from `BOB_API_KEY`, or the older `BOBSHELL_API_KEY`, in
its environment. A Bob that `hc run`, a template, the app's menu or another
agent starts gets that program's environment, not your shell's. Without a
key there, Bob shows its sign-in screen, and `bob -p` fails.

When Bob has neither variable, the shim runs the command and gives Bob the
first line it prints as `BOB_API_KEY`. Any command that prints the key
works:

| Key in | Command |
|---|---|
| 1Password | `op read "op://Private/IBM Bob/credential"` |
| macOS Keychain | `security find-generic-password -s ibm-bob -w` |
| pass | `pass show ibm/bob` |
| A file | `cat ~/.secrets/bob-key` |

`enable` writes the command to `~/.config/bob-shim/api-key-command`,
readable by you only. The shim runs it with `sh` before Bob starts, except
for `--help`, `--version`, `--show-license`, `--list-tasks`, `bob mcp` and
`bob extension`, which need no key. It skips the command, with a warning,
when the file, or the file it links to, is not yours or others can write it. If the command fails or prints
nothing, the shim warns and Bob starts without a key.

The command runs on every launch of a Bob without a key of its own. A slow
command, or one that waits for you to unlock a password manager, delays
each of them, including a Bob an agent starts while you are away. Prefer a
command that answers without asking, such as `security` with your login
keychain, or `op` with a 1Password service account.

Bob passes its environment on, so its hooks and the commands it runs see
the key, as they do when it comes from your shell.

## More

- [Drive Bob with hc](docs/driving-bob.md): start Bob from another agent,
  answer it when it is blocked, and give it a fixed role with a template.
- [How it works](docs/how-it-works.md): the hooks, the shim, and what
  `enable` writes.
- [Settings](docs/settings.md): the environment variables.
- [Troubleshooting](docs/troubleshooting.md): what to check when Bob shows no
  status.
- [Testing](docs/testing.md): a test plan for a coding agent running in the
  Herdr app.

## License

[MIT](LICENSE)
