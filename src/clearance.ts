/**
 * Keeping clear of the window buttons. On Linux and Windows the desktop draws minimise, maximise
 * and close itself, above everything, in the corner of the window. A pane docked there has to
 * leave that corner empty, or a click on one of its own buttons closes the app.
 */

type Rect = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>

/** `right` and `height`: the size of the corner. `below`: no room beside it, so start under it. */
export type Clearance = { right: number; height: number } | { below: number }

const GAP = 4
/** The pane's own space above its first row of buttons. Reaching into that touches nothing. */
const TOP_PADDING = 6
/** What the first row needs for its buttons and a few letters. */
const ROW_WIDTH = 140

/** The room to keep, in screen pixels, or null when the pane and the buttons don't overlap. */
export function clearance(pane: Rect, controls: Rect | null): Clearance | null {
  if (!controls || controls.right <= controls.left || controls.bottom <= controls.top) return null
  const beside = pane.right <= controls.left || pane.left >= controls.right
  const apart = pane.top + TOP_PADDING >= controls.bottom || pane.bottom <= controls.top
  if (beside || apart || pane.right <= pane.left) return null
  const right = pane.right - controls.left + GAP
  const height = controls.bottom - pane.top
  return pane.right - pane.left - right < ROW_WIDTH ? { below: height } : { right, height }
}
