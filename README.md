# Spider Terminal (local copy)

A dark pixel theme for the Claude desktop app. This is a changed copy of
[Spider Terminal](https://github.com/kunal202426/spider-terminal) by kunal202426 (MIT).

## What is on the screen

**Left side**

- A web in the top left corner, with a pixel spider that drops lower and bobs faster while Claude works.
- Four dials: **CTX** (how full the context is, with tokens used), **TURN** (time of the running or last turn),
  **COST** (the same number `/cost` shows, an API price estimate) and **TIME** (India Standard Time).
- A **usage** card: how much of the 5 hour and 7 day limits is used, when each resets, and whether the prompt
  cache is still warm.

**Right side**

- An **activity** terminal: every command Claude ran in this session (with its description, first line of
  output, result and time taken), and every file edit, read, search and web call. Git commands get a red GIT tag.

The side panels shrink on smaller windows and hide when the window is too narrow, so they stay off the chat.
The left side also hides while a tab (Changes, Files, Terminal...) is open beside the chat.

## What changed from the original

- **No git access.** The original ran read-only `git` commands to show a git window. That code is deleted. This
  copy runs no commands at all: it only watches Claude's tool calls and draws them.
- The made-up scrolling terminal is replaced by the real activity log.
- The clock shows India Standard Time (UTC + 5:30). To change it, edit `TZ_OFFSET_MIN` and `TZ_LABEL` in
  `hooks/figures.ts`.
- The cost is a still number; the context dial is easier to read; new background glows and animations.

## Install

In the desktop app: click **+** next to the prompt box, then **Plugins**, **Add marketplace** with
`vanji-creator/spider-terminal-local`, then **Add plugin**. Start a new chat after installing.

At the prompt of a terminal session:

```
/plugin install spider-terminal --marketplace vanji-creator/spider-terminal-local
```

From a shell:

```
claude plugin install spider-terminal --marketplace vanji-creator/spider-terminal-local
```

This repository is private: it installs only on a computer that can read it on GitHub (signed in with
`gh auth login`, then `gh auth setup-git`, or with an SSH key).

## Commands

- `/spider-terminal` turns the theme on again.
- `/spider-terminal off` clears it for the session.
- `/spider-terminal status` says what it is doing, which helps if the picture does not show.

## License

MIT. See `LICENSE` (Spider Terminal, by kunal202426) and `NOTICE-garden-theme` (the garden theme by cktang88,
whose color helper and dial idea the original used).
