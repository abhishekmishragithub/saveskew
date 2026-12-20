export type Scalar = string | number | null | boolean
export type Json = Scalar | Doc | Json[]
export type Doc = { [key: string]: Json }
export type Edit = { path: string; value: Scalar }
export interface Adapter {
  valid: (value: unknown) => boolean
  read: (source: Doc) => unknown
  save: (source: Doc, view: unknown, edit: Edit) => unknown
}
export type Change = {
  path: string
  kind: 'removed' | 'changed' | 'added'
  before?: Json
  after?: Json
}
export type Replay = {
  status: 'pass' | 'fail'
  original: Doc
  view: Json
  expected: Doc
  saved: Doc
  edit: Edit
  applied: boolean
  reopens: boolean
  changes: Change[]
  ignored: string[]
}
export type Result = Replay | { status: 'inconclusive'; reason: string }

export function child(base: string, key: string) {
  return base + '/' + key.replaceAll('~', '~0').replaceAll('/', '~1')
}
function assertJson(
  value: unknown,
  depth = 0,
  seen = new WeakSet<object>(),
): asserts value is Json {
  if (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    !Number.isSafeInteger(value)
  )
    throw Error('Unsafe integer. Store long identifiers as strings.')
  if (depth > 64) throw Error('Document exceeds 64 levels or contains a cycle')
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
  )
    return
  if (typeof value !== 'object') throw Error('Expected JSON values only')
  if (seen.has(value))
    throw Error('Shared references or cycles cannot be represented in JSON')
  seen.add(value)
  if (Array.isArray(value)) {
    for (const item of value) assertJson(item, depth + 1, seen)
  } else {
    if (
      Object.getPrototypeOf(value) !== Object.prototype &&
      Object.getPrototypeOf(value) !== null
    )
      throw Error('Expected a plain JSON object')
    for (const item of Object.values(value)) assertJson(item, depth + 1, seen)
  }
}
export function assertDoc(value: unknown): asserts value is Doc {
  assertJson(value)
  if (!value || Array.isArray(value) || typeof value !== 'object')
    throw Error('Expected a document object')
}
function parts(path: string) {
  if (!path.startsWith('/') || /~(?![01])/.test(path))
    throw Error('Invalid JSON Pointer')
  return path
    .slice(1)
    .split('/')
    .map((s) => s.replaceAll('~1', '/').replaceAll('~0', '~'))
}
function locate(source: Doc, path: string) {
  let cursor: Json = source
  const names = parts(path)
  for (const [i, key] of names.entries()) {
    if (
      cursor === null ||
      typeof cursor !== 'object' ||
      !Object.hasOwn(cursor, key) ||
      (Array.isArray(cursor) && !/^(0|[1-9]\d*)$/.test(key))
    )
      throw Error('Missing path ' + path)
    const parent = cursor as Doc
    if (i === names.length - 1) return { parent, key }
    cursor = parent[key]!
  }
  throw Error('Cannot edit the document root')
}

export function expectedSave(input: Doc, edit: Edit): Doc {
  assertDoc(input)
  assertJson(edit.value)
  const expected = structuredClone(input)
  const { parent, key } = locate(expected, edit.path)
  if (
    [parent[key], edit.value].some((x) => x !== null && typeof x === 'object')
  )
    throw Error('Only scalar edits are supported')
  if (parent[key] === edit.value)
    throw Error('Choose a different value for ' + edit.path)
  parent[key] = edit.value
  return expected
}
function container(value: Json): value is Doc | Json[] {
  return value !== null && typeof value === 'object'
}
function reordered(a: Json[], b: Json[]) {
  const ids = (items: Json[]) =>
    items.map((x) =>
      container(x) && !Array.isArray(x) && typeof x.id === 'string'
        ? x.id
        : null,
    )
  const left = ids(a),
    right = ids(b)
  if (left.includes(null) || right.includes(null)) return false
  const present = new Set(right),
    existing = new Set(left)
  return (
    JSON.stringify(left.filter((id) => present.has(id))) !==
    JSON.stringify(right.filter((id) => existing.has(id)))
  )
}
export function compare(
  before: Json,
  after: Json,
  ignore: string[] = [],
  strictOrder = false,
) {
  const changes: Change[] = []
  function visit(a: Json, b: Json, path: string) {
    if (a === b || ignore.includes(path)) return
    if (
      !container(a) ||
      !container(b) ||
      Array.isArray(a) !== Array.isArray(b)
    ) {
      changes.push({ path, kind: 'changed', before: a, after: b })
      return
    }
    if (strictOrder && Array.isArray(a) && Array.isArray(b) && reordered(a, b))
      throw Error(
        'Array order changed at ' + path + '. Match IDs before comparing.',
      )
    for (const key of [
      ...new Set([...Object.keys(a), ...Object.keys(b)]),
    ].sort()) {
      const p = child(path, key)
      if (ignore.includes(p)) continue
      const oldValue = (a as Doc)[key]!,
        newValue = (b as Doc)[key]!
      if (!Object.hasOwn(b, key))
        changes.push({ path: p, kind: 'removed', before: oldValue })
      else if (!Object.hasOwn(a, key))
        changes.push({ path: p, kind: 'added', after: newValue })
      else visit(oldValue, newValue, p)
    }
  }
  visit(before, after, '')
  return changes
}
const overlaps = (a: string, b: string) =>
  a === b || a.startsWith(b + '/') || b.startsWith(a + '/')

/** Run trusted, synchronous, side-effect-free code twice on isolated copies. */
export function replay(
  adapter: Adapter,
  input: unknown,
  edit: Edit,
  ignore: string[] = [],
): Result {
  try {
    assertDoc(input)
    const original = structuredClone(input)
    const expected = expectedSave(original, edit)
    for (const path of ignore) {
      parts(path)
      if (overlaps(path, edit.path))
        throw Error('An exclusion overlaps the edit')
    }
    if (!adapter.valid(structuredClone(original)))
      throw Error('Input failed current validation')
    if (!adapter.valid(structuredClone(expected)))
      throw Error('Edit would create an invalid document')
    function run() {
      const view = adapter.read(structuredClone(original))
      assertJson(view)
      const saved = adapter.save(
        structuredClone(original),
        structuredClone(view),
        { ...edit },
      )
      assertDoc(saved)
      return {
        view: structuredClone(view),
        saved: structuredClone(saved),
        reopens: adapter.valid(structuredClone(saved)),
      }
    }
    const first = run(),
      second = run()
    if (
      compare(first.saved, second.saved, ignore).length ||
      first.reopens !== second.reopens ||
      compare(first.view, second.view, ignore).length
    )
      throw Error('Adapter produced inconsistent results')
    const differences = compare(expected, first.saved, ignore, true)
    const applied = !differences.some((c) => overlaps(c.path, edit.path))
    const changes = differences.filter((c) => c.path !== edit.path)
    return {
      status: differences.length || !first.reopens ? 'fail' : 'pass',
      original,
      expected,
      ...first,
      edit: { ...edit },
      applied,
      changes,
      ignored: [...ignore],
    }
  } catch (error) {
    return {
      status: 'inconclusive',
      reason: error instanceof Error ? error.message : 'Adapter error',
    }
  }
}
