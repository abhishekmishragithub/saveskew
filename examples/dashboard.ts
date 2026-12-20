import { z } from 'zod'
import type { Adapter } from '../src/engine.ts'

const widget = z.object({ id: z.string(), metric: z.string() })
const legacy = z.object({
  title: z.string().trim().min(1),
  widgets: z.array(widget).min(1),
})
export const current = legacy.extend({
  widgets: z
    .array(
      widget.extend({
        filter: z
          .object({ region: z.string(), includeTrials: z.boolean() })
          .optional(),
      }),
    )
    .min(1),
})
export const document = {
  title: 'Weekly sales',
  widgets: [
    {
      id: 'revenue',
      metric: 'Revenue',
      filter: { region: 'Europe', includeTrials: false },
    },
    { id: 'demo', metric: 'Demos' },
  ],
}
export const adapter: Adapter = {
  valid: (data) => current.safeParse(data).success,
  read: (data) => legacy.parse(data),
  save: (_original, view, edit) => ({
    ...legacy.parse(view),
    title: edit.value,
  }),
}
export const fixed: Adapter = {
  ...adapter,
  save: (original, _view, edit) => ({ ...original, title: edit.value }),
}
