import { expect, test } from 'vitest'
import { audit } from '../src/audit.ts'
import { replay } from '../src/engine.ts'
import { reduce } from '../src/reduce.ts'
import { adapter, fixed } from '../examples/video.ts'
import observations from '../evidence/observations.json'

const edit = { path: '/title', value: 'Final' }

test('all caption placements on one to five tracks, with positive and negative controls', () => {
  let accepted = 0,
    losses = 0,
    locations = 0,
    controls = 0,
    patched = 0
  for (let n = 1; n <= 5; n++) {
    for (let mask = 0; mask < 2 ** n; mask++) {
      const paths: string[] = []
      const tracks = Array.from({ length: n }, (_, i) => {
        const id = String(i)
        if (!(mask & (1 << i))) return { id }
        paths.push('/tracks/' + i + '/captions')
        return { id, captions: [{ startMs: 0, endMs: 50, text: 'Track ' + i }] }
      })
      const input = { title: 'Draft', tracks }
      const result = replay(adapter, input, edit)
      if (result.status === 'inconclusive') throw Error(result.reason)
      if (result.reopens) accepted++
      expect(result.changes.map((c) => c.path)).toEqual(paths)
      expect(result.applied).toBe(true)
      expect(result.status).toBe(paths.length ? 'fail' : 'pass')
      if (paths.length) {
        losses++
        locations += paths.length
        expect(reduce(adapter, result).report.changes).toEqual(result.changes)
      } else controls++
      if (replay(fixed, input, edit).status === 'pass') patched++
    }
  }
  expect({ accepted, losses, locations, controls, patched }).toEqual({
    accepted: 62,
    losses: 57,
    locations: 129,
    controls: 5,
    patched: 62,
  })
  console.log({ accepted, losses, locations, controls, patched })
})

test('independent Python Protobuf captures follow the expected unknown-field behavior', () => {
  const seen = new Set()
  let losses = 0,
    clean = 0,
    locations = 0
  for (const { mask, route, before, after } of observations) {
    seen.add(route + mask)
    const keys = ['transcript', 'language', 'rights'].filter(
      (_, i) => mask & (1 << i),
    )
    expect(Object.keys(before).sort()).toEqual(['title', ...keys].sort())
    const report = audit(before, after, edit)
    expect(report.applied).toBe(true)
    const expected = route === 'binary' ? [] : keys.map((k) => '/' + k).sort()
    expect(report.rows.map((c) => c.path)).toEqual(expected)
    expect(report.rows.every((c) => c.kind === 'removed')).toBe(true)
    if (report.rows.length) losses++
    else clean++
    locations += report.rows.length
  }
  expect(seen.size).toBe(16)
  expect({ losses, clean, locations }).toEqual({
    losses: 7,
    clean: 9,
    locations: 12,
  })
  console.log({ losses, clean, locations })
})
