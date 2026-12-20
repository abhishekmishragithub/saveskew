import { test, expect } from 'vitest'
import { createRequire } from 'node:module'
import { spawnSync } from 'node:child_process'
import { codecs, generateCases, scanYaml } from '../lab/yaml.ts'
import { regressionFile } from '../lab/export.ts'
const require = createRequire(import.meta.url)
const report = scanYaml()
const runs = report.summary.runs
test('pinned package entry points agree with distributed browser bundles and the upstream #203 example', () => {
  const input = 'test: |-\n\n\n  Hello\n  world\n'
  for (const [index, codec] of codecs.entries()) {
    const name = 'js-yaml-' + codec.version.replaceAll('.', '')
    expect(require(name + '/package.json').version).toBe(codec.version)
    const native = require(name)
    expect(native.safeLoad(input)).toEqual({
      test: [1, 2].includes(index) ? 'Hello\nworld' : '\n\nHello\nworld',
    })
    expect(codec.yaml.safeLoad(input)).toEqual(native.safeLoad(input))
    for (const specimen of generateCases()) {
      const edited = { ...specimen.document, title: specimen.edit.value }
      const wire = native.safeDump(edited)
      expect(codec.yaml.safeDump(edited)).toBe(wire)
      expect(codec.yaml.safeLoad(wire)).toEqual(native.safeLoad(wire))
    }
  }
})
test('the full scan localizes a round-trip regression and recovery, including clean controls', () => {
  expect(runs.map((r) => r.passed)).toEqual([20, 4, 4, 20, 20])
  expect(runs.map((r) => r.inconclusive)).toEqual([0, 0, 0, 0, 0])
  expect(report.summary.transitions).toHaveLength(32)
  expect(report.example.transitions).toEqual([
    { kind: 'regression', from: '3.2.7', to: '3.3.0', id: 'label' },
    { kind: 'recovery', from: '3.3.1', to: '3.4.0', id: 'label' },
  ])
  for (const r of runs)
    for (const c of r.results)
      expect(c.paths).toEqual(c.status === 'pass' ? [] : ['/template'])
  expect(report.reduced?.value).toMatch(/^\n[^\n]$/)
})
test('same bytes identify the affected readers under every nonzero margin', () => {
  for (let n = 1; n <= 4; n++) {
    const { matrix, expected } = scanYaml(n)
    expect(new Set(matrix.slice(1).map((row) => row.wire)).size).toBe(1)
    for (const [i, row] of matrix.entries()) {
      for (const [j, c] of row.cells.entries()) {
        expect(c.applied && c.valid).toBe(true)
        expect(c.template).toBe(
          i !== 0 && (j === 1 || j === 2)
            ? expected.template.slice(n)
            : expected.template,
        )
      }
    }
  }
  const control = scanYaml(0)
  expect(control.example.transitions).toEqual([])
  expect(
    control.matrix.flatMap((r) => r.cells).every((c) => c.status === 'pass'),
  ).toBe(true)
  expect(() => scanYaml(5)).toThrow()
})
test('one exported assertion fails and passes unchanged with independently loaded Node packages', () => {
  const source = regressionFile(report)
  for (const { version } of codecs) {
    const r = spawnSync(
      process.execPath,
      ['--input-type=commonjs', '-e', source, 'label-check.cjs', version],
      { encoding: 'utf8' },
    )
    if (version.startsWith('3.3.')) {
      expect(r.status).toBe(1)
      expect(r.stderr).toContain('AssertionError')
    } else expect(r.status, r.stderr).toBe(0)
  }
})
test('user-defined release suite gates the candidate and records earlier regressions', () => {
  const r = spawnSync(
    process.execPath,
    ['cli/versions.ts', 'examples/versions.ts'],
    { encoding: 'utf8' },
  )
  expect(r.status).toBe(0)
  expect(
    JSON.parse(r.stdout).transitions.map((x: { kind: string }) => x.kind),
  ).toEqual(['regression', 'recovery'])
})
