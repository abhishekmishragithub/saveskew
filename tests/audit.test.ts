import { test, expect } from 'vitest'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { audit } from '../src/audit.ts'
import { parseJson, readJson } from '../src/input.ts'
import { replay, type Adapter } from '../src/engine.ts'
import { reduce } from '../src/reduce.ts'

const edit = { path: '/title', value: 'New' }
const basic: Adapter = {
  valid: () => true,
  read: (s) => s,
  save: (s, _, e) => ({ ...s, title: e.value }),
}

test('three captured states localize changes around an intended edit', () => {
  const old = { title: 'Old', a: null, b: false, c: 1 }
  const final = { title: 'New', c: 3 }
  const report = audit(old, final, edit, { title: 'New', b: false, c: 2 })
  expect(report.applied).toBe(true)
  expect(report.rawCount).toBe(4)
  expect(report.rows.map((c) => [c.path, c.checkpoint])).toEqual([
    ['/a', 'Already visible at checkpoint'],
    ['/b', 'Appeared after checkpoint'],
    ['/c', 'Checkpoint differs from expected and final'],
  ])
})
test('no claimed edit checks every value, incorrect replacements remain visible', () => {
  expect(audit({ title: 'Old' }, { title: 'New' }).rows).toHaveLength(1)
  expect(audit({ title: 'Old' }, { title: 'Wrong' }, edit)).toMatchObject({
    applied: false,
    rows: [{ path: '/title', before: 'New', after: 'Wrong' }],
  })
  expect(audit({ a: { b: 1 } }, {}, { path: '/a/b', value: 2 }).applied).toBe(
    false,
  )
})
test('array reorder is inconclusive', () => {
  const list = [{ id: 'u' }, { id: 'v' }]
  expect(() => audit({ list }, { list: [...list].reverse() })).toThrow(/order/)
})
test('raw JSON readers reject duplicate keys, invalid UTF-8 and lossy numbers', () => {
  expect(() => readJson(Uint8Array.of(34, 255, 34))).toThrow(/UTF-8/)
  for (const input of [
    '9007199254740993',
    '1.0000000000000001',
    '1e-401',
    '1e999',
    '{"a":1,"\\u0061":2}',
  ])
    expect(() => parseJson(input)).toThrow()
  expect(
    parseJson('{"title":"1234{}","rate":1.00e-3,"sub":{"rate":-0.010}}'),
  ).toEqual({ title: '1234{}', rate: 0.001, sub: { rate: -0.01 } })
})
test('reject aliased in-memory fixtures before replay', () => {
  const d = { visible: false }
  expect(replay(basic, { title: 'x', left: d, right: d }, edit).status).toBe(
    'inconclusive',
  )
})
test('pruning cannot turn an incorrect overwrite into a missed edit', () => {
  const writer: Adapter = {
    ...basic,
    save: (s) => (s.trigger ? { ...s, title: '(blank)' } : s),
  }
  const result = replay(writer, { title: 'original', trigger: true }, edit)
  if (result.status !== 'fail') throw Error('Should detect wrong edit')
  expect(reduce(writer, result).report.original.trigger).toBe(true)
})
test('both CLIs reject unsafe input and --json stays machine readable', () => {
  const dir = mkdtempSync(join(tmpdir(), 'saveskew-files-'))
  try {
    const file = join(dir, 'a.json')
    for (const value of [
      '{',
      '{"title":"A","tracks":[{"id":"a"}],"dbId":9007199254740993}',
      Buffer.concat([
        Buffer.from('{"title":"'),
        Buffer.from([255]),
        Buffer.from('","tracks":[{"id":"x"}]}'),
      ]),
    ]) {
      writeFileSync(file, value)
      for (const args of [
        ['cli/main.ts', 'examples/video.ts', '--input', file, '--json'],
        ['cli/batch.ts', 'examples/video.ts', dir, '/title', '"New"'],
      ]) {
        const r = spawnSync(process.execPath, [...args, '--fixed'], {
          encoding: 'utf8',
        })
        expect(r.status).toBe(2)
        const out = JSON.parse(r.stdout)
        expect(out.status ?? out.files[0].status).toBe('inconclusive')
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('an unchanged checkpoint dates a wrong replacement to the final stage', () => {
  expect(
    audit({ title: 'Old' }, { title: 'Wrong' }, edit, { title: 'Old' }).rows[0]
      ?.checkpoint,
  ).toBe('Appeared after checkpoint')
})
