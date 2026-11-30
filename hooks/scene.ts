// The backdrop: black, a web in the top right corner, a pixel spider on its thread, and a column of panels in
// the right margin: four dials, a git window and a usage window. The column is pinned to the top right under the
// toolbar and scaled to the window: a small share of its width, and never taller than it, so it neither runs
// into the chat in a small window nor falls off the bottom. Motion is CSS only (the app freezes
// a picture that breaks its strict check, so see scene.test.ts), and a redraw restarts every animation, which
// the app shows as a flash: the figures that keep time are reels that carry on by themselves.

import { TERMINAL_WIDTH, terminalWindow, usageCard } from './ambient'
import { BACKGROUND_STYLE, type Background, backgroundBody, backgroundDefs } from './backgrounds'
import { COLORS } from './palette'
import { dials } from './dials'
import { type Figures } from './figures'
import { Kit, bitmap } from './pixel'
import { WINDOW_WIDTH } from './windows'

const GAP = 12
const DIALS_HEIGHT = 150 * 2 + GAP
/** The room above the dials that the spider hangs in, and the margin around the column, in picture units. */
const SPIDER_ROOM = 64
const SIDE = 12
/** How long the prompt cache stays warm after the chat last did anything. */
const WARM_MS = 3_600_000

/** A spider of my own, eleven squares wide: X is the body, L a leg, E an eye. */
const SPIDER = [
  'L.........L',
  '.L.XXXXX.L.',
  '..LXEXEXL..',
  'LLLXXXXXLLL',
  '..LXXXXXL..',
  '.L.XXXXX.L.',
  'L.........L',
]

const STYLE = `
.rise{animation:rise 1.6s steps(10) both}
.wave{animation:wave 1.4s steps(2) infinite}
.tick{animation-name:tick;animation-iteration-count:infinite}
.roll{animation:roll 1.4s steps(9) both}
.drip{animation:drip 1.2s steps(6) infinite}
.shimmer{animation:shimmer 2.4s steps(4) infinite}
.fade{animation:fade .5s steps(4) both}
.expire{animation:expire 1s steps(1) both}
.arrive{opacity:0;animation:arrive 1s steps(1) both}
.bob{animation:bob var(--span) ease-in-out infinite}
.blink{animation:blink 1s steps(1) infinite}
.am{animation:am 86400s steps(1) infinite}
.pm{animation:pm 86400s steps(1) infinite}
.scroll{animation:scroll 120s linear infinite}
.packet{animation-name:packet;animation-timing-function:linear;animation-iteration-count:infinite}
.enter{animation:enter .7s ease-out both}
.busy{animation:busy 1.3s ease-in-out infinite alternate}
.pulse{animation:pulse 1.4s ease-in-out infinite}
.cursor{animation:blink 1s steps(1) infinite}
.scan{animation:scan 7s linear infinite}
.sweep{animation:sweep 16s linear infinite}
.breathe{animation:breathe 9s ease-in-out infinite}
.slow{animation-duration:13s}
.side-left,.side-right{display:none}
.side-left{opacity:.7}
.side-right{opacity:.82}
.shrink{transform:scale(.86)}
@media (min-width:860px) and (min-height:460px){.side-right{display:inline}}
@media (min-width:1040px) and (min-height:300px){.side-left{display:inline}}
@media (min-width:1180px){.shrink{transform:none}}
@media (max-height:720px){.shrink{transform:scale(.8)}}
@keyframes rise{from{transform:translateY(var(--from))}to{transform:translateY(0)}}
@keyframes wave{from{transform:translateX(0)}to{transform:translateX(16px)}}
@keyframes tick{from{transform:translateY(0)}to{transform:translateY(var(--far))}}
@keyframes roll{from{transform:translateY(var(--from))}to{transform:translateY(var(--to))}}
@keyframes drip{0%{transform:translateY(0);opacity:1}80%{opacity:1}100%{transform:translateY(34px);opacity:0}}
@keyframes shimmer{50%{opacity:.45}}
@keyframes fade{from{opacity:0}}
@keyframes expire{to{opacity:0}}
@keyframes arrive{to{opacity:1}}
@keyframes bob{50%{transform:translateY(var(--drop))}}
@keyframes blink{50%{opacity:0}}
@keyframes am{0%{opacity:1}50%{opacity:0}}
@keyframes pm{0%{opacity:0}50%{opacity:1}}
@keyframes scroll{to{transform:translateY(var(--span))}}
@keyframes packet{to{transform:translateX(var(--run))}}
@keyframes enter{from{opacity:0;transform:translateY(8px)}}
@keyframes busy{to{transform:translateX(48px)}}
@keyframes pulse{50%{opacity:.35}}
@keyframes scan{to{transform:translateY(1080px)}}
@keyframes sweep{to{transform:translateY(112px)}}
@keyframes breathe{50%{opacity:.5}}
@media (prefers-reduced-motion: reduce){*{animation:none!important}}`

/** A quarter of a web in the top right corner: spokes and sagging rings, faint so the chat stays readable. */
function web(): string {
  const spokes = 6
  const rings = [70, 130, 190, 250]
  let path = ''
  for (let spoke = 0; spoke < spokes; spoke += 1) {
    const angle = (spoke / (spokes - 1)) * (Math.PI / 2)
    path += `M0 0L${Math.round(-260 * Math.cos(angle))} ${Math.round(260 * Math.sin(angle))}`
  }
  for (const radius of rings) {
    let ring = ''
    for (let spoke = 0; spoke < spokes; spoke += 1) {
      const angle = (spoke / (spokes - 1)) * (Math.PI / 2)
      const x = Math.round(-radius * Math.cos(angle))
      const y = Math.round(radius * Math.sin(angle))
      if (spoke === 0) {
        ring += `M${x} ${y}`
        continue
      }
      const middle = ((spoke - 0.5) / (spokes - 1)) * (Math.PI / 2)
      ring += `Q${Math.round(-radius * 0.86 * Math.cos(middle))} ${Math.round(radius * 0.86 * Math.sin(middle))} ${x} ${y}`
    }
    path += ring
  }

  return `<path d="${path}" fill="none" stroke="${COLORS.web}" stroke-opacity=".16" stroke-width="2"/>`
}

/** The spider hangs from the top of the window on a thread. It sinks lower and bobs faster while Claude works. */
function spider(isWorking: boolean): string {
  const x = WINDOW_WIDTH - 66
  // A short drop: the dials sit right under the spider, so it must not swing down onto them.
  const style = isWorking ? '--span:1.6s;--drop:14px' : '--span:5s;--drop:8px'

  return (
    `<g class="bob" style="${style}">` +
    `<rect x="${x + 26}" y="-300" width="3" height="${300 - 24 + 20}" fill="${COLORS.web}" fill-opacity=".5"/>` +
    bitmap(SPIDER, x, -24, 5, { X: COLORS.red, L: COLORS.dim, E: COLORS.ink }) +
    `</g>`
  )
}

const LARGEST = 122_000

/** The right column's width in px: fixed, so it never grows into the chat. */
const COLUMN_PX = 220
/** Its gap from the right edge and from the top (under the app's toolbar), in px. */
const EDGE_PX = 2
/** The left side sits closer to the window edge, to leave the middle to the chat. */
const LEFT_EDGE_PX = 0
const TOP_PX = 56
/** The left side starts lower, so its dials sit nearer the middle of the window's height. */
const LEFT_TOP_PX = 150

const COLUMN_HEIGHT = DIALS_HEIGHT

/**
 * `showLeft`: whether to draw the left side. The app draws the backdrop under the whole window even while another
 * tab is open beside the chat, so the size rules cannot see that tab; the caller decides from the chat's width.
 * `showRight`: whether to draw the right side (the activity terminal). Both sides can be turned off with
 * `/spider-terminal panels`, which leaves only the background.
 */
export function sceneSvg(figures: Figures, showLeft = true, background: Background = 'spider', showRight = true): string {
  const kit = new Kit()
  const column = dials(kit, figures)
  const viewWidth = WINDOW_WIDTH + 2 * SIDE
  const viewHeight = COLUMN_HEIGHT + SPIDER_ROOM + SIDE
  const columnPx = Math.round((COLUMN_PX * viewHeight) / viewWidth)
  const body =
    `<g shape-rendering="auto">${backgroundBody(background)}</g>` +
    // Left: the web in the top left corner (the right corner's web, mirrored), the spider over the four dials,
    // and the usage card under them. Shrinking keeps it pinned to the top left corner.
    (showLeft
      ? `<g class="side-left"><g class="shrink">` +
        `<g transform="scale(-1 1)">${web()}</g>` +
    `<svg x="${LEFT_EDGE_PX}" y="${LEFT_TOP_PX}" width="${COLUMN_PX}" height="${columnPx}" viewBox="${-SIDE} ${-SPIDER_ROOM} ${viewWidth} ${viewHeight}" overflow="visible">${spider(figures.isWorking)}${column}</svg>` +
    // The card lines up with the dials' own edges (the column's box has a margin of SIDE around them).
    usageCard(figures, WARM_MS, LEFT_EDGE_PX + (COLUMN_PX * SIDE) / viewWidth, LEFT_TOP_PX + columnPx + 4, (COLUMN_PX * WINDOW_WIDTH) / viewWidth) +
        `</g></g>`
      : '') +
    // Right: only the activity terminal, drawn from the top right corner so shrinking keeps it pinned there.
    // Its box is 80% of the window's height, which ends above the app's prompt box.
    (showRight
      ? `<svg class="side-right" x="100%" y="${TOP_PX}" width="1" height="80%" overflow="visible"><g class="shrink">` +
        terminalWindow(figures.log, figures.isWorking, -(TERMINAL_WIDTH + EDGE_PX), 0) +
        `</g></svg>`
      : '')
  const picture = `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" shape-rendering="crispEdges"><style>${STYLE}${BACKGROUND_STYLE}</style><defs>${kit.defs()}${backgroundDefs(background)}</defs>${body}</svg>`

  return picture.length <= LARGEST ? picture : `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%"><rect width="100%" height="100%" fill="${COLORS.void}"/></svg>`
}
