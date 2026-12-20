import {
  assertDoc,
  compare,
  expectedSave,
  type Edit,
  type Doc,
  type Json,
} from './engine.ts'

/** Compare captured states only. No application writer is executed here. */
export function audit(
  before: unknown,
  after: unknown,
  intent?: Edit,
  checkpoint?: unknown,
) {
  assertDoc(before)
  assertDoc(after)
  const expected = intent ? expectedSave(before, intent) : before
  const raw = compare(before, after, [], true)
  const unexpected = compare(expected, after, [], true)
  const changeAt = (path: string, doc: Doc) => {
    const segments = path.slice(1).split('/')
    let node: Json = doc
    for (const segment of segments) {
      const key = segment.replaceAll('~1', '/').replaceAll('~0', '~')
      if (
        node === null ||
        typeof node !== 'object' ||
        !Object.hasOwn(node, key)
      )
        return { found: false }
      node = (node as Doc)[key]!
    }
    return { found: true, value: node }
  }
  const rows = unexpected.map((change) => ({
    ...change,
    checkpoint: undefined as string | undefined,
  }))
  if (checkpoint !== undefined) {
    assertDoc(checkpoint)
    compare(before, checkpoint, [], true)
    for (const row of rows) {
      const middle = changeAt(row.path, checkpoint)
      const matches = (doc: Doc) => {
        const value = changeAt(row.path, doc)
        return (
          value.found === middle.found &&
          (!value.found || compare(value.value!, middle.value!).length === 0)
        )
      }
      row.checkpoint = matches(after)
        ? 'Already visible at checkpoint'
        : matches(expected) || matches(before)
          ? 'Appeared after checkpoint'
          : 'Checkpoint differs from expected and final'
    }
  }
  const applied = intent
    ? !unexpected.some(
        (c) => c.path === intent.path || intent.path.startsWith(c.path + '/'),
      )
    : null
  return { rawCount: raw.length, applied, rows }
}
