import { z } from 'zod'
import type { Adapter } from '../src/engine.ts'

const clip = z.object({
  id: z.string(),
  durationMs: z.number().int().positive().optional(),
})
const caption = z
  .object({
    startMs: z.number().int().nonnegative(),
    endMs: z.number().int().positive(),
    text: z.string().trim().min(1),
  })
  .refine((c) => c.startMs < c.endMs)
const legacy = z.object({
  title: z.string().trim().min(1),
  tracks: z.array(clip).min(1),
  author: z.string().optional(),
})
export const current = legacy.extend({
  tracks: z
    .array(clip.extend({ captions: z.array(caption).optional() }))
    .min(1),
})
export const document = {
  title: 'North Coast',
  author: 'Field Studio',
  tracks: [
    {
      id: 'opening',
      durationMs: 12000,
      captions: [
        { startMs: 0, endMs: 4000, text: 'The fog lifted just before dawn.' },
        {
          startMs: 4000,
          endMs: 8000,
          text: 'For a moment, the coast was still.',
        },
        { startMs: 8000, endMs: 12000, text: 'Then the lighthouse went dark.' },
      ],
    },
    { id: 'credits', durationMs: 2400 },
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
