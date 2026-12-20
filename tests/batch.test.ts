import { test, expect } from 'vitest'
import { spawnSync } from 'node:child_process'
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { checkDirectory } from '../cli/batch.ts'
import { expectedSave, type Adapter } from '../src/engine.ts'
import { adapter, document } from '../examples/video.ts'

const edit = { path: '/title', value: 'Final cut' }
const writer: Adapter = {
  valid: () => true,
  read: (source) => source,
  save: (source, _view, edit) => expectedSave(source, edit),
}
const writeJson = (path: string, value: unknown) =>
  writeFileSync(path, JSON.stringify(value))
const cli = (...params: string[]) =>
  spawnSync(process.execPath, ['cli/batch.ts', ...params], {
    encoding: 'utf8',
  })

async function inScratch(run: (directory: string) => Promise<void>) {
  const directory = mkdtempSync(join(tmpdir(), 'saveskew-batch-'))
  try {
    await run(directory)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
}

test('checks passing, failing and malformed documents', async () => {
  await inScratch(async (directory) => {
    writeJson(join(directory, 'pass.json'), {
      title: 'Draft',
      tracks: [{ id: 'opening', durationMs: 12000 }],
    })
    writeJson(join(directory, 'fail.json'), document)
    writeFileSync(
      join(directory, 'malformed.json'),
      '{"title":"SECRET-MALFORMED"',
    )
    writeJson(join(directory, 'invalid.json'), { title: 7 })
    const report = await checkDirectory(adapter, directory, edit)
    expect(report).toEqual({
      total: 4,
      passed: 1,
      failed: 1,
      inconclusive: 2,
      files: [
        { file: 'fail.json', status: 'fail', paths: ['/tracks/0/captions'] },
        { file: 'invalid.json', status: 'inconclusive', paths: [] },
        { file: 'malformed.json', status: 'inconclusive', paths: [] },
        { file: 'pass.json', status: 'pass', paths: [] },
      ],
    })
  })
})

test('summarizes unexpected paths and includes the intended path when missed', async () => {
  await inScratch(async (directory) => {
    const source = { title: 'Draft', keep: 'important', 'a/b~c': 'escaped' }
    writeJson(join(directory, 'fixture.json'), source)
    const missedAndChanged: Adapter = {
      ...writer,
      save: (input) => {
        const saved = structuredClone(input)
        delete saved.keep
        delete saved['a/b~c']
        return saved
      },
    }
    expect(await checkDirectory(missedAndChanged, directory, edit)).toEqual({
      total: 1,
      passed: 0,
      failed: 1,
      inconclusive: 0,
      files: [
        {
          file: 'fixture.json',
          status: 'fail',
          paths: ['/a~1b~0c', '/keep', '/title'],
        },
      ],
    })
    const changedOnly: Adapter = {
      ...writer,
      save: (input, _view, next) => {
        const saved = expectedSave(input, next)
        delete saved.keep
        delete saved['a/b~c']
        return saved
      },
    }
    expect(
      (await checkDirectory(changedOnly, directory, edit)).files[0]?.paths,
    ).toEqual(['/a~1b~0c', '/keep'])
    const missedOnly: Adapter = { ...writer, save: (input) => input }
    expect(
      (await checkDirectory(missedOnly, directory, edit)).files[0]?.paths,
    ).toEqual(['/title'])
  })
})

test('omits fixture values, documents and error text from reports', async () => {
  await inScratch(async (directory) => {
    writeJson(join(directory, 'loss.json'), {
      title: 'SECRET-TITLE',
      keep: 'SECRET-KEEP',
      'a/b~c': 'SECRET-PATH-VALUE',
    })
    writeFileSync(join(directory, 'broken.json'), '{"title":"SECRET-MALFORMED"')
    const lossy: Adapter = {
      ...writer,
      save: (input, _view, next) => {
        const saved = expectedSave(input, next)
        delete saved.keep
        return saved
      },
    }
    const report = await checkDirectory(lossy, directory, edit)
    const json = JSON.stringify(report)
    for (const value of [
      'SECRET-TITLE',
      'SECRET-KEEP',
      'SECRET-PATH-VALUE',
      'SECRET-MALFORMED',
      'Final cut',
      'original',
      'expected',
      'reason',
      'stack',
    ])
      expect(json).not.toContain(value)
    expect(Object.keys(report)).toEqual([
      'total',
      'passed',
      'failed',
      'inconclusive',
      'files',
    ])
    for (const entry of report.files)
      expect(Object.keys(entry)).toEqual(['file', 'status', 'paths'])
    const throwing: Adapter = {
      ...writer,
      save: () => {
        throw Error('SECRET-ERROR-TEXT')
      },
    }
    writeJson(join(directory, 'throws.json'), { title: 'SECRET-DOCUMENT' })
    const failed = await checkDirectory(throwing, directory, edit)
    const failedJson = JSON.stringify(failed)
    for (const value of [
      'SECRET-ERROR-TEXT',
      'SECRET-DOCUMENT',
      'SECRET-TITLE',
      'Error',
      'reason',
    ])
      expect(failedJson).not.toContain(value)
    expect(failed.files.find((entry) => entry.file === 'throws.json')).toEqual({
      file: 'throws.json',
      status: 'inconclusive',
      paths: [],
    })
  })
})

test('sorts filenames and ignores non-json, directories and symlinks', async () => {
  await inScratch(async (directory) => {
    for (const name of ['zeta.json', 'alpha.json', '10.json', '2.json'])
      writeJson(join(directory, name), { title: 'Draft' })
    mkdirSync(join(directory, 'nested.json'))
    writeJson(join(directory, 'nested.json', 'inside.json'), {
      title: 'Draft',
    })
    writeFileSync(join(directory, 'notes.txt'), '{}')
    symlinkSync('alpha.json', join(directory, 'link.json'))
    const report = await checkDirectory(writer, directory, edit)
    expect(report.total).toBe(4)
    expect(report.passed).toBe(4)
    expect(report.files.map((entry) => entry.file)).toEqual([
      '10.json',
      '2.json',
      'alpha.json',
      'zeta.json',
    ])
  })
})

test('rejects a directory with no regular JSON files', async () => {
  await inScratch(async (directory) => {
    await expect(checkDirectory(writer, directory, edit)).rejects.toThrow()
    mkdirSync(join(directory, 'folder.json'))
    writeJson(join(directory, 'folder.json', 'inside.json'), {
      title: 'Draft',
    })
    writeFileSync(join(directory, 'notes.txt'), '{}')
    symlinkSync('notes.txt', join(directory, 'link.json'))
    await expect(checkDirectory(writer, directory, edit)).rejects.toThrow()
  })
})

test('enforces the 100 fixture limit before loading files', async () => {
  await inScratch(async (root) => {
    const full = join(root, 'full')
    const over = join(root, 'over')
    mkdirSync(full)
    mkdirSync(over)
    let reads = 0
    const counting: Adapter = {
      ...writer,
      read: (source) => {
        reads++
        return source
      },
    }
    for (let i = 0; i < 100; i++) {
      const text = JSON.stringify({ title: 'Draft' })
      const name = String(i).padStart(3, '0') + '.json'
      writeFileSync(join(full, name), text)
      writeFileSync(join(over, name), text)
    }
    writeFileSync(join(over, '100.json'), JSON.stringify({ title: 'Draft' }))
    const report = await checkDirectory(counting, full, edit)
    expect(report).toMatchObject({
      total: 100,
      passed: 100,
      failed: 0,
      inconclusive: 0,
    })
    expect(reads).toBe(200)
    reads = 0
    await expect(checkDirectory(counting, over, edit)).rejects.toThrow()
    expect(reads).toBe(0)
  })
})

test('limits each fixture to 1 MiB and continues past oversized files', async () => {
  await inScratch(async (directory) => {
    const limit = 1024 * 1024
    const empty = JSON.stringify({ title: 'Draft', pad: '' })
    const exact = JSON.stringify({
      title: 'Draft',
      pad: 'x'.repeat(limit - Buffer.byteLength(empty)),
    })
    const over = JSON.stringify({
      title: 'Draft',
      pad: 'x'.repeat(limit),
    })
    expect(Buffer.byteLength(exact)).toBe(limit)
    expect(Buffer.byteLength(over)).toBeGreaterThan(limit)
    writeFileSync(join(directory, 'limit.json'), exact)
    writeFileSync(join(directory, 'over.json'), over)
    let reads = 0
    const counting: Adapter = {
      ...writer,
      read: (source) => {
        reads++
        return source
      },
    }
    const report = await checkDirectory(counting, directory, edit)
    expect(report).toEqual({
      total: 2,
      passed: 1,
      failed: 0,
      inconclusive: 1,
      files: [
        { file: 'limit.json', status: 'pass', paths: [] },
        { file: 'over.json', status: 'inconclusive', paths: [] },
      ],
    })
    expect(reads).toBe(2)
  })
})

test('CLI emits a JSON summary and returns status for each outcome', async () => {
  await inScratch(async (root) => {
    const fail = join(root, 'fail')
    const clean = join(root, 'clean')
    const bad = join(root, 'bad')
    const mixed = join(root, 'mixed')
    const empty = join(root, 'empty')
    for (const directory of [fail, clean, bad, mixed, empty])
      mkdirSync(directory)
    writeJson(join(fail, 'captions.json'), {
      ...document,
      title: 'SECRET-TITLE',
    })
    writeJson(join(clean, 'clean.json'), {
      title: 'Draft',
      tracks: [{ id: 'opening' }],
    })
    writeFileSync(join(bad, 'broken.json'), '{"title":')
    writeJson(join(mixed, 'captions.json'), document)
    writeFileSync(join(mixed, 'broken.json'), '{"title":')
    const mismatch = cli('examples/video.ts', fail, '/title', '"Final cut"')
    expect(mismatch.status).toBe(1)
    expect(JSON.parse(mismatch.stdout)).toMatchObject({
      total: 1,
      passed: 0,
      failed: 1,
      inconclusive: 0,
      files: [
        {
          file: 'captions.json',
          status: 'fail',
          paths: ['/tracks/0/captions'],
        },
      ],
    })
    expect(mismatch.stdout).not.toContain('SECRET-TITLE')
    const fixed = cli(
      'examples/video.ts',
      fail,
      '/title',
      '"Final cut"',
      '--fixed',
    )
    expect(fixed.status).toBe(0)
    expect(JSON.parse(fixed.stdout)).toMatchObject({
      passed: 1,
      failed: 0,
      inconclusive: 0,
    })
    const cleanRun = cli('examples/video.ts', clean, '/title', '"Final cut"')
    expect(cleanRun.status).toBe(0)
    const inconclusive = cli('examples/video.ts', bad, '/title', '"Final cut"')
    expect(inconclusive.status).toBe(2)
    expect(JSON.parse(inconclusive.stdout)).toMatchObject({
      total: 1,
      failed: 0,
      inconclusive: 1,
    })
    const mixedRun = cli('examples/video.ts', mixed, '/title', '"Final cut"')
    expect(mixedRun.status).toBe(1)
    expect(JSON.parse(mixedRun.stdout)).toMatchObject({
      total: 2,
      failed: 1,
      inconclusive: 1,
    })
    expect(
      cli('examples/video.ts', empty, '/title', '"Final cut"').status,
    ).toBe(2)
  })
})

test('importing the module does not execute the CLI', () => {
  const url = pathToFileURL(join(process.cwd(), 'cli/batch.ts')).href
  const result = spawnSync(
    process.execPath,
    ['--input-type=module', '--eval', `await import(${JSON.stringify(url)})`],
    { encoding: 'utf8' },
  )
  expect(result.status).toBe(0)
  expect(result.stdout).toBe('')
})
