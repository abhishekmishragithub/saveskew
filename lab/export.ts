import type { Investigation } from './yaml.ts'

// Run the same assertion against the npm package entry points, independent of SaveSkew.
export function regressionFile(report: Investigation) {
  const dependencies = Object.fromEntries(
    report.matrix.map((row) => [
      row.writer,
      'js-yaml-' + row.writer.replaceAll('.', ''),
    ]),
  )
  return [
    '// Save in the SaveSkew root. Run npm ci --ignore-scripts, then node label-check.cjs <version>.',
    "const assert = require('node:assert/strict')",
    'const packages = ' + JSON.stringify(dependencies, null, 2),
    'const version = process.argv[2]',
    "if (!Object.hasOwn(packages, version)) throw Error('Choose ' + Object.keys(packages).join(', '))",
    'const yaml = require(packages[version])',
    'const original = ' + JSON.stringify(report.original),
    'const expected = ' + JSON.stringify(report.expected),
    'const wire = yaml.safeDump({...original, title:expected.title})',
    'const reopened = yaml.safeLoad(wire)',
    'assert.deepStrictEqual(reopened, expected)',
    "console.log('PASS', version, 'preserved the template')",
    '',
  ].join('\n')
}
