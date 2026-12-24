/** Pieces the hand-drawn characters share. */
import type { ReactNode } from 'react'
import { line, type Mood } from './mood.ts'

export const INK = '#26222e'

export const edge = (stroke: string, strokeWidth = 2.8) =>
  ({ stroke, strokeWidth, strokeLinecap: 'round', strokeLinejoin: 'round' }) as const

export const both = (draw: ReactNode) => (
  <>
    {draw}
    <g transform="matrix(-1 0 0 1 100 0)">{draw}</g>
  </>
)

/** Two glossy eyes. `skin` is the colour of the lids. */
export function Eyes(props: { mood: Mood; y: number; gap?: number; iris: string; skin: string; size?: number }) {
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

export function Mouth({ mood, y, color = INK }: { mood: Mood; y: number; color?: string }) {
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
