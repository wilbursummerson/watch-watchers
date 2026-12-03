import { describe, expect, it } from 'vitest'
import { NEW_PAIRING, activePairingIds, parseCrm } from '../src/state/crm.ts'

describe('parseCrm', () => {
  it.each([null, '', 'not json', 'null', '{}'])('starts empty from %j', (raw) => {
    expect(parseCrm(raw)).toEqual({ pairings: {}, dealers: {} })
  })

  it('keeps the half that was saved', () => {
    const dealers = { sam: { tags: ['trusted'], notes: 'Pays fast' } }
    expect(parseCrm(JSON.stringify({ dealers }))).toEqual({ pairings: {}, dealers })
  })
})

describe('activePairingIds', () => {
  it('keeps pairings with a stage, a note or an agreed price', () => {
    const pairings = {
      untouched: NEW_PAIRING,
      moved: { ...NEW_PAIRING, stage: 'Contacted' as const },
      noted: { ...NEW_PAIRING, notes: 'Call Monday' },
      priced: { ...NEW_PAIRING, agreedPrice: 6000 },
    }
    expect([...activePairingIds({ pairings, dealers: {} })]).toEqual(['moved', 'noted', 'priced'])
  })
})
