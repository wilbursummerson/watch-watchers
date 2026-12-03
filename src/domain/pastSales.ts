import wjsJewellers from '../../data/wjs-jewellers.csv?raw'
import type { OwnedWatch } from './owned.ts'
import { readStockCsv } from './ownedCsv.ts'

/** Sales a dealer made that are no longer in the chats. Kept out of market figures: they are old asking prices. */
export interface PastSales {
  /** Other names search should find the dealer by. */
  aliases: string[]
  source: string
  watches: OwnedWatch[]
}

function readSales(csv: string): OwnedWatch[] {
  let row = 0
  return readStockCsv(csv, [], () => `past-${(row += 1)}`).watches
}

const BY_DEALER = new Map<string, PastSales>([
  [
    'wilbur',
    {
      aliases: ['Wilbur Summerson', 'WJS Jewellers', 'wjs.jewellers'],
      source: 'wjs.jewellers on Instagram',
      watches: readSales(wjsJewellers),
    },
  ],
])

export const pastSalesOf = (dealerKey: string): PastSales | undefined => BY_DEALER.get(dealerKey)
