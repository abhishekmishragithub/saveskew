import { parseJson, readJson } from '../src/input.ts'
import { lstat, readFile, readdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { replay, type Adapter, type Edit } from '../src/engine.ts'

const MAX_FILES = 100
const MAX_BYTES = 1024 * 1024

export type BatchFile = {
  file: string
  status: 'pass' | 'fail' | 'inconclusive'
  paths: string[]
}

export type BatchReport = {
  total: number
  passed: number
  failed: number
  inconclusive: number
  files: BatchFile[]
}

async function checkFile(
  adapter: Adapter,
  path: string,
  file: string,
  edit: Edit,
): Promise<BatchFile> {
  try {
    const info = await lstat(path)
    if (!info.isFile() || info.size > MAX_BYTES)
      return { file, status: 'inconclusive', paths: [] }
    const bytes = await readFile(path)
    if (bytes.byteLength > MAX_BYTES)
      return { file, status: 'inconclusive', paths: [] }
    const result = replay(adapter, readJson(bytes), edit)
    if (result.status === 'inconclusive')
      return { file, status: 'inconclusive', paths: [] }
    const paths = result.changes.map((change) => change.path)
    if (!result.applied) paths.push(result.edit.path)
    return { file, status: result.status, paths }
  } catch {
    return { file, status: 'inconclusive', paths: [] }
  }
}

export async function checkDirectory(
  adapter: Adapter,
  directory: string,
  edit: Edit,
): Promise<BatchReport> {
  const files = (await readdir(directory, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
    .map((entry) => entry.name)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
  if (files.length === 0) throw Error('No regular .json fixtures found')
  if (files.length > MAX_FILES)
    throw Error('More than ' + MAX_FILES + ' .json fixtures found')
  const report: BatchReport = {
    total: files.length,
    passed: 0,
    failed: 0,
    inconclusive: 0,
    files: [],
  }
  for (const file of files) {
    const result = await checkFile(adapter, join(directory, file), file, edit)
    report.files.push(result)
    if (result.status === 'pass') report.passed++
    else if (result.status === 'fail') report.failed++
    else report.inconclusive++
  }
  return report
}

const usage =
  'Usage: node cli/batch.ts <trusted-adapter.ts> <directory> <pointer> <value> [--fixed]'

function parseCli() {
  try {
    return parseArgs({
      allowPositionals: true,
      options: { fixed: { type: 'boolean' } },
    })
  } catch {
    return null
  }
}

async function run() {
  const parsed = parseCli()
  if (!parsed || parsed.positionals.length !== 4) {
    console.error(usage)
    return 2
  }
  const { values: opts, positionals } = parsed
  const adapterPath = resolve(positionals[0]!)
  const directory = positionals[1]!
  const path = positionals[2]!
  const edit: Edit = {
    path,
    value: parseJson(positionals[3]!) as Edit['value'],
  }
  const mod = await import(pathToFileURL(adapterPath).href)
  const key = opts.fixed ? 'fixed' : 'adapter'
  const writer = mod[key] as Adapter | undefined
  if (!writer) throw Error('Missing adapter export')
  const report = await checkDirectory(writer, directory, edit)
  console.log(JSON.stringify(report))
  return report.failed ? 1 : report.inconclusive ? 2 : 0
}

const invokedDirectly =
  process.argv[1] !== undefined &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url

if (invokedDirectly) {
  run()
    .then((code) => {
      process.exitCode = code
    })
    .catch(() => {
      console.error('INCONCLUSIVE')
      process.exitCode = 2
    })
}
