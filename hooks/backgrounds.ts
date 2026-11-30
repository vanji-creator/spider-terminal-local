// The backgrounds the person can choose with `/spider-terminal bg <name>`. Each is drawn behind the panels and the
// chat, so all of them stay dark and slow: the chat is what is read. Motion is CSS only, slow, with no flashing.
//
//   spider     the classic look: a grid of dots, two soft glows that breathe and a faint line that sweeps down
//   aurora     slow drifting curtains of violet, blue and teal light, like northern lights on a night sky
//   stars      a deep starfield that twinkles, a faint nebula, and now and then one slow shooting star
//   synthwave  a retro sunset: a striped sun on the horizon and a neon grid floor that rolls toward you
//   black      plain black, nothing drawn and nothing moving

import { ambient, ambientDefs } from './ambient'
import { COLORS } from './palette'

export const BACKGROUNDS = ['spider', 'aurora', 'stars', 'synthwave', 'black'] as const
export type Background = (typeof BACKGROUNDS)[number]

export function isBackground(name: unknown): name is Background {
  return typeof name === 'string' && (BACKGROUNDS as readonly string[]).includes(name)
}

/** A small repeatable sequence of numbers from a seed, so the stars sit in the same places every time. */
function sequence(seed: number): () => number {
  let state = seed >>> 0

  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0

    return state / 4294967296
  }
}

const round = (value: number): number => Math.round(value * 100) / 100

// ---------- aurora ----------

function auroraDefs(): string {
  const blob = (id: string, color: string, alpha: number) =>
    `<radialGradient id="${id}"><stop offset="0" stop-color="${color}" stop-opacity="${alpha}"/><stop offset=".55" stop-color="${color}" stop-opacity="${round(alpha * 0.35)}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`

  return (
    blob('auViolet', '#7b5cff', 0.34) +
    blob('auBlue', '#2f6bff', 0.3) +
    blob('auTeal', '#19c3a6', 0.26) +
    `<linearGradient id="auCurtain" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#19c3a6" stop-opacity="0"/><stop offset=".5" stop-color="#19c3a6" stop-opacity=".07"/><stop offset="1" stop-color="#7b5cff" stop-opacity="0"/></linearGradient>` +
    `<pattern id="auGrain" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="1" height="1" fill="#ffffff" fill-opacity=".035"/></pattern>`
  )
}

function aurora(): string {
  return (
    `<rect width="100%" height="100%" fill="#07060d"/>` +
    // Drawn in a 100 by 100 box stretched to the window, so the light fills any shape of window.
    `<svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">` +
    `<ellipse class="drift1" cx="22" cy="30" rx="48" ry="34" fill="url(#auViolet)"/>` +
    `<ellipse class="drift2" cx="78" cy="22" rx="44" ry="30" fill="url(#auBlue)"/>` +
    `<ellipse class="drift3" cx="55" cy="78" rx="52" ry="30" fill="url(#auTeal)"/>` +
    `<rect class="curtain" x="-60" y="0" width="60" height="100" fill="url(#auCurtain)" transform="skewX(-12)"/>` +
    `</svg>` +
    `<rect width="100%" height="100%" fill="url(#auGrain)"/>`
  )
}

// ---------- stars ----------

function starsDefs(): string {
  return (
    `<radialGradient id="stNebula"><stop offset="0" stop-color="#5b3fb8" stop-opacity=".22"/><stop offset=".6" stop-color="#2b3f9e" stop-opacity=".07"/><stop offset="1" stop-color="#2b3f9e" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="stTrail" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#ffffff" stop-opacity="0"/><stop offset="1" stop-color="#ffffff" stop-opacity=".75"/></linearGradient>`
  )
}

function stars(): string {
  const next = sequence(20261130)
  const groups: string[] = ['', '', '']
  for (let index = 0; index < 150; index += 1) {
    const x = round(next() * 100)
    const y = round(next() * 100)
    const r = round(0.4 + next() * next() * 1.4)
    const alpha = round(0.35 + next() * 0.6)
    const tint = next() < 0.12 ? '#b9c8ff' : next() < 0.08 ? '#ffd9b0' : '#ffffff'
    groups[index % 3] += `<circle cx="${x}%" cy="${y}%" r="${r}" fill="${tint}" fill-opacity="${alpha}"/>`
  }

  return (
    `<rect width="100%" height="100%" fill="#04050b"/>` +
    `<svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">` +
    `<ellipse class="drift2" cx="66" cy="38" rx="42" ry="30" fill="url(#stNebula)"/>` +
    `</svg>` +
    `<g class="tw1">${groups[0]}</g><g class="tw2">${groups[1]}</g><g class="tw3">${groups[2]}</g>` +
    // One slow shooting star, high up, crossing once every 23 seconds.
    `<svg x="0" y="0" width="100%" height="40%" viewBox="0 0 100 40" preserveAspectRatio="none" overflow="hidden">` +
    `<g class="shoot"><rect x="0" y="8" width="9" height=".25" fill="url(#stTrail)" transform="rotate(14 9 8)"/></g>` +
    `</svg>`
  )
}

// ---------- synthwave ----------

function synthwaveDefs(): string {
  return (
    `<linearGradient id="swSky" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#07040f"/><stop offset=".55" stop-color="#1a0b2e"/><stop offset="1" stop-color="#3a0f3f"/></linearGradient>` +
    `<linearGradient id="swSun" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#ffcf5a"/><stop offset=".55" stop-color="#ff5d8f"/><stop offset="1" stop-color="#b8338f"/></linearGradient>` +
    `<radialGradient id="swGlow"><stop offset="0" stop-color="#ff5d8f" stop-opacity=".28"/><stop offset="1" stop-color="#ff5d8f" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="swFade" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#1a0b2e" stop-opacity="1"/><stop offset=".35" stop-color="#1a0b2e" stop-opacity="0"/></linearGradient>`
  )
}

function synthwave(): string {
  const horizon = 64
  // The sun: a disc with bands cut out of its lower half, the bands thicker toward the bottom.
  let bands = ''
  for (let band = 0; band < 6; band += 1) {
    const y = 4 + band * 11
    bands += `<rect x="-130" y="${y}" width="260" height="${2 + band * 1.6}" fill="#1a0b2e"/>`
  }
  // The floor: lines from the vanishing point, and level lines that roll toward the viewer.
  let rays = ''
  for (let x = -200; x <= 300; x += 20) {
    rays += `<line x1="50" y1="0" x2="${x}" y2="100" vector-effect="non-scaling-stroke"/>`
  }
  let levels = ''
  for (let y = 0; y <= 110; y += 10) {
    levels += `<line x1="-200" y1="${y}" x2="300" y2="${y}" vector-effect="non-scaling-stroke"/>`
  }

  return (
    `<rect width="100%" height="100%" fill="url(#swSky)"/>` +
    `<g opacity=".62">` +
    `<svg x="50%" y="${horizon}%" width="1" height="1" overflow="visible">` +
    `<circle r="320" fill="url(#swGlow)"/>` +
    `<g class="sunrise"><clipPath id="swSunTop"><rect x="-140" y="-140" width="280" height="140"/></clipPath>` +
    `<clipPath id="swSunDisc"><circle r="120" cy="10"/></clipPath>` +
    `<g clip-path="url(#swSunTop)"><g clip-path="url(#swSunDisc)"><circle r="120" cy="10" fill="url(#swSun)"/><g transform="translate(0 -60)">${bands}</g></g></g></g>` +
    `</svg>` +
    `<svg y="${horizon}%" width="100%" height="${100 - horizon}%" viewBox="0 0 100 100" preserveAspectRatio="none" overflow="hidden">` +
    `<rect width="100" height="100" fill="#0d0418"/>` +
    `<g stroke="#ff3fa4" stroke-opacity=".55" stroke-width="1">${rays}<g class="floor">${levels}</g></g>` +
    `<rect width="100" height="100" fill="url(#swFade)"/>` +
    `</svg>` +
    `<rect y="${horizon}%" width="100%" height="1.5" fill="#ff7ac0" fill-opacity=".7"/>` +
    `</g>`
  )
}

/** What a background needs in the picture's defs. */
export function backgroundDefs(name: Background): string {
  switch (name) {
    case 'aurora':
      return ambientDefs() + auroraDefs()
    case 'stars':
      return ambientDefs() + starsDefs()
    case 'synthwave':
      return ambientDefs() + synthwaveDefs()
    case 'black':
      return ''
    default:
      return ambientDefs()
  }
}

/** The background itself, drawn first, under everything. */
export function backgroundBody(name: Background): string {
  switch (name) {
    case 'aurora':
      return aurora()
    case 'stars':
      return stars()
    case 'synthwave':
      return synthwave()
    case 'black':
      return `<rect width="100%" height="100%" fill="#000000"/>`
    default:
      return `<rect width="100%" height="100%" fill="${COLORS.void}"/>` + ambient()
  }
}

/** The CSS the backgrounds' moving parts use (added to the scene's style). */
export const BACKGROUND_STYLE = `
.drift1{animation:drift1 48s ease-in-out infinite alternate}
.drift2{animation:drift2 61s ease-in-out infinite alternate}
.drift3{animation:drift3 54s ease-in-out infinite alternate}
.curtain{animation:curtain 70s linear infinite}
.tw1{animation:twinkle 5.5s ease-in-out infinite alternate}
.tw2{animation:twinkle 7.5s ease-in-out infinite alternate;animation-delay:-3s}
.tw3{animation:twinkle 9.5s ease-in-out infinite alternate;animation-delay:-6s}
.shoot{opacity:0;animation:shoot 23s linear infinite;animation-delay:4s}
.floor{animation:floor 2.4s linear infinite}
.sunrise{animation:sunrise 9s ease-in-out infinite alternate}
@keyframes drift1{to{transform:translate(9px,5px)}}
@keyframes drift2{to{transform:translate(-8px,6px)}}
@keyframes drift3{to{transform:translate(6px,-7px)}}
@keyframes curtain{to{transform:translateX(220px)}}
@keyframes twinkle{from{opacity:.45}to{opacity:1}}
@keyframes shoot{0%{opacity:0;transform:translate(0,0)}2%{opacity:1}7%{opacity:0;transform:translate(70px,18px)}100%{opacity:0;transform:translate(70px,18px)}}
@keyframes floor{to{transform:translateY(10px)}}
@keyframes sunrise{to{transform:translateY(-6px)}}
`
