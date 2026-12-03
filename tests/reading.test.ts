import { describe, expect, it } from 'vitest'
import { classify, findSet, findYear, isUnworn } from '../src/parse/classify.ts'
import { firstPrice } from '../src/parse/prices.ts'
import { identifyWatches } from '../src/parse/refs.ts'

describe('firstPrice', () => {
  it.each([
    ['£8,500 wire', 8500],
    ['£8 wire', 8000],
    ['£56.5 🔌', 56500],
    ['£6,9 wire', 6900],
    ['£10.250🔌', 10250],
    ['£17’950', 17950],
    ['£6,000.00', 6000],
    ['1450£ reduce', 1450],
    ['full set £12.5k', 12500],
    ['Full set brand new 9k 🔌', 9000],
    ['126500LN 2023 £22,750', 22750],
    ['£250', 250],
    ['£10600 🔌 £10800 🍷', 10600],
  ])('reads %s', (text, gbp) => {
    expect(firstPrice(text)?.gbp).toBe(gbp)
  })

  it('ignores gold purity, years and retail prices', () => {
    expect(firstPrice('18k yellow gold 2022')).toBeNull()
    expect(firstPrice('RRP £9000')).toBeNull()
  })

  it('converts other currencies and keeps the original', () => {
    expect(firstPrice('Fixed price 1000 euro')).toEqual({ amount: 1000, currency: 'EUR', gbp: 870 })
  })
})

describe('identifyWatches', () => {
  const refs = (text: string) => identifyWatches(text).map((w) => w.ref)

  it('reads Rolex refs with joined, spaced and lower-case suffixes', () => {
    expect(refs('126710blro 2022')).toEqual(['126710BLRO'])
    expect(refs('126710 BLNR')).toEqual(['126710BLNR'])
  })

  it('does not read "white tag" as TAG Heuer', () => {
    const rolex = identifyWatches('- 126334 - Watch card white tag - £9,500')[0]
    expect(rolex).toMatchObject({ brand: 'Rolex', family: 'Datejust 41' })
    expect(identifyWatches('Ladies Tag Heuer £750')[0]?.brand).toBe('TAG Heuer')
  })

  it('never takes a price or a year as a ref', () => {
    expect(refs('Rolex Datejust £16233 from 2019')).toEqual([null])
  })

  it('falls back to nicknames only when no ref is written', () => {
    expect(identifyWatches('Batgirl 2020 £12,500')[0]).toMatchObject({ ref: '126710BLNR', refInferred: true })
    expect(identifyWatches('Hulk 116610LV')).toHaveLength(1)
  })

  it('reads other brands', () => {
    expect(refs('210.30.42.20.03.001 Blue Seamaster')).toEqual(['210.30.42.20.03.001'])
    expect(refs('Cartier Ballon Bleu 42mm - W69012Z4 3765')).toEqual(['W69012Z4'])
    expect(refs('Cartier Cle 3847 2019')).toEqual(['3847'])
    expect(identifyWatches('- 79733N - 2025 £2,850')[0]?.brand).toBe('Tudor')
    expect(identifyWatches('5711/1R-001 2018+')[0]).toMatchObject({ brand: 'Patek Philippe', family: 'Nautilus' })
  })
})

describe('classify', () => {
  it.each([
    ['Sold', 'sold'],
    ['Sold?', 'sell'],
    ['Done 🤝', 'sold'],
    ['on hold', 'hold'],
    ['unhold', 'unhold'],
    ['WTB 126711CHNR', 'want'],
    ['Looking to buy; 116233', 'want'],
    ['Does anyone have a spare Explorer dial please', 'other'],
    ['126610LN £9500', 'sell'],
  ])('%s is %s', (text, expected) => {
    expect(classify(text)).toBe(expected)
  })
})

describe('attributes', () => {
  it('reads year, set and condition', () => {
    const at = new Date(2026, 5, 1).getTime()
    expect(findYear('unworn 08/2025 full set', at)).toBe(2025)
    expect(findYear('£2022 wire', at)).toBeNull()
    expect(findSet('2022 Full set minus box')).not.toBe('full')
    expect(findSet('box and papers')).toBe('full')
    expect(findSet('16613 naked')).toBe('watch')
    expect(isUnworn('brand new wood card')).toBe(true)
  })
})
