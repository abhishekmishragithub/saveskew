// Optional source-level verification on a local upstream mirror. No installs or network.
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdtempSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { deepStrictEqual, strictEqual } from 'node:assert'
import { generateCases } from '../lab/yaml.ts'
const require = createRequire(import.meta.url)
const repo = process.argv[2]
if (!repo) throw Error('Pass the path to a trusted js-yaml clone. See README.')
const git = (...args: string[]) =>
  execFileSync('git', ['--no-replace-objects', '-C', resolve(repo), ...args])
const fixed = '3514bf06bb150b262a89ce3624d4a719d1dc5314'
const baseline = '2321c0b9d1e25f9b8e6202744bc601a4998fe27f'
const commits = [
  baseline,
  ...git(
    'log',
    '--reverse',
    '--format=%H',
    baseline + '..' + fixed,
    '--',
    'lib/js-yaml/loader.js',
  )
    .toString()
    .trim()
    .split('\n'),
]
const sequence = [
  ...new Set(
    commits.flatMap((rev) =>
      rev === baseline
        ? [rev]
        : [
            git('rev-parse', rev + '^')
              .toString()
              .trim(),
            rev,
          ],
    ),
  ),
]
const encoder = require('js-yaml-340')
const samples = generateCases().map(({ document, edit }) => {
  const expected = { ...document, title: edit.value }
  return { expected, wire: encoder.safeDump(expected) }
})
const history: { sha: string; preserved: number; change: string }[] = []
const transitions: string[] = []
let previous: number | undefined
for (const sha of sequence) {
  const folder = mkdtempSync(join(process.cwd(), 'private-repair-'))
  try {
    execFileSync('tar', ['-xf', '-', '-C', folder], {
      input: git('archive', '--format=tar', sha, 'lib', 'package.json'),
    })
    const library = require(join(folder, 'lib/js-yaml.js'))
    let preserved = 0
    for (const { expected, wire } of samples) {
      const actual = library.safeLoad(wire)
      if (actual.template === expected.template) {
        deepStrictEqual(actual, expected)
        preserved++
      } else {
        deepStrictEqual(actual, {
          ...expected,
          template: expected.template.replace(/^\n+/, ''),
        })
      }
    }
    const change =
      previous === undefined || preserved === previous
        ? ''
        : preserved < previous
          ? 'REGRESSION'
          : 'RECOVERY'
    history.push({ sha, preserved, change })
    if (!process.argv.includes('--json'))
      console.log(sha, preserved + '/' + samples.length, change)
    if (change) transitions.push(sha)
    previous = preserved
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
}
strictEqual(previous, samples.length)
deepStrictEqual(transitions, [
  '12532e6bddaabb4c09084c3c139912370e8e9f5a',
  fixed,
])
if (process.argv.includes('--json'))
  console.log(JSON.stringify({ cases: samples.length, history }, null, 2))
