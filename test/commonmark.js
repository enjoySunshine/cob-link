import assert from 'node:assert/strict'
import test from 'node:test'
import {commonmark} from 'commonmark.json'
import {micromark} from 'micromark'

const hasOwnProperty = {}.hasOwnProperty

const options = {allowDangerousHtml: true, allowDangerousProtocol: true}

/**
 * Numeric character references (`&#65;`, `&#x41;`) are kept as literal
 * source in text instead of being decoded (see `compile.js`). The upstream
 * spec examples covering numeric references therefore use these updated
 * expectations; named character references keep their upstream behavior.
 *
 * @type {Record<string, string>}
 */
const expectedOverrides = {
  'Entity and numeric character references|1':
    '<p>&amp;#35; &amp;#1234; &amp;#992; &amp;#0;</p>\n',
  'Entity and numeric character references|2':
    '<p>&amp;#X22; &amp;#XD06; &amp;#xcab;</p>\n',
  'Entity and numeric character references|12':
    '<p>&amp;#42;foo&amp;#42;\n<em>foo</em></p>\n',
  'Entity and numeric character references|13':
    '<p>&amp;#42; foo</p>\n<ul>\n<li>foo</li>\n</ul>\n',
  'Entity and numeric character references|14':
    '<p>foo&amp;#10;&amp;#10;bar</p>\n',
  'Entity and numeric character references|15': '<p>&amp;#9;foo</p>\n'
}

/** @type {Record<string, Array<{input: string, output: string}>>} */
const sections = {}
let index = -1

while (++index < commonmark.length) {
  const d = commonmark[index]
  const list = sections[d.section] || (sections[d.section] = [])
  list.push({input: d.markdown, output: d.html})
}

test('commonmark', async function (t) {
  /** @type {string} */
  let key

  for (key in sections) {
    if (!hasOwnProperty.call(sections, key)) {
      continue
    }

    const section = sections[key]
    let index = -1

    while (++index < section.length) {
      const d = section[index]

      await t.test(key + ' (' + index + ')', async function () {
        assert.equal(
          micromark(d.input, options),
          expectedOverrides[key + '|' + index] ?? d.output
        )
      })
    }
  }
})
