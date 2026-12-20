// Save in the SaveSkew root. Run npm ci --ignore-scripts, then node label-check.cjs <version>.
const assert = require('node:assert/strict')
const packages = {
  "3.2.7": "js-yaml-327",
  "3.3.0": "js-yaml-330",
  "3.3.1": "js-yaml-331",
  "3.4.0": "js-yaml-340",
  "3.4.1": "js-yaml-341"
}
const version = process.argv[2]
if (!Object.hasOwn(packages, version)) throw Error('Choose ' + Object.keys(packages).join(', '))
const yaml = require(packages[version])
const original = {"title":"Draft","template":"\n\nSHIP TO\nNorth Pier\nBay 04"}
const expected = {"title":"Dispatch","template":"\n\nSHIP TO\nNorth Pier\nBay 04"}
const wire = yaml.safeDump({...original, title:expected.title})
const reopened = yaml.safeLoad(wire)
assert.deepStrictEqual(reopened, expected)
console.log('PASS', version, 'preserved the template')
