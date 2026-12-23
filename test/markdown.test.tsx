import assert from 'node:assert/strict'
import { test } from 'node:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { Markdown } from '../src/ui/markdown.tsx'

const html = (text: string) => renderToStaticMarkup(<Markdown text={text} />).replace(/ class="[^"]*"/g, '')
const inner = (text: string) => html(text).replace(/^<div>(.*)<\/div>$/s, '$1')
/** What is left to read, with entities undone. */
const plain = (text: string) => {
  const box = document.createElement('div')
  box.innerHTML = html(text)
  return box.textContent ?? ''
}

test('inline marks', () => {
  assert.equal(inner('a **b** *c* _d_ `e`'), '<p>a <strong>b</strong> <em>c</em> <em>d</em> <code>e</code></p>')
  assert.equal(inner('**a *b* `c`**'), '<p><strong>a <em>b</em> <code>c</code></strong></p>')
  assert.equal(inner('***both***'), '<p><strong><em>both</em></strong></p>')
  assert.equal(inner('*a **b***'), '<p><em>a <strong>b</strong></em></p>')
  assert.equal(inner('**Note**s'), '<p><strong>Note</strong>s</p>')
  assert.equal(inner('``a `b` c`` and `**x**`'), '<p><code>a `b` c</code> and <code>**x**</code></p>')
  assert.equal(inner('\\*not\\* it'), '<p>*not* it</p>')
})

test('headings, paragraphs and rules', () => {
  assert.equal(inner('# One\n## Two\ntext\nmore\n\nlast'), '<h3>One</h3><h3>Two</h3><p>text\nmore</p><p>last</p>')
  assert.equal(inner('### **Three**'), '<h4><strong>Three</strong></h4>')
  assert.equal(inner('above\n\n---\n\nbelow'), '<p>above</p><hr/><p>below</p>')
})

test('lists, nested, numbered and with code in them', () => {
  assert.equal(inner('- a\n- b\n  - c\n- d'), '<ul><li>a</li><li>b<ul><li>c</li></ul></li><li>d</li></ul>')
  assert.equal(inner('3. a\n4. b'), '<ol><li value="3">a</li><li value="4">b</li></ol>')
  assert.equal(inner('1. a\n\n2. b'), '<ol><li value="1">a</li><li value="2">b</li></ol>')
  assert.equal(inner('intro:\n- a\n  goes on\n\nafter'), '<p>intro:</p><ul><li>a\ngoes on</li></ul><p>after</p>')
  assert.equal(
    inner('1. run\n   ```sh\n   ls\n   ```'),
    '<ol><li value="1">run<pre data-language="sh"><code>ls</code></pre></li></ol>',
  )
  assert.equal(inner('- [x] done'), '<ul><li>[x] done</li></ul>')
})

test('fenced code keeps every character', () => {
  assert.equal(
    inner('```ts\nif (a) {\n  **b**\n\n}\n```'),
    '<pre data-language="ts"><code>if (a) {\n  **b**\n\n}</code></pre>',
  )
  assert.equal(inner('~~~\n```\n~~~'), '<pre><code>```</code></pre>')
})

test('tables', () => {
  const table = '| a | b |\n|---|:-:|\n| `x|y` | **2** |\n| 3 \\| 4 | |'
  assert.equal(
    inner(table),
    '<div><table><thead><tr><th>a</th><th>b</th></tr></thead><tbody>' +
      '<tr><td><code>x|y</code></td><td><strong>2</strong></td></tr><tr><td>3 | 4</td><td></td></tr></tbody></table></div>',
  )
  assert.match(plain('| a | b |\n|---|---|\n| 1 | 2 | 3 |'), /3/, 'a cell too many is not dropped')
})

test('links are text, images stay as they were written', () => {
  assert.equal(
    inner('see [the *docs*](https://example.test/a_b_c)'),
    '<p>see the <em>docs</em> (https://example.test/a_b_c)</p>',
  )
  assert.equal(inner('[https://example.test](https://example.test)'), '<p>https://example.test</p>')
  assert.equal(inner('![cat](https://example.test/cat.png)'), '<p>![cat](https://example.test/cat.png)</p>')
  assert.equal(inner('[a](javascript:alert(1))'), '<p>a (javascript:alert(1))</p>')
  assert.equal(inner('https://example.test/_a_/b_c_'), '<p>https://example.test/_a_/b_c_</p>')
})

test('nothing becomes HTML, a link or an image', () => {
  const evil = '<img src=x onerror=alert(1)> <a href="x">y</a> ![a](http://x/y.png) [b](http://x) <http://x>'
  for (const text of [evil, `- ${evil}`, `# ${evil}`, `|a|b|\n|-|-|\n|${evil}|c|`, `\`\`\`\n${evil}\n\`\`\``])
    assert.doesNotMatch(html(text), /<(img|a|script|iframe)\b/)
})

test('odd or unclosed marks stay exactly as written', () => {
  const odd = [
    '**open',
    'a ** b ** c',
    '*open and _open',
    '`open',
    '``a`',
    '2 * 3 * 4 and 2*3*4 and 2**3**4',
    'src/*.ts and test/*.ts',
    '*.ts, *.js',
    'snake_case_name and __init__ and __init__.py',
    '[a](b',
    '[a] (b)',
    '#hashtag',
    '####### seven',
    '-no list',
    '1.5 metres',
    '```\nnever closed',
    'a | b',
    '| a | b |\n| 1 | 2 |',
    '| a | b |\n|---|\n| 1 | 2 |',
    '****',
    '**',
    '> quoted',
    '~~struck~~',
    'C:\\work\\new',
  ]
  for (const text of odd) assert.equal(plain(text), text)
})

test('no word is ever lost', () => {
  const pieces = [
    '**',
    '*',
    '_',
    '`',
    '```',
    '\n',
    '\n\n',
    '- ',
    '1. ',
    '# ',
    '|',
    '|-|-|\n',
    '[',
    '](',
    ')',
    '\\',
    '  ',
    '    ',
  ]
  let seed = 7
  const next = (n: number) => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31
    return seed % n
  }
  for (let round = 0; round < 4000; round++) {
    let text = ''
    const words: string[] = []
    for (let i = 0; i < 14; i++) {
      if (next(2)) text += pieces[next(pieces.length)]
      else {
        words.push(`w${i}x`)
        text += `w${i}x`
      }
    }
    // Not only the text: the language of a code block is shown by the stylesheet.
    const shown = html(text)
    for (const word of words)
      assert.ok(shown.includes(word), `${word} of ${JSON.stringify(text)} in ${JSON.stringify(shown)}`)
  }
})

/** Processor time of the fastest of three runs, so that a busy machine does not fail the test. */
function cost(work: () => unknown): number {
  const runs = [1, 2, 3].map(() => {
    const start = process.cpuUsage()
    work()
    return process.cpuUsage(start).user / 1000
  })
  return Math.min(...runs)
}

test('hostile input does not take long', () => {
  const start = process.cpuUsage()
  for (const piece of [
    '*a ',
    '**a ',
    '`a ``b ',
    '[a](',
    '- a\n  ',
    '_a *b **c ',
    '|',
    '> - 1. ',
    '***',
    '[[',
    '\\*',
    '```\n```\n',
    '|a|b|\n|-|-|\n',
    'a\n\n',
    '  - x\n    ',
  ])
    html(piece.repeat(Math.floor(60_000 / piece.length)))
  html(Array.from({ length: 300 }, (_, i) => `${' '.repeat(i * 2)}- x`).join('\n'))
  const ms = Math.round(process.cpuUsage(start).user / 1000)
  assert.ok(ms < 6000, `${ms} ms`)
})

test('no text takes long to draw, or draws far more than it says', () => {
  const size = 40_000
  const fill = (text: string, length = size) => text.repeat(length / text.length)
  const hostile = {
    'table rule': `a|b\n${fill('-')}x`,
    'fence and spaces': `\`\`\`${fill(' ')}\``,
    'tilde fence': `${fill('~')}\``,
    'padded code': `\` ${fill('a')}\``,
    'wide and long table': `${fill('a|', size / 4)}\n${fill('-|', size / 4)}\n${fill('|\n', size / 2)}`,
  }
  // More nodes in one place than a function takes arguments.
  assert.ok(html(`[${fill('`a`b', 200_000)}](x)`))
  for (const [name, text] of Object.entries(hostile)) {
    const drawn = html(text).length
    const ms = Math.round(cost(() => html(text)))
    assert.ok(ms < 700, `${name} takes ${ms} ms`)
    assert.ok(drawn < size * 20, `${name} grows to ${drawn}`)
  }
})
