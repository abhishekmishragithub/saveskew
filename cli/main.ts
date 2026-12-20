import { parseJson, readJson } from '../src/input.ts'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { replay } from '../src/engine.ts'
import { reduce } from '../src/reduce.ts'
import { testSource } from '../src/export.ts'

async function run() {
  const { values: opts, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      input: { type: 'string' },
      path: { type: 'string', default: '/title' },
      value: { type: 'string' },
      fixed: { type: 'boolean' },
      json: { type: 'boolean' },
      out: { type: 'string' },
      reduce: { type: 'boolean' },
      ignore: { type: 'string', multiple: true },
      help: { type: 'boolean' },
    },
  })
  if (opts.help) {
    console.log(`Usage: node cli/main.ts <trusted-adapter.ts> [options]
  --input FILE    JSON document (defaults to module's document)
  --path POINTER  Scalar field to change (default /title)
  --value JSON    New value as JSON (default "Final cut")
  --fixed         Use the fixed export instead of adapter
  --ignore PATH   Exclude an exact path and its children (repeatable)
  --reduce        Try removing unrelated data from the failing input
  --out FILE      Write a Vitest test without overwriting existing files
  --json          Print a machine-readable report including the document
Exit codes: 0 passed, 1 mismatch, 2 invalid or inconclusive.`)
    return 0
  }
  if (positionals.length !== 1)
    throw Error('Pass one trusted adapter module. See --help.')
  const file = resolve(positionals[0]!)
  const mod = await import(pathToFileURL(file).href)
  const key = opts.fixed ? 'fixed' : 'adapter'
  const writer = mod[key]
  if (!writer) throw Error('Missing module export: ' + key)
  const doc = opts.input ? readJson(readFileSync(opts.input)) : mod.document
  const edit = {
    path: opts.path,
    value:
      opts.value === undefined
        ? 'Final cut'
        : (parseJson(opts.value) as import('../src/engine.ts').Scalar),
  }
  const result = replay(writer, doc, edit, opts.ignore)
  if (result.status === 'inconclusive') {
    if (opts.json) console.log(JSON.stringify(result))
    else console.error('INCONCLUSIVE', result.reason)
    return 2
  }
  const reduction = opts.reduce ? reduce(writer, result) : null
  const output = reduction?.report ?? result
  if (opts.out) {
    const path = relative(dirname(resolve(opts.out)), file).replaceAll(
      '\\',
      '/',
    )
    const src = testSource(
      output,
      path.startsWith('../') ? path : './' + path,
      key,
    )
    writeFileSync(opts.out, src, { flag: 'wx', mode: 0o600 })
  }
  if (opts.json) console.log(JSON.stringify({ ...result, reduction }))
  else {
    console.log(
      result.status.toUpperCase(),
      edit.path,
      result.applied ? 'applied' : 'missed',
      result.reopens ? '· schema accepted' : '· schema rejected',
    )
    for (const c of result.changes) console.log(' ', c.kind, c.path)
    if (result.ignored.length)
      console.log('Ignored:', result.ignored.join(', '))
    if (reduction)
      console.log(
        'Reduced fixture:',
        Buffer.byteLength(JSON.stringify(result.original)),
        '→',
        Buffer.byteLength(JSON.stringify(output.original)),
        'bytes in',
        reduction.attempts,
        'attempts',
      )
    if (opts.out) console.log('Wrote', opts.out)
  }
  return result.status === 'fail' ? 1 : 0
}
run()
  .then((code) => {
    process.exitCode = code
  })
  .catch((error) => {
    if (process.argv.slice(2).includes('--json'))
      console.log(
        JSON.stringify({
          status: 'inconclusive',
          reason: 'Check the input, adapter and output path.',
        }),
      )
    else
      console.error(
        'INCONCLUSIVE',
        error instanceof Error ? error.message : 'Unknown error',
      )
    process.exitCode = 2
  })
