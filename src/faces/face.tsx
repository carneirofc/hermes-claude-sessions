/** A character's face, drawn from its traits and moved only by its real state. */
import type { CSSProperties, ReactNode } from 'react'
import type { State } from '../states.ts'
import { SHAPES, type Traits, traitsOf } from './traits.ts'

interface Mood {
  eyes: 'open' | 'narrow' | 'closed' | 'happy' | 'startled'
  look: [number, number]
  /** Brow lift, and tilt towards the nose (positive is stern). */
  brow: [number, number]
  mouth: 'smile' | 'flat' | 'open' | 'grit' | 'wavy' | 'slant' | 'tongue' | 'snore'
}

const MOODS: Record<State, Mood> = {
  working: { eyes: 'open', look: [0, 2], brow: [0, 8], mouth: 'flat' },
  reading: { eyes: 'open', look: [0, 3], brow: [2, -4], mouth: 'flat' },
  editing: { eyes: 'narrow', look: [2, 3], brow: [-1, 14], mouth: 'tongue' },
  running: { eyes: 'open', look: [3, 0], brow: [4, 0], mouth: 'open' },
  building: { eyes: 'narrow', look: [0, 1], brow: [-1, 18], mouth: 'grit' },
  queued: { eyes: 'narrow', look: [-3, -2], brow: [1, -6], mouth: 'slant' },
  waiting: { eyes: 'startled', look: [0, -1], brow: [6, -10], mouth: 'open' },
  idle: { eyes: 'open', look: [0, 0], brow: [1, -3], mouth: 'smile' },
  asleep: { eyes: 'closed', look: [0, 0], brow: [0, -4], mouth: 'snore' },
  paused: { eyes: 'narrow', look: [0, 0], brow: [0, 0], mouth: 'flat' },
  error: { eyes: 'startled', look: [0, 2], brow: [4, -20], mouth: 'wavy' },
  finished: { eyes: 'happy', look: [0, 0], brow: [2, -6], mouth: 'smile' },
}

const line = (stroke: string, width: number) =>
  ({ fill: 'none', stroke, strokeWidth: width, strokeLinecap: 'round', strokeLinejoin: 'round' }) as const

function Eye({ t, mood, x, y, scale }: { t: Traits; mood: Mood; x: number; y: number; scale: number }) {
  const { ink, deep, head } = t.palette
  const at = `translate(${x} ${y}) scale(${scale})`
  if (mood.eyes === 'closed') return <path d="M-6.5-1q6.5 7 13 0" transform={at} {...line(ink, 3.2)} />
  if (mood.eyes === 'happy') return <path d="M-6.5 2q6.5-8 13 0" transform={at} {...line(ink, 3.2)} />

  const wide = mood.eyes === 'startled'
  const [lx, ly] = mood.look
  const pupil = (r: number, square = false) => (
    <g transform={`translate(${lx} ${ly})`}>
      <g className="csf-look">
        {square ? (
          <rect x={-r} y={-r} width={r * 2} height={r * 2} rx="1.4" fill="#26222e" />
        ) : (
          <circle r={wide ? r * 0.78 : r} fill="#26222e" />
        )}
        <circle cx={-r * 0.35} cy={-r * 0.4} r={r * 0.32} fill="#fff" />
      </g>
    </g>
  )
  const white = { fill: '#fff', stroke: deep, strokeWidth: 2 }
  let eye: ReactNode
  let reach = 10
  switch (t.eyes) {
    case 'dot':
      reach = 6
      eye = (
        <g transform={`translate(${lx * 0.7} ${ly * 0.7})`}>
          <circle className="csf-look" r={wide ? 6 : 5} fill={ink} />
        </g>
      )
      break
    case 'oval':
      reach = 8.5
      eye = (
        <g transform={`translate(${lx * 0.7} ${ly * 0.7})`}>
          <g className="csf-look">
            <ellipse rx="4.8" ry={wide ? 9 : 8} fill={ink} />
            <circle cx="-1.3" cy="-3.2" r="1.7" fill={head} />
          </g>
        </g>
      )
      break
    case 'sparkle':
      reach = 9
      eye = (
        <g transform={`translate(${lx * 0.5} ${ly * 0.5})`}>
          <g className="csf-look">
            <circle r={wide ? 9.5 : 8.5} fill="#26222e" />
            <circle cx="-2.8" cy="-3" r="2.9" fill="#fff" />
            <circle cx="3" cy="3" r="1.5" fill="#fff" />
          </g>
        </g>
      )
      break
    case 'wide':
      reach = 7.5
      eye = (
        <>
          <ellipse rx="10.5" ry={wide ? 9 : 7.5} {...white} />
          {pupil(4.4)}
        </>
      )
      break
    case 'square':
      reach = 9
      eye = (
        <>
          <rect x="-9" y="-9" width="18" height="18" rx="4" {...white} />
          {pupil(3.8, true)}
        </>
      )
      break
    default:
      eye = (
        <>
          <circle r={wide ? 11 : 10} {...white} />
          {pupil(t.eyes === 'cyclops' ? 5 : 4.6)}
        </>
      )
  }
  // The lid is cut from the head colour, so a narrow eye keeps its own outline.
  const lid = mood.eyes === 'narrow' ? 0.75 : t.eyes === 'lidded' && !wide ? 0.85 : 0
  const w = reach + 3
  return (
    <g transform={at}>
      <g className="csf-blink">
        {eye}
        {lid > 0 && (
          <>
            <path d={`M${-w}${-reach - 3}h${w * 2}v${reach * lid + 2}H${-w}Z`} fill={head} />
            <path d={`M${-w + 2} ${-reach * (1 - lid) - 1}h${w * 2 - 4}`} {...line(deep, 2.6)} />
          </>
        )}
      </g>
    </g>
  )
}

function Eyes({ t, mood, y }: { t: Traits; mood: Mood; y: number }) {
  if (t.eyes === 'cyclops') return <Eye t={t} mood={mood} x={50} y={y} scale={1.5} />
  const [left, right] = t.eyes === 'odd' ? (t.flip ? [1.15, 0.7] : [0.7, 1.15]) : [1, 1]
  return (
    <>
      <Eye t={t} mood={mood} x={50 - t.gap} y={y} scale={left} />
      <Eye t={t} mood={mood} x={50 + t.gap} y={y} scale={right} />
    </>
  )
}

function Brows({ t, mood, y }: { t: Traits; mood: Mood; y: number }) {
  if (t.brows === 'none') return null
  const [lift, tilt] = mood.brow
  const top = y - (t.eyes === 'cyclops' ? 19 : t.eyes === 'dot' ? 10.5 : 14.5) - lift
  const stroke = line(t.palette.ink, { thin: 2.4, thick: 5, dash: 3.6, uni: 3.8 }[t.brows])
  if (t.brows === 'uni' || t.eyes === 'cyclops') {
    const dip = tilt / 5
    return (
      <path
        d={`M${50 - t.gap - 6} ${top}q${t.gap / 2 + 3} ${-2 + dip} ${t.gap + 6} ${dip}q${t.gap / 2 + 3} ${-dip - 2} ${t.gap + 6} ${-dip}`}
        {...stroke}
      />
    )
  }
  const half = t.brows === 'dash' ? 3.5 : 6.5
  const bend = t.brows === 'dash' ? 0 : -2.5
  return (
    <>
      <path
        d={`M${-half} 0q${half} ${bend} ${half * 2} 0`}
        transform={`translate(${50 - t.gap} ${top}) rotate(${tilt})`}
        {...stroke}
      />
      <path
        d={`M${-half} 0q${half} ${bend} ${half * 2} 0`}
        transform={`translate(${50 + t.gap} ${top}) rotate(${-tilt})`}
        {...stroke}
      />
    </>
  )
}

function Mouth({ t, mood, y }: { t: Traits; mood: Mood; y: number }) {
  const { ink } = t.palette
  const w = { plain: 8, tooth: 9, cat: 8, full: 11, small: 5 }[t.mouth]
  const stroke = line(ink, 3)
  const at = `translate(50 ${y})`
  switch (mood.mouth) {
    case 'open':
      return <ellipse transform={at} rx={w * 0.55} ry={w * 0.6} fill="#5b2333" stroke={ink} strokeWidth="2.4" />
    case 'snore':
      return (
        <g transform={at}>
          <ellipse className="csf-snore" rx={w * 0.36} ry={w * 0.42} fill="#5b2333" stroke={ink} strokeWidth="2.2" />
        </g>
      )
    case 'grit':
      return (
        <g transform={at}>
          <rect x={-w} y="-4" width={w * 2} height="8" rx="3" fill="#fff" stroke={ink} strokeWidth="2.4" />
          <path d={`M${-w} 0h${w * 2}M${-w / 3}-4v8M${w / 3}-4v8`} stroke={ink} strokeWidth="1.3" />
        </g>
      )
    case 'wavy':
      return <path transform={at} d={`M${-w} 1q${w / 4}-5 ${w / 2} 0t${w / 2} 0t${w / 2} 0t${w / 2} 0`} {...stroke} />
    case 'slant':
      return <path transform={at} d={`M${-w * 0.8} 2q${w * 0.8} 1 ${w * 1.6}-4`} {...stroke} />
    default:
  }
  const tongue = mood.mouth === 'tongue'
  const smile = mood.mouth === 'smile'
  if (t.mouth === 'cat') {
    return (
      <g transform={at}>
        {tongue && <path d="M1 2v3a3.2 3.2 0 0 0 6.4 0V2Z" fill="#f2738c" stroke={ink} strokeWidth="1.6" />}
        <path
          d={`M${-w}-1q0 ${smile ? 6 : 4} ${w / 2} ${smile ? 5 : 3.5}t${w / 2}-4q0 4 ${w / 2} 4t${w / 2}-5`}
          {...stroke}
        />
      </g>
    )
  }
  const curve = smile ? w * 0.75 : 0.6
  return (
    <g transform={at}>
      {tongue && <path d={`M${w * 0.1} 1v4a3.6 3.6 0 0 0 7.2 0V1Z`} fill="#f2738c" stroke={ink} strokeWidth="1.6" />}
      {t.mouth === 'full' && smile ? (
        <path
          d={`M${-w}-2q${w} ${w * 1.6} ${w * 2} 0Z`}
          fill="#5b2333"
          stroke={ink}
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
      ) : (
        <path d={`M${-w} 0q${w} ${curve * 1.5} ${w * 2} 0`} {...stroke} />
      )}
      {t.mouth === 'tooth' && !tongue && (
        <rect
          x={t.flip ? -5 : 1}
          y={smile ? 3 : 0.8}
          width="4.6"
          height="5"
          rx="1"
          fill="#fff"
          stroke={ink}
          strokeWidth="1.3"
        />
      )}
    </g>
  )
}

/** Ears, horns and hair that sit behind the head. */
function Behind({ t }: { t: Traits }) {
  const { head, deep, accent } = t.palette
  const { top, brim, half, eyes } = SHAPES[t.shape]
  const edge = { stroke: deep, strokeWidth: 2.5, strokeLinejoin: 'round' as const }
  const both = (draw: ReactNode) => (
    <>
      {draw}
      <g transform="matrix(-1 0 0 1 100 0)">{draw}</g>
    </>
  )
  const x = 50 - brim
  switch (t.top) {
    case 'cat':
      return both(
        <>
          <path d={`M${x - 6} ${top + 20}L${x - 5} ${top - 11}L${x + 18} ${top + 4}Z`} fill={head} {...edge} />
          <path d={`M${x - 1} ${top + 8}L${x - 1} ${top - 3}L${x + 8} ${top + 4}Z`} fill={accent} />
        </>,
      )
    case 'bear':
      return both(
        <>
          <circle cx={x} cy={top + 5} r="11" fill={head} {...edge} />
          <circle cx={x} cy={top + 5} r="5.5" fill={accent} />
        </>,
      )
    case 'bunny':
      return both(
        <g transform={`rotate(-9 ${50 - brim * 0.55} ${top + 8})`}>
          <ellipse cx={50 - brim * 0.55} cy={top - 4} rx="7" ry="19" fill={head} {...edge} />
          <ellipse cx={50 - brim * 0.55} cy={top - 3} rx="3" ry="12" fill={accent} />
        </g>,
      )
    case 'horns':
      return both(<path d={`M${x + 2} ${top + 10}q-13-4-10-20q6 8 18 9Z`} fill={accent} {...edge} />)
    case 'antenna':
      return (
        <>
          <path d={`M50 ${top + 6}q${t.flip ? -8 : 8}-10 ${t.flip ? -4 : 4}-19`} {...line(deep, 3)} />
          <circle
            className="csf-pulse"
            cx={t.flip ? 46 : 54}
            cy={top - 14}
            r="5"
            fill={accent}
            {...edge}
            strokeWidth="2"
          />
        </>
      )
    case 'mohawk':
      return <path d={`M34 ${top + 9}l1-14 8 5 5-12 7 10 9-7 1 18Z`} fill={accent} {...edge} />
    case 'curls':
      return (
        <g fill={accent} {...edge}>
          {[-1, -0.55, 0.55, 1, 0].map((n) => (
            <circle key={n} cx={50 + n * (brim + 6)} cy={top + 3 + Math.abs(n) * 11} r="10.5" />
          ))}
        </g>
      )
    case 'headphones':
      return (
        <path
          d={`M${50 - half} ${eyes}C${50 - half} ${top - 14} ${50 + half} ${top - 14} ${50 + half} ${eyes}`}
          {...line(deep, 5)}
        />
      )
    default:
      return null
  }
}

/** Hats and hair that sit on the head. */
function Above({ t }: { t: Traits }) {
  const { deep, accent } = t.palette
  const { top, brim, half, eyes } = SHAPES[t.shape]
  const edge = { stroke: deep, strokeWidth: 2.5, strokeLinejoin: 'round' as const }
  const b = Math.max(brim, 14)
  switch (t.top) {
    case 'sprout':
      return (
        <g transform={`translate(50 ${top + 1})`}>
          <path d="M0 2v-9" {...line(deep, 3)} />
          <path d="M0-7q-13 1-13-10q12-1 13 10Z" fill={accent} {...edge} strokeWidth="2" />
          <path d="M0-7q1-14 14-13q0 12-14 13Z" fill={accent} {...edge} strokeWidth="2" />
        </g>
      )
    case 'beanie':
      return (
        <g transform={`translate(50 ${top + 5})`}>
          <circle cy="-20" r="4.5" fill="#fff" {...edge} strokeWidth="2" />
          <path d={`M${-b} 0C${-b}-22 ${b}-22 ${b} 0Z`} fill={accent} {...edge} />
          <rect x={-b - 2.5} y="-4" width={b * 2 + 5} height="8" rx="4" fill="#fff" {...edge} strokeWidth="2" />
        </g>
      )
    case 'tophat':
      return (
        <g transform={`translate(${t.flip ? 46 : 54} ${top + 3}) rotate(${t.flip ? -8 : 8})`}>
          <path d="M-12-1l-2-21h28l-2 21Z" fill="#2c2a36" {...edge} />
          <path d="M-12.5-8h25l.6 6h-26Z" fill={accent} />
          <rect x="-20" y="-3" width="40" height="5.5" rx="2.7" fill="#2c2a36" {...edge} strokeWidth="2" />
        </g>
      )
    case 'crown':
      return (
        <g transform={`translate(50 ${top + 4})`}>
          <path
            d="M-15 0l-3-17 9 7 9-11 9 11 9-7-3 17Z"
            fill="#ffd257"
            stroke="#a8740f"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <circle cy="-6" r="2.6" fill={accent} />
        </g>
      )
    case 'cap':
      return (
        <g transform={`translate(50 ${top + 5})${t.flip ? ' scale(-1 1)' : ''}`}>
          <path d={`M${-b} 0C${-b}-25 ${b}-25 ${b} 0Z`} fill={accent} {...edge} />
          <path d={`M${b - 8}-1q20-3 24 5q-12 2-26 0Z`} fill={accent} {...edge} />
        </g>
      )
    case 'bow':
      return (
        <g
          transform={`translate(${t.flip ? 50 - brim * 0.7 : 50 + brim * 0.7} ${top + 4}) rotate(${t.flip ? -20 : 20})`}
        >
          <path d="M0 0l-13-8v16ZM0 0l13-8v16Z" fill={accent} {...edge} />
          <circle r="3.8" fill={accent} {...edge} strokeWidth="2" />
        </g>
      )
    case 'fringe':
      return (
        <path
          d={`M${50 - b - 4} ${top + 13}Q${50 - b} ${top - 7} 50 ${top - 5}Q${50 + b} ${top - 7} ${50 + b + 4} ${top + 13}Q${50 + b * 0.5} ${top + 3} ${50 + b * 0.35} ${top + 9}Q50 ${top + 1} ${50 - b * 0.3} ${top + 10}Q${50 - b * 0.7} ${top + 3} ${50 - b - 4} ${top + 13}Z`}
          fill={accent}
          {...edge}
        />
      )
    case 'headphones':
      return (
        <g fill={accent} {...edge}>
          <rect x={50 - half - 6} y={eyes - 9} width="10" height="20" rx="5" />
          <rect x={50 + half - 4} y={eyes - 9} width="10" height="20" rx="5" />
        </g>
      )
    default:
      return null
  }
}

function Extra({ t, y, mouth }: { t: Traits; y: number; mouth: number }) {
  const { ink, deep, accent } = t.palette
  const one = t.eyes === 'cyclops'
  const x = [50 - t.gap, 50 + t.gap] as const
  const frame = line(ink, 2.6)
  switch (t.extra) {
    case 'round':
    case 'specs': {
      if (one) return <circle cx="50" cy={y} r="19" {...frame} />
      const lens = (cx: number) =>
        t.extra === 'round' ? (
          <circle key={cx} cx={cx} cy={y} r="11.8" {...frame} />
        ) : (
          <rect key={cx} x={cx - 11.5} y={y - 9.5} width="23" height="19" rx="3.5" {...frame} />
        )
      return (
        <>
          {x.map(lens)}
          <path d={`M${x[0] + 11.6} ${y - 1}q${t.gap - 11.6}-4 ${2 * (t.gap - 11.6)} 0`} {...frame} />
        </>
      )
    }
    case 'monocle': {
      const cx = one ? 50 : x[t.flip ? 0 : 1]
      const r = one ? 19 : 12.5
      return (
        <>
          <circle cx={cx} cy={y} r={r} {...line('#d9a520', 2.8)} />
          <path
            d={`M${cx + (t.flip ? -r : r)} ${y + 2}q${t.flip ? -3 : 3} 14 ${t.flip ? 2 : -2} 24`}
            {...line('#d9a520', 1.6)}
          />
        </>
      )
    }
    case 'moustache':
      return (
        <path
          d={`M50 ${mouth - 6}q-6-5-12 0q-3 3-7 1q3 8 11 6q6-1 8-5q2 4 8 5q8 2 11-6q-4 2-7-1q-6-5-12 0Z`}
          fill={ink}
        />
      )
    case 'freckles':
      return (
        <g fill={deep} opacity="0.75">
          {[-1, 1].flatMap((side) =>
            [
              [22, 11],
              [17, 14],
              [24, 16],
            ].map(([dx = 0, dy = 0]) => <circle key={`${side}${dx}`} cx={50 + side * dx} cy={y + dy} r="1.7" />),
          )}
        </g>
      )
    case 'blush':
      return (
        <g fill="#ff5d7a" opacity="0.45">
          <ellipse cx={50 - t.gap - 8} cy={y + 13} rx="6" ry="3.8" />
          <ellipse cx={50 + t.gap + 8} cy={y + 13} rx="6" ry="3.8" />
        </g>
      )
    case 'plaster':
      return (
        <g transform={`translate(${t.flip ? 30 : 70} ${y + 16}) rotate(${t.flip ? 32 : -32})`}>
          <rect x="-8" y="-3.6" width="16" height="7.2" rx="3.6" fill="#f7dcc0" stroke="#a37a52" strokeWidth="1.4" />
          <rect x="-2.6" y="-2.4" width="5.2" height="4.8" fill="#dcae83" />
        </g>
      )
    case 'beard':
      return (
        <path
          d={`M${50 - 19} ${mouth - 7}q3 3 8 2q11-4 22 0q5 1 8-2q2 21-19 23q-21-2-19-23Z`}
          fill={accent}
          stroke={deep}
          strokeWidth="2"
          strokeLinejoin="round"
        />
      )
    default:
      return null
  }
}

/** The corner token that names the state at a glance. */
function Token({ state }: { state: State }) {
  const disc = (fill: string, draw: ReactNode, className?: string) => (
    <g transform="translate(82 81)">
      <g className={className}>
        <circle r="16" fill={fill} stroke="#fff" strokeWidth="2.6" />
        {draw}
      </g>
    </g>
  )
  const white = line('#fff', 3.4)
  switch (state) {
    case 'reading':
      return disc('#3f7fc4', <path d="M0-5q-4-3-9-2v11q5-1 9 2q4-3 9-2V-7q-5-1-9 2Zm0 0v11" {...line('#fff', 2.6)} />)
    case 'editing':
      return disc(
        '#8a5cc2',
        <path d="M-7 7l1.5-5L4-8 8-4-2 6Z" fill="#fff" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />,
        'csf-scribble',
      )
    case 'running':
      return disc('#2f3542', <path d="M-7-5l5 5-5 5M1 6h7" {...line('#7ee2a0', 3.2)} />)
    case 'building':
      return disc('#d97b29', <path d="M-8-7H5q4 0 4 4H1v11h-5V-3h-4Z" fill="#fff" />, 'csf-hammer')
    case 'queued':
      return disc(
        '#7b8494',
        <path d="M-5-8H5M-5 8H5M-4-8q0 5 4 8q4-3 4-8M-4 8q0-5 4-8q4 3 4 8" {...line('#fff', 2.6)} />,
      )
    case 'waiting':
      return disc(
        '#e2a51b',
        <path d="M-4.5-4.500q0-4.5 4.5-4.500t4.5 4q0 3-4.5 5v2M0 7.500v.1" {...white} />,
        'csf-pulse',
      )
    case 'error':
      return disc('#d63b4f', <path d="M0-8v9M0 7.500v.1" {...line('#fff', 4)} />)
    case 'paused':
      return disc('#4a9fd8', <path d="M0-9v18M-7.8-4.500l15.6 9M7.8-4.500l-15.6 9" {...line('#fff', 2.8)} />)
    case 'asleep':
      return (
        <g {...line('currentColor', 3.4)} className="csf-zzz">
          <path d="M76 22h9l-9 11h9" />
          <path d="M89 7h7l-7 8.500h7" strokeWidth="2.8" />
        </g>
      )
    case 'finished':
      return disc('#6f7785', <path d="M-7 0l5 5.500L7-5.5" {...white} />)
    default:
      return null
  }
}

const LOUD: readonly State[] = ['waiting', 'error', 'paused', 'asleep']

export interface FaceProps {
  seed: string
  state: State
  size: number
  /** Read out when the face stands alone. Next to its name it is decoration. */
  label?: string
}

export function Face({ seed, state, size, label }: FaceProps) {
  const t = traitsOf(seed)
  const { head, deep } = t.palette
  const shape = SHAPES[t.shape]
  const mood = MOODS[state]
  const cyclops = t.eyes === 'cyclops'
  const y = shape.eyes
  const mouth = y + shape.drop + (cyclops ? 5 : 1)
  const extra = <Extra t={t} y={y} mouth={mouth} />
  const underEyes = ['beard', 'plaster', 'freckles'].includes(t.extra)
  const still = state === 'paused' || state === 'finished'
  return (
    // biome-ignore lint/a11y/noSvgWithoutTitle: it has an aria-label when it stands alone, and is hidden otherwise
    <svg
      viewBox="-3 -8 108 108"
      width={size}
      height={size}
      className={`csf csf-${state}${still ? ' csf-still' : ''}`}
      style={{ '--beat': `-${t.beat}s` } as CSSProperties}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      <g className="csf-body">
        <Behind t={t} />
        <path d={shape.path} fill={head} stroke={deep} strokeWidth="2.8" strokeLinejoin="round" />
        {underEyes && extra}
        <Eyes t={t} mood={mood} y={y} />
        <Mouth t={t} mood={mood} y={mouth} />
        {!underEyes && extra}
        <Above t={t} />
        <Brows t={t} mood={mood} y={y} />
        {state === 'paused' && (
          <>
            <path d={shape.path} fill="#bfe6ff" opacity="0.55" />
            <path
              d={`M${50 - shape.brim} ${shape.top + 4}h${shape.brim * 2}l-4 13-5-8-5 14-6-13-5 9-5-10-4 7Z`}
              fill="#eaf8ff"
              stroke="#8fcbee"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </>
        )}
        {state === 'error' && (
          <path
            d={`M${50 - shape.half + 5} ${y - 12}q-6 8 0 11q6-3 0-11Z`}
            fill="#8fd3ff"
            stroke="#3b86b8"
            strokeWidth="1.5"
          />
        )}
      </g>
      {(size >= 40 || LOUD.includes(state)) && <Token state={state} />}
    </svg>
  )
}
