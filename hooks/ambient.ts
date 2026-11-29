// The background behind the chat, the activity terminal (drawn on the right, under the dials) and the small
// usage card (drawn on the left).
//
// The background: near black, a fine grid of dots, two very soft glows that breathe, and a faint scan line that
// sweeps down the page. All low in contrast: the chat is what is read.
//
// The terminal: a real window (title bar, three dots, a live badge) that lists what Claude did in this session,
// newest at the bottom like a real terminal: each command with its description, the first line it printed, and
// how it ended; and each file edit, read, search or web call as one tagged line.
//
// Nothing here runs anything: it only draws the log the mod wrote down (hooks/activity.ts).

import type { LogEntry, LogKind } from '../types'
import { fmtMs, isGit, tidyCommand } from './activity'
import { type Figures, TZ_LABEL, TZ_OFFSET_MIN, limitOf } from './figures'
import { COLORS } from './palette'
import { MONO } from './pixel'

const PURPLE = '#b07bff'

/** The activity terminal's width in px. Its height follows the window (see the scene). */
export const TERMINAL_WIDTH = 232
const TITLE_HEIGHT = 26
const FONT = 12.5
const PITCH = 17
/**
 * The log is laid out in a tall box and cut to the window from the bottom, so the newest lines always show,
 * whatever the window's height. The bottom pad keeps the prompt above the part the title bar pushes out of view.
 */
const LOG_HEIGHT = 1000
const BOTTOM_PAD = 44
const MAX_LINES = Math.floor((LOG_HEIGHT - BOTTOM_PAD - 8) / PITCH)
/** About how many 12.5 px monospace letters fit across the terminal after the left indent. */
const ROOM = 26

/**
 * XML's own characters written out, the backslash, which the app refuses, turned into a slash, and every star
 * drawn as a look-alike (∗), because the app reads "/*" anywhere in the picture as the start of a CSS comment and
 * then refuses the whole picture (a command such as "ls src/*" would do it).
 */
export function escape(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\*/g, '∗')
    .split(String.fromCharCode(92))
    .join('/')
}

const clip = (text: string, size: number): string => (text.length > size ? `${text.slice(0, size - 1)}…` : text)

/** Split text into up to `max` lines of `size` letters; the last one ends in … when there is more. */
export function wrap(text: string, size: number, max: number): string[] {
  const lines: string[] = []
  let rest = text
  while (rest.length > 0 && lines.length < max) {
    if (rest.length <= size) {
      lines.push(rest)
      rest = ''
    } else if (lines.length === max - 1) {
      lines.push(`${rest.slice(0, size - 1)}…`)
      rest = ''
    } else {
      lines.push(rest.slice(0, size))
      rest = rest.slice(size)
    }
  }

  return lines
}

/** "14:05" in your own time zone. */
export function clockText(at: number): string {
  const date = new Date(at + TZ_OFFSET_MIN * 60_000)

  return `${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')}`
}

const TAG: Record<Exclude<LogKind, 'bash'>, { text: string; fill: string }> = {
  edit: { text: 'EDIT', fill: COLORS.amber },
  read: { text: 'READ', fill: COLORS.blue },
  search: { text: 'FIND', fill: COLORS.green },
  web: { text: 'WEB', fill: PURPLE },
  agent: { text: 'AGENT', fill: COLORS.blue },
}

/** A small filled tag such as GIT or EDIT: a dim box of the tag's color with its word on it. */
function tag(x: number, y: number, word: string, fill: string): { svg: string; width: number } {
  const width = word.length * 7 + 8

  return {
    svg:
      `<rect x="${x}" y="${y - 11}" width="${width}" height="14" rx="2" fill="${fill}" fill-opacity=".18" stroke="${fill}" stroke-opacity=".6"/>` +
      `<text x="${x + 4}" y="${y}" fill="${fill}" font-size="10.5" font-weight="bold">${word}</text>`,
    width,
  }
}

const text = (x: number, y: number, fill: string, body: string, extra = ''): string =>
  `<text x="${x}" y="${y}" fill="${fill}"${extra}>${body}</text>`

/** How an entry ended: a check and its time, a cross, or a pulsing dot while it runs. */
function status(entry: LogEntry): { body: string; fill: string; isLive: boolean } {
  if (entry.state === 'running') return { body: '● running', fill: COLORS.amber, isLive: true }
  const took = entry.ms === undefined ? '' : ` ${fmtMs(entry.ms)}`

  return entry.state === 'ok' ? { body: `✓ ok${took}`, fill: COLORS.green, isLive: false } : { body: `✗ failed${took}`, fill: COLORS.red, isLive: false }
}

/** A line of output, colored by what it says: failures red, passes green, the rest dim. */
function outputFill(line: string): string {
  if (/\b(fail(ed|ing|ures?)?|errors?|exception|traceback|FAIL|ERROR)\b/i.test(line)) return COLORS.red
  if (/\b(pass(ed|es)?|ok|success(ful)?|done|PASS)\b|✓/i.test(line)) return COLORS.green

  return COLORS.dim
}

/** The parts of a command entry, each a list of lines. */
function commandParts(entry: LogEntry): { command: string[]; note: string[]; out: string[] } {
  const isTagged = isGit(entry.title)
  const command = wrap(tidyCommand(entry.title), isTagged ? ROOM - 5 : ROOM, 2)

  return {
    command,
    note: entry.note ? [clip(`# ${entry.note}`, ROOM)] : [],
    out: (entry.out ?? '')
      .split('\n')
      .filter(line => line.length > 0)
      .slice(0, 3)
      .map(line => clip(line, ROOM)),
  }
}

/** How many lines an entry takes. */
function linesOf(entry: LogEntry): number {
  if (entry.kind !== 'bash') return 1
  const parts = commandParts(entry)

  return parts.command.length + parts.note.length + parts.out.length + 1
}

/** One entry as SVG, starting at the line `top` (its first baseline). */
function entrySvg(entry: LogEntry, top: number): string {
  const right = TERMINAL_WIDTH - 10
  const done = status(entry)

  if (entry.kind !== 'bash') {
    const { svg, width } = tag(10, top, TAG[entry.kind].text, TAG[entry.kind].fill)
    const mark = entry.state === 'running' ? '…' : entry.state === 'ok' ? '✓' : '✗'
    const room = ROOM - Math.ceil(width / 7.2) - 2

    return svg + text(10 + width + 6, top, COLORS.ink, escape(clip(entry.title, room)), ' fill-opacity=".85"') + text(right, top, done.fill, mark, ' text-anchor="end"')
  }

  const parts = commandParts(entry)
  let y = top
  let svg = text(10, y, COLORS.green, '❯')
  let x = 22
  if (isGit(entry.title)) {
    const badge = tag(x, y, 'GIT', COLORS.red)
    svg += badge.svg
    x += badge.width + 6
  }
  parts.command.forEach((line, index) => {
    if (index > 0) y += PITCH
    svg += text(index === 0 ? x : 22, y, COLORS.ink, escape(line), ' fill-opacity=".95"')
  })
  for (const line of parts.note) {
    y += PITCH
    svg += text(22, y, COLORS.dim, escape(line), ' fill-opacity=".75"')
  }
  for (const line of parts.out) {
    y += PITCH
    svg += text(22, y, outputFill(line), escape(line), ' fill-opacity=".85"')
  }
  y += PITCH
  svg += `<g${done.isLive ? ' class="pulse"' : ''}>${text(22, y, done.fill, done.body)}</g>`
  if (done.isLive) {
    // A small bar that runs back and forth while the command works.
    svg += `<svg x="${right - 70}" y="${y - 6}" width="70" height="3"><rect width="70" height="3" fill="${COLORS.amber}" fill-opacity=".15"/><rect class="busy" width="22" height="3" fill="${COLORS.amber}" fill-opacity=".8"/></svg>`
  } else {
    svg += text(right, y, COLORS.faint, clockText(entry.at), ' text-anchor="end" font-size="10.5"')
  }

  return svg
}

/** The log lines, newest at the bottom, cut to what fits. Exported for the tests. */
export function logSvg(log: readonly LogEntry[], isWorking: boolean): string {
  const shown: LogEntry[] = []
  let lines = 0
  for (let index = log.length - 1; index >= 0; index -= 1) {
    const entry = log[index] as LogEntry
    const need = linesOf(entry) + (shown.length > 0 ? 1 : 0) // a blank line between entries
    if (lines + need > MAX_LINES - 2) break
    shown.unshift(entry)
    lines += need
  }

  const promptY = LOG_HEIGHT - BOTTOM_PAD
  let body = ''
  if (shown.length === 0) {
    body +=
      text(10, promptY - PITCH * 3, COLORS.dim, "# Claude's commands, edits") +
      text(10, promptY - PITCH * 2, COLORS.dim, '# and reads show up here.')
  } else {
    let y = promptY - PITCH * (lines + 1)
    shown.forEach((entry, index) => {
      const isNewest = index === shown.length - 1
      body += `<g${isNewest ? ' class="enter"' : ''}>${entrySvg(entry, y)}</g>`
      y += PITCH * (linesOf(entry) + 1)
    })
  }

  // The prompt at the bottom with a blinking block cursor, as if waiting for the next command.
  body +=
    text(10, promptY, COLORS.green, '❯') +
    `<rect class="cursor" x="22" y="${promptY - 11}" width="8" height="14" fill="${isWorking ? COLORS.amber : COLORS.green}" fill-opacity=".85"/>`

  return `<g font-family="${MONO}" font-size="${FONT}">${body}</g>`
}

/**
 * The activity terminal window, its top left at (x, y) in px, as tall as `height` (any SVG length: "100%" fills
 * the box it is drawn in).
 */
export function terminalWindow(log: readonly LogEntry[], isWorking: boolean, x: number, y: number, height = '100%'): string {
  const count = log.length
  const live = isWorking
    ? `<g class="pulse">${text(TERMINAL_WIDTH - 10, 17, COLORS.red, '● LIVE', ' text-anchor="end" font-size="10.5" font-weight="bold"')}</g>`
    : text(TERMINAL_WIDTH - 10, 17, COLORS.faint, `${count} ${count === 1 ? 'step' : 'steps'}`, ' text-anchor="end" font-size="10.5"')

  return (
    `<svg x="${x}" y="${y}" width="${TERMINAL_WIDTH}" height="${height}">` +
    `<rect x=".5" y=".5" width="${TERMINAL_WIDTH - 1}" height="99%" rx="7" fill="${COLORS.panel}" fill-opacity=".35"/>` +
    `<rect x="1" y="1" width="${TERMINAL_WIDTH - 2}" height="${TITLE_HEIGHT - 1}" rx="6" fill="${COLORS.panelHigh}" fill-opacity=".4"/>` +
    `<circle cx="14" cy="13" r="4.5" fill="${COLORS.red}" fill-opacity=".85"/>` +
    `<circle cx="28" cy="13" r="4.5" fill="${COLORS.amber}" fill-opacity=".85"/>` +
    `<circle cx="42" cy="13" r="4.5" fill="${COLORS.green}" fill-opacity=".85"/>` +
    `<g font-family="${MONO}" font-size="11.5">${text(56, 17, COLORS.dim, 'activity')}${live}</g>` +
    `<svg x="0" y="${TITLE_HEIGHT}" width="${TERMINAL_WIDTH}" height="100%" viewBox="0 0 ${TERMINAL_WIDTH} ${LOG_HEIGHT}" preserveAspectRatio="xMinYMax slice">` +
    `<rect class="scan" x="0" y="-80" width="${TERMINAL_WIDTH}" height="80" fill="url(#scanBand)"/>` +
    logSvg(log, isWorking) +
    `</svg>` +
    `</svg>`
  )
}

/** A bar of ten cells, filled to `used` percent: "▰▰▰▱▱▱▱▱▱▱". */
function bar(used: number): string {
  const lit = Math.round(used / 10)

  return '▰'.repeat(lit) + '▱'.repeat(10 - lit)
}

/**
 * The usage card for the left edge: how much of the 5 hour and 7 day limits is used and when each resets, and
 * whether the prompt cache is still warm. Plain 12 px text, so it stays readable and narrow.
 */
export function usageCard(figures: Figures, warmMs: number, x: number, top: number, width: number): string {
  const CARD_WIDTH = Math.round(width)
  const rows: string[] = []
  let y = 44
  const line = (body: string) => {
    rows.push(body)
    y += 17
  }

  for (const [kind, label] of [
    ['five_hour', '5H'],
    ['seven_day', '7D'],
  ] as const) {
    const limit = limitOf(figures.limits, kind, figures.at)
    if (limit === null) {
      line(text(12, y, COLORS.dim, `${label}  no reading`))
      continue
    }
    const fill = limit.used >= 90 ? COLORS.red : limit.used >= 70 ? COLORS.amber : COLORS.green
    line(text(12, y, COLORS.ink, label) + text(36, y, fill, bar(limit.used), ' font-size="11"') + text(CARD_WIDTH - 12, y, fill, `${limit.used}%`, ' text-anchor="end"'))
    const reset = limit.resetMs === null ? '' : limit.resetMs <= 0 ? 'resetting now' : `resets ${clockText(figures.at + limit.resetMs)} ${TZ_LABEL}`
    if (reset) line(text(36, y, COLORS.faint, reset, ' font-size="10.5"'))
  }

  y += 4
  rows.push(`<rect x="12" y="${y - 14}" width="${CARD_WIDTH - 24}" height="1" fill="${COLORS.edge}" fill-opacity=".5"/>`)
  if (figures.lastActiveAt === null) {
    line(text(12, y, COLORS.dim, 'cache  no reply yet'))
  } else {
    const until = figures.lastActiveAt + warmMs
    const isWarm = until > figures.at
    line(text(12, y, COLORS.ink, 'cache') + text(CARD_WIDTH - 12, y, isWarm ? COLORS.amber : COLORS.blue, isWarm ? 'WARM' : 'COLD', ' text-anchor="end" font-weight="bold"'))
    line(text(12, y, COLORS.faint, isWarm ? `warm until ${clockText(until)} ${TZ_LABEL}` : `cold since ${clockText(until)} ${TZ_LABEL}`, ' font-size="10.5"'))
  }
  const height = y + 2

  return (
    `<svg x="${x}" y="${top}" width="${CARD_WIDTH}" height="${height}">` +
    `<rect x=".5" y=".5" width="${CARD_WIDTH - 1}" height="${height - 1}" rx="7" fill="${COLORS.panel}" fill-opacity=".3"/>` +
    `<g font-family="${MONO}" font-size="${FONT}">` +
    text(12, 20, COLORS.dim, 'usage', ' font-size="11.5"') +
    text(CARD_WIDTH - 12, 20, COLORS.faint, '% used', ' text-anchor="end" font-size="10.5"') +
    rows.join('') +
    `</g></svg>`
  )
}

/** What goes in the defs: the grid pattern, the glows and the scan band. */
export function ambientDefs(): string {
  return (
    `<pattern id="grid" width="28" height="28" patternUnits="userSpaceOnUse"><rect x="0" y="0" width="2" height="2" fill="${COLORS.faint}" fill-opacity=".32"/></pattern>` +
    `<radialGradient id="glowRed" cx="0" cy="1" r="1"><stop offset="0" stop-color="${COLORS.red}" stop-opacity=".10"/><stop offset="1" stop-color="${COLORS.red}" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="glowBlue" cx="1" cy="0" r="1"><stop offset="0" stop-color="${COLORS.blue}" stop-opacity=".08"/><stop offset="1" stop-color="${COLORS.blue}" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="scanBand" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${COLORS.green}" stop-opacity="0"/><stop offset=".5" stop-color="${COLORS.green}" stop-opacity=".05"/><stop offset="1" stop-color="${COLORS.green}" stop-opacity="0"/></linearGradient>`
  )
}

/** The background. */
export function ambient(): string {
  return (
    `<rect width="100%" height="100%" fill="url(#grid)"/>` +
    `<rect class="breathe" width="60%" height="70%" y="30%" fill="url(#glowRed)"/>` +
    `<rect class="breathe slow" x="40%" width="60%" height="60%" fill="url(#glowBlue)"/>` +
    // A faint line that sweeps down the whole page, drawn in a 100 by 100 box stretched to the window.
    `<svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none"><rect class="sweep" x="0" y="-6" width="100" height="6" fill="url(#scanBand)"/></svg>`
  )
}
