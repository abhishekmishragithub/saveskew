// Time the same in-memory investigation used by the browser worker.
import { performance } from 'node:perf_hooks'
import { deepStrictEqual } from 'node:assert'
import { scanYaml } from '../lab/yaml.ts'

const warmup = scanYaml(4)
const samples = Array.from({ length: 21 }, () => {
  const start = performance.now()
  const report = scanYaml(4)
  const elapsed = performance.now() - start
  deepStrictEqual(report, warmup)
  return elapsed
})
const times = samples.toSorted((a, b) => a - b)
console.log(
  JSON.stringify(
    {
      node: process.version,
      platform: process.platform,
      arch: process.arch,
      casesAcrossReleases: warmup.summary.runs.reduce(
        (n, r) => n + r.results.length,
        0,
      ),
      writerReaderPairs: warmup.matrix.reduce((n, r) => n + r.cells.length, 0),
      margin: 4,
      warmups: 1,
      medianMs: Number(times[Math.floor(times.length / 2)]!.toFixed(2)),
      samplesMs: samples.map((ms) => Number(ms.toFixed(2))),
    },
    null,
    2,
  ),
)
