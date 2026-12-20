import { expect, test } from 'vitest'
import { document, adapter, fixed } from '../examples/video.ts'

test('renaming preserves the captions', () => {
  const edit = { path: '/title', value: 'Final cut' }
  const saved = fixed.save(document, adapter.read(document), edit)
  expect(adapter.valid(saved)).toBe(true)
  expect(saved).toEqual({ ...document, title: edit.value })
})
