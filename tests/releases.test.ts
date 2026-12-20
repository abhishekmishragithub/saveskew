import { expect, test, vi } from 'vitest'
import type { Adapter } from '../src/engine.ts'
import { scanReleases } from '../src/releases.ts'

const edit = { path: '/title', value: 'private edit value' }
const cases = ['alpha', 'beta'].map((id) => ({
  id,
  document: { id, title: 'private original value' },
  edit,
}))

function writer(...misses: string[]): Adapter {
  return {
    valid: () => true,
    read: (source) => source,
    save: (source, _, change) =>
      misses.some((id) => source.id === id)
        ? source
        : { ...source, title: change.value },
  }
}

test('scans in supplied order and detects oscillations and opposing transitions', () => {
  const report = scanReleases(
    [
      { version: 'z', adapter: writer('beta') },
      { version: 'a', adapter: writer('alpha') },
      { version: 'c', adapter: writer() },
      { version: 'b', adapter: writer('alpha') },
    ],
    cases,
  )
  const pass = (id: string) => ({ id, status: 'pass', paths: [] })
  const fail = (id: string) => ({ id, status: 'fail', paths: ['/title'] })
  expect(report).toEqual({
    runs: [
      {
        version: 'z',
        passed: 1,
        failed: 1,
        inconclusive: 0,
        results: [pass('alpha'), fail('beta')],
      },
      {
        version: 'a',
        passed: 1,
        failed: 1,
        inconclusive: 0,
        results: [fail('alpha'), pass('beta')],
      },
      {
        version: 'c',
        passed: 2,
        failed: 0,
        inconclusive: 0,
        results: [pass('alpha'), pass('beta')],
      },
      {
        version: 'b',
        passed: 1,
        failed: 1,
        inconclusive: 0,
        results: [fail('alpha'), pass('beta')],
      },
    ],
    transitions: [
      { id: 'alpha', kind: 'regression', from: 'z', to: 'a' },
      { id: 'beta', kind: 'recovery', from: 'z', to: 'a' },
      { id: 'alpha', kind: 'recovery', from: 'a', to: 'c' },
      { id: 'alpha', kind: 'regression', from: 'c', to: 'b' },
    ],
  })
})

test('reports only paths for collateral changes and edits missed under a removed parent', () => {
  const adapter: Adapter = {
    ...writer(),
    save: () => ({ 'new/key~': 'private saved value' }),
  }
  const { runs } = scanReleases(
    [{ version: '1', adapter }],
    [
      {
        id: 'nested',
        document: { group: { title: 'private original value' } },
        edit: { ...edit, path: '/group/title' },
      },
    ],
  )
  expect(runs[0]?.results).toEqual([
    {
      id: 'nested',
      status: 'fail',
      paths: ['/group', '/new~1key~0', '/group/title'],
    },
  ])
})

test('reports collateral changes without marking a successful edit as missed', () => {
  const adapter: Adapter = {
    ...writer(),
    save: (source, _, change) => ({
      ...source,
      title: change.value,
      extra: true,
    }),
  }
  const { runs } = scanReleases([{ version: '1', adapter }], cases.slice(0, 1))
  expect(runs[0]?.results).toEqual([
    { id: 'alpha', status: 'fail', paths: ['/extra'] },
  ])
})

test('unstable writers are inconclusive and block transitions in either direction', () => {
  let calls = 0
  const unstable: Adapter = {
    ...writer(),
    save: (source, _, change) => ({
      ...source,
      title: change.value,
      calls: ++calls,
    }),
  }
  const throwing: Adapter = {
    ...writer(),
    save: () => {
      throw Error('private error detail')
    },
  }
  const { runs, transitions } = scanReleases(
    [
      { version: '1', adapter: writer() },
      { version: '2', adapter: unstable },
      { version: '3', adapter: writer('alpha') },
      { version: '4', adapter: throwing },
      { version: '5', adapter: writer() },
    ],
    cases.slice(0, 1),
  )
  expect(calls).toBe(2)
  expect(runs.map((run) => run.results[0]?.status)).toEqual([
    'pass',
    'inconclusive',
    'fail',
    'inconclusive',
    'pass',
  ])
  for (const index of [1, 3]) {
    expect(runs[index]).toEqual({
      version: String(index + 1),
      passed: 0,
      failed: 0,
      inconclusive: 1,
      results: [{ id: 'alpha', status: 'inconclusive', paths: [] }],
    })
  }
  expect(transitions).toEqual([])
})

test('rejects empty lists, blank labels, duplicates and oversized scans before replay', () => {
  const save = vi.fn(writer().save)
  const release = { version: 'v', adapter: { ...writer(), save } }
  expect(() => scanReleases([], cases)).toThrow(/version/)
  expect(() => scanReleases([release], [])).toThrow(/case/)
  for (const blank of ['', ' \t']) {
    expect(() => scanReleases([{ ...release, version: blank }], cases)).toThrow(
      /empty version/i,
    )
    expect(() =>
      scanReleases(
        [release],
        cases.map((item) => ({ ...item, id: blank })),
      ),
    ).toThrow(/empty case ID/i)
  }
  expect(() => scanReleases([release, release], cases)).toThrow(
    /duplicate version/i,
  )
  expect(() => scanReleases([release], [...cases, ...cases])).toThrow(
    /duplicate case ID/i,
  )
  const versions = Array.from({ length: 5_001 }, (_, i) => ({
    ...release,
    version: String(i),
  }))
  expect(() => scanReleases(versions, cases)).toThrow(/10000/)
  expect(save).not.toHaveBeenCalled()
})

test('accepts exactly 10000 version/case replays', () => {
  const valid = vi.fn(() => false)
  const adapter = { ...writer(), valid }
  const versions = Array.from({ length: 100 }, (_, i) => ({
    version: String(i),
    adapter,
  }))
  const fixtures = Array.from({ length: 100 }, (_, i) => ({
    id: String(i),
    document: { title: 'original' },
    edit,
  }))
  const { runs, transitions } = scanReleases(versions, fixtures)
  expect(valid).toHaveBeenCalledTimes(10_000)
  expect(runs).toHaveLength(100)
  expect(runs.every((run) => run.inconclusive === 100)).toBe(true)
  expect(transitions).toEqual([])
})
