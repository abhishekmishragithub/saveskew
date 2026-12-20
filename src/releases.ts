import { replay, type Adapter, type Edit } from './engine.ts'

type Release = { version: string; adapter: Adapter }
type ReleaseCase = { id: string; document: unknown; edit: Edit }
type CaseResult = {
  id: string
  status: 'pass' | 'fail' | 'inconclusive'
  paths: string[]
}
type ReleaseRun = {
  version: string
  passed: number
  failed: number
  inconclusive: number
  results: CaseResult[]
}
type Transition = {
  id: string
  kind: 'regression' | 'recovery'
  from: string
  to: string
}

function validateLabels<T>(
  items: T[],
  label: string,
  getLabel: (item: T) => string,
) {
  const seen = new Set<string>()
  for (const item of items) {
    const value = getLabel(item)
    if (!value.trim()) throw Error(`Empty ${label}`)
    if (seen.has(value)) throw Error(`Duplicate ${label}`)
    seen.add(value)
  }
}

/** Replay every case in each supplied release and compare adjacent outcomes. */
export function scanReleases(
  versions: Release[],
  cases: ReleaseCase[],
): { runs: ReleaseRun[]; transitions: Transition[] } {
  if (!versions.length || !cases.length)
    throw Error('At least one version and one case are required')
  if (versions.length * cases.length > 10_000)
    throw Error('Release scan exceeds 10000 replays')
  validateLabels(versions, 'version label', (release) => release.version)
  validateLabels(cases, 'case ID', (testCase) => testCase.id)

  const runs: ReleaseRun[] = []
  const transitions: Transition[] = []
  for (const { version, adapter } of versions) {
    const previous = runs.at(-1)
    const run: ReleaseRun = {
      version,
      passed: 0,
      failed: 0,
      inconclusive: 0,
      results: [],
    }
    for (const [index, { id, document, edit }] of cases.entries()) {
      const result = replay(adapter, document, edit)
      const paths: string[] = []
      if (result.status === 'pass') run.passed++
      else if (result.status === 'inconclusive') run.inconclusive++
      else {
        run.failed++
        for (const change of result.changes) paths.push(change.path)
        // Replay omits a difference at the exact edit path from changes.
        if (!result.applied) paths.push(edit.path)
      }
      run.results.push({ id, status: result.status, paths })

      if (!previous) continue
      const before = previous.results[index]?.status
      const kind =
        before === 'pass' && result.status === 'fail'
          ? 'regression'
          : before === 'fail' && result.status === 'pass'
            ? 'recovery'
            : null
      if (kind)
        transitions.push({ id, kind, from: previous.version, to: version })
    }
    runs.push(run)
  }
  return { runs, transitions }
}
