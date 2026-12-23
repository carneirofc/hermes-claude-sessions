/**
 * The Markdown Claude writes most, drawn as React elements: headings, emphasis, code, lists, tables
 * and rules. Text only ever becomes text. There is no HTML, no image and no link to click, so
 * nothing in a transcript can make the pane load anything. What is not understood, or never
 * closed, stays exactly as it was written.
 */
import { createElement, Fragment, memo, type ReactNode } from 'react'

const MAX_DEPTH = 6

/** Nodes as children. A transcript entry never changes, so the position is a good key. */
const keyed = (nodes: ReactNode[]): ReactNode[] =>
  // biome-ignore lint/suspicious/noArrayIndexKey: see above
  nodes.map((node, i) => (typeof node === 'string' ? node : <Fragment key={i}>{node}</Fragment>))

// -- inside a line --------------------------------------------------------------

const PLAIN = /[^\\`*_![h]+/y
const URL_TEXT = /https?:\/\/[^\s<>*`|\])]+/y
const LINK = /\[((?:[^[\]\\\n]|\\.)+)\]\(([^()\s]*(?:\([^()\s]*\)[^()\s]*)*(?:[ \t]+"[^"\n]*")?)\)/y
const ESCAPED = /[*_`|[\]#]/
/** What an opening mark may not follow and a closing one may not precede: snake_case, 2*3*4, src/*.ts */
const STICKS = /[\p{L}\p{N}_/]/u

const matchAt = (pattern: RegExp, text: string, at: number): RegExpExecArray | null => {
  pattern.lastIndex = at
  return pattern.exec(text)
}

function runLength(text: string, at: number): number {
  let end = at + 1
  while (text[end] === text[at]) end++
  return end - at
}

/** Marks known to have no end in this text, so that looking again and again doesn't take forever. */
type Unclosed = Set<string>

/** Where the code that starts with `run` backticks ends, or -1. */
function codeEnd(text: string, from: number, run: number, unclosed: Unclosed): number {
  const mark = '`'.repeat(run)
  if (unclosed.has(mark)) return -1
  for (let at = text.indexOf('`', from); at >= 0; ) {
    const length = runLength(text, at)
    if (length === run) return at
    at = text.indexOf('`', at + length)
  }
  unclosed.add(mark)
  return -1
}

/** Where the closing mark for `mark` is, or -1. */
function markEnd(text: string, from: number, mark: string, unclosed: Unclosed): number {
  if (unclosed.has(mark)) return -1
  for (let at = from; at < text.length; ) {
    if (text[at] === '\\') at += 2
    else if (text[at] === '`') {
      const run = runLength(text, at)
      const end = codeEnd(text, at + run, run, unclosed)
      at = (end < 0 ? at : end) + run
    } else if (text[at] === mark[0]) {
      const run = runLength(text, at)
      const after = text[at + run]
      const fits = run === mark.length || (run === 3 && mark.length < 3)
      const ends = at > from && !/\s/.test(text[at - 1] as string)
      if (fits && ends && (mark === '**' || !after || !STICKS.test(after))) return at + run - mark.length
      at += run
    } else at++
  }
  unclosed.add(mark)
  return -1
}

function inline(text: string, depth = 0): ReactNode[] {
  if (depth > MAX_DEPTH) return [text]
  const out: ReactNode[] = []
  const unclosed: Unclosed = new Set()
  let plain = ''
  const add = (node?: ReactNode) => {
    if (plain) out.push(plain)
    plain = ''
    if (node) out.push(node)
  }
  for (let at = 0; at < text.length; ) {
    const char = text[at] as string
    const before = text[at - 1]
    let taken = matchAt(PLAIN, text, at)?.[0] ?? ''
    if (taken) plain += taken
    else if (char === '\\' && ESCAPED.test(text[at + 1] ?? '')) {
      taken = text.slice(at, at + 2)
      plain += taken[1]
    } else if (char === '`') {
      const run = runLength(text, at)
      const end = codeEnd(text, at + run, run, unclosed)
      taken = text.slice(at, (end < 0 ? at : end) + run)
      if (end < 0) plain += taken
      else {
        const code = text.slice(at + run, end)
        const padded = code.startsWith(' ') && code.endsWith(' ') && /[^ ]/.test(code)
        add(<code>{padded ? code.slice(1, -1) : code}</code>)
      }
    } else if (char === '*' || char === '_') {
      const run = runLength(text, at)
      const next = text[at + run]
      const opens = run <= 3 && next && !/\s/.test(next) && !(before && STICKS.test(before))
      const end = opens ? markEnd(text, at + run, char.repeat(run), unclosed) : -1
      const inside = text.slice(at + run, end)
      // __init__ is far more often a name than bold text.
      if (end < 0 || (char === '_' && run > 1 && /^\w+$/.test(inside))) {
        taken = text.slice(at, at + run)
        plain += taken
      } else {
        taken = text.slice(at, end + run)
        const children = keyed(inline(inside, depth + 1))
        if (run === 1) add(<em>{children}</em>)
        else if (run === 2) add(<strong>{children}</strong>)
        else
          add(
            <strong>
              <em>{children}</em>
            </strong>,
          )
      }
    } else if (char === '[' || (char === '!' && text[at + 1] === '[')) {
      const image = char === '!'
      const link = matchAt(LINK, text, image ? at + 1 : at)
      const [whole = '', label = '', url = ''] = link ?? []
      taken = (image ? '!' : '') + (whole || '[')
      if (image || !url) plain += taken
      else if (label === url) plain += url
      else {
        for (const node of inline(label, depth + 1)) add(node)
        plain = ` (${url})`
      }
    } else {
      taken = (!before || !/\w/.test(before) ? matchAt(URL_TEXT, text, at)?.[0] : '') || char
      plain += taken
    }
    at += taken.length
  }
  add()
  return out
}

// -- lines ------------------------------------------------------------------------

// These run on every line, also on one of 200,000 characters. So no two neighbours in a pattern may match
// the same text: trying every way to split it between them would freeze the pane.
const FENCE = /^\s*(`{3,}|~{3,})(.*)$/
const HEADING = /^ {0,3}(#{1,6})[ \t]+(\S.*)$/
const RULE = /^ {0,3}-{3,}\s*$/
const ITEM = /^(\s*)([-*+]|\d{1,9}[.)])([ \t]+)(\S.*)$/

/** The mark and language of a line that opens a code block. */
function fenceOf(line: string): { mark: string; language: string } | null {
  const [, mark, language = ''] = FENCE.exec(line) ?? []
  return mark && !language.includes('`') ? { mark, language: language.trim() } : null
}

const isBlank = (line: string | undefined): boolean => !line?.trim()
const columns = (space: string): number => space.replaceAll('\t', '    ').length
const indentOf = (line: string): number => columns(/^\s*/.exec(line)?.[0] ?? '')

/** Take up to `count` columns of indentation off. */
function dedent(line: string, count: number): string {
  let at = 0
  for (let left = count; left > 0 && /[ \t]/.test(line[at] ?? ''); at++) left -= line[at] === '\t' ? 4 : 1
  return line.slice(at)
}

interface Item {
  indent: number
  /** Null for a bullet. */
  number: number | null
  /** The column its text starts in. */
  column: number
  text: string
}

function itemOf(line: string | undefined): Item | null {
  const found = ITEM.exec(line ?? '')
  if (!found) return null
  const [, space = '', marker = '', gap = '', text = ''] = found
  const indent = columns(space)
  return {
    indent,
    number: /\d/.test(marker) ? Number.parseInt(marker, 10) : null,
    column: indent + marker.length + (gap.length > 4 ? 1 : columns(gap)),
    text,
  }
}

/** The cells of a table row. A pipe in code or after a backslash is part of its cell. */
function cellsOf(line: string): string[] {
  const row = line.trim()
  const cells = ['']
  const unclosed: Unclosed = new Set()
  for (let at = row.startsWith('|') ? 1 : 0; at < row.length; ) {
    let taken = row[at] as string
    if (taken === '\\' && row[at + 1] === '|') taken = '\\|'
    else if (taken === '`') {
      const run = runLength(row, at)
      const end = codeEnd(row, at + run, run, unclosed)
      taken = row.slice(at, (end < 0 ? at : end) + run)
    }
    if (taken === '|') cells.push('')
    else cells[cells.length - 1] += taken.replaceAll('\\|', '|')
    at += taken.length
  }
  if (cells.length > 1 && row.endsWith('|') && !cells.at(-1)) cells.pop()
  return cells.map((cell) => cell.trim())
}

function isTable(lines: string[], at: number): boolean {
  const [head = '', rule = ''] = [lines[at], lines[at + 1]]
  if (!head.includes('|') || !/^[\s|:-]+$/.test(rule) || !rule.includes('|') || !rule.includes('-')) return false
  const marks = cellsOf(rule)
  return marks.every((mark) => /^:?-+:?$/.test(mark)) && marks.length === cellsOf(head).length
}

/** Whether a line ends the paragraph before it. */
function interrupts(lines: string[], at: number): boolean {
  const line = lines[at] as string
  const item = itemOf(line)
  // "It was in\n2019. After that" is not a list.
  if (item) return item.number === null || item.number === 1
  return fenceOf(line) !== null || HEADING.test(line) || RULE.test(line) || isTable(lines, at)
}

/** Short rows stay short: filled up to the widest one, a small text could ask for millions of cells. */
function Table({ rows }: { rows: string[][] }) {
  const [head, ...body] = rows.map((row) => row.map((cell) => inline(cell)))
  const cells = (row: ReactNode[][], Cell: 'th' | 'td') =>
    keyed(row.map((cell) => createElement(Cell, null, keyed(cell))))
  return (
    <div className="cs-table">
      <table>
        <thead>
          <tr>{cells(head ?? [], 'th')}</tr>
        </thead>
        <tbody>{keyed(body.map((row) => createElement('tr', null, cells(row, 'td'))))}</tbody>
      </table>
    </div>
  )
}

/** One list from `at` on: its element, and the line after it. */
function list(lines: string[], at: number, first: Item, depth: number): { node: ReactNode; next: number } {
  const items: ReactNode[] = []
  let next = at
  for (let item: Item | null = first; item; ) {
    const body = [item.text]
    next++
    while (next < lines.length) {
      let filled = next
      while (filled < lines.length && isBlank(lines[filled])) filled++
      const line = lines[filled]
      if (line === undefined) break
      const inside = indentOf(line) >= item.indent + 2
      // An unindented line right below still belongs to the text, unless it starts something.
      if (!inside && (filled > next || interrupts(lines, filled) || itemOf(line))) break
      while (next < filled) body.push(lines[next++] as string)
      body.push(dedent(line, item.column))
      next++
    }
    const content = keyed(blocks(body, depth + 1, true))
    items.push(item.number === null ? <li>{content}</li> : <li value={item.number}>{content}</li>)

    let filled = next
    while (filled < lines.length && isBlank(lines[filled])) filled++
    const following = itemOf(lines[filled])
    const sameList =
      following &&
      (following.number === null) === (first.number === null) &&
      Math.abs(following.indent - first.indent) <= 1
    item = sameList ? following : null
    if (sameList) next = filled
  }
  const children = keyed(items)
  return { node: first.number === null ? <ul>{children}</ul> : <ol>{children}</ol>, next }
}

/** `tight`: the first paragraph is the text of a list item, so it needs no element of its own. */
function blocks(lines: string[], depth = 0, tight = false): ReactNode[] {
  let out: ReactNode[] = []
  if (depth > MAX_DEPTH) {
    out.push(<p>{lines.join('\n')}</p>)
    return out
  }
  for (let at = 0; at < lines.length; ) {
    const line = lines[at] as string
    if (isBlank(line)) {
      at++
      continue
    }
    const fence = fenceOf(line)
    if (fence) {
      const { mark, language } = fence
      const closing = new RegExp(`^\\s*\\${mark[0]}{${mark.length},}\\s*$`)
      let end = at + 1
      while (end < lines.length && !closing.test(lines[end] as string)) end++
      if (end === lines.length) {
        // Cut off or never closed: show the rest as it is, rather than read code as Markdown.
        out.push(<p>{lines.slice(at).join('\n')}</p>)
        break
      }
      const indent = indentOf(line)
      const code = lines.slice(at + 1, end).map((l) => dedent(l, indent))
      out.push(
        <pre data-language={language || undefined}>
          <code>{code.join('\n')}</code>
        </pre>,
      )
      at = end + 1
      continue
    }
    const heading = HEADING.exec(line)
    if (heading) {
      const Tag = heading[1] && heading[1].length < 3 ? 'h3' : 'h4'
      out.push(<Tag>{keyed(inline(heading[2] ?? ''))}</Tag>)
      at++
      continue
    }
    if (RULE.test(line)) {
      out.push(<hr />)
      at++
      continue
    }
    if (isTable(lines, at)) {
      const rows = [cellsOf(line)]
      for (at += 2; at < lines.length && lines[at]?.includes('|'); at++) rows.push(cellsOf(lines[at] as string))
      out.push(<Table rows={rows} />)
      continue
    }
    const item = itemOf(line)
    if (item) {
      const { node, next } = list(lines, at, item, depth)
      out.push(node)
      at = next
      continue
    }
    const start = at++
    while (at < lines.length && !isBlank(lines[at]) && !interrupts(lines, at)) at++
    const text = inline(lines.slice(start, at).join('\n'))
    if (tight && !out.length) out = text
    else out.push(<p>{keyed(text)}</p>)
  }
  return out
}

export const Markdown = memo(function Markdown({ text, className = '' }: { text: string; className?: string }) {
  return <div className={`cs-md ${className}`}>{keyed(blocks(text.split(/\r?\n/)))}</div>
})
