import { useEffect, useState } from 'react'
import { Pause, Play, FileVideo, ChartNoAxesCombined } from 'lucide-react'
import type { Replay, Doc } from './engine.ts'
import { Coast } from './Coast.tsx'
import { current as video } from '../examples/video.ts'
import { current as board } from '../examples/dashboard.ts'

function Caption({ doc, ms }: { doc: Doc; ms: number }) {
  const caps = video.parse(doc).tracks[0]?.captions ?? []
  const line = caps.find((c) => c.startMs <= ms && ms < c.endMs)
  return (
    <div className="scene">
      <Coast />
      {line && <span className="caption">{line.text}</span>}
    </div>
  )
}
function Widget({ doc }: { doc: Doc }) {
  const item = board.parse(doc).widgets[0]!
  return (
    <div className="widget">
      <span>{item.metric}</span>
      <b>{item.filter?.region ?? 'All regions'}</b>
      <div>
        {[12, 21, 9, 18, 27, 14, 30, 25, 33, 28, 38, 42].map((n, i) => (
          <i
            key={i}
            style={{ height: (item.filter ? n * 1.75 : n * 2.3) + '%' }}
          />
        ))}
      </div>
      <small>Illustrative series</small>
    </div>
  )
}
const time = (ms: number) =>
  String(Math.floor(ms / 60000)).padStart(2, '0') +
  ':' +
  String(Math.floor(ms / 1000) % 60).padStart(2, '0')
export function Player({
  result,
  isVideo,
}: {
  result: Replay
  isVideo: boolean
}) {
  const [ms, setMs] = useState(1650)
  const [playing, setPlaying] = useState(false)
  const duration = isVideo
    ? Math.max(
        12000,
        ...(video.parse(result.original).tracks[0]?.captions ?? []).map(
          (x) => x.endMs,
        ),
      )
    : 1
  useEffect(() => {
    if (!playing) return
    const ticker = setInterval(
      () => setMs((prev) => (prev + 50) % duration),
      50,
    )
    return () => clearInterval(ticker)
  }, [playing, duration])
  return (
    <>
      <div className="frames">
        {[result.original, result.saved].map((doc, i) => {
          const count = isVideo
            ? video.parse(doc).tracks[0]?.captions?.length
            : board.parse(doc).widgets[0]?.filter
              ? 1
              : 0
          const shownPath = isVideo ? '/tracks/0/captions' : '/widgets/0/filter'
          const gone =
            i === 1 && result.changes.some((c) => c.path === shownPath)
          const Icon = isVideo ? FileVideo : ChartNoAxesCombined
          return (
            <section key={i}>
              <div className="frame-title">
                <strong>{i ? 'After save' : 'Original'}</strong>
                <span>v{i ? '1 → 2' : '2'}</span>
              </div>
              {isVideo ? <Caption doc={doc} ms={ms} /> : <Widget doc={doc} />}
              <div className="media-meta">
                <Icon size={15} />
                <span title={String(doc.title)}>{String(doc.title)}</span>
                <span className={gone ? 'loss-text' : ''}>
                  {!count ? '0' : count} {isVideo ? 'caption' : 'filter'}
                  {count === 1 ? '' : 's'}
                </span>
              </div>
            </section>
          )
        })}
      </div>
      {isVideo && (
        <div className="scrub">
          <button
            className="icon"
            onClick={() => setPlaying(!playing)}
            aria-label={playing ? 'Pause preview' : 'Play preview'}
          >
            {playing ? (
              <Pause size={15} fill="currentColor" />
            ) : (
              <Play size={15} fill="currentColor" />
            )}
          </button>
          <span>{time(ms)}</span>
          <input
            type="range"
            aria-label="Preview time"
            step="1"
            min="0"
            max={duration - 1}
            value={ms}
            style={{
              background:
                'linear-gradient(to right, var(--brand) ' +
                (ms / duration) * 100 +
                '%,#e4e5ec 0)',
            }}
            onChange={(e) => setMs(Number(e.target.value))}
          />
          <span>{time(duration)}</span>
        </div>
      )}
    </>
  )
}
