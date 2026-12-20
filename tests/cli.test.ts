import { test, expect } from 'vitest'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, unlinkSync, rmdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const run = (...params: string[]) =>
  spawnSync(process.execPath, ['cli/main.ts', 'examples/video.ts', ...params], {
    encoding: 'utf8',
  })
test('distinct statuses for loss, success and unsupported edit', () => {
  const fail = run('--json', '--reduce')
  expect(fail.status).toBe(1)
  expect(JSON.parse(fail.stdout).reduction.report.changes[0].path).toEqual(
    '/tracks/0/captions',
  )
  expect(run('--fixed').status).toBe(0)
  expect(run('--path', '/missing').status).toBe(2)
})
test('export uses the real adapter and never overwrites another file', () => {
  const dir = mkdtempSync(join(tmpdir(), 'saveskew-'))
  const file = join(dir, 'check.test.ts')
  try {
    expect(run('--out', file).status).toBe(1)
    const text = readFileSync(file, 'utf8')
    expect(text).toContain('writer.save(')
    expect(run('--fixed', '--out', file).status).toBe(2)
    expect(readFileSync(file, 'utf8')).toBe(text)
  } finally {
    unlinkSync(file)
    rmdirSync(dir)
  }
})
