// Turns a tool call into one line of the activity log. Pure functions only, so they can be tested.
// Nothing here runs anything: it only reads what Claude asked a tool to do, and what the tool answered.

import type { LogEntry, LogKind } from '../types'

export type Described = { kind: LogKind; title: string; note?: string }

const clip = (text: string, size: number): string => (text.length > size ? `${text.slice(0, size - 1)}…` : text)

/** The last two parts of a path: "hooks/scene.ts", not the whole long path. */
export function shortPath(path: string): string {
  return path.split(/[\\/]/).filter(Boolean).slice(-2).join('/')
}

/** What a tool call is about, or null for tools the log does not show (planning, task lists and so on). */
export function describeCall(e: { tool: string } & Record<string, unknown>): Described | null {
  const text = (key: string): string => (typeof e[key] === 'string' ? (e[key] as string) : '')

  switch (e.tool) {
    case 'Bash':
      return { kind: 'bash', title: text('command'), note: text('description') || undefined }
    case 'Edit':
    case 'Write':
    case 'NotebookEdit':
      return { kind: 'edit', title: shortPath(text('file_path') || text('notebook_path')) }
    case 'Read':
      return { kind: 'read', title: shortPath(text('file_path')) }
    case 'Grep':
    case 'Glob':
      return { kind: 'search', title: clip(text('pattern'), 60) }
    case 'WebFetch':
    case 'WebSearch':
      return { kind: 'web', title: clip(text('url') || text('query'), 60) }
    case 'Agent':
      return { kind: 'agent', title: clip(text('description') || 'subagent', 60) }
    default:
      return null
  }
}

/**
 * What a command printed, cut to three lines: its first line, and its last two, where a test run puts its summary
 * ("12 passed, 1 failed"). What failed is shown first when it failed. Lines are joined with a newline.
 */
export function outputPreview(result: unknown, hasFailed: boolean): string | undefined {
  let printed = ''
  if (typeof result === 'string') {
    printed = result
  } else if (result !== null && typeof result === 'object') {
    const record = result as Record<string, unknown>
    const stdout = typeof record.stdout === 'string' ? record.stdout : ''
    const stderr = typeof record.stderr === 'string' ? record.stderr : ''
    printed = hasFailed ? stderr || stdout : stdout || stderr
  }
  const lines = printed
    .slice(-200_000)
    .split('\n')
    .map(one => one.trim())
    .filter(one => one.length > 0)
  if (lines.length === 0) return undefined
  const kept = lines.length <= 3 ? lines : [lines[0] as string, ...lines.slice(-2)]

  return kept.map(line => clip(line, 80)).join('\n')
}

/** Shortens an absolute path to its last two parts: "/root/a/b/hooks/scene.ts" reads "…/hooks/scene.ts". */
function shortenPath(path: string): string {
  const parts = path.split('/').filter(Boolean)

  return parts.length <= 2 ? path : `…/${parts.slice(-2).join('/')}`
}

/**
 * A command as the terminal shows it: its first line, without a leading "cd <folder> &&", and with long absolute
 * paths cut to their last two parts, so the part that says what runs stays in view.
 */
export function tidyCommand(command: string): string {
  const first = (command.split('\n')[0] ?? '').trim()
  const withoutCd = first.replace(/^cd\s+\S+\s*&&\s*/, '')

  return withoutCd.replace(/(^|[\s='"(])(\/[^\s'"`;|&)]+)/g, (_, before: string, path: string) => before + shortenPath(path))
}

/** Whether a command line runs git (as its own command, also after && ; | or a subshell). */
export function isGit(command: string): boolean {
  return /(^|[\s;&|(])git(\s|$)/.test(command)
}

/** A short duration: "0.4s", "12s", "3m 05s". */
export function fmtMs(ms: number): string {
  if (ms < 10_000) return `${(ms / 1000).toFixed(1)}s`
  if (ms < 60_000) return `${Math.round(ms / 1000)}s`
  const minutes = Math.floor(ms / 60_000)

  return `${minutes}m ${String(Math.round((ms % 60_000) / 1000)).padStart(2, '0')}s`
}

export type { LogEntry }
