import { parseAmount } from '../parse/amount.ts'
import { NEW_OWNED, OWNED_STATUSES, completeIdentity, type OwnedWatch } from './owned.ts'
import type { SetKind } from './types.ts'

const COLUMNS = [
  'id',
  'ref',
  'brand',
  'model',
  'year',
  'set',
  'unworn',
  'cost',
  'ask',
  'bought on',
  'bought from',
  'status',
  'sold price',
  'sold on',
  'notes',
] as const
type ColumnName = (typeof COLUMNS)[number]

const SET_NAMES: Record<SetKind, string> = { full: 'full set', partial: 'card or box', watch: 'watch only' }

/** Handles quoted cells, doubled quotes and line breaks inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const source = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n')
  for (let at = 0; at < source.length; at += 1) {
    const char = source[at]
    if (quoted) {
      if (char === '"' && source[at + 1] === '"') {
        cell += '"'
        at += 1
      } else if (char === '"') quoted = false
      else cell += char
    } else if (char === '"') quoted = true
    else if (char === ',' || char === '\n') {
      row.push(cell)
      cell = ''
      if (char === '\n') {
        rows.push(row)
        row = []
      }
    } else cell += char
  }
  if (cell !== '' || row.length > 0) rows.push([...row, cell])
  return rows.filter((cells) => cells.some((value) => value.trim() !== ''))
}

/** Accepts 2026-11-30 and 30/11/2026. Undefined means the text is not a real date. */
function readDate(text: string): string | null | undefined {
  if (text === '') return null
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
  const uk = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text)
  const parts = iso ? [iso[1], iso[2], iso[3]] : uk ? [uk[3], uk[2], uk[1]] : null
  if (!parts) return undefined
  const value = parts.map((part) => (part ?? '').padStart(2, '0')).join('-')
  const parsed = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value) ? value : undefined
}

function readSet(text: string): SetKind | null | undefined {
  if (text === '') return null
  const entry = Object.entries(SET_NAMES).find(([kind, name]) => kind === text || name === text)
  return entry ? (entry[0] as SetKind) : undefined
}

export interface CsvImport {
  watches: OwnedWatch[]
  errors: string[]
}

/** Bad rows are reported and left out, so a typo never turns into a wrong price. */
export function readStockCsv(text: string, existing: OwnedWatch[], newId: () => string): CsvImport {
  const [header, ...rows] = parseCsv(text)
  const names = (header ?? []).map((name) => name.trim().toLowerCase())
  if (!names.includes('ref') && !names.includes('model')) {
    return { watches: [], errors: ['The first row needs column names, including “ref” or “model”.'] }
  }
  const result: CsvImport = { watches: [], errors: [] }
  for (const [index, cells] of rows.entries()) {
    const get = (column: ColumnName) => (cells[names.indexOf(column)] ?? '').trim()
    const problems: string[] = []
    const check = <T>(column: ColumnName, value: T | undefined): T | null => {
      if (value === undefined) problems.push(`${column} “${get(column)}”`)
      return value ?? null
    }
    const amount = (column: ColumnName) => check(column, get(column) === '' ? null : (parseAmount(get(column)) ?? undefined))
    const year = get('year')
    const status = get('status').toLowerCase()
    const previous = existing.find((watch) => watch.id === get('id'))

    const watch: OwnedWatch = {
      ...NEW_OWNED,
      ...completeIdentity(get('ref'), get('brand'), get('model')),
      id: previous?.id ?? newId(),
      photoIds: previous?.photoIds ?? [],
      demo: previous?.demo ?? false,
      year: check('year', year === '' ? null : /^(19|20)\d{2}$/.test(year) ? Number(year) : undefined),
      set: check('set', readSet(get('set').toLowerCase())),
      unworn: /^(yes|y|true|1|unworn)$/i.test(get('unworn')),
      cost: amount('cost'),
      ask: amount('ask'),
      acquiredOn: check('bought on', readDate(get('bought on'))),
      boughtFrom: get('bought from'),
      status: check('status', status === '' ? 'In stock' : OWNED_STATUSES.find((s) => s.toLowerCase() === status)) ?? 'In stock',
      soldPrice: amount('sold price'),
      soldOn: check('sold on', readDate(get('sold on'))),
      notes: get('notes'),
    }
    if (!watch.ref && !watch.model) problems.push('no ref or model')
    if (problems.length > 0) result.errors.push(`Row ${index + 2} was skipped: ${problems.join(', ')}.`)
    else result.watches.push(watch)
  }
  return result
}

const quote = (value: string) => (/[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value)

/** The same columns the import reads, so the file works as a template and a backup. */
export function writeStockCsv(watches: OwnedWatch[]): string {
  const rows = watches.map((watch) => {
    const cells: Record<ColumnName, string | number | null> = {
      id: watch.id,
      ref: watch.ref,
      brand: watch.brand,
      model: watch.model,
      year: watch.year,
      set: watch.set && SET_NAMES[watch.set],
      unworn: watch.unworn ? 'yes' : 'no',
      cost: watch.cost,
      ask: watch.ask,
      'bought on': watch.acquiredOn,
      'bought from': watch.boughtFrom,
      status: watch.status,
      'sold price': watch.soldPrice,
      'sold on': watch.soldOn,
      notes: watch.notes,
    }
    return COLUMNS.map((column) => quote(String(cells[column] ?? ''))).join(',')
  })
  return [COLUMNS.join(','), ...rows].join('\n') + '\n'
}
