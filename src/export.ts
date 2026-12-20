import type { Replay } from './engine.ts'

// JSON.parse retains literal "__proto__" keys. Never interpolate unquoted input into source.
const literal = (value: unknown) =>
  'JSON.parse(' + JSON.stringify(JSON.stringify(value)) + ')'
export function testSource(
  report: Replay,
  modulePath: string,
  name: 'adapter' | 'fixed' = 'adapter',
) {
  if (!modulePath.startsWith('./') && !modulePath.startsWith('../'))
    throw Error('Use a relative adapter path')
  if (report.ignored.length)
    throw Error('Export needs an exact comparison. Remove exclusions first.')
  return [
    "import { expect, test } from 'vitest'",
    'import { ' + name + ' as writer } from ' + JSON.stringify(modulePath),
    '',
    "test('the save applies only the requested edit', () => {",
    '  const input = ' + literal(report.original),
    '  const edit = ' + literal(report.edit),
    '  const expected = ' + literal(report.expected),
    '  expect(writer.valid(structuredClone(input))).toBe(true)',
    '  const view = writer.read(structuredClone(input))',
    '  const saved = writer.save(input, structuredClone(view), edit)',
    '  expect(writer.valid(structuredClone(saved))).toBe(true)',
    '  expect(saved).toStrictEqual(expected)',
    '})',
    '',
  ].join('\n')
}
