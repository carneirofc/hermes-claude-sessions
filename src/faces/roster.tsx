/** Characters drawn by hand, for sessions that should not have a generated face. */
import type { ReactNode } from 'react'
import { line, type Mood } from './mood.ts'

export interface Character {
  id: string
  name: string
  role: string
  draw: (mood: Mood) => ReactNode
}

const INK = '#26222e'

const edge = (stroke: string, strokeWidth = 2.8) =>
  ({ stroke, strokeWidth, strokeLinecap: 'round', strokeLinejoin: 'round' }) as const

const both = (draw: ReactNode) => (
  <>
    {draw}
    <g transform="matrix(-1 0 0 1 100 0)">{draw}</g>
  </>
)

/** Two glossy eyes. `skin` is the colour of the lids. */
function Eyes(props: { mood: Mood; y: number; gap?: number; iris: string; skin: string; size?: number }) {
  const { mood, y, gap = 12, iris, skin, size = 1 } = props
  const [lx, ly] = mood.look
  const eye = () => {
    if (mood.eyes === 'closed') return <path d="M-6-1q6 7 12 0" {...line(INK, 3.2)} />
    if (mood.eyes === 'happy') return <path d="M-6 2q6-8 12 0" {...line(INK, 3.2)} />
    return (
      <g className="csf-blink">
        <g transform={`translate(${lx * 0.8} ${ly * 0.8})`}>
          <g className="csf-look">
            <ellipse rx="5.6" ry={mood.eyes === 'startled' ? 8.6 : 7.4} fill={INK} />
            <ellipse cy="2" rx="4" ry="4.4" fill={iris} />
            <circle cx="-1.8" cy="-2.8" r="2.1" fill="#fff" />
            <circle cx="1.8" cy="3" r="1.1" fill="#fff" />
          </g>
        </g>
        {mood.eyes === 'narrow' && (
          <>
            <path d="M-9-11H9v9H-9Z" fill={skin} />
            <path d="M-7-2H7" {...line(INK, 2.6)} />
          </>
        )}
      </g>
    )
  }
  return (
    <>
      {[-gap, gap].map((x) => (
        <g key={x} transform={`translate(${50 + x} ${y}) scale(${size})`}>
          {eye()}
        </g>
      ))}
    </>
  )
}

function Mouth({ mood, y, color = INK }: { mood: Mood; y: number; color?: string }) {
  const shape = () => {
    switch (mood.mouth) {
      case 'open':
        return <ellipse cy="2" rx="3.4" ry="4" fill="#5b2333" stroke={color} strokeWidth="2.2" />
      case 'snore':
        return <ellipse className="csf-snore" cy="2" rx="2.4" ry="2.8" fill="#5b2333" stroke={color} strokeWidth="2" />
      case 'grit':
        return (
          <>
            <rect x="-6" y="-2" width="12" height="6.5" rx="2.5" fill="#fff" stroke={color} strokeWidth="2.2" />
            <path d="M-2-2v6.500M2-2v6.5" stroke={color} strokeWidth="1.2" />
          </>
        )
      case 'wavy':
        return <path d="M-7 2q1.7-4 3.5 0t3.5 0t3.5 0t3.5 0" {...line(color, 2.6)} />
      case 'slant':
        return <path d="M-5 3q5 1 10-3" {...line(color, 2.8)} />
      case 'tongue':
        return (
          <>
            <path d="M0 1v3a3 3 0 0 0 6 0V1Z" fill="#f2738c" stroke={color} strokeWidth="1.5" />
            <path d="M-6 1H7" {...line(color, 2.8)} />
          </>
        )
      case 'smile':
        return <path d="M-5 0q5 5 10 0" {...line(color, 2.8)} />
      default:
        return <path d="M-4.5 2h9" {...line(color, 2.8)} />
    }
  }
  return <g transform={`translate(50 ${y})`}>{shape()}</g>
}

function Blush({ y, gap = 20 }: { y: number; gap?: number }) {
  return (
    <g fill="#ff5d7a" opacity="0.45">
      <ellipse cx={50 - gap} cy={y} rx="5" ry="3" />
      <ellipse cx={50 + gap} cy={y} rx="5" ry="3" />
    </g>
  )
}

function Circles({ at, fill, stroke }: { at: [number, number, number][]; fill: string; stroke: string }) {
  return at.map(([cx, cy, r]) => (
    <circle key={`${cx} ${cy}`} cx={cx} cy={cy} r={r} fill={fill} stroke={stroke} strokeWidth="2.4" />
  ))
}

function spiritBroker(mood: Mood) {
  const [skin, dark, hair, deep] = ['#a8694a', '#5c3524', '#b6472f', '#6e2415']
  return (
    <>
      {both(
        <>
          <path d="M26 50Q10 45-1 31Q1 58 26 65Z" fill={skin} {...edge(dark)} />
          <path d="M20 55q-8-4-13-13" {...line(dark, 1.8)} />
        </>,
      )}
      <Circles
        at={[
          [24, 42, 11],
          [76, 42, 11],
          [31, 27, 12],
          [69, 27, 12],
          [50, 21, 14],
        ]}
        fill={hair}
        stroke={deep}
      />
      <path d="M50 27c19 0 28 12 28 28c0 19-14 33-28 33S22 74 22 55c0-16 9-28 28-28Z" fill={skin} {...edge(dark)} />
      <Circles
        at={[
          [35, 33, 8],
          [50, 30, 8.5],
          [65, 33, 8],
        ]}
        fill={hair}
        stroke={deep}
      />
      <path d="M27 41q23 7 46 0" {...line('#d8e06a', 3)} />
      <Eyes mood={mood} y={58} gap={13} iris="#e9b949" skin={skin} />
      <path d="M50 44q-7-5 0-13q7 8 0 13Z" fill="#8fc652" {...edge('#41692a', 2)} />
      <Blush y={69} />
      <Mouth mood={mood} y={74} />
      <g transform="translate(-9 3)">
        <path d="M85 16q-11-13-14-1q1 9 14 6q13 3 14-6q-3-12-14 1Z" fill="#c9f0ff" {...edge('#4a8fb0', 2)} />
        <path d="M85 13v11" {...line('#4a8fb0', 2.6)} />
      </g>
    </>
  )
}

function tidalElf(mood: Mood) {
  const [skin, dark, hair, deep] = ['#8c5636', '#4a2a1c', '#9fd0cf', '#3d7478']
  return (
    <>
      <path d="M50 17C27 17 19 33 21 57l8 8h42l8-8c2-24-6-40-29-40Z" fill={hair} {...edge(deep)} />
      {both(
        <>
          <path d="M27 51Q11 45-1 27Q0 57 27 66Z" fill={skin} {...edge(dark)} />
          <path d="M8 38l-4 11 6 5 5-11Z" fill="#ff7f6b" {...edge('#963a2d', 2)} />
        </>,
      )}
      <path d="M50 27c19 0 27 12 27 27c0 19-14 32-27 32S23 73 23 54c0-15 8-27 27-27Z" fill={skin} {...edge(dark)} />
      <Eyes mood={mood} y={58} iris="#aab4c2" skin={skin} />
      <path
        d="M22 62C12 28 32 6 60 7q25 1 31 21q-7-5-13-3q9 6 9 17q-6-5-10-4q3 8 0 19q-4-10-11-15q1 6-2 10q-5-9-13-12q0 6-4 10q-4-6-9-8q-9 6-16 20Z"
        fill={hair}
        {...edge(deep)}
      />
      <path d="M47 42Q48 27 70 25M64 42Q65 33 78 38M25 46Q26 24 46 14" {...line(deep, 2.2)} />
      <path d="M50 16q14-4 26 4" {...line('#e9fbf8', 2.8)} />
      <circle cx="37" cy="28" r="8" fill="#e0ae45" stroke="#76500f" strokeWidth="2.4" />
      <circle cx="37" cy="28" r="4.8" fill="#fff7e3" />
      <path d="M37 24l2 4-2 4-2-4Z" fill="#d9574a" {...edge('#7d2320', 1)} />
      <Blush y={69} />
      <Mouth mood={mood} y={74} />
    </>
  )
}

/** The visor shows what eyes would. */
const WAVES: Record<Mood['eyes'], string> = {
  open: 'M31 55h5l3-4 4 8 3-4h8l3-4 4 8 3-4h5',
  narrow: 'M31 55h9l2-2 3 4 2-2h6l2-2 3 4 2-2h9',
  closed: 'M31 55h38',
  happy: 'M32 58q7-9 14 0M54 58q7-9 14 0',
  startled: 'M31 55h3l4-7 6 14 5-14 6 14 5-14 4 7h5',
}

function duelist(mood: Mood) {
  const [skin, dark, hair, deep] = ['#e2a07a', '#7b452e', '#2f9e97', '#17605e']
  const [lx, ly] = mood.look
  return (
    <>
      <path d="M29 57q-15 1-14 13q2 10 13 12q7-4 7-12Z" fill={hair} {...edge(deep)} />
      <path d="M50 20c22 0 31 15 31 33c0 22-15 36-31 36S19 75 19 53c0-18 9-33 31-33Z" fill={skin} {...edge(dark)} />
      <path d="M29 71l7 5v9M71 71l-7 5v9" {...line(dark, 1.8)} />
      <path d="M20 42L9 24l17 9Z" fill="#eef1f6" {...edge('#5a6478')} />
      <circle className="csf-pulse" cx="10" cy="24" r="3.4" fill="#ff6b57" stroke="#8d2b20" strokeWidth="1.8" />
      <path
        d="M17 59c-5-34 12-46 34-46c23 0 37 14 32 48q-3 6-10 4q3-15-5-27q-18 12-38 5q-1 11-4 20q-6 2-9-4Z"
        fill={hair}
        {...edge(deep)}
      />
      <path d="M29 64l-12-1" {...line('#ff6b57', 3.4)} />
      <path d="M18 47q32 9 64 0l1 14q-33 9-66 0Z" fill="#f4b23f" {...edge('#8c5a10')} />
      <g transform={`translate(${lx * 1.2} ${ly * 0.7})`}>
        <path className="csf-look" d={WAVES[mood.eyes]} {...line('#fff6d8', 2.6)} />
      </g>
      <Mouth mood={mood} y={75} />
    </>
  )
}

function clockworkWitch(mood: Mood) {
  const [skin, dark, hair, deep] = ['#d9a184', '#805344', '#d9cdf2', '#786a96']
  return (
    <>
      <path d="M23 47q-8 23-2 40l14-3M77 47q8 23 2 40l-14-3" fill={hair} {...edge(deep)} />
      <path d="M50 32c18 0 27 9 27 25c0 19-13 31-27 31S23 76 23 57c0-16 9-25 27-25Z" fill={skin} {...edge(dark)} />
      <Eyes mood={mood} y={62} iris="#8d6be0" skin={skin} />
      <path d="M23 55V40h54v15q-10-1-14-9q-13 9-26 0q-4 8-14 9Z" fill={hair} {...edge(deep)} />
      <path d="M30 37Q36 8 61-4q-2 10 8 16q-8 1-6 6q6 9 8 19Z" fill="#45386e" {...edge('#241b42')} />
      <ellipse cx="50" cy="39" rx="44" ry="8" fill="#5a4a8c" stroke="#241b42" strokeWidth="2.4" />
      <circle cx="50" cy="27" r="9.5" fill="#fff7e3" stroke="#a8740f" strokeWidth="2.4" />
      <path d="M50 21v6l4 3" {...line(INK, 2.2)} />
      <Blush y={72} />
      <Mouth mood={mood} y={77} />
    </>
  )
}

function visorEyes(mood: Mood): string {
  if (mood.eyes === 'happy') return 'M31 53q6-8 12 0M57 53q6-8 12 0'
  if (mood.eyes === 'closed') return 'M31 51h11M58 51h11'
  if (mood.eyes === 'narrow') return 'M32 48l10 4M68 48l-10 4'
  if (mood.eyes === 'startled') return 'M37 44v13M63 44v13M31 50.500h12M57 50.500h12'
  return mood.mouth === 'smile' ? 'M33 46l9 5-9 5M67 46l-9 5 9 5' : 'M37 46v9M63 46v9'
}

function mechaPilot(mood: Mood) {
  const dark = '#2e3a45'
  const [lx, ly] = mood.look
  return (
    <>
      <path d="M50 18L62 2l2 20Z" fill="#f2c14e" {...edge('#8a6413')} />
      <path d="M50 15q32 0 34 33l-4 28-17 12H37L20 76l-4-28q2-33 34-33Z" fill="#6f8f7e" {...edge(dark)} />
      <path d="M50 15v18M20 74l14-6M80 74l-14-6" {...line(dark, 2.2)} />
      {both(<rect x="9" y="45" width="12" height="20" rx="4" fill="#e9774a" {...edge(dark, 2.6)} />)}
      <path d="M24 38q26-9 52 0l-3 24q-23 7-46 0Z" fill="#1d2a3c" {...edge(dark)} />
      <g transform={`translate(${lx} ${ly * 0.8})`}>
        <g className="csf-look">
          <path className="csf-blink" d={visorEyes(mood)} {...line('#6fe3ff', 3.4)} />
        </g>
      </g>
      <path d="M30 41l8-2" {...line('#fff', 2.4)} />
      <path d={mood.mouth === 'open' ? 'M39 71h22M39 77h22M43 83h14' : 'M39 73h22M42 80h16'} {...line(dark, 3)} />
    </>
  )
}

function foxAdmin(mood: Mood) {
  const [fur, white, dark] = ['#8fa3dc', '#f6f3ff', '#3b4a78']
  return (
    <>
      {both(
        <>
          <path d="M20 45L15 6l28 17Z" fill={fur} {...edge(dark)} />
          <path d="M23 30l-2-13 11 8Z" fill="#f7d6df" {...edge(dark, 1.6)} />
        </>,
      )}
      <path d="M50 21q24 0 34 25q-5 25-34 43q-29-18-34-43q10-25 34-25Z" fill={fur} {...edge(dark)} />
      <path d="M17 49q20-2 33 20q13-22 33-20q-7 23-33 40q-26-17-33-40Z" fill={white} {...edge(dark, 2)} />
      <Eyes mood={mood} y={50} gap={16} iris="#5b66c8" skin={fur} />
      <ellipse cx="50" cy="69" rx="4.5" ry="3.2" fill={INK} />
      <Mouth mood={mood} y={75} />
      <rect x="41" y="9" width="18" height="31" rx="1.5" fill="#fff3c9" {...edge('#a8740f', 2.2)} />
      <path d="M46 17l4 4-4 4M51 27h4" {...line('#c0392b', 2.6)} />
      <path d="M12 60h13M13 67l12-2M88 60H75M87 67l-12-2" {...line(dark, 1.8)} />
    </>
  )
}

function skeletonBard(mood: Mood) {
  const [bone, dark, glow] = ['#f3efe4', '#6d6a7c', '#7ce0d0']
  const [lx, ly] = mood.look
  const shut = mood.eyes === 'closed' ? 'M-5-1q5 6 10 0' : mood.eyes === 'happy' ? 'M-5 2q5-7 10 0' : null
  const loud = mood.mouth === 'open' || mood.mouth === 'wavy' || mood.mouth === 'snore'
  return (
    <>
      <path
        d="M50 21c22 0 32 13 32 29q0 13-9 19v10q0 9-9 9H36q-9 0-9-9V69q-9-6-9-19c0-16 10-29 32-29Z"
        fill={bone}
        {...edge(dark)}
      />
      {[36, 64].map((x) => (
        <g key={x} transform={`translate(${x} 54)`}>
          <ellipse rx="9" ry={mood.eyes === 'startled' ? 11 : 10} fill={INK} />
          {shut ? (
            <path d={shut} {...line(glow, 2.8)} />
          ) : (
            <g transform={`translate(${lx * 1.2} ${ly * 1.2})`}>
              <circle className="csf-look" r={mood.eyes === 'startled' ? 2.4 : 3.4} fill={glow} />
            </g>
          )}
          {mood.eyes === 'narrow' && <path d="M-10-12h20v9h-20Z" fill={bone} />}
        </g>
      ))}
      <path d="M50 63l-3 6h6Z" fill={INK} {...edge(INK, 1.6)} />
      {loud ? (
        <ellipse cx="50" cy="78" rx={mood.mouth === 'snore' ? 4 : 9} ry="4.5" fill={INK} />
      ) : (
        <path
          d={mood.mouth === 'smile' ? 'M35 74q15 7 30 0M42 73v8M50 74v9M58 73v8' : 'M35 76h30M42 72v9M50 72v9M58 72v9'}
          {...line(dark, 2.4)}
        />
      )}
      <path d="M15 36q4-24 36-25q29 0 33 21q-32-8-69 4Z" fill="#b13f4f" {...edge('#64202c')} />
      <path d="M70 22Q75 2 96-3q3 20-19 29Z" fill="#59c3b2" {...edge('#1f6d62')} />
      <path d="M74 22Q80 9 91 2" {...line('#1f6d62', 1.8)} />
    </>
  )
}

function hoarderDragon(mood: Mood) {
  const [red, dark] = ['#e6604f', '#8c2f27']
  return (
    <>
      {both(
        <>
          <path d="M30 28Q18 20 21 5q9 10 21 15Z" fill="#f7dfa5" {...edge('#927031')} />
          <path d="M21 48L5 38l3 13-7 6 20 7Z" fill="#f3a15f" {...edge(dark)} />
        </>,
      )}
      <path
        d="M50 17c20 0 31 13 31 31q0 8 1 16q-3 24-32 24T18 64q1-8 1-16c0-18 11-31 31-31Z"
        fill={red}
        {...edge(dark)}
      />
      <path d="M43 18l7-11 7 11Z" fill="#f3a15f" {...edge(dark)} />
      <Eyes mood={mood} y={48} gap={14} iris="#ffd257" skin={red} />
      <ellipse cx="50" cy="72" rx="23" ry="14" fill="#f9c58d" stroke={dark} strokeWidth="2.4" />
      <circle cx="43" cy="66" r="1.8" fill={dark} />
      <circle cx="57" cy="66" r="1.8" fill={dark} />
      <Mouth mood={mood} y={75} />
      <path d="M58 76l2 5 3-5Z" fill="#fff" {...edge(INK, 1.4)} />
      <circle cx="17" cy="82" r="10" fill="#ffd257" stroke="#a8740f" strokeWidth="2.4" />
      <path d="M14 78l-3 4 3 4M20 78l3 4-3 4" {...line('#a8740f', 2)} />
    </>
  )
}

export const ROSTER: readonly Character[] = [
  { id: 'ilmarie', name: 'Ilmarie Fenn', role: 'Elf spirit-broker', draw: spiritBroker },
  { id: 'marisol', name: 'Marisol Ebb', role: 'Tidal elf', draw: tidalElf },
  { id: 'vesna', name: 'Vesna Nine', role: 'Android duelist', draw: duelist },
  { id: 'cronica', name: 'Cronica', role: 'Clockwork witch', draw: clockworkWitch },
  { id: 'rook', name: 'Rook Halberd', role: 'Mecha pilot', draw: mechaPilot },
  { id: 'sudo', name: 'Kit Sudo', role: 'Fox sysadmin', draw: foxAdmin },
  { id: 'yorick', name: 'Null Yorick', role: 'Skeleton bard', draw: skeletonBard },
  { id: 'ember', name: 'Ember Cache', role: 'Hoarder dragon', draw: hoarderDragon },
]

export const characterOf = (id: string | undefined): Character | undefined => ROSTER.find((c) => c.id === id)
