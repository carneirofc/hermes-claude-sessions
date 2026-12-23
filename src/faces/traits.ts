import { pick, roll } from '../random.ts'

export interface Palette {
  name: string
  head: string
  deep: string
  accent: string
  /** Colour of brows, mouth and dot eyes on this head. */
  ink: string
}

const INK = '#26222e'
const CHALK = '#f2f4fa'

export const PALETTES: readonly Palette[] = [
  { name: 'coral', head: '#f4846b', deep: '#b94a35', accent: '#2f6d86', ink: INK },
  { name: 'amber', head: '#f2b441', deep: '#a96f12', accent: '#6b4a9e', ink: INK },
  { name: 'moss', head: '#84a95e', deep: '#4c6b32', accent: '#f0d079', ink: INK },
  { name: 'teal', head: '#3fa79b', deep: '#1f6a62', accent: '#f8b26a', ink: INK },
  { name: 'sky', head: '#72b7ea', deep: '#2f6fa3', accent: '#ef6461', ink: INK },
  { name: 'indigo', head: '#5b66c8', deep: '#343d8c', accent: '#ffc857', ink: CHALK },
  { name: 'plum', head: '#91539d', deep: '#5f2f6a', accent: '#8ad1c2', ink: CHALK },
  { name: 'rose', head: '#ee86ae', deep: '#ad4472', accent: '#3d5a80', ink: INK },
  { name: 'sand', head: '#d9b48f', deep: '#93693f', accent: '#3e7c74', ink: INK },
  { name: 'slate', head: '#8b9bb0', deep: '#4f5f75', accent: '#f28f5b', ink: INK },
  { name: 'mint', head: '#98dcb9', deep: '#459470', accent: '#b5495b', ink: INK },
  { name: 'brick', head: '#a94a34', deep: '#6f2a18', accent: '#f0c987', ink: CHALK },
  { name: 'night', head: '#3f475a', deep: '#1f2430', accent: '#88c0d0', ink: CHALK },
  { name: 'cream', head: '#f5e8ca', deep: '#ad9560', accent: '#c8553d', ink: INK },
  { name: 'lilac', head: '#bda9ec', deep: '#7560b0', accent: '#f2c14e', ink: INK },
  { name: 'lime', head: '#c6dc52', deep: '#7f941d', accent: '#4b3f72', ink: INK },
]

export interface Shape {
  /** Outline of the head in a 100 x 100 box. */
  path: string
  /** Where a hat sits, and how wide the head is there. */
  top: number
  brim: number
  /** Half the width at eye level, for ears and headphones. */
  half: number
  eyes: number
  /** How far down the face the mouth sits below the eyes. */
  drop: number
}

const bumps = (count: number, inner: number, outer: number, cx: number, cy: number): string => {
  const at = (i: number, r: number) => {
    const a = (i / count) * Math.PI * 2 - Math.PI / 2
    return `${(cx + Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)}`
  }
  let d = `M${at(-0.5, inner)}`
  for (let i = 0; i < count; i++) d += `Q${at(i, outer)} ${at(i + 0.5, inner)}`
  return `${d}Z`
}

export const SHAPES = {
  round: { path: 'M50 22a33 33 0 1 1 0 66a33 33 0 1 1 0-66Z', top: 24, brim: 21, half: 33, eyes: 51, drop: 18 },
  block: {
    path: 'M34 23h32q16 0 16 16v32q0 16-16 16H34q-16 0-16-16V39q0-16 16-16Z',
    top: 24,
    brim: 25,
    half: 32,
    eyes: 50,
    drop: 19,
  },
  tall: {
    path: 'M50 14a25 25 0 0 1 25 25v25a25 25 0 0 1-50 0V39a25 25 0 0 1 25-25Z',
    top: 17,
    brim: 17,
    half: 25,
    eyes: 44,
    drop: 21,
  },
  wide: { path: 'M36 32h28a26 26 0 0 1 0 53H36a26 26 0 0 1 0-53Z', top: 33, brim: 24, half: 39, eyes: 54, drop: 15 },
  gumdrop: {
    path: 'M50 18c21 0 31 27 34 53q2 17-15 17H31q-17 0-15-17c3-26 13-53 34-53Z',
    top: 21,
    brim: 15,
    half: 29,
    eyes: 52,
    drop: 18,
  },
  hexagon: {
    path: 'M45 20q5-3 10 0l22 13q5 3 5 9v26q0 6-5 9L55 90q-5 3-10 0L23 77q-5-3-5-9V42q0-6 5-9Z',
    top: 24,
    brim: 17,
    half: 32,
    eyes: 51,
    drop: 18,
  },
  ghost: {
    path: 'M18 86V50a32 32 0 0 1 64 0v36q-1 5-5 2l-7-6q-4-3-8 0l-7 6q-5 3-10 0l-7-6q-4-3-8 0l-7 6q-4 3-5-2Z',
    top: 20,
    brim: 20,
    half: 32,
    eyes: 47,
    drop: 18,
  },
  cloud: { path: bumps(7, 30, 47, 50, 55), top: 22, brim: 17, half: 32, eyes: 52, drop: 17 },
  egg: {
    path: 'M50 15c19 0 32 26 32 44a32 29 0 0 1-64 0c0-18 13-44 32-44Z',
    top: 19,
    brim: 15,
    half: 30,
    eyes: 50,
    drop: 19,
  },
  shield: {
    path: 'M30 21h40q12 0 12 12v20c0 20-15 32-28 37q-4 1-8 0C33 85 18 73 18 53V33q0-12 12-12Z',
    top: 22,
    brim: 27,
    half: 32,
    eyes: 46,
    drop: 20,
  },
  flower: { path: bumps(11, 31, 43, 50, 55), top: 21, brim: 18, half: 34, eyes: 51, drop: 18 },
  toast: {
    path: 'M50 21c22-4 41 5 36 20q-1 4-5 6v33q0 8-8 8H27q-8 0-8-8V47q-4-2-5-6c-5-15 14-24 36-20Z',
    top: 22,
    brim: 26,
    half: 33,
    eyes: 50,
    drop: 19,
  },
  diamond: {
    path: 'M43 17q7-6 14 0l29 31q6 7 0 14L57 91q-7 6-14 0L14 62q-6-7 0-14Z',
    top: 20,
    brim: 11,
    half: 34,
    eyes: 52,
    drop: 17,
  },
  drop: {
    path: 'M46 14q4-6 8 0c6 14 29 26 29 48a33 27 0 0 1-66 0c0-22 23-34 29-48Z',
    top: 17,
    brim: 8,
    half: 30,
    eyes: 56,
    drop: 16,
  },
} as const satisfies Record<string, Shape>

export const EYES = ['dot', 'oval', 'big', 'wide', 'cyclops', 'sparkle', 'square', 'lidded', 'odd'] as const
export const BROWS = ['none', 'thin', 'thick', 'dash', 'uni'] as const
export const MOUTHS = ['plain', 'tooth', 'cat', 'full', 'small'] as const
export const TOPS = [
  'none',
  'cat',
  'bear',
  'bunny',
  'antenna',
  'sprout',
  'beanie',
  'tophat',
  'crown',
  'cap',
  'curls',
  'bow',
  'horns',
  'headphones',
  'mohawk',
  'fringe',
] as const
export const EXTRAS = [
  'none',
  'none',
  'round',
  'specs',
  'monocle',
  'moustache',
  'freckles',
  'blush',
  'plaster',
  'beard',
] as const

export interface Traits {
  palette: Palette
  shape: keyof typeof SHAPES
  eyes: (typeof EYES)[number]
  brows: (typeof BROWS)[number]
  mouth: (typeof MOUTHS)[number]
  top: (typeof TOPS)[number]
  extra: (typeof EXTRAS)[number]
  /** Half the distance between the eyes. */
  gap: number
  /** Seconds of offset, so faces don't blink in unison. */
  beat: number
  flip: boolean
}

export function traitsOf(seed: string): Traits {
  return {
    palette: pick(seed, 'palette', PALETTES),
    shape: pick(seed, 'shape', Object.keys(SHAPES) as (keyof typeof SHAPES)[]),
    eyes: pick(seed, 'eyes', EYES),
    brows: pick(seed, 'brows', BROWS),
    mouth: pick(seed, 'mouth', MOUTHS),
    top: pick(seed, 'top', TOPS),
    extra: pick(seed, 'extra', EXTRAS),
    gap: 11.5 + roll(seed, 'gap') * 4,
    beat: Math.round(roll(seed, 'beat') * 70) / 10,
    flip: roll(seed, 'flip') < 0.5,
  }
}
