import { useRef, useState } from 'react'
import {
  ArrowRight,
  Check,
  CircleCheck,
  Download,
  FileJson,
  LockKeyhole,
  TriangleAlert,
  Upload,
} from 'lucide-react'
import captures from '../evidence/observations.json'
import { audit } from './audit.ts'
import { assertDoc, type Doc, type Edit } from './engine.ts'
import { parseJson, readJson } from './input.ts'

type Slot = 'Before' | 'After' | 'Checkpoint'
type Loaded = Partial<Record<Slot, { name: string; doc: Doc }>>
type Report = ReturnType<typeof audit>
const show = (x: unknown) =>
  x === undefined ? 'Missing' : JSON.stringify(x, null, 2)

function saveReport(report: Report, path: string) {
  const summary = {
    comparison: 'Captured snapshots only',
    intendedPath: path || null,
    applied: report.applied,
    changedPaths: report.rawCount,
    unexpected: report.rows.map(({ path, kind, checkpoint }) => ({
      path,
      kind,
      checkpoint,
    })),
  }
  const url = URL.createObjectURL(
    new Blob([show(summary)], { type: 'application/json' }),
  )
  const link = document.createElement('a')
  link.download = 'saveskew-report.json'
  link.href = url
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function Findings({ report, path }: { report: Report; path: string }) {
  const [limit, setLimit] = useState(30)
  const n = report.rows.length
  return (
    <section className="panel results">
      <div className="row summary">
        <div className="status" role="status">
          <span className={n ? 'fail' : 'pass'}>
            {n ? <TriangleAlert /> : <CircleCheck />}
          </span>
          <div>
            <h2>
              {n
                ? n + ' unexpected ' + (n === 1 ? 'difference' : 'differences')
                : 'No unexpected differences'}
            </h2>
            <p>
              {report.applied === null
                ? 'Compared all fields.'
                : report.applied
                  ? 'Requested edit applied.'
                  : 'Requested edit missing or incorrect.'}{' '}
              {report.rawCount}{' '}
              {report.rawCount === 1 ? 'path differs' : 'paths differ'} between
              files.
            </p>
          </div>
        </div>
        <button className="secondary" onClick={() => saveReport(report, path)}>
          <Download />
          Save path report
        </button>
      </div>
      {report.rows.slice(0, limit).map((row) => (
        <details className="finding" key={row.path}>
          <summary>
            <code>{row.path}</code> <strong>{row.kind}</strong>{' '}
            {row.checkpoint && <span>{row.checkpoint}</span>}
          </summary>
          <div>
            <section>
              Expected<pre>{show(row.before)}</pre>
            </section>
            <section>
              Observed<pre>{show(row.after)}</pre>
            </section>
          </div>
        </details>
      ))}
      {limit < n && (
        <button className="secondary more" onClick={() => setLimit(limit + 30)}>
          Show more differences
        </button>
      )}
      <p className="file-note">
        This compares captured values. Only you can confirm whether an extra
        change was intentional. The report includes paths, which may contain
        private keys or names, and omits values.
      </p>
    </section>
  )
}

export function Files() {
  const [files, setFiles] = useState<Loaded>({})
  const [path, setPath] = useState('')
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const [report, setReport] = useState<Report | null>(null)
  const [pending, setPending] = useState(0)
  const generation = useRef(0)
  const [route, setRoute] = useState('')
  function invalidate() {
    setError('')
    setReport(null)
    setRoute('')
  }
  function reset() {
    invalidate()
    generation.current++
    setPending(0)
    setFiles({})
    setPath('')
    setValue('')
  }
  async function read(slot: Slot, file: File) {
    const ticket = generation.current
    invalidate()
    setPending((p) => p + 1)
    setFiles((prev) => {
      const next = { ...prev }
      delete next[slot]
      return next
    })
    try {
      if (file.size > 1048576) throw Error('File exceeds 1 MiB.')
      const doc = readJson(new Uint8Array(await file.arrayBuffer()))
      assertDoc(doc)
      if (ticket === generation.current)
        setFiles((prev) => ({ ...prev, [slot]: { name: file.name, doc } }))
    } catch (e) {
      if (ticket === generation.current)
        setError(
          slot +
            ' · ' +
            (e instanceof Error ? e.message : 'Unable to read this file.'),
        )
    } finally {
      if (ticket === generation.current) setPending((p) => p - 1)
    }
  }
  function run() {
    setError('')
    setReport(null)
    try {
      if (!files.Before || !files.After)
        throw Error('Choose both files to compare.')
      if (!path && value)
        throw Error('Specify an edit path or clear the value.')
      const edit: Edit | undefined = path
        ? { path, value: parseJson(value) as Edit['value'] }
        : undefined
      setReport(
        audit(files.Before.doc, files.After.doc, edit, files.Checkpoint?.doc),
      )
    } catch (e) {
      const message =
        e instanceof Error ? e.message : 'Cannot compare these files.'
      setError(
        message === 'Invalid JSON syntax.'
          ? 'Enter a JSON value. Put text in double quotes, like "Final".'
          : message,
      )
    }
  }
  function sample(route: string) {
    reset()
    const capture = captures.find((c) => c.mask === 7 && c.route === route)!
    const { before, after } = capture
    setFiles({
      Before: { name: 'episode.json', doc: before },
      After: { name: route + '-reopened.json', doc: after },
    })
    setRoute(route)
    setPath('/title')
    setValue('"Final"')
    setReport(audit(before, after, { path: '/title', value: 'Final' }))
  }
  return (
    <main className="wrap audit">
      <div className="intro row">
        <div>
          <h1>Compare your files</h1>
          <p>
            Save a copy before an edit and another after. Check what else
            changed.
          </p>
        </div>
        <button className="secondary" onClick={reset}>
          Clear all
        </button>
      </div>
      <section className="panel inputs">
        <div className="slots">
          {(['Before', 'Checkpoint', 'After'] as const).map((slot) => {
            const picked = files[slot]
            return (
              <section key={slot}>
                <h2>
                  {slot}
                  {slot === 'Checkpoint' && <small>Optional</small>}
                </h2>
                <label className={'file-slot' + (picked ? ' picked' : '')}>
                  {picked ? <FileJson /> : <Upload />}
                  <span>{picked?.name ?? 'Choose JSON file'}</span>
                  <input
                    type="file"
                    accept=".json,.ipynb,.geojson,application/json"
                    aria-label={slot + ' file'}
                    disabled={pending > 0}
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      e.target.value = ''
                      if (file) void read(slot, file)
                    }}
                  />
                </label>
                {picked ? (
                  <details>
                    <summary>Inspect JSON</summary>
                    <pre>{show(picked.doc)}</pre>
                  </details>
                ) : (
                  <p>
                    {slot === 'Checkpoint'
                      ? 'An intermediate saved copy'
                      : slot === 'Before'
                        ? 'Original document'
                        : 'Reopened document'}
                  </p>
                )}
              </section>
            )
          })}
        </div>
        <div className="intent">
          <label>
            Intended edit <small>Optional JSON Pointer</small>
            <input
              placeholder="/title"
              aria-label="Intended path"
              value={path}
              onChange={(e) => {
                invalidate()
                setPath(e.target.value)
              }}
            />
          </label>
          <label>
            Expected new value <small>JSON</small>
            <input
              placeholder={'"Final"'}
              aria-label="Expected value"
              value={value}
              onChange={(e) => {
                invalidate()
                setValue(e.target.value)
              }}
            />
          </label>
          <button className="primary" disabled={pending > 0} onClick={run}>
            Compare files <ArrowRight />
          </button>
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <p className="privacy">
          <LockKeyhole />
          Local only · UTF-8 JSON objects up to 1 MiB each. Leave both fields
          blank to compare everything. Arrays use position.
        </p>
      </section>
      {report && <Findings report={report} path={path} />}
      <section className="panel case">
        <div>
          <h2>Try a real Protobuf round trip</h2>
          <p>
            Same episode, same rename, two ways to save. These captures come
            from Python Protobuf 6.33.5 with synthetic inputs. Loading one
            replaces the selected files.
          </p>
        </div>
        <div className="actions">
          {['json', 'binary'].map((r) => (
            <button
              key={r}
              className="secondary"
              aria-pressed={route === r}
              onClick={() => sample(r)}
            >
              {route === r && <Check />}
              {r === 'json' ? 'Via JSON' : 'Via binary'}
            </button>
          ))}
        </div>
      </section>
      {route && (
        <p className="explanation">
          The older client only knows the title.{' '}
          {route === 'json'
            ? 'Converting its message to JSON discarded the three unknown fields.'
            : 'The binary message retained all three unknown fields when read back by the newer client.'}{' '}
          The results above compare the reopened JSON snapshots.
        </p>
      )}
    </main>
  )
}
