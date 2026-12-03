import { buildDataset } from '../src/domain/dataset.ts'

export interface Line {
  day: number
  time?: string
  from: string
  text: string
  photos?: string[]
}

/** Builds an invented November 2026 chat in the iOS export format. */
export function chat(lines: Line[]): string {
  return lines
    .map(({ day, time = '10:00:00', from, text, photos = [] }) => {
      const media = photos.map((file) => `‎<attached: ${file}>`).join('')
      const body = [text, media].filter(Boolean).join(' ')
      return `[${String(day).padStart(2, '0')}/11/2026, ${time}] ${from}: ${body}`
    })
    .join('\n')
}

export const dataset = (groups: Record<string, Line[]>) =>
  buildDataset(Object.entries(groups).map(([group, lines]) => ({ group, text: chat(lines) })))
