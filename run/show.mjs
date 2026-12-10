import assert from 'node:assert/strict'
import {micromark, parse, preprocess, postprocess} from 'micromark'
import {stream} from 'micromark/stream'

function types(md) {
  const ev = postprocess(
    parse()
      .document()
      .write(preprocess()(md, undefined, true))
  )
  return ev.filter((e) => e[0] === 'enter').map((e) => e[1].type)
}

function feed(chunks) {
  return new Promise((resolve, reject) => {
    const s = stream()
    let out = ''
    s.on('data', (c) => {
      out += c
    })
    s.on('end', () => resolve(out))
    s.on('error', reject)
    for (const c of chunks) s.write(c)
    s.end()
  })
}

// The three scenarios from the task, with the exact cut points called out.
const cases = [
  {
    name: 'num',
    md: 'a &#65; b\n',
    expected: '<p>a &amp;#65; b</p>\n',
    cut: ['a &#', '65; b\n'], // split between `#` and `6`
    records: ['characterReference', 'characterReferenceMarkerNumeric']
  },
  {
    name: 'amp',
    md: 'a &amp; b\n',
    expected: '<p>a &amp; b</p>\n',
    cut: ['a &am', 'p; b\n'], // split between `m` and `p`
    records: ['characterReference']
  },
  {
    name: 'link',
    md: '[a][id]\n\n[id]: /x\n',
    expected: '<p><a href="/x">a</a></p>\n',
    cut: ['[a][id]\n\n[id]: /', 'x\n'], // split between `/` and `x`
    records: ['reference', 'definition', 'definitionDestinationString']
  }
]

let failures = 0
for (const c of cases) {
  const whole = micromark(c.md)
  const byCodePoint = await feed(Array.from(c.md))
  const byCut = await feed(c.cut)
  const allTypes = types(c.md)

  const check = (label, actual) => {
    try {
      assert.equal(actual, c.expected)
      console.log(`  ok   ${c.name}/${label}`)
    } catch (err) {
      failures++
      console.log(`  FAIL ${c.name}/${label}: ${err.message.split('\n')[0]}`)
    }
  }

  console.log(c.name, JSON.stringify(c.md))
  console.log('  types', allTypes.join(','))
  check('whole', whole)
  check('byCodePoint', byCodePoint)
  check('byCut@' + JSON.stringify(c.cut), byCut)

  for (const record of c.records) {
    if (!allTypes.includes(record)) {
      failures++
      console.log(`  FAIL ${c.name}/record-missing: ${record}`)
    }
  }

  // Every possible two-chunk cut must reassemble to the same source output.
  for (let i = 1; i < c.md.length; i++) {
    const out = await feed([c.md.slice(0, i), c.md.slice(i)])
    if (out !== c.expected) {
      failures++
      console.log(
        `  FAIL ${c.name}/cut@${i} ${JSON.stringify(c.md.slice(i - 1, i))}: ${JSON.stringify(out)}`
      )
      break
    }
  }
  console.log(`  ok   ${c.name}/all-cuts (${c.md.length - 1} positions)`)
}

// Explicit content guarantees from the task statement.
const num = cases[0]
assert.ok(
  micromark(num.md).includes('&amp;#65;'),
  'num source keeps escaped entity + #65;'
)
assert.ok(
  !/<p>a A b<\/p>/.test(micromark(num.md)),
  'num must not collapse to bare A'
)
const linkHtml = micromark(cases[2].md)
assert.ok(linkHtml.includes('href="/x"'), 'link address slice stays /x')
assert.ok(!linkHtml.includes('//x'), 'link must not gain an extra slash')
assert.ok(linkHtml.includes('>a</a>'), 'link visible text stays a')
assert.ok(
  !/id/.test(linkHtml.replace(/href="\/x"/, '')),
  'id must not be printed in the body'
)

if (failures) {
  console.error(`\n${failures} check(s) failed`)
  process.exit(1)
}
console.log('\nall checks passed')
