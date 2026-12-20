import { createRequire } from 'node:module'
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
  rmSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { deepStrictEqual, strictEqual, ok } from 'node:assert'
import { generateCases } from '../lab/yaml.ts'

const require = createRequire(import.meta.url)
type YAML = {
  safeLoad: (s: string) => unknown
  safeDump: (doc: unknown) => string
}
const prior = require('js-yaml-331') as YAML
const next = require('js-yaml-340') as YAML
const root = (module: string) =>
  dirname(require.resolve(module + '/package.json'))
const loader = 'lib/js-yaml/loader.js'
const anchor =
  '// In case of the first content line - count only empty lines.\n'
const oldText = readFileSync(join(root('js-yaml-331'), loader), 'utf8')
const newText = readFileSync(join(root('js-yaml-340'), loader), 'utf8')
strictEqual(oldText.split(anchor).length, 2)
strictEqual(newText.split(anchor).length, 2)
const addition = newText.split(anchor)[1]!.split('\n')[0]!
strictEqual(
  addition.trim(),
  "state.result += common.repeat('\\n', emptyLines);",
)
const revised = oldText.replace(anchor, anchor + addition + '\n')
const scratch = mkdtempSync(join(process.cwd(), 'private-repair-'))
try {
  // Use a fresh CommonJS module graph. Never alter the installed dependency.
  cpSync(root('js-yaml-331'), scratch, { recursive: true })
  writeFileSync(join(scratch, loader), revised)
  const control = require(join(scratch, 'index.js')) as YAML
  const versions = ['3.3.1', '3.3.1 + upstream line', '3.4.0']
  const counts = [0, 0, 0]
  const cases = generateCases()
  for (const specimen of cases) {
    const expected = { ...specimen.document, title: specimen.edit.value }
    const wire = prior.safeDump(expected)
    strictEqual(
      wire,
      next.safeDump(expected),
      'Writer output differs for ' + specimen.id,
    )
    const results = [prior, control, next].map((lib) => lib.safeLoad(wire))
    for (const [i, output] of results.entries()) {
      if (i === 0 && expected.template.startsWith('\n')) {
        deepStrictEqual(output, {
          ...expected,
          template: expected.template.replace(/^\n+/, ''),
        })
      } else {
        deepStrictEqual(output, expected)
        counts[i] = counts[i]! + 1
      }
    }
  }
  ok(counts[0]! < cases.length)
  strictEqual(readFileSync(join(root('js-yaml-331'), loader), 'utf8'), oldText)
  console.log('Same YAML bytes · only the reader changes')
  console.log('Applied to an isolated copy of 3.3.1:', addition.trim())
  versions.forEach((v, i) =>
    console.log(v, counts[i] + '/' + cases.length, 'preserved'),
  )
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
