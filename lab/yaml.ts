// Pinned upstream browser distributions. Only generated, bounded fixtures reach these codecs.
import v327 from 'js-yaml-327/dist/js-yaml.js'
import v330 from 'js-yaml-330/dist/js-yaml.js'
import v331 from 'js-yaml-331/dist/js-yaml.js'
import v340 from 'js-yaml-340/dist/js-yaml.js'
import v341 from 'js-yaml-341/dist/js-yaml.js'
import { scanReleases } from '../src/releases.ts'
import { replay, type Adapter } from '../src/engine.ts'

export const codecs = [
  { version: '3.2.7', yaml: v327 },
  { version: '3.3.0', yaml: v330 },
  { version: '3.3.1', yaml: v331 },
  { version: '3.4.0', yaml: v340 },
  { version: '3.4.1', yaml: v341 },
]

type Codec = (typeof codecs)[number]
const edit = { path: '/title', value: 'Dispatch' }
const source = (template: string) => ({ title: 'Draft', template })
function label(n: number) {
  if (!Number.isInteger(n) || n < 0 || n > 4)
    throw Error('Choose 0–4 blank lines.')
  return '\n'.repeat(n) + 'SHIP TO\nNorth Pier\nBay 04'
}
function valid(x: unknown): x is { title: string; template: string } {
  return (
    !!x &&
    typeof x === 'object' &&
    'title' in x &&
    'template' in x &&
    typeof x.title === 'string' &&
    typeof x.template === 'string'
  )
}
function adapter(writer: Codec): Adapter {
  return {
    valid,
    read: (doc) => doc,
    save: (_original, view, change) => {
      if (!valid(view)) throw Error('Unexpected template shape')
      const serialized = writer.yaml.safeDump({ ...view, title: change.value })
      return writer.yaml.safeLoad(serialized)
    },
  }
}

export function generateCases() {
  const suite = []
  for (const body of ['SHIP TO', 'SHIP TO\nNorth Pier\nBay 04']) {
    for (const trailing of [0, 1]) {
      for (let leading = 0; leading <= 4; leading++) {
        const template = '\n'.repeat(leading) + body + '\n'.repeat(trailing)
        suite.push({
          id: [body.split('\n').length, leading, trailing].join('-'),
          document: source(template),
          edit,
        })
      }
    }
  }
  return suite
}

// Minimize while retaining this exact symptom and a passing control on both sides.
function shrink(
  text: string,
  baseline: Codec,
  regressed: Codec,
  recovered: Codec,
) {
  let value = text,
    attempts = 0
  const preserves = (candidate: string) => {
    if (!/^\n+[^\n]/.test(candidate)) return false
    const statuses = [baseline, regressed, recovered].map((codec) =>
      replay(adapter(codec), source(candidate), edit),
    )
    const broken = statuses[1]!
    return (
      statuses[0]!.status === 'pass' &&
      statuses[2]!.status === 'pass' &&
      broken.status === 'fail' &&
      broken.applied &&
      broken.reopens &&
      broken.saved.template === candidate.replace(/^\n+/, '')
    )
  }
  if (!preserves(value)) return null
  for (
    let size = Math.floor(value.length / 2);
    size >= 1;
    size = Math.floor(size / 2)
  ) {
    for (let offset = 0; offset + size <= value.length && attempts < 256;) {
      const next = value.slice(0, offset) + value.slice(offset + size)
      attempts++
      if (preserves(next)) {
        value = next
        offset = 0
      } else offset++
    }
  }
  return { value, attempts }
}

export function scanYaml(lines = 2) {
  const original = source(label(lines))
  const expected = { ...original, title: edit.value }
  const suite = generateCases()
  const releases = codecs.map((c) => ({
    version: c.version,
    adapter: adapter(c),
  }))
  const summary = scanReleases(releases, suite)
  const example = scanReleases(releases, [
    { id: 'label', document: original, edit },
  ])
  const matrix = codecs.map((writer) => {
    const wire = writer.yaml.safeDump(expected)
    const cells = codecs.map((reader) => {
      // Every reader consumes the exact string displayed in the UI. The separate
      // release suite above still invokes the actual writer on every replay.
      const r = replay(
        {
          valid,
          read: () => wire,
          save: () => reader.yaml.safeLoad(wire),
        },
        original,
        edit,
      )
      if (r.status === 'inconclusive')
        throw Error('Cannot verify ' + writer.version + ' / ' + reader.version)
      return {
        reader: reader.version,
        status: r.status,
        template: String(r.saved.template),
        applied: r.applied,
        valid: r.reopens,
      }
    })
    return { writer: writer.version, wire, cells }
  })
  const regression = example.transitions.find((t) => t.kind === 'regression')
  const recovery = example.transitions.find((t) => t.kind === 'recovery')
  const codec = (version: string) => codecs.find((c) => c.version === version)!
  const reduced =
    regression && recovery
      ? shrink(
          original.template,
          codec(regression.from),
          codec(regression.to),
          codec(recovery.to),
        )
      : null
  return { original, expected, summary, example, matrix, reduced }
}
export type Investigation = ReturnType<typeof scanYaml>
