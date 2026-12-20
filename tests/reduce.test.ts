import { test, expect } from 'vitest'
import { reduce } from '../src/reduce.ts'
import { replay, type Adapter, type Result } from '../src/engine.ts'
import { document, adapter, fixed } from '../examples/video.ts'
const edit = { path: '/title', value: 'Final cut' }
function checked(result: Result) {
  if (result.status === 'inconclusive') throw Error(result.reason)
  return result
}
const result = checked(replay(adapter, document, edit))
test('cuts irrelevant branches while retaining validation and the original loss', () => {
  const before = structuredClone(result)
  const shrunk = reduce(adapter, result)
  expect(shrunk.report.original).toEqual({
    title: document.title,
    tracks: [{ id: 'opening', captions: document.tracks[0]?.captions }],
  })
  expect(shrunk.report.changes).toEqual(result.changes)
  expect(replay(adapter, shrunk.report.original, edit)).toEqual(shrunk.report)
  expect(reduce(adapter, result)).toEqual(shrunk)
  expect(result).toEqual(before)
})
test('respects the attempt cap', () => {
  expect(reduce(adapter, result, 1).attempts).toBe(1)
  expect(reduce(adapter, result, 0).report).toEqual(result)
})
test('never shrinks passing fixtures', () => {
  expect(reduce(fixed, checked(replay(fixed, document, edit))).attempts).toBe(0)
})
test('never shifts a protected array index', () => {
  const input = {
    title: 'Draft',
    tracks: [{ id: 'other' }, document.tracks[0], { id: 'unused' }],
  }
  const reduced = reduce(adapter, checked(replay(adapter, input, edit)))
  expect(reduced.report.changes[0]?.path).toBe('/tracks/1/captions')
  expect(reduced.report.original.tracks).toHaveLength(2)
})
test('discards candidates that fail schema validation or change the outcome', () => {
  const writer: Adapter = {
    valid: (data) => Object.hasOwn(data as object, 'required'),
    read: (d) => d,
    save: (s, _, e) => {
      if (s.trigger) delete s.lost
      return { ...s, title: e.value }
    },
  }
  const doc = {
    title: 'Draft',
    lost: 'important',
    required: 42,
    trigger: true,
    'a/b~': null,
  }
  const shrunk = reduce(writer, checked(replay(writer, doc, edit)))
  expect(shrunk.trace).toEqual(['/a~1b~0'])
})
