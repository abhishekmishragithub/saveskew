import {
  child,
  compare,
  replay,
  type Replay,
  type Adapter,
  type Doc,
  type Json,
} from './engine.ts'

const contains = (ancestor: string, path: string) =>
  path === ancestor || path.startsWith(ancestor + '/')
function signature(report: Replay) {
  return JSON.stringify([
    report.applied,
    compare(report.expected, report.saved).filter(
      (c) => c.path === report.edit.path,
    ),
    report.reopens,
    report.changes.map((c) => [c.path, c.kind, c.before, c.after]),
  ])
}

/** Greedy bounded reduction. Protect mismatched subtrees and all indexes leading to them. */
export function reduce(adapter: Adapter, report: Replay, limit = 100) {
  let best = report
  let attempts = 0
  const trace: string[] = []
  const budget = Number.isFinite(limit)
    ? Math.max(0, Math.min(Math.floor(limit), 500))
    : 0
  if (report.status === 'pass' || !report.reopens)
    return { report, attempts, trace }
  const match = signature(report)
  const protectedPaths = [
    report.edit.path,
    ...report.changes.map((c) => c.path),
    ...report.ignored,
  ]
  function prune(keys: string[], prefix: string) {
    if (attempts >= budget || protectedPaths.some((p) => contains(p, prefix)))
      return
    const get = (doc: Doc) => keys.reduce<Json>((v, k) => (v as Doc)[k]!, doc)
    const here = get(best.original)
    if (here === null || typeof here !== 'object') return
    const names = Object.keys(here)
    if (Array.isArray(here)) names.reverse()
    for (const key of names) {
      if (attempts >= budget) return
      const path = child(prefix, key)
      if (protectedPaths.some((p) => contains(path, p))) {
        prune([...keys, key], path)
        continue
      }
      // Deleting an array element would move all later siblings. Keep the
      // original prefix intact when a protected path depends on a later slot.
      const shifts =
        Array.isArray(here) &&
        protectedPaths.some(
          (p) =>
            contains(prefix, p) &&
            Number(p.slice(prefix.length + 1).split('/')[0]) > Number(key),
        )
      if (!shifts) {
        attempts++
        const candidate = structuredClone(best.original)
        const parent = get(candidate)
        if (Array.isArray(parent)) parent.splice(Number(key), 1)
        else delete (parent as Doc)[key]
        const result = replay(adapter, candidate, report.edit, report.ignored)
        if (result.status === 'fail' && signature(result) === match) {
          best = result
          trace.push(path)
          continue
        }
      }
      prune([...keys, key], path)
    }
  }
  prune([], '')
  return { report: best, attempts, trace }
}
