// JSON.parse normally rounds numeric identifiers and silently keeps the last duplicate key.
// Check tokens in the already syntax-checked input before trusting the parsed tree.
function decimal(token: string) {
  const [base, exponent = '0'] = token.toLowerCase().split('e')
  const [whole, fraction = ''] = base!.replace(/^-/, '').split('.')
  const digits = (whole! + fraction).replace(/^0+/, '')
  if (!digits) return '0'
  const core = digits.replace(/0+$/, '')
  return (
    core +
    'e' +
    (Number(exponent) - fraction.length + digits.length - core.length)
  )
}

export function parseJson(text: string): unknown {
  let result: unknown
  try {
    result = JSON.parse(text)
  } catch {
    throw Error('Invalid JSON syntax.')
  }
  const stack: Set<string>[] = []
  for (const match of text.matchAll(
    /"(?:[^"\\]|\\.)*"\s*:?|[{}\[\]]|-?\d+(?:\.\d+)?(?:[Ee][+-]?\d+)?/g,
  )) {
    const token = match[0]
    if (token === '{' || token === '[') {
      if (stack.length >= 65) throw Error('Document exceeds 64 levels.')
      stack.push(new Set())
    } else if (token === '}' || token === ']') stack.pop()
    else if (token.endsWith(':')) {
      const key = JSON.parse(token.slice(0, -1))
      const seen = stack.at(-1)!
      if (seen.has(key)) throw Error('Duplicate JSON key. Use unique keys.')
      seen.add(key)
    } else if (!token.startsWith('"')) {
      if (token.length > 128)
        throw Error('Numeric literal exceeds 128 characters.')
      const n = Number(token)
      if (
        !Number.isFinite(n) ||
        (Number.isInteger(n) && !Number.isSafeInteger(n)) ||
        decimal(token) !== decimal(String(n))
      )
        throw Error(
          'Number would lose precision. Store long identifiers as strings.',
        )
    }
  }
  return result
}
export function readJson(bytes: Uint8Array) {
  let source: string
  try {
    source = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw Error('Expected UTF-8 text.')
  }
  return parseJson(source)
}
