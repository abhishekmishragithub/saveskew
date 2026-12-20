import { scanYaml } from '../lab/yaml.ts'
import { parseArgs } from 'node:util'

const usage = 'Usage: node cli/scan.ts [--json] [--check VERSION]'
function options() {
  try {
    const { values, tokens } = parseArgs({
      options: {
        json: { type: 'boolean' },
        check: { type: 'string' },
        help: { type: 'boolean' },
      },
      tokens: true,
    })
    const names = tokens.filter((t) => t.kind === 'option').map((t) => t.name)
    if (
      new Set(names).size !== names.length ||
      (values.help && names.length !== 1)
    )
      throw Error()
    return values
  } catch {
    console.error(usage)
    process.exit(2)
  }
}
const args = options()
if (args.help) {
  console.log(usage)
  process.exit(0)
}
const report = scanYaml()
if (args.json) console.log(JSON.stringify(report, null, 2))
else {
  console.log(
    'js-yaml · identical rename on 20 generated templates per release',
  )
  console.table(
    report.summary.runs.map(({ version, passed, failed, inconclusive }) => ({
      version,
      passed,
      failed,
      inconclusive,
    })),
  )
  for (const t of report.example.transitions)
    console.log(t.kind.toUpperCase(), t.from, '→', t.to)
  console.log('Original', JSON.stringify(report.original.template))
  for (const row of report.matrix)
    console.log(
      row.writer,
      JSON.stringify(
        row.cells.find((cell) => cell.reader === row.writer)!.template,
      ),
    )
  console.log('Reduced input', JSON.stringify(report.reduced?.value))
  console.log(
    'Rows write YAML, columns reopen it. Both axes follow release order.',
  )
  for (const row of report.matrix)
    console.log(
      row.writer,
      row.cells.map((c) => (c.status === 'pass' ? '✓' : '×')).join('     '),
    )
}
if (args.check !== undefined) {
  const version = args.check
  const selected = report.summary.runs.find((item) => item.version === version)
  process.exitCode =
    !selected || selected.inconclusive ? 2 : selected.failed ? 1 : 0
  if (!selected) console.error('Choose a version from the table.')
}
