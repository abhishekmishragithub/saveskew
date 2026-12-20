import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { scanReleases } from '../src/releases.ts'

async function check() {
  const [module, ...rest] = process.argv.slice(2)
  if (!module || rest.length)
    throw Error('Usage: node cli/versions.ts ./trusted-suite.ts')
  const { versions, cases } = await import(pathToFileURL(resolve(module)).href)
  const report = scanReleases(versions, cases)
  console.log(JSON.stringify(report, null, 2))
  // A broken historical version is allowed. Only the candidate gates the release.
  const last = report.runs.at(-1)!
  return last.failed ? 1 : last.inconclusive ? 2 : 0
}
check()
  .then((code) => {
    process.exitCode = code
  })
  .catch((error) => {
    console.error(error instanceof Error ? error.message : 'Cannot load suite')
    process.exitCode = 2
  })
