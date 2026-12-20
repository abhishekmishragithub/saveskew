// Reconcile claims with executable evidence. No network or Git credentials required.
import { spawnSync } from 'node:child_process'
import { deepStrictEqual, strictEqual, match, ok } from 'node:assert'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { scanYaml, generateCases, codecs } from '../lab/yaml.ts'
import { regressionFile } from '../lab/export.ts'

const read = (file: string) => readFileSync(file, 'utf8')
function run(expected: number, ...args: string[]) {
  const r = spawnSync(process.execPath, args, {
    encoding: 'utf8',
    timeout: 30000,
  })
  if (r.error) throw r.error
  strictEqual(
    r.status,
    expected,
    args.join(' ') +
      ' returned ' +
      r.status +
      ' instead of ' +
      expected +
      '\n' +
      r.stderr.slice(0, 500),
  )
  return r
}
const report = scanYaml()
const example = JSON.parse(
  run(0, 'cli/versions.ts', 'examples/yaml-releases.ts').stdout,
)
deepStrictEqual(example.transitions, [
  { id: 'margin-2', kind: 'regression', from: '3.2.7', to: '3.3.0' },
  { id: 'margin-2', kind: 'recovery', from: '3.3.1', to: '3.4.0' },
])
for (const [i, result] of example.runs.entries()) {
  deepStrictEqual(result.results, [
    { id: 'margin-0', status: 'pass', paths: [] },
    i === 1 || i === 2
      ? { id: 'margin-2', status: 'fail', paths: ['/template'] }
      : { id: 'margin-2', status: 'pass', paths: [] },
  ])
}
console.log('PASS js-yaml quickstart, zero-margin control and recovery')
strictEqual(
  run(0, 'cli/scan.ts', '--json').stdout,
  read('evidence/release-scan.json'),
)
strictEqual(regressionFile(report), read('examples/label-check.cjs'))
const doc = read('README.md')
for (const file of ['README.md', 'docs/guide.md']) {
  for (const [, link] of read(file).matchAll(/\]\(([^)]+)\)/g)) {
    if (!link) continue
    const local = link.replace(
      'https://github.com/abhishekmishragithub/saveskew#',
      'README.md#',
    )
    if (local.startsWith('https://')) continue
    const [path, anchor] = local.split('#')
    const target = path ? join(dirname(file), path) : file
    ok(existsSync(target), 'Missing documentation target ' + link)
    if (anchor) {
      const headings = read(target).matchAll(/^#+ (.+)$/gm)
      ok(
        Array.from(headings, (m) =>
          m[1]!.toLowerCase().replaceAll(' ', '-'),
        ).includes(anchor),
        'Missing documentation heading ' + link,
      )
    }
  }
}
const benchmark = JSON.parse(read('evidence/benchmark.json'))
const samples: number[] = benchmark.samplesMs
strictEqual(samples.length, 21)
ok(samples.every((ms) => Number.isFinite(ms) && ms > 0))
strictEqual(samples.toSorted((a, b) => a - b)[10], benchmark.medianMs)
strictEqual(
  benchmark.casesAcrossReleases,
  report.summary.runs.flatMap((r) => r.results).length,
)
strictEqual(
  benchmark.writerReaderPairs,
  report.matrix.flatMap((r) => r.cells).length,
)
ok(doc.includes(benchmark.medianMs + ' ms'))
console.log('PASS documentation targets and recorded benchmark arithmetic')
for (const [i, codec] of codecs.entries()) {
  const release = report.summary.runs[i]!
  const version = codec.version
  const expected = [20, 4, 4, 20, 20][i]!
  strictEqual(release.passed, expected)
  strictEqual(release.failed, 20 - expected)
  ok(
    doc.includes(
      '| ' + version + ' | ' + expected + '/20 | ' + (20 - expected) + ' |',
    ),
    'README counts drifted for ' + version,
  )
  // Independent baseline: does the renamed document still have both expected types?
  const typed = generateCases().filter(({ document, edit }) => {
    const y = codec.yaml
    const out = y.safeLoad(y.safeDump({ ...document, title: edit.value })) as {
      title: unknown
      template: unknown
    }
    return out.title === edit.value && typeof out.template === 'string'
  })
  strictEqual(typed.length, 20)
  const code = expected === 20 ? 0 : 1
  run(code, 'cli/scan.ts', '--check', version)
  run(code, 'cli/scan.ts', '--check=' + version)
  const exported = run(code, 'examples/label-check.cjs', version)
  if (code) match(exported.stderr, /AssertionError/)
  console.log(
    'PASS',
    version,
    'title and types',
    typed.length + '/20',
    'preserved',
    release.passed + '/20',
    'CI exit',
    code,
  )
}
for (const args of [
  ['--check', 'unknown'],
  ['--check'],
  ['--chek', '3.3.0'],
  ['--check', '3.3.0', '--check', '3.4.0'],
])
  run(2, 'cli/scan.ts', ...args)
console.log('PASS invalid release arguments rejected')
const repair = run(0, 'cli/verify-repair.ts')
console.log(repair.stdout.trim())
match(repair.stdout, /3\.3\.1 4\/20 preserved/)
match(repair.stdout, /3\.3\.1 \+ upstream line 20\/20 preserved/)
match(repair.stdout, /3\.4\.0 20\/20 preserved/)
const matrix = report.matrix.flatMap((row) => row.cells)
strictEqual(matrix.filter((c) => c.status === 'fail').length, 8)
strictEqual(
  scanYaml(0)
    .matrix.flatMap((r) => r.cells)
    .filter((c) => c.status === 'fail').length,
  0,
)
console.log('PASS matrix 8/25 losses, zero-margin control 0/25')
for (const [module, before, after] of [
  ['video', 356, 278],
  ['dashboard', 154, 123],
] as const) {
  const file = 'examples/' + module + '.ts'
  const legacy = run(1, 'cli/main.ts', file, '--reduce')
  ok(legacy.stdout.includes(before + ' → ' + after + ' bytes'))
  run(0, 'cli/main.ts', file, '--fixed')
  console.log(
    'PASS',
    module,
    'reduced',
    before,
    'to',
    after,
    'bytes, fixed writer passed',
  )
}
for (const fixed of [false, true]) {
  const result = JSON.parse(
    run(
      fixed ? 0 : 1,
      'cli/batch.ts',
      'examples/video.ts',
      'examples/projects',
      '/title',
      '"Final cut"',
      ...(fixed ? ['--fixed'] : []),
    ).stdout,
  )
  deepStrictEqual(
    [result.total, result.passed, result.failed, result.inconclusive],
    fixed ? [3, 3, 0, 0] : [3, 1, 2, 0],
  )
}
console.log('PASS video batch 1/3 before and 3/3 after')
const history = JSON.parse(read('evidence/history.json'))
strictEqual(history.history.length, 12)
deepStrictEqual(
  history.history
    .filter((r: { change: string }) => r.change)
    .map((r: { sha: string }) => r.sha.slice(0, 7)),
  ['12532e6', '3514bf0'],
)
console.log(
  'PASS recorded source history structure. Use verify-history for a fresh Git replay.',
)
console.log(
  'Verification scope excludes external hosting, publication, private account evidence and contest results.',
)
