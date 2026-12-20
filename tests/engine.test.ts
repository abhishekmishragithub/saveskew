import { test, expect } from 'vitest'
import { replay, type Adapter, expectedSave, child } from '../src/engine.ts'
import * as video from '../examples/video.ts'
import * as board from '../examples/dashboard.ts'
const edit = { path: '/title', value: 'Final cut' }
const source = { title: 'A', a: null, b: 0, c: false }
const writer: Adapter = {
  valid: () => true,
  read: (s) => s,
  save: (s, _, e) => expectedSave(s, e),
}
const save = (fn: Adapter['save'], ignore: string[] = []) =>
  replay({ ...writer, save: fn }, source, edit, ignore)
for (const [name, example, path] of [
  ['video', video, '/tracks/0/captions'],
  ['dashboard', board, '/widgets/0/filter'],
] as const) {
  test(name + ' detects valid silent loss', () => {
    const result = replay(example.adapter, example.document, edit)
    expect(result).toMatchObject({
      status: 'fail',
      applied: true,
      reopens: true,
      changes: [{ path, kind: 'removed' }],
    })
  })
  test(
    name + ' survives a partial write even though the reader drops extra keys',
    () => {
      expect(replay(example.fixed, example.document, edit)).toMatchObject({
        status: 'pass',
        applied: true,
        changes: [],
      })
    },
  )
}
test('missing and null differ', () =>
  expect(save(() => ({ title: 'Final cut', b: 0, c: false }))).toMatchObject({
    changes: [{ path: '/a', kind: 'removed', before: null }],
  }))
test('no-op fails without false loss', () =>
  expect(save((s) => s)).toMatchObject({
    status: 'fail',
    applied: false,
    changes: [],
  }))
test('object key order', () =>
  expect(
    save(() => ({ c: false, b: 0, a: null, title: 'Final cut' })).status,
  ).toBe('pass'))
test('explicit exclusions', () =>
  expect(
    save((s) => ({ ...s, title: 'Final cut', time: 42 }), ['/time']),
  ).toMatchObject({ status: 'pass', ignored: ['/time'] }))
test('cannot hide edit', () =>
  expect(save((s) => s, ['/title']).status).toBe('inconclusive'))
test('escaping and nested array edit', () => {
  const key = 'a/b~c'
  expect(
    replay(
      writer,
      { [key]: [0] },
      { path: child('', key) + '/0', value: false },
    ),
  ).toMatchObject({ status: 'pass', saved: { [key]: [false] } })
})
test('reject non-finite numbers', () =>
  expect(save(() => ({ x: Infinity })).status).toBe('inconclusive'))
test('exception', () =>
  expect(
    save(() => {
      throw Error('oops')
    }),
  ).toMatchObject({ status: 'inconclusive', reason: 'oops' }))
test('invalid reopen', () =>
  expect(
    replay(
      {
        ...writer,
        valid: (s) => Object.hasOwn(s as object, 'b'),
        save: () => ({ title: 'Final cut' }),
      },
      source,
      edit,
    ),
  ).toMatchObject({ status: 'fail', reopens: false }))
test('unstable output', () => {
  let i = 0
  expect(save((s) => ({ ...s, x: i++ })).status).toBe('inconclusive')
})
test('editing an absent path', () =>
  expect(replay(writer, {}, edit).status).toBe('inconclusive'))
test('isolates mutations', () => {
  const r = save((s) => {
    s.title = 'Final cut'
    return s
  })
  expect(source.title).toBe('A')
  expect(r).toMatchObject({ status: 'pass', original: { title: 'A' } })
})
test('reordered IDs', () =>
  expect(
    replay(
      { ...writer, save: (s) => ({ ...s, items: [{ id: 'b' }, { id: 'a' }] }) },
      { ...source, items: [{ id: 'a' }, { id: 'b' }] },
      edit,
    ).status,
  ).toBe('inconclusive'))
