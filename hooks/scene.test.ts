import { expect, test } from 'claude-code/testing'

import { type Figures, NO_FIGURES } from './figures'
import { sceneSvg } from './scene'
import { BACKGROUNDS } from './backgrounds'
import type { LogEntry } from '../types'

/**
 * The desktop app keeps the motion in a backdrop only when its picture passes a strict check, and a picture that
 * fails it shows still, with no error. These are the rules found for engine 2.1.325 (see the garden theme's
 * README), so a drawing that breaks one fails here and not silently in the app.
 */
function problemsOf(svg: string): string[] {
  const found: string[] = []
  if (svg.length > 122_000) found.push(`over the size limit: ${svg.length}`)
  for (const media of svg.matchAll(/@media[^{]*/g)) {
    if (!/prefers-reduced-motion|min-width|min-height|max-height|min-aspect-ratio/.test(media[0])) found.push(`media rule: ${media[0]}`)
  }
  for (const url of svg.matchAll(/url\(([^)]*)\)/g)) {
    if (!(url[1] ?? '').startsWith('#')) found.push(`url that is not an id: ${url[0]}`)
  }
  if (svg.includes('data:')) found.push('data: address')
  if (/<(image|foreignObject|script|iframe)/i.test(svg)) found.push('forbidden element')
  if (/\d(vw|vh|vmin|vmax)\b/.test(svg)) found.push('viewport unit')
  if (svg.includes(String.fromCharCode(92))) found.push('backslash')
  if (/\son[a-z]+=/i.test(svg)) found.push('event attribute')
  for (const href of svg.matchAll(/href="([^"]*)"/g)) {
    if (!(href[1] ?? '').startsWith('#')) found.push(`href that is not an id: ${href[0]}`)
  }
  if (/<!--|CDATA/.test(svg)) found.push('comment or CDATA')
  // The app reads "/*" or "*/" anywhere outside the style as a CSS comment and refuses the whole picture.
  const outsideStyle = svg.replace(/<style>[\s\S]*?<\/style>/g, '')
  if (outsideStyle.includes('/*') || outsideStyle.includes('*/')) found.push('a /* or */ outside the style')
  // The app allows five character references and no other, numeric ones included, and refuses the whole picture
  // for any other: a bare ampersand or a reference such as the one for an arrow.
  for (const reference of svg.matchAll(/&([^;\s&<]*)(;?)/g)) {
    if (reference[2] !== ';' || !['amp', 'lt', 'gt', 'quot', 'apos'].includes(reference[1] ?? '')) {
      found.push(`character reference the app refuses: ${reference[0]}`)
    }
  }

  // Well formed: every tag closes in the order it opened.
  const stack: string[] = []
  for (const tag of svg.matchAll(/<(\/?)([a-zA-Z][\w:-]*)[^>]*?(\/?)>/g)) {
    const [, closing, name, selfClosing] = tag
    if (selfClosing === '/') continue
    if (closing === '/') {
      if (stack.pop() !== name) found.push(`tag closed out of order: ${name}`)
    } else {
      stack.push(name ?? '')
    }
  }
  if (stack.length > 0) found.push(`tags left open: ${stack.join(',')}`)

  return found
}

const at = Date.UTC(2026, 10, 22, 8, 55, 10) // 14:25:10 IST
const full: Figures = {
  ...NO_FIGURES,
  at,
  contextTokens: 184_000,
  contextPercent: 18,
  contextWindow: 1_000_000,
  usd: 12.34,
  lastTurnSeconds: 102,
  tools: 7,
  limits: [
    { kind: 'seven_day', percentUsed: 55, resetsAt: '2026-11-25T20:00:00' },
    { kind: 'five_hour', percentUsed: 11, resetsAt: '2026-11-22T16:30:00' },
  ],
  git: { tree: 'prod', branch: 'feat/prod-fixes', hasRemote: true, hasUpstream: true, ahead: 0, behind: 0, base: 'dev', baseAhead: 5, baseBehind: 0, dirty: 3, lastActiveAt: null },
  lastActiveAt: at - (11 * 3600 + 32 * 60) * 1000,
  previous: { contextPercent: 12, usd: 11.8 },
}

const SHORT_LOG: LogEntry[] = [
  { id: 'a', kind: 'bash', title: 'git status', note: 'Show working tree status', out: 'On branch main', at, ms: 120, state: 'ok' },
  { id: 'b', kind: 'bash', title: 'npm test', at, ms: 2400, state: 'failed', out: 'Error: 1 test failed' },
  { id: 'c', kind: 'edit', title: 'hooks/scene.ts', at, ms: 40, state: 'ok' },
  { id: 'd', kind: 'read', title: 'src/app.py', at, ms: 10, state: 'ok' },
  { id: 'e', kind: 'bash', title: 'ls -la', at, state: 'running' },
]
const LONG_LOG: LogEntry[] = Array.from({ length: 80 }, (_, index) => ({
  id: `l${index}`,
  kind: 'bash' as const,
  title: index % 3 === 0 ? `git log -${index}` : `echo step ${index}`,
  note: 'Print a step',
  out: `step ${index}`,
  at,
  ms: 300,
  state: 'ok' as const,
}))
const NASTY_LOG: LogEntry[] = [
  { id: 'n1', kind: 'bash', title: 'echo "a<b>" && cat x | grep \'&amp;\' > out', out: '<html> & "quotes"', at, state: 'ok' },
  { id: 'n2', kind: 'bash', title: 'printf "a\\nb" ; git commit -m "fix: <tag> & more"', note: 'Commit <it> & go', at, state: 'failed' },
  { id: 'n3', kind: 'bash', title: 'python3 - <<EOF\nprint(1)\nEOF', at, state: 'ok' },
  { id: 'n4', kind: 'search', title: 'a&b|<c>', at, state: 'ok' },
  { id: 'n5', kind: 'web', title: 'https://example.com/?a=1&b=2', at, state: 'ok' },
  { id: 'n6', kind: 'bash', title: 'ls /root/.claude/dev-mods/*/hooks/*.ts', note: 'List files matching src/*', out: 'a.ts */ b.ts', at, state: 'ok' },
  { id: 'n7', kind: 'search', title: '**/*.tsx', at, state: 'ok' },
]

const cases: [string, Figures][] = [
  ['idle, cold, with git', full],
  ['working and warm', { ...full, isWorking: true, turnSeconds: 95, tools: 25, contextTokens: 320_000, lastActiveAt: at - 20 * 60_000 }],
  ['a long turn, hot context', { ...full, isWorking: true, turnSeconds: 3725, contextTokens: 450_000, contextPercent: 45 }],
  ['nothing known yet', NO_FIGURES],
  ['no git and no readings', { ...full, git: null, limits: [], usd: null, contextTokens: null, contextPercent: null }],
  ['git behind with a long branch name', { ...full, git: { ...full.git!, behind: 3, ahead: 2, branch: 'feat/a-very-long-branch-name-that-goes-on-and-on' } }],
  ['idle for days', { ...full, lastActiveAt: at - 200 * 3_600_000 }],
  ['in the morning', { ...full, at: Date.UTC(2026, 10, 22, 3, 35, 0) }],
  ['a short real command log', { ...full, log: SHORT_LOG }],
  ['a long real command log that scrolls', { ...full, log: LONG_LOG }],
  ['commands full of characters SVG hates', { ...full, log: NASTY_LOG }],
]

for (const [name, figures] of cases) {
  test(`the picture follows the app's rules: ${name}`, () => {
    const svg = sceneSvg(figures)
    expect(problemsOf(svg)).toEqual([])
    expect(svg.startsWith('<svg')).toBe(true)
  })
}

test('the picture shows every figure it is asked to', () => {
  const svg = sceneSvg(full)
  for (const word of ['usage', '% used', '55%', '11%', 'cache']) {
    expect(svg.includes(word)).toBe(true)
  }
  // Local copy: the git window is removed, so no git figure is ever drawn.
  for (const word of ['feat/prod-fixes', '3 uncommitted', 'github']) {
    expect(svg.includes(word)).toBe(false)
  }
  expect(svg.includes('class="bob"')).toBe(true)
  expect(svg.includes('class="tick"')).toBe(true)
  // The cost is drawn still now: no rolling digits.
  expect(svg.includes('class="roll"')).toBe(false)
})

test('the usage card shows how much is used, not how much is left, and when it resets', () => {
  const svg = sceneSvg(full)
  // 55 percent of the 7 day limit: 6 of 10 cells lit (rounded); 11 percent of the 5 hour limit: 1 lit.
  expect(svg.includes('▰▰▰▰▰▰▱▱▱▱')).toBe(true)
  expect(svg.includes('▰▱▱▱▱▱▱▱▱▱')).toBe(true)
  expect(svg.includes('resets ')).toBe(true)
  // Near the limit the bar turns red.
  expect(sceneSvg({ ...full, limits: [{ kind: 'five_hour', percentUsed: 95 }] }).includes('95%')).toBe(true)
})

test('the next message cost section is gone', () => {
  const svg = sceneSvg(full)
  expect(svg.includes('NEXT MESSAGE')).toBe(false)
  expect(sceneSvg({ ...full, contextTokens: null }).includes('NEXT')).toBe(false)
})

test('the clock is digital, with AM or PM that turns over by itself', () => {
  const afternoon = sceneSvg(full)
  expect(afternoon.includes('class="hand"')).toBe(false)
  expect(afternoon.includes('class="am" style="opacity:0;animation-delay:-51910s"')).toBe(true)
  expect(afternoon.includes('class="pm" style="opacity:1;animation-delay:-51910s"')).toBe(true)
  const morning = sceneSvg({ ...full, at: Date.UTC(2026, 10, 22, 3, 35, 0) }) // 09:05 IST
  expect(morning.includes('class="am" style="opacity:1;animation-delay:-32700s"')).toBe(true)
  expect(morning.includes('class="pm" style="opacity:0;animation-delay:-32700s"')).toBe(true)
})

test('the hour counts on by itself from the right hour, twelve hour style', () => {
  // 14:25 is 2 PM: 2 hours into the 12 hour cycle, so the strip rests on the third face, " 2".
  const afternoon = sceneSvg(full)
  expect(afternoon.includes('animation-duration:43200s;animation-delay:-8710s')).toBe(true)
})

test('the background has a grid, soft glows, a sweeping line and a scanning terminal', () => {
  const svg = sceneSvg({ ...full, log: SHORT_LOG })
  expect(svg.includes('fill="url(#grid)"')).toBe(true)
  expect(svg.includes('class="breathe"')).toBe(true)
  expect(svg.includes('class="sweep"')).toBe(true)
  expect(svg.includes('class="scan"')).toBe(true)
  expect(svg.includes('class="cursor"')).toBe(true)
  expect(svg.length).toBeLessThan(100_000)
})

test('a long log keeps only what fits, newest last, and stays small', () => {
  const svg = sceneSvg({ ...full, log: LONG_LOG })
  expect(svg.includes('echo step 79')).toBe(true)
  expect(svg.includes('echo step 1<')).toBe(false)
  expect(svg.length).toBeLessThan(110_000)
})

test('the left side is left out when the caller says the chat is narrow (a tab is open)', () => {
  expect(sceneSvg(full, false).includes('class="side-left"')).toBe(false)
  expect(sceneSvg(full, false).includes('class="side-right"')).toBe(true)
})

test('both side panels can be turned off, leaving only the background', () => {
  const none = sceneSvg(full, false, 'black', false)
  expect(none.includes('class="side-left"')).toBe(false)
  expect(none.includes('class="side-right"')).toBe(false)
  expect(problemsOf(none)).toEqual([])
  const rightOff = sceneSvg(full, true, 'spider', false)
  expect(rightOff.includes('class="side-left"')).toBe(true)
  expect(rightOff.includes('class="side-right"')).toBe(false)
})

test('the side parts hide when the window is narrow, so they never run under the chat', () => {
  const svg = sceneSvg(full)
  expect(svg.includes('.side-left,.side-right{display:none}')).toBe(true)
  expect(svg.includes('@media (min-width:860px) and (min-height:460px){.side-right{display:inline}}')).toBe(true)
  expect(svg.includes('@media (min-width:1040px) and (min-height:300px){.side-left{display:inline}}')).toBe(true)
  expect(svg.includes('class="side-left"')).toBe(true)
  expect(svg.includes('class="side-right"')).toBe(true)
})

test('the activity terminal shows what Claude really did, not made-up lines', () => {
  const svg = sceneSvg({ ...full, log: SHORT_LOG })
  for (const word of ['git status', '# Show working tree status', 'On branch main', 'npm test', 'Error: 1 test failed', 'hooks/scene.ts', 'src/app.py', 'ls -la']) {
    expect(svg.includes(word)).toBe(true)
  }
  // Tags: one GIT badge, one EDIT and one READ.
  expect(svg.match(/>GIT</g)?.length ?? 0).toBe(1)
  expect(svg.match(/>EDIT</g)?.length ?? 0).toBe(1)
  expect(svg.match(/>READ</g)?.length ?? 0).toBe(1)
  // How each ended, how long it took, and the time in IST.
  expect(svg.includes('✓ ok 0.1s')).toBe(true)
  expect(svg.includes('✗ failed 2.4s')).toBe(true)
  expect(svg.includes('● running')).toBe(true)
  expect(svg.includes('14:25</text>')).toBe(true)
  // None of the old made-up lines are left.
  expect(/pnpm test|docker compose ps|kubectl|ECONNRESET/.test(svg)).toBe(false)
})

test('before anything runs, the terminal says so', () => {
  const svg = sceneSvg(full)
  expect(svg.includes("# Claude's commands, edits")).toBe(true)
})

test('the title bar says LIVE while Claude works, and counts the steps when idle', () => {
  expect(sceneSvg({ ...full, isWorking: true, log: SHORT_LOG }).includes('● LIVE')).toBe(true)
  expect(sceneSvg({ ...full, log: SHORT_LOG }).includes('5 steps')).toBe(true)
})

test('the terminal text is the same every time the picture is drawn', () => {
  const log = (svg: string) => svg.slice(svg.indexOf('claude — activity'), svg.indexOf('class="cursor"'))
  expect(log(sceneSvg({ ...full, log: SHORT_LOG }))).toBe(log(sceneSvg({ ...full, log: SHORT_LOG, usd: 99 })))
})

test('the spider drops further and faster while Claude works', () => {
  expect(sceneSvg(full).includes('--span:5s;--drop:8px')).toBe(true)
  expect(sceneSvg({ ...full, isWorking: true }).includes('--span:1.6s;--drop:14px')).toBe(true)
})

test('the cache shows WARM until it expires, then COLD, with the time it turns', () => {
  const warm = sceneSvg({ ...full, lastActiveAt: at - 20 * 60_000 })
  expect(warm.includes('>WARM<')).toBe(true)
  expect(warm.includes('warm until 15:05 IST')).toBe(true)
  const cold = sceneSvg(full)
  expect(cold.includes('>COLD<')).toBe(true)
})

test('a branch name with reserved characters cannot break the picture', () => {
  const svg = sceneSvg({ ...full, git: { ...full.git!, branch: 'a<b>&c' } })
  expect(problemsOf(svg)).toEqual([])
  expect(svg.includes('a&lt;b&gt;&amp;c')).toBe(false) // git window removed
})

for (const background of BACKGROUNDS) {
  test(`the ${background} background follows the app's rules and stays small`, () => {
    for (const showLeft of [true, false]) {
      const svg = sceneSvg({ ...full, log: [...SHORT_LOG, ...NASTY_LOG] }, showLeft, background)
      expect(problemsOf(svg)).toEqual([])
      expect(svg.length).toBeLessThan(110_000)
    }
  })
}

test('the CMDS dial takes the place of COST', () => {
  const svg = sceneSvg({ ...full, log: SHORT_LOG })
  // Pixel letters are drawn as shapes, so look for the dial's glyph uses rather than words.
  expect(svg.includes('href="#g36"')).toBe(false) // the pixel $ glyph is no longer drawn
})
