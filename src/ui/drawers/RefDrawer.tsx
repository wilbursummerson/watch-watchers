import type { Listing, RefStats } from '../../domain/types.ts'
import { useWorkspace } from '../../state/workspace.ts'
import { AskScatter } from '../charts/AskScatter.tsx'
import { DealerLink, Facts, Link, Section, StatusBadge, VersusMedian } from '../common.tsx'
import { DataTable, type Column } from '../DataTable.tsx'
import { NONE, ago, count, day, duration, money, percent, plural, setLabel, watchName } from '../format.ts'

const COLUMNS: Column<Listing>[] = [
  { key: 'posted', header: 'Last posted', sort: (l) => l.lastPosted, render: (l) => day(l.lastPosted) },
  { key: 'price', header: 'Ask', numeric: true, sort: (l) => l.price?.gbp ?? null, render: (l) => money(l.price?.gbp) },
  { key: 'versus', header: 'vs median', numeric: true, sort: (l) => l.vsMedian, render: (l) => <VersusMedian listing={l} /> },
  { key: 'year', header: 'Year', numeric: true, sort: (l) => l.year, render: (l) => l.year ?? NONE },
  { key: 'set', header: 'Set', sort: (l) => l.set, render: (l) => setLabel(l.set) },
  { key: 'dealer', header: 'Dealer', sort: (l) => l.dealerKey, render: (l) => <DealerLink id={l.dealerKey} /> },
  { key: 'status', header: 'Status', sort: (l) => l.status, render: (l) => <StatusBadge listing={l} /> },
]

export function RefDrawer({ stats }: { stats: RefStats }) {
  const { data, open } = useWorkspace()
  const requests = data.requests
    .filter((r) => r.targets.some((target) => target.ref === stats.ref))
    .sort((a, b) => b.at - a.at)
  return (
    <>
      <h2>{watchName(stats)}</h2>
      <Facts
        items={[
          ['Median ask', `${money(stats.medianAsk)} (${plural(stats.sampleSize, 'ask')})`],
          ['Range', `${money(stats.minAsk)} to ${money(stats.maxAsk)}`],
          ['Median sold', `${money(stats.medianSold)} (${plural(stats.soldCount, 'sale')})`],
          ['Listings', `${count(stats.listings.length)}, ${count(stats.openCount)} open`],
          ['With price drops', percent(stats.dropShare)],
          ['Time to sell', `${duration(stats.medianHoursToSell)} (${plural(stats.timedSales, 'firm sale')})`],
          ['WTB requests', count(stats.wantedCount)],
        ]}
      />
      {stats.listings.length > 0 && (
        <Section title="Asks over time">
          <AskScatter listings={stats.listings} />
        </Section>
      )}
      {requests.length > 0 && (
        <Section title="Wanted by">
          <ul className="list">
            {requests.map((request) => (
              <li key={request.id} className="spread">
                <DealerLink id={request.dealerKey} />
                <Link to={{ kind: 'request', id: request.id }}>{ago(request.at, data.asOf)}</Link>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Section title="Listings">
        <DataTable
          rows={stats.listings}
          columns={COLUMNS}
          rowKey={(l) => l.id}
          onOpen={(l) => open({ kind: 'listing', id: l.id })}
          initialSort={{ key: 'posted', descending: true }}
          empty="Nobody has listed this ref yet."
        />
      </Section>
    </>
  )
}
