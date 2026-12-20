import { useEffect, useState, type CSSProperties } from 'react'
import {
  Check,
  CircleCheck,
  CircleX,
  Download,
  ExternalLink,
  RotateCw,
  ArrowRight,
  Minus,
  FileCode2,
  Play,
} from 'lucide-react'
import type { Investigation } from '../lab/yaml.ts'
import { regressionFile } from '../lab/export.ts'
import capture from '../evidence/history.json'
import './investigation.css'

function download(name: string, contents: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([contents], { type: 'text/plain' }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
function leadingLines(text: string) {
  return text.match(/^\n*/)?.[0].length ?? 0
}

function FullSuite({
  runs,
  control,
}: {
  runs: Investigation['summary']['runs']
  control: boolean
}) {
  const cases = runs[0]!.results.length
  const failures = runs.filter((run) => run.failed > 0)
  return (
    <details className="full-suite">
      <summary>
        <b>All margins</b> · {cases} test cases per release
        <span>
          {control
            ? 'View results for other margins'
            : failures
                .map((r) => r.version + ' failed ' + r.failed + ' of ' + cases)
                .join(' · ')}
        </span>
      </summary>
      <p>
        The cards above follow one label. This table checks two label designs
        with 0–4 leading blank lines, each with and without a final newline.
        Changing the top margin leaves this suite unchanged.
      </p>
      <table aria-label="All margins">
        <thead>
          <tr>
            <th scope="col">Release</th>
            <th scope="col">Passed</th>
            <th scope="col">Failed</th>
            <th scope="col">Unclear</th>
          </tr>
        </thead>
        <tbody>
          {runs.map((run) => (
            <tr key={run.version}>
              <th scope="row">{run.version}</th>
              <td>{run.passed}</td>
              <td>{run.failed}</td>
              <td>{run.inconclusive}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  )
}

function Print({
  reader,
  text,
  lost,
}: {
  reader?: string
  text: string
  lost: number
}) {
  const blanks = leadingLines(text)
  const address = text.slice(blanks).split('\n')
  const state = lost ? (reader ? 'shifted' : 'expected') : 'matched'
  return (
    <div
      className={'print ' + state}
      style={{ '--blanks': blanks, '--lost': lost } as CSSProperties}
    >
      <div className="paper-caption">
        <b>{reader ? 'Reopened by ' + reader : 'Expected'}</b>
        <span>Line {blanks + 1}</span>
      </div>
      <div className="paper">
        <div className="paper-top">
          <span>DISPATCH</span>
          <i />
        </div>
        <div className="label-body">
          {Array.from({ length: 7 }, (_, i) => (
            <div className="print-line" key={i}>
              <small aria-hidden="true">{i + 1}</small>
              {i < blanks && (
                <span className={i < lost ? 'missing-line' : 'kept-line'}>
                  {i < lost ? <Minus /> : <Check />}
                  Blank line
                </span>
              )}
            </div>
          ))}
          <div className="label-address">
            {address.map((line, i) => (
              <div key={i}>{line}</div>
            ))}
          </div>
          {state === 'shifted' && (
            <i className="shift-arrow" aria-hidden="true" />
          )}
        </div>
        <div className="paper-bottom">SS-004 &nbsp; / &nbsp; NORTH PIER</div>
      </div>
    </div>
  )
}

export function InvestigationPage() {
  const [lines, setLines] = useState(() => {
    const margin = new URLSearchParams(window.location.search).get('margin')
    return margin && /^[0-4]$/.test(margin) ? Number(margin) : 2
  })
  const [attempt, restart] = useState(0)
  const [report, setReport] = useState<Investigation | null>(null)
  const [error, setError] = useState('')
  const [read, setRead] = useState('')
  const [write, setWrite] = useState('')
  useEffect(() => {
    let disposed = false
    setError('')
    setReport(null)
    const worker = new Worker(
      new URL('../lab/runner.worker.ts', import.meta.url),
      { type: 'module' },
    )
    const timer = setTimeout(() => {
      worker.terminate()
      setError(
        'Scan timed out. Run npm run scan in the repository to investigate.',
      )
    }, 15000)
    worker.onmessage = (
      e: MessageEvent<{ result?: Investigation; error?: string }>,
    ) => {
      if (disposed) return
      clearTimeout(timer)
      worker.terminate()
      const data = e.data.result
      if (!data) {
        setError(e.data.error ?? 'No scan result')
        return
      }
      const first =
        data.example.transitions.find((t) => t.kind === 'regression')?.to ??
        data.matrix[0]!.writer
      setRead(first)
      setWrite(first)
      setReport(data)
    }
    worker.onerror = () => {
      clearTimeout(timer)
      if (!disposed)
        setError(
          'The local scanner could not start. Check the browser console or run npm run scan.',
        )
    }
    worker.postMessage(lines)
    return () => {
      disposed = true
      clearTimeout(timer)
      worker.terminate()
    }
  }, [lines, attempt])
  const row = report?.matrix.find((r) => r.writer === write)
  const cell = row?.cells.find((c) => c.reader === read)
  const first = report?.example.transitions.find(
    (t) => t.kind === 'regression',
  )?.to
  const fixed = report?.example.transitions.find(
    (t) => t.kind === 'recovery',
  )?.to
  const expectedLine = 1 + leadingLines(report?.expected.template ?? '')
  const actualLine = 1 + leadingLines(cell?.template ?? '')
  const lost = expectedLine - actualLine
  const bad = cell?.status === 'fail'
  return (
    <main className="wrap lab">
      <section className="intro row">
        <div>
          <h1>Catch silent data loss before you ship</h1>
          <p>
            Replay one edit across releases. See what else changed and test the
            fix.{' '}
            <a
              href="https://github.com/abhishekmishragithub/saveskew#run-the-investigation"
              target="_blank"
              rel="noreferrer"
            >
              GitHub guide <ExternalLink />
            </a>
          </p>
        </div>
        <div className="lab-controls">
          <label>
            Top margin
            <select
              value={lines}
              aria-label="Top margin"
              onChange={(e) => setLines(Number(e.target.value))}
            >
              {[0, 1, 2, 3, 4].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? 'line' : 'lines'}
                </option>
              ))}
            </select>
          </label>
          <button className="primary" onClick={() => restart((n) => n + 1)}>
            <RotateCw />
            Run scan
          </button>
        </div>
      </section>
      {error ? (
        <p role="alert">{error}</p>
      ) : !report || !row || !cell ? (
        <p role="status">Running five releases in a local worker…</p>
      ) : (
        <>
          <section className="panel rail">
            <div className="row">
              <h2>
                js-yaml <span>· Rename a shipping label</span>
              </h2>
              <small>Select a release to try its writer and reader.</small>
            </div>
            <div
              className="versions"
              role="group"
              aria-label="Selected label by release"
            >
              {report.example.runs.map((r) => {
                const state = r.results[0]!.status
                return (
                  <button
                    key={r.version}
                    className={'release-' + state}
                    onClick={() => {
                      setWrite(r.version)
                      setRead(r.version)
                    }}
                    aria-pressed={r.version === read && r.version === write}
                  >
                    <strong>
                      {state === 'fail' ? (
                        <CircleX />
                      ) : state === 'pass' ? (
                        <CircleCheck />
                      ) : (
                        <Minus />
                      )}
                      {r.version}
                    </strong>
                    <span>
                      {state === 'fail'
                        ? 'Changed'
                        : state === 'pass'
                          ? 'Intact'
                          : 'Unclear'}
                    </span>
                  </button>
                )
              })}
            </div>
            <div className="rail-note">
              {first && fixed ? (
                <span>
                  This label first changed in <b>{first}</b> and was preserved
                  again in <b>{fixed}</b>.
                </span>
              ) : (
                <span>
                  With no top margin, all five releases preserve this label.
                </span>
              )}
            </div>
            <FullSuite
              runs={report.summary.runs}
              control={expectedLine === 1}
            />
          </section>
          <section className="panel compare">
            <div className="paper-pair">
              <Print text={report.expected.template} lost={lost} />
              <Print reader={read} text={cell.template} lost={lost} />
            </div>
            <div className="diagnosis">
              <div className="trace">
                Writer {row.writer}
                <ArrowRight /> Reader {cell.reader}
              </div>
              <h2 role="status" className={bad ? 'red' : 'green'}>
                {bad
                  ? lost + ' blank ' + (lost === 1 ? 'line lost' : 'lines lost')
                  : 'Layout preserved'}
              </h2>
              <p className={'line-change ' + (bad ? 'red' : 'green')}>
                {bad ? (
                  <>
                    SHIP TO moved from line {expectedLine} to line {actualLine}
                  </>
                ) : (
                  <>SHIP TO matches on line {actualLine}</>
                )}
              </p>
              <div className="checkline">
                <Check /> /title <span>Draft → Dispatch</span>
              </div>
              <div className={'checkline ' + (bad ? 'red' : '')}>
                {bad ? <CircleX /> : <Check />} /template{' '}
                <span>{bad ? 'Changed' : 'Preserved'}</span>
              </div>
              {fixed && first ? (
                <button
                  className="primary"
                  onClick={() => {
                    setWrite(first)
                    setRead(read === fixed && write === first ? first : fixed)
                  }}
                >
                  <Play />
                  {read === fixed && write === first
                    ? 'Reproduce loss'
                    : 'Verify fix with ' + fixed}
                </button>
              ) : (
                <button className="secondary" onClick={() => setLines(2)}>
                  Try two leading lines
                </button>
              )}
              <p className="hint">
                {!first
                  ? 'This control has no leading lines to lose.'
                  : write === first
                    ? 'The saved YAML stays identical. Only the reader changes.'
                    : 'The comparison uses the first failing writer when checking the fix.'}
              </p>
            </div>
          </section>
          <section className="panel investigation-detail">
            <div>
              <h2>Isolate the reader</h2>
              <p>
                Each row holds the saved YAML constant. Select a cell to inspect
                the result above.
              </p>
              <table className="grid-matrix">
                <thead>
                  <tr>
                    <th>
                      Write ↓<br />
                      Read →
                    </th>
                    {report.matrix.map((r) => (
                      <th key={r.writer}>{r.writer}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {report.matrix.map((r) => (
                    <tr key={r.writer}>
                      <th>{r.writer}</th>
                      {r.cells.map((c) => (
                        <td key={c.reader}>
                          <button
                            className={c.status === 'pass' ? 'pass' : 'fail'}
                            aria-pressed={
                              write === r.writer && read === c.reader
                            }
                            aria-label={
                              'Writer ' +
                              r.writer +
                              ', reader ' +
                              c.reader +
                              ', ' +
                              c.status
                            }
                            onClick={() => {
                              setRead(c.reader)
                              setWrite(r.writer)
                            }}
                          >
                            {c.status === 'pass' ? <Check /> : <CircleX />}
                          </button>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p>
                For the selected margin,{' '}
                {
                  report.matrix
                    .flatMap((r) => r.cells)
                    .filter((c) => c.status === 'fail').length
                }{' '}
                of 25 writer and reader combinations change the label.
              </p>
            </div>
            <div className="wire">
              <h2>Inspect the saved data</h2>
              <p>YAML written by {write}</p>
              <pre>{row.wire}</pre>
              <p>Reopened template · escaped line breaks</p>
              <pre>{JSON.stringify(cell.template)}</pre>
              {report.reduced && (
                <p>
                  Even <code>{JSON.stringify(report.reduced.value)}</code>{' '}
                  reproduces the bug. The characters <code>{'\\n'}</code>{' '}
                  represent a line break.
                </p>
              )}
            </div>
          </section>
          <section className="panel findings">
            <h2>What changed in the source?</h2>
            <p>
              Recorded separately from the live scan. We held the YAML constant
              and ran {capture.history.length} source snapshots of the reader.
              The regression removed one line that restores leading breaks. The
              repair put it back.
            </p>
            <div className="source-log">
              {capture.history.map(
                (item, i) =>
                  item.change && (
                    <a
                      key={item.sha}
                      href={
                        'https://github.com/nodeca/js-yaml/commit/' + item.sha
                      }
                      target="_blank"
                      rel="noreferrer"
                    >
                      <b>
                        {item.change === 'REGRESSION' ? 'Regression' : 'Repair'}
                      </b>
                      <code>{item.sha.slice(0, 7)}</code>
                      <span>
                        {capture.history[i - 1]!.preserved} → {item.preserved}{' '}
                        of {capture.cases} preserved
                      </span>
                      <ExternalLink />
                    </a>
                  ),
              )}
            </div>
            <details>
              <summary>View all recorded snapshots</summary>
              <pre>
                {capture.history
                  .map(
                    (r) =>
                      r.sha +
                      '   ' +
                      r.preserved +
                      '/' +
                      capture.cases +
                      '  ' +
                      r.change,
                  )
                  .join('\n')}
              </pre>
            </details>
          </section>
          <section className="panel findings">
            <h2>Keep a regression test</h2>
            <p>
              These historical releases run in your browser on generated labels.
              The{' '}
              <a
                href="https://github.com/nodeca/js-yaml/issues/203"
                target="_blank"
                rel="noreferrer"
              >
                upstream issue <ExternalLink />
              </a>{' '}
              documents the failure. This is a reproduction of a known bug.
            </p>
            <p>
              Follow the{' '}
              <a
                href="https://github.com/abhishekmishragithub/saveskew#test-your-own-releases"
                target="_blank"
                rel="noreferrer"
              >
                guide to testing your own releases <ExternalLink />
              </a>{' '}
              or save <code>label-check.cjs</code> in the SaveSkew checkout
              after <code>npm ci --ignore-scripts</code>. The test uses the
              selected margin and each package’s own writer and reader.{' '}
              {lines === 0
                ? 'Both commands should pass for this zero-margin control.'
                : 'Expect the first command to fail and the second to pass.'}
            </p>
            <pre>
              {'node label-check.cjs 3.3.1\nnode label-check.cjs 3.4.0'}
            </pre>
            <div className="actions">
              <button
                className="secondary"
                onClick={() =>
                  download('label-check.cjs', regressionFile(report))
                }
              >
                <FileCode2 />
                Download test
              </button>
              <button
                className="secondary"
                onClick={() =>
                  download('release-scan.json', JSON.stringify(report, null, 2))
                }
              >
                <Download />
                Export results
              </button>
            </div>
          </section>
        </>
      )}
    </main>
  )
}
