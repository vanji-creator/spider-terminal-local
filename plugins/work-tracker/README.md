# Work tracker

Two side panels for the Claude app.

## My plan

Your one-by-one plan: what you are on **now**, what comes **next**, and what is **done**.
Only Claude changes it. When there are several things for you to do, Claude puts them in the panel, explains
only the current step, and moves the panel forward when you say a step is done. Every session starts empty.

## Claude activity

Every command Claude runs on your computer, newest first: what it is for, the first and last lines it printed,
whether it worked, and how long it took. File edits, reads, searches and web calls get one line each.
It only watches: it never runs anything itself.

## Install

From a shell:

```
claude plugin install work-tracker --marketplace vanji-creator/spider-terminal-local
```

At the prompt of a terminal session:

```
/plugin install work-tracker --marketplace vanji-creator/spider-terminal-local
```

In the desktop app: **+** next to the prompt box, then **Plugins**, **Add marketplace** with
`vanji-creator/spider-terminal-local` (skip if it is there already), then **Add plugin** and pick **work-tracker**.
Start a new chat after installing.

The repository is private: your computer needs to be signed in to GitHub (`gh auth login`, then `gh auth setup-git`).

## Commands

- `/tracker` opens both panels again if you closed them.
