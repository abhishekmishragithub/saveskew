// Run with Node 24 from the repository root:
// node cli/versions.ts examples/yaml-releases.ts
// Use these historical packages only with the generated labels below.
import baseline from 'js-yaml-327/dist/js-yaml.js'
import affected from 'js-yaml-330/dist/js-yaml.js'
import stillAffected from 'js-yaml-331/dist/js-yaml.js'
import fixed from 'js-yaml-340/dist/js-yaml.js'
import type { Adapter } from '../src/engine.ts'

function adapter(yaml: typeof baseline): Adapter {
  return {
    valid: (doc) =>
      !!doc &&
      typeof doc === 'object' &&
      'title' in doc &&
      typeof doc.title === 'string' &&
      'template' in doc &&
      typeof doc.template === 'string',
    read: (doc) => doc,
    save: (doc, _view, edit) => {
      const bytes = yaml.safeDump({ ...doc, title: edit.value })
      return yaml.safeLoad(bytes)
    },
  }
}

export const versions = [
  { version: '3.2.7', adapter: adapter(baseline) },
  { version: '3.3.0', adapter: adapter(affected) },
  { version: '3.3.1', adapter: adapter(stillAffected) },
  { version: '3.4.0', adapter: adapter(fixed) },
]

export const cases = [0, 2].map((margin) => ({
  id: 'margin-' + margin,
  document: {
    title: 'Draft',
    template: '\n'.repeat(margin) + 'SHIP TO\nNorth Pier',
  },
  edit: { path: '/title', value: 'Dispatch' },
}))
