import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowRight,
  Check,
  ChevronDown,
  CircleCheck,
  CircleMinus,
  Clipboard,
  CodeXml,
  Download,
  FileVideo,
  FileJson,
  ChartColumn,
  LockKeyhole,
  Play,
  RotateCcw,
  Terminal,
  TriangleAlert,
  X,
  Zap,
} from 'lucide-react'
import { replay, type Replay } from './engine.ts'
import { reduce } from './reduce.ts'
import { testSource } from './export.ts'
import * as video from '../examples/video.ts'
import * as dashboard from '../examples/dashboard.ts'
import { Player } from './player.tsx'
import { InvestigationPage } from './investigation.tsx'
import { Files } from './files.tsx'
import { parseJson } from './input.ts'
import './style.css'
import './files.css'

const demos = { video, dashboard }
type Demo = keyof typeof demos
type Panel = 'cli' | 'input' | 'test' | null
const pretty = (v: unknown) => JSON.stringify(v, null, 2)
const size = (v: unknown) => new TextEncoder().encode(JSON.stringify(v)).length
const print = (v: unknown) => (v === undefined ? 'Missing' : JSON.stringify(v))
function Modal({
  title,
  onClose,
  children,
}: {
  title: string
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog ref={ref} onCancel={onClose} aria-label={title}>
      <div className="row">
        <h2>{title}</h2>
        <button className="icon" aria-label="Close" onClick={onClose}>
          <X size={19} />
        </button>
      </div>
      {children}
    </dialog>
  )
}
function Copy({ text }: { text: string }) {
  const [state, set] = useState('Copy')
  return (
    <button
      className="secondary"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          set('Copied')
        } catch {
          set('Select and copy manually')
        }
        setTimeout(() => set('Copy'), 2000)
      }}
    >
      {state === 'Copied' ? <Check /> : <Clipboard />}
      {state}
    </button>
  )
}
function Results({ result, open }: { result: Replay; open: () => void }) {
  const [mode, setMode] = useState<'Changes' | 'JSON snapshots'>('Changes')
  const [stage, setStage] = useState<
    'original' | 'view' | 'expected' | 'saved'
  >('saved')
  const [expanded, setExpanded] = useState('')
  const bad = result.status === 'fail'
  const n = result.changes.length
  return (
    <section className="panel results">
      <div className="row summary">
        <div className="status" role="status">
          <span className={bad ? 'fail' : 'pass'}>
            {bad ? <TriangleAlert /> : <CircleCheck />}
          </span>
          <div>
            <h2>{bad ? 'Data loss detected' : 'All fields preserved'}</h2>
            <p>
              {bad
                ? n +
                  ' unexpected ' +
                  (n === 1 ? 'change' : 'changes') +
                  ' after saving with the older client.'
                : 'Only the requested title changed.'}
            </p>
          </div>
        </div>
        <button className="secondary" onClick={open}>
          <Download />
          Export test
        </button>
      </div>
      <div className="tabs">
        {(['Changes', 'JSON snapshots'] as const).map((label) => (
          <button
            key={label}
            aria-pressed={mode === label}
            onClick={() => setMode(label)}
          >
            {label}
          </button>
        ))}
        <span>
          <CircleCheck />
          {result.reopens
            ? 'Current schema accepted the save'
            : 'Current schema rejected the save'}
        </span>
      </div>
      {mode === 'Changes' ? (
        <div className="diff">
          <div className="diff-row head">
            <span>Field path</span>
            <span>Original</span>
            <span>After save</span>
            <span>Result</span>
          </div>
          {result.changes.map((c) => {
            const label = Array.isArray(c.before)
              ? c.before.length + ' items'
              : typeof c.before === 'object' && c.before !== null
                ? 'Object'
                : print(c.before)
            return (
              <div key={c.path}>
                <button
                  className="diff-row lost"
                  aria-expanded={expanded === c.path}
                  onClick={() => setExpanded(expanded === c.path ? '' : c.path)}
                >
                  <code>
                    <ChevronDown size={14} />
                    {c.path}
                  </code>
                  <span>{label}</span>
                  <span>{print(c.after)}</span>
                  <strong>
                    <CircleMinus />
                    {c.kind}
                  </strong>
                </button>
                {expanded === c.path && (
                  <pre className="removed">{pretty(c.before)}</pre>
                )}
              </div>
            )
          })}
          <div className="diff-row intended">
            <code>
              <Check size={14} />
              /title
            </code>
            <span>{print(result.original.title)}</span>
            <span>{print(result.saved.title)}</span>
            <strong>
              <Check />
              Expected
            </strong>
          </div>
        </div>
      ) : (
        <div className="snapshots">
          <div className="row">
            <select
              aria-label="JSON stage"
              value={stage}
              onChange={(e) => setStage(e.target.value as typeof stage)}
            >
              <option value="original">Original file</option>
              <option value="view">Parsed by v1</option>
              <option value="expected">Expected save</option>
              <option value="saved">Persisted file</option>
            </select>
            <Copy text={pretty(result[stage])} />
          </div>
          <pre>{pretty(result[stage])}</pre>
        </div>
      )}
    </section>
  )
}
function TestPanel({
  report,
  demo,
  fixed,
}: {
  report: Replay
  demo: Demo
  fixed: boolean
}) {
  const [smaller, setSmaller] = useState(true)
  const [reduced] = useState(() =>
    reduce(fixed ? demos[demo].fixed : demos[demo].adapter, report),
  )
  const choice = smaller ? reduced.report : report
  const code = testSource(
    choice,
    './examples/' + demo + '.ts',
    fixed ? 'fixed' : 'adapter',
  )
  const file = demo + '.test.ts'
  const download = () => {
    const url = URL.createObjectURL(new Blob([code], { type: 'text/plain' }))
    const a = document.createElement('a')
    a.href = url
    a.download = file
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return (
    <>
      <p>
        Save <code>{file}</code> in the repository root, then run{' '}
        <code>npm test -- {file}</code>.{' '}
        {report.status === 'pass'
          ? 'The current writer should pass for this input.'
          : 'The writer should fail. Fix its save method and rerun this same test.'}
      </p>
      {report.status === 'fail' && (
        <label className="reduce">
          <input
            type="checkbox"
            checked={smaller}
            onChange={(e) => setSmaller(e.target.checked)}
          />{' '}
          Reduce fixture{' '}
          <code>
            {size(report.original)} → {size(choice.original)} bytes
          </code>
        </label>
      )}
      {smaller && reduced.trace.length > 0 && (
        <details>
          <summary>
            {reduced.trace.length} fields pruned in {reduced.attempts} attempts
          </summary>
          <pre>{reduced.trace.join('\n')}</pre>
        </details>
      )}
      <pre>{code}</pre>
      <p>The test includes the selected data. Review before sharing.</p>
      <div className="actions">
        <Copy text={code} />
        <button className="primary" onClick={download}>
          <Download />
          Download test
        </button>
      </div>
    </>
  )
}
function App() {
  const [route, setRoute] = useState(window.location.hash)
  const files = route === '#files'
  const lab = !files && route !== '#replay'
  useEffect(() => {
    const sync = () => {
      setRoute(window.location.hash)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])
  const [demo, setDemo] = useState<Demo>('video')
  const [title, setTitle] = useState('North Coast — Final')
  const [fixed, setFixed] = useState(false)
  const [panel, setPanel] = useState<Panel>(null)
  const [error, setError] = useState('')
  const [draft, setDraft] = useState('')
  const [tick, bump] = useState(0)
  const [run, setRun] = useState(() => ({
    doc: demos[demo].document as unknown,
    title,
    fixed,
  }))
  const sample = demos[demo]
  const result = useMemo(
    () =>
      replay(run.fixed ? sample.fixed : sample.adapter, run.doc, {
        path: '/title',
        value: run.title,
      }),
    [run, sample],
  )
  const isVideo = demo === 'video'
  const dirty = title !== run.title || fixed !== run.fixed
  const reset = (id: Demo) => {
    const name = demos[id].document.title + ' — Final'
    setDemo(id)
    setTitle(name)
    setFixed(false)
    setRun({ doc: demos[id].document, title: name, fixed: false })
    setError('')
    bump((n) => n + 1)
  }
  const submit = (doc: unknown = run.doc, name = title) => {
    const check = replay(fixed ? sample.fixed : sample.adapter, doc, {
      path: '/title',
      value: name,
    })
    if (check.status === 'inconclusive') {
      setError(check.reason)
      return
    }
    setRun({ doc, title: name, fixed })
    setTitle(name)
    bump((n) => n + 1)
    setPanel(null)
    setError('')
  }
  const close = () => {
    setPanel(null)
    setError('')
  }
  const cli =
    'npm ci --ignore-scripts\nnpm run replay -- examples/' +
    demo +
    '.ts --reduce --out regression.test.ts\nnpm test -- regression.test.ts\nnpm run replay -- examples/' +
    demo +
    '.ts --fixed'
  return (
    <>
      <header>
        <div className="wrap row">
          <div className="logo">
            <img
              src={import.meta.env.BASE_URL + 'icon.svg'}
              width="32"
              height="32"
              alt=""
            />
            SaveSkew
          </div>
          <nav className="route-tabs">
            <a aria-current={lab ? 'page' : undefined} href="#scan">
              Release scan
            </a>
            <a
              aria-current={!lab && !files ? 'page' : undefined}
              href="#replay"
            >
              Replay lab
            </a>
            <a aria-current={files ? 'page' : undefined} href="#files">
              Compare my files
            </a>
          </nav>
          <div className="actions">
            <span className="local">
              <LockKeyhole />
              Runs locally
            </span>
            {!lab && !files && (
              <button className="secondary" onClick={() => setPanel('cli')}>
                <Terminal />
                Use CLI
              </button>
            )}
          </div>
        </div>
      </header>
      {lab ? (
        <InvestigationPage />
      ) : files ? (
        <Files />
      ) : (
        <main className="wrap">
          <section className="intro row">
            <div>
              <h1>Replay lab</h1>
              <p>
                Try a simulated older editor on a newer project. See which
                fields survive a rename.
              </p>
            </div>
            <div className="picker">
              {isVideo ? <FileVideo /> : <ChartColumn />}
              <select
                aria-label="Example"
                value={demo}
                onChange={(e) => reset(e.target.value as Demo)}
              >
                <option value="video">Video project</option>
                <option value="dashboard">Sales dashboard</option>
              </select>
              <ChevronDown />
            </div>
          </section>
          {result.status === 'inconclusive' ? (
            <p>{result.reason}</p>
          ) : (
            <>
              <div className="workspace">
                <section className="panel preview">
                  <div className="row panel-top">
                    <h2>{isVideo ? 'Video preview' : 'Widget preview'}</h2>
                    <button
                      className="quiet"
                      onClick={() => {
                        setDraft(pretty(run.doc))
                        setPanel('input')
                        setError('')
                      }}
                    >
                      <FileJson />
                      Edit JSON
                    </button>
                  </div>
                  <Player result={result} key={tick} isVideo={isVideo} />
                </section>
                <form
                  className="panel setup"
                  onSubmit={(e) => {
                    e.preventDefault()
                    submit()
                  }}
                >
                  <div className="row">
                    <h2>Save settings</h2>
                    <button
                      className="icon"
                      type="button"
                      title="Reset example"
                      aria-label="Reset example"
                      onClick={() => reset(demo)}
                    >
                      <RotateCcw size={17} />
                    </button>
                  </div>
                  <label htmlFor="title">
                    Rename project <code>/title</code>
                  </label>
                  <input
                    id="title"
                    value={title}
                    maxLength={120}
                    onChange={(e) => {
                      setTitle(e.target.value)
                      setError('')
                    }}
                    required
                  />
                  <div className="field-label">Write strategy</div>
                  <div className="toggle">
                    {['Full overwrite', 'Patch only'].map((s, i) => (
                      <button
                        type="button"
                        key={s}
                        aria-pressed={fixed === !!i}
                        onClick={() => setFixed(!!i)}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                  <p>
                    {fixed
                      ? 'Update only the title in the original file.'
                      : 'Replace the file with fields understood by v1.'}
                  </p>
                  {error && panel === null && (
                    <p className="error" role="alert">
                      {error}
                    </p>
                  )}
                  <button className="primary run" type="submit">
                    <Play fill="currentColor" />
                    {dirty ? 'Run replay' : 'Replay save'}
                    <ArrowRight />
                  </button>
                </form>
              </div>
              {dirty && (
                <div className="notice">
                  Preview and results show the last run. Run replay to apply
                  your changes.
                </div>
              )}
              <Results
                key={tick}
                result={result}
                open={() => setPanel('test')}
              />
              <footer>
                <Zap size={15} />{' '}
                {run.fixed
                  ? 'Try Full overwrite to check the older writer.'
                  : result.status === 'pass'
                    ? 'This input survived the overwrite. Try another document.'
                    : 'Switch to Patch only and run again to verify the fix.'}
                <button className="quiet" onClick={() => setPanel('cli')}>
                  <CodeXml />
                  Test your own writer
                </button>
              </footer>
              {panel === 'input' && (
                <Modal title="Edit source JSON" onClose={close}>
                  <p>
                    Use the {isVideo ? 'video' : 'dashboard'} schema below.
                    Changes stay in this tab. The preview shows the first{' '}
                    {isVideo ? 'track' : 'widget'}.
                  </p>
                  <textarea
                    spellCheck="false"
                    aria-label="Source JSON"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                  />
                  {error && (
                    <p role="alert" className="error">
                      {error}
                    </p>
                  )}
                  <div className="actions">
                    <button
                      className="secondary"
                      onClick={() => setDraft(pretty(sample.document))}
                    >
                      Restore example
                    </button>
                    <button
                      className="primary"
                      onClick={() => {
                        try {
                          if (draft.length > 50000)
                            throw Error(
                              'Keep the example below 50,000 characters.',
                            )
                          const doc = parseJson(draft)
                          if (!sample.current.safeParse(doc).success)
                            throw Error(
                              'Check the document against the example schema.',
                            )
                          submit(
                            doc,
                            (doc as { title: string }).title === title
                              ? title + ' (edited)'
                              : title,
                          )
                        } catch (e) {
                          setError(
                            e instanceof Error ? e.message : 'Invalid JSON',
                          )
                        }
                      }}
                    >
                      Apply &amp; replay
                    </button>
                  </div>
                </Modal>
              )}
              {panel === 'test' && (
                <Modal title="Export regression test" onClose={close}>
                  <TestPanel report={result} demo={demo} fixed={run.fixed} />
                </Modal>
              )}
            </>
          )}
          {panel === 'cli' && (
            <Modal title="Use SaveSkew locally" onClose={close}>
              <p>
                Use Node.js 24 in a disposable checkout of SaveSkew. Run these
                commands one at a time.
              </p>
              <pre>{cli}</pre>
              <Copy text={cli} />
              <h3>Bring a real save function</h3>
              <p>
                Copy <code>examples/{demo}.ts</code> and replace the example
                adapter with your current validator, older reader and save
                function. Use trusted local code and synthetic data. Each save
                runs more than once.
              </p>
              <p>
                Exit code 1 indicates a mismatch, 0 a pass and 2 an inconclusive
                run. The legacy example and exported test should fail until you
                fix the writer.
              </p>
            </Modal>
          )}
        </main>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
