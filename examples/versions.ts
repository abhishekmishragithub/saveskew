import { adapter, fixed, document } from './video.ts'

export const versions = [
  { version: 'baseline', adapter: fixed },
  { version: 'overwrite', adapter },
  { version: 'candidate', adapter: fixed },
]

export const cases = [
  { id: 'captioned', document, edit: { path: '/title', value: 'Final cut' } },
  {
    id: 'legacy',
    document: { title: 'Older project', tracks: [{ id: 'opening' }] },
    edit: { path: '/title', value: 'Final cut' },
  },
]
