import { NEW_OWNED, isoDate, type OwnedWatch } from '../domain/owned.ts'
import { DAY } from '../domain/stats.ts'

type DemoWatch = Partial<OwnedWatch> & Pick<OwnedWatch, 'brand' | 'model'> & { heldFor: number; soldAgo?: number }

/** Invented watches, sellers and prices. The refs are real so they can be compared with the chats. */
const DEMO: DemoWatch[] = [
  { ref: '126334', brand: 'Rolex', model: 'Datejust 41', year: 2022, set: 'full', cost: 8900, ask: 9950, heldFor: 12, boughtFrom: 'Private client', notes: 'Blue dial, jubilee. Light marks on the clasp.' },
  { ref: '126610LN', brand: 'Rolex', model: 'Submariner', year: 2023, set: 'full', cost: 8750, ask: 9600, heldFor: 6, boughtFrom: 'Trade counter' },
  { ref: '126720VTNR', brand: 'Rolex', model: 'GMT-Master', year: 2024, set: 'full', unworn: true, cost: 11100, ask: 12250, heldFor: 19, boughtFrom: 'Auction', notes: 'Stickers on the clasp.' },
  { ref: '336934', brand: 'Rolex', model: 'Sky-Dweller', year: 2024, set: 'full', cost: 14600, ask: 16250, heldFor: 33, boughtFrom: 'Private client' },
  { ref: '116610LV', brand: 'Rolex', model: 'Submariner', year: 2016, set: 'partial', cost: 12400, ask: 13950, heldFor: 48, boughtFrom: 'Part exchange', notes: 'Card, no outer box.' },
  { ref: '126300', brand: 'Rolex', model: 'Datejust 41', year: 2021, set: 'full', cost: 6350, ask: 7250, heldFor: 9, boughtFrom: 'Trade counter', status: 'Reserved', notes: 'Deposit taken, collecting Saturday.' },
  { ref: '16233', brand: 'Rolex', model: 'Datejust 36', year: 1995, set: 'watch', cost: 3700, ask: 4500, heldFor: 71, boughtFrom: 'House clearance', notes: 'Needs a polish. Some bracelet stretch.' },
  { ref: '126711CHNR', brand: 'Rolex', model: 'GMT-Master', year: 2021, set: 'full', cost: 12300, ask: 13600, heldFor: 15, boughtFrom: 'Auction' },
  { ref: '210.30.42.20.03.001', brand: 'Omega', model: 'Seamaster', year: 2022, set: 'full', cost: 2950, ask: 3600, heldFor: 26, boughtFrom: 'Part exchange' },
  { ref: 'WSSA0018', brand: 'Cartier', model: 'Santos', year: 2021, set: 'full', cost: 4300, ask: 5250, heldFor: 21, boughtFrom: 'Private client', notes: 'Both straps included.' },
  { ref: '69173', brand: 'Rolex', model: 'Lady-Datejust', year: 1989, set: 'watch', cost: 2850, ask: 3650, heldFor: 54, soldAgo: 11, soldPrice: 3550, status: 'Sold', boughtFrom: 'House clearance' },
  { ref: '124300', brand: 'Rolex', model: 'Oyster Perpetual', year: 2022, set: 'full', cost: 5600, ask: 6400, heldFor: 30, soldAgo: 4, soldPrice: 6300, status: 'Sold', boughtFrom: 'Trade counter' },
]

export function demoStock(now: number): OwnedWatch[] {
  return DEMO.map(({ heldFor, soldAgo, ...watch }, index) => ({
    ...NEW_OWNED,
    ...watch,
    id: `demo-${index + 1}`,
    acquiredOn: isoDate(now - heldFor * DAY),
    soldOn: soldAgo === undefined ? null : isoDate(now - soldAgo * DAY),
    demo: true,
  }))
}
