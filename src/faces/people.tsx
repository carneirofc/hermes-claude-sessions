/** Roster characters with human faces: smaller eyes, real noses, and brows that carry the mood. */
import type { ReactNode } from 'react'
import { line, type Mood } from './mood.ts'
import { both, edge, INK, Mouth } from './parts.tsx'

const GOLD = '#f2c14e'
const BRASS = '#8a6413'

/** One eye. `side` is -1 on the left and 1 on the right. */
function Eye(props: { mood: Mood; side: -1 | 1; y: number; iris: string; lashes?: boolean }) {
  const { mood, side, y, iris, lashes } = props
  const [lx, ly] = mood.look
  const ry = mood.eyes === 'startled' ? 6 : mood.eyes === 'narrow' ? 2.7 : 4.1
  const shape = () => {
    if (mood.eyes === 'closed') return <path d="M-6 0q6 4.500 12 0" {...line(INK, 3)} />
    if (mood.eyes === 'happy') return <path d="M-6 2q6-7 12 0" {...line(INK, 3)} />
    return (
      <g className="csf-blink">
        <ellipse rx="6.2" ry={ry} fill="#fff" stroke={INK} strokeWidth="1.4" />
        <g transform={`translate(${lx * -side * 0.7} ${ly * 0.4})`}>
          <g className="csf-look">
            <circle r={Math.min(3.5, ry)} fill={iris} />
            <circle r="1.7" fill={INK} />
            <circle cx="-1.2" cy="-1.3" r="0.9" fill="#fff" />
          </g>
        </g>
        <path
          d={lashes ? `M-11-3L-7.5-0.500Q-1 ${-ry * 2} 7.500 0.500` : `M-7 ${-ry - 0.3}L7 ${1.5 - ry}`}
          {...line(INK, 2.8)}
        />
      </g>
    )
  }
  return <g transform={`translate(${50 + side * 13} ${y}) scale(${-side} 1)`}>{shape()}</g>
}

function Brows(props: { mood: Mood; y: number; color: string; width: number; stern?: number }) {
  const { mood, y, color, width, stern = 0 } = props
  const [lift, tilt] = mood.brow
  return both(
    <path
      d="M-7 1q7-4 14 0"
      transform={`translate(37 ${y - lift * 0.8}) rotate(${tilt + stern})`}
      {...line(color, width)}
    />,
  )
}

const MAN = { skin: '#f8d9c4', dark: '#9c5b45', hair: '#e8742c', deep: '#8c3610', beard: '#2b2735', rim: '#6b6385' }

function ManHead() {
  return (
    <path
      d="M50 19c20 0 29 10 29 26v16q0 10-9 17l-9 7H39l-9-7q-9-7-9-17V45c0-16 9-26 29-26Z"
      fill={MAN.skin}
      {...edge(MAN.dark)}
    />
  )
}

function Beard({ d, mood }: { d: string; mood: Mood }) {
  return (
    <>
      <path d={d} fill={MAN.beard} {...edge(MAN.rim, 2.4)} />
      <Mouth mood={mood} y={70} color="#c99a84" />
      <path
        d="M50 60q-6-4-12 0q-6 5-12 2q4 7 12 6q8-1 12-5q4 4 12 5q8 1 12-6q-6 3-12-2q-6-4-12 0Z"
        fill={MAN.beard}
        {...edge(MAN.rim, 1.8)}
      />
      <path d="M48 46l-4 10q6 5 12 0" {...line(MAN.dark, 2.6)} />
    </>
  )
}

export function greyhat(mood: Mood): ReactNode {
  const navy = '#262b52'
  return (
    <>
      <path
        d="M50 15C22 15 14 34 15 56q0 20-7 36h84q-7-16-7-36C86 34 78 15 50 15Z"
        fill={MAN.hair}
        {...edge(MAN.deep)}
      />
      <path d="M17 64q0 13-3 22M83 64q0 13 3 22" {...line(MAN.deep, 2)} />
      <ManHead />
      <Beard mood={mood} d="M22 47q2 12 10 12q8-5 18-5t18 5q8 0 10-12q5 20-7 33L50 100L29 80Q17 67 22 47Z" />
      <Eye mood={mood} side={-1} y={52} iris="#4fa3d8" />
      <Eye mood={mood} side={1} y={52} iris="#4fa3d8" />
      <path d="M20 48V36h60v12q-7-1-9-8H29q-2 7-9 8Z" fill={MAN.hair} {...edge(MAN.deep)} />
      <Brows mood={mood} y={45} color={MAN.deep} width={4} />
      <path d="M27 32Q32 8 60-6q12 1 16 14q-8-5-13-1q8 11 11 25Z" fill="#4457a6" {...edge(navy)} />
      <ellipse cx="50" cy="33" rx="46" ry="7.5" fill="#5a70c8" stroke={navy} strokeWidth="2.8" />
      <path d="M41 13l6 5-6 5M50 24h8" {...line('#ffd257', 3.2)} />
      <path
        d="M75 2l1.500 4 4 1.500-4 1.500-1.500 4-1.500-4-4-1.500 4-1.500Z"
        fill="#ffd257"
        {...edge('#a8740f', 1.2)}
      />
    </>
  )
}

export function mergeblade(mood: Mood): ReactNode {
  const steel = '#2b303d'
  return (
    <>
      <path d="M74-6h16l3 6v78H71V0Z" fill="#6d7486" {...edge(steel)} />
      <path d="M82-2v70" {...line('#a8b0c2', 3)} />
      <rect x="65" y="72" width="34" height="7" rx="3" fill="#4a3a34" {...edge(steel)} />
      <path
        d="M50 12L34 9l1 7-17 1 4 9L5 33l10 7L-1 52l14 5L0 73l15 1-6 17h82l-6-17 15-1-13-16 14-5-16-12 10-7-17-7 4-9-17-1 1-7Z"
        fill={MAN.hair}
        {...edge(MAN.deep)}
      />
      <ManHead />
      <path
        d="M20 49Q16 12 52 13q30 2 28 36L69 30l-3 10L55 26 44 39l-3-10-11 12Z"
        fill={MAN.hair}
        {...edge(MAN.deep)}
      />
      <path d="M41 28l3 11 5-7-3-8Z" fill="#f6f3ff" {...edge('#7f879c', 1.8)} />
      <Beard mood={mood} d="M22 47q2 13 10 13q8-6 18-6t18 6q8 0 10-13q4 20-7 30q-9 8-21 8t-21-8Q18 67 22 47Z" />
      <Eye mood={mood} side={-1} y={51} iris="#6f7f94" />
      {/* The other eye was lost to a merge. */}
      <path d="M57 51q6 2 12-2" {...line(INK, 3)} />
      <path d="M66 39l-6 21" {...line('#b5483c', 2.6)} />
      <Brows mood={mood} y={43} color={MAN.deep} width={4.4} stern={8} />
      <path d="M6 98q4-18 24-17l20 7 20-7q20-1 24 17Z" fill="#33303f" {...edge(MAN.rim)} />
    </>
  )
}

const WOMAN = { skin: '#f9dccb', dark: '#a5604e', shade: '#eebfa9' }

interface Style {
  hair: string
  deep: string
  shine: string
  iris: string
  lip: string
}

/** Head, neck and shoulders, with the outfit between the body and the head. */
function Woman(props: { mood: Mood; style: Style; ears: ReactNode; outfit: ReactNode; over?: ReactNode }) {
  const { mood, style, ears, outfit, over } = props
  const head = 'translate(11 0) scale(.78)'
  return (
    <>
      <path
        d="M50 6C20 6 10 28 13 52q1 17-5 29q16 8 28 0h28q12 8 28 0q-6-12-5-29C90 28 80 6 50 6Z"
        transform={head}
        fill={style.hair}
        {...edge(style.deep)}
      />
      <path
        d="M41.500 54C42.500 64 42 69 37 72.500C30 77 21 78 14 82Q5 88 4 113H96Q95 88 86 82C79 78 70 77 63 72.500C58 69 57.500 64 58.500 54Z"
        fill={WOMAN.skin}
        {...edge(WOMAN.dark, 2)}
      />
      <path d="M43 60H57Q56.800 64 57 66.500Q50 71.500 43 66.500Q43.200 64 43 60Z" fill={WOMAN.shade} />
      {outfit}
      <g transform={head}>
        <path
          d="M50 17C69 17 77 30 76 48c0 13-5 22-13 28q-5 4-9 6-4 2-8 0-4-2-9-6c-8-6-13-15-13-28C23 30 31 17 50 17Z"
          fill={WOMAN.skin}
          {...edge(WOMAN.dark, 2.2)}
        />
        <Eye mood={mood} side={-1} y={51} iris={style.iris} lashes />
        <Eye mood={mood} side={1} y={51} iris={style.iris} lashes />
        <path d="M48.500 62q1.800 1.500 3.600 0" {...line(WOMAN.dark, 1.6)} />
        <Mouth mood={mood} y={71} color={style.lip} />
        {both(ears)}
        <path
          d="M63 14C58 30 40 39 23 43q-3 17 0 33q-9 7-17 3C10 66 8 60 9 48C10 20 26 4 52 4c27 0 40 18 39 46q0 16 4 29q-9 4-18-3q3-16 0-32C72 36 65 27 63 14Z"
          fill={style.hair}
          {...edge(style.deep)}
        />
        <path d="M27 27Q36 14 50 11M82 32q3 8 3 18M16 50q0 12-2 20" {...line(style.shine, 2.8)} />
        <path d="M57 20Q46 32 28 37M69 18q8 9 11 21" {...line(style.deep, 1.6)} />
        <Brows mood={mood} y={40} color={style.deep} width={2.6} />
        {over}
      </g>
    </>
  )
}

/** Fits a figure with shoulders into the icon and cuts it off at the lower edge. */
function Bust({ children }: { children: ReactNode }) {
  return (
    // biome-ignore lint/a11y/noSvgWithoutTitle: the face around it carries the label
    <svg x="-10" y="-20" width="120" height="118" viewBox="-10 -20 120 118" overflow="hidden">
      <g transform="translate(4 4.800) scale(.92)">{children}</g>
    </svg>
  )
}

/** Her glasses catch the light, and hide her eyes, whenever she narrows them. */
function Glasses({ glare }: { glare: boolean }) {
  return (
    <>
      {[26, 54].map((x) => (
        <g key={x}>
          <rect
            x={x}
            y="44"
            width="20"
            height="15"
            rx="4.5"
            fill={glare ? '#dff1ff' : '#fff'}
            fillOpacity={glare ? 1 : 0.16}
            stroke="#66708f"
            strokeWidth="1.8"
          />
          {glare && <path d={`M${x + 5} 55l6-8M${x + 11} 55l4-6`} {...line('#fff', 2.4)} />}
        </g>
      ))}
      <path d="M46 48q4-3 8 0" {...line('#66708f', 1.8)} />
    </>
  )
}

export function commander(mood: Mood): ReactNode {
  const [coat, seam] = ['#1d1b28', '#77718f']
  return (
    <Bust>
      <Woman
        mood={mood}
        style={{ hair: '#f3d98f', deep: '#96702a', shine: '#fff3c8', iris: '#8d5be8', lip: '#b84672' }}
        ears={
          <path d="M15 45C7 43-2 37-9 26C-9 40-3 52 6 58Q11 61 15 60Z" fill={WOMAN.skin} {...edge(WOMAN.dark, 2)} />
        }
        outfit={
          <>
            <path d="M28 77q-16 4-22 12l-3 24h94l-3-24q-6-8-22-12L50 95Z" fill={coat} {...edge(seam, 2.4)} />
            <path d="M36 74L30 82 50 98 70 82 64 74 50 88Z" fill="#8c2338" {...edge('#4c0f1d', 2)} />
            {both(<path d="M5 88q10-8 20-6l-2 7q-9-1-16 5Z" fill={GOLD} {...edge(BRASS, 1.8)} />)}
          </>
        }
        over={
          <>
            {both(<path d="M33 14Q13 5 23-14Q23-2 41 8Z" fill="#2a2438" {...edge('#7d7299', 2)} />)}
            <Glasses glare={mood.eyes === 'narrow'} />
          </>
        }
      />
      {both(
        <>
          <path d="M4 113L34 86q6-5 12 0l4 5v12L26 113Z" fill={coat} {...edge(seam, 2.4)} />
          <path d="M30 88q0-9 9-10l8 2v20l-9 4q-8-5-8-16Z" fill="#f5f4fa" {...edge(seam, 2.2)} />
        </>,
      )}
      {[0, 1, 2, 3, 4].map((n) => (
        <rect
          key={n}
          x={n % 2 ? 39 : 43}
          y={77 + n * 4.6}
          width="18"
          height="5.6"
          rx="2.8"
          fill="#fff"
          stroke={seam}
          strokeWidth="1.6"
        />
      ))}
    </Bust>
  )
}

export function hollowPointer(mood: Mood): ReactNode {
  const steel = '#515b72'
  return (
    <Bust>
      <path d="M88-10l7 8v82H81V-2Z" fill="#8ff0ff" {...edge('#1f7f95', 2.2)} />
      <path d="M88 0v76" {...line('#fff', 2.6)} />
      <Woman
        mood={mood}
        style={{ hair: '#ee7a2e', deep: '#8f3a10', shine: '#ffb870', iris: '#3fc46b', lip: '#b8443f' }}
        ears={
          <>
            <path
              d="M15 43C4 38-10 25-19 5C-20 25-11 46 4 56Q11 60 15 58Z"
              fill={WOMAN.skin}
              {...edge(WOMAN.dark, 2)}
            />
            <path d="M13 48C3 43-8 32-15 19C-13 34-4 47 13 54Z" fill={WOMAN.shade} />
            <circle cx="1" cy="55.500" r="2.7" {...line(GOLD, 1.7)} />
          </>
        }
        outfit={
          <>
            <path d="M30 76L22 113H78L70 76Q62 84 50 84T30 76Z" fill="#b9c2d3" {...edge(steel, 2.4)} />
            <path d="M50 84v29M34 96q16 8 32 0" {...line(steel, 2)} />
            {both(
              <>
                <path d="M2 104Q-4 78 20 75q14 0 14 12Q18 88 14 106Z" fill="#a82a34" {...edge(GOLD, 3)} />
                <path d="M7 92q8-9 20-9" {...line('#e7707a', 2.4)} />
              </>,
            )}
            <path d="M50 88l5 6-5 8-5-8Z" fill="#8ff0ff" {...edge(BRASS, 1.8)} />
          </>
        }
      />
    </Bust>
  )
}
