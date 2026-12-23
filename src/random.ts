/** Small deterministic random numbers, so a session ID always gives the same character. */

export function hash(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  h = Math.imul(h ^ (h >>> 16), 2246822507)
  h = Math.imul(h ^ (h >>> 13), 3266489909)
  return (h ^ (h >>> 16)) >>> 0
}

/** One value in [0, 1) per named trait: adding a trait later leaves the others alone. */
export const roll = (seed: string, trait: string): number => hash(`${trait}:${seed}`) / 2 ** 32

export function pick<T>(seed: string, trait: string, from: readonly T[]): T {
  return from[Math.floor(roll(seed, trait) * from.length)] as T
}
