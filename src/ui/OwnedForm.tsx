import { useState, type FormEvent, type ReactNode } from 'react'
import { NEW_OWNED, OWNED_STATUSES, completeIdentity, isoDate, type OwnedStatus, type OwnedWatch } from '../domain/owned.ts'
import type { SetKind } from '../domain/types.ts'
import { parseAmount } from '../parse/amount.ts'
import { deletePhotos, savePhotos } from '../state/ownedPhotos.ts'
import { newStockId, saveWatches } from '../state/ownedStock.ts'
import { OwnedThumb } from './OwnedPhoto.tsx'
import { setLabel } from './format.ts'

const SETS: SetKind[] = ['full', 'partial', 'watch']

/** Everything typed stays text until it is saved. */
function toDraft(watch: Omit<OwnedWatch, 'id'>) {
  const text = (value: number | string | null) => (value === null ? '' : String(value))
  return {
    ref: text(watch.ref),
    brand: watch.brand,
    model: watch.model,
    year: text(watch.year),
    set: text(watch.set),
    unworn: watch.unworn,
    cost: text(watch.cost),
    ask: text(watch.ask),
    acquiredOn: text(watch.acquiredOn),
    boughtFrom: watch.boughtFrom,
    status: watch.status,
    soldPrice: text(watch.soldPrice),
    soldOn: text(watch.soldOn),
    notes: watch.notes,
    photoIds: watch.photoIds,
  }
}

type Draft = ReturnType<typeof toDraft>

function readDraft(draft: Draft): { fields: Omit<OwnedWatch, 'id' | 'demo'>; problems: string[] } {
  const problems: string[] = []
  const amount = (label: string, text: string) => {
    const value = parseAmount(text)
    if (text.trim() !== '' && value === null) problems.push(`${label} should be an amount such as 12500 or 12.5k.`)
    return value
  }
  const identity = completeIdentity(draft.ref, draft.brand, draft.model)
  if (!identity.ref && !identity.model) problems.push('Enter a ref or a model.')
  if (draft.year && !/^(19|20)\d{2}$/.test(draft.year)) problems.push('Year should be four digits, such as 2022.')
  const sold = draft.status === 'Sold'
  if (sold && draft.acquiredOn && draft.soldOn && draft.soldOn < draft.acquiredOn) {
    problems.push('The sale date is before the date you bought it.')
  }
  const fields = {
    ...identity,
    year: draft.year ? Number(draft.year) : null,
    set: (draft.set || null) as SetKind | null,
    unworn: draft.unworn,
    cost: amount('Cost', draft.cost),
    ask: amount('Asking price', draft.ask),
    acquiredOn: draft.acquiredOn || null,
    boughtFrom: draft.boughtFrom.trim(),
    status: draft.status,
    soldPrice: sold ? amount('Sold price', draft.soldPrice) : null,
    soldOn: sold ? draft.soldOn || null : null,
    notes: draft.notes.trim(),
    photoIds: draft.photoIds,
  }
  return { fields, problems }
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      {label}
      {children}
    </label>
  )
}

interface Props {
  watch: OwnedWatch | null
  onSaved: (id: string) => void
}

export function OwnedForm({ watch, onSaved }: Props) {
  const today = isoDate(Date.now())
  const [draft, setDraft] = useState<Draft>(() => toDraft(watch ?? { ...NEW_OWNED, acquiredOn: today }))
  const [files, setFiles] = useState<File[]>([])
  const [problems, setProblems] = useState<string[]>([])
  const [state, setState] = useState<'editing' | 'saving' | 'saved'>('editing')

  const set = (change: Partial<Draft>) => {
    setDraft((current) => ({ ...current, ...change }))
    setState('editing')
  }
  const text = (key: 'ref' | 'brand' | 'model' | 'year' | 'cost' | 'ask' | 'acquiredOn' | 'boughtFrom' | 'soldPrice' | 'soldOn') => ({
    value: draft[key],
    onChange: (event: { target: { value: string } }) => set({ [key]: event.target.value }),
  })

  const save = async (event: FormEvent) => {
    event.preventDefault()
    const { fields, problems: found } = readDraft(draft)
    setProblems(found)
    if (found.length > 0) return
    setState('saving')
    let added: string[] = []
    try {
      added = await savePhotos(files)
      const photoIds = [...fields.photoIds, ...added]
      const id = watch?.id ?? newStockId()
      saveWatches([{ ...fields, photoIds, id, demo: watch?.demo ?? false }])
      void deletePhotos((watch?.photoIds ?? []).filter((photo) => !photoIds.includes(photo)))
      setDraft(toDraft({ ...fields, photoIds, demo: false }))
      setFiles([])
      setState('saved')
      onSaved(id)
    } catch (error) {
      void deletePhotos(added)
      setState('editing')
      setProblems([`Not saved. ${error instanceof Error ? error.message : 'The browser refused to store it.'}`])
    }
  }

  return (
    <form className="stack" onSubmit={(event) => void save(event)}>
      <div className="form-grid">
        <Field label="Ref">
          <input
            {...text('ref')}
            placeholder="126610LN"
            onBlur={() => {
              const { ref, brand, model } = completeIdentity(draft.ref, draft.brand, draft.model)
              if (ref) set({ ref, brand, model })
            }}
          />
        </Field>
        <Field label="Year">
          <input inputMode="numeric" {...text('year')} />
        </Field>
        <Field label="Brand">
          <input {...text('brand')} />
        </Field>
        <Field label="Model">
          <input {...text('model')} />
        </Field>
        <Field label="Set">
          <select value={draft.set} onChange={(event) => set({ set: event.target.value })}>
            <option value="">Not stated</option>
            {SETS.map((kind) => (
              <option key={kind} value={kind}>
                {setLabel(kind)}
              </option>
            ))}
          </select>
        </Field>
        <label className="check form-check">
          <input type="checkbox" checked={draft.unworn} onChange={(event) => set({ unworn: event.target.checked })} />
          Unworn
        </label>
        <Field label="Cost (£)">
          <input inputMode="decimal" {...text('cost')} />
        </Field>
        <Field label="Asking price (£)">
          <input inputMode="decimal" {...text('ask')} />
        </Field>
        <Field label="Bought on">
          <input type="date" max={today} {...text('acquiredOn')} />
        </Field>
        <Field label="Bought from">
          <input {...text('boughtFrom')} />
        </Field>
        <Field label="Status">
          <select
            value={draft.status}
            onChange={(event) => {
              const status = event.target.value as OwnedStatus
              const sale = status === 'Sold' ? { soldPrice: draft.soldPrice || draft.ask, soldOn: draft.soldOn || today } : {}
              set({ status, ...sale })
            }}
          >
            {OWNED_STATUSES.map((status) => (
              <option key={status}>{status}</option>
            ))}
          </select>
        </Field>
        {draft.status === 'Sold' && (
          <>
            <Field label="Sold price (£)">
              <input inputMode="decimal" {...text('soldPrice')} />
            </Field>
            <Field label="Sold on">
              <input type="date" max={today} {...text('soldOn')} />
            </Field>
          </>
        )}
      </div>
      <Field label="Notes">
        <textarea rows={3} value={draft.notes} onChange={(event) => set({ notes: event.target.value })} />
      </Field>
      <Field label="Add photos">
        <input
          type="file"
          accept="image/*"
          multiple
          onChange={(event) => {
            const picked = [...(event.target.files ?? [])]
            event.target.value = ''
            setFiles((current) => [...current, ...picked])
            setState('editing')
          }}
        />
      </Field>
      {(draft.photoIds.length > 0 || files.length > 0) && (
        <ul className="photo-edit">
          {draft.photoIds.map((id, index) => (
            <li key={id}>
              <OwnedThumb id={id} />
              <button
                type="button"
                className="link"
                aria-label={`Remove photo ${index + 1}`}
                onClick={() => set({ photoIds: draft.photoIds.filter((photo) => photo !== id) })}
              >
                Remove
              </button>
            </li>
          ))}
          {files.map((file, index) => (
            <li key={`${file.name}-${index}`}>
              <span className="note">{file.name}</span>
              <button
                type="button"
                className="link"
                aria-label={`Remove ${file.name}`}
                onClick={() => setFiles((current) => current.filter((_, position) => position !== index))}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      {problems.length > 0 && (
        <div className="error" role="alert">
          {problems.map((problem) => (
            <p key={problem}>{problem}</p>
          ))}
        </div>
      )}
      <div className="row">
        <button type="submit" className="button-primary" disabled={state === 'saving'}>
          {state === 'saving' ? 'Saving…' : watch ? 'Save changes' : 'Add to my stock'}
        </button>
        <span className="muted" role="status">
          {state === 'saved' ? 'Saved in this browser' : ''}
        </span>
      </div>
    </form>
  )
}
