import { useMemo } from 'react'
import { isPresent } from '../../domain/stats.ts'
import type { GroupStats } from '../../domain/types.ts'
import { useWorkspace } from '../../state/workspace.ts'
import { DealerLink, Empty, Facts, Link, Section } from '../common.tsx'
import { count, day, money, percent, plural, signedPercent } from '../format.ts'

const TOP = 10

function rank(values: string[]): [string, number][] {
  const counts = new Map<string, number>()
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, TOP)
}

export function GroupDrawer({ group }: { group: GroupStats }) {
  const { data } = useWorkspace()
  const dealers = useMemo(
    () => rank(data.messages.filter((m) => m.group === group.name).map((m) => m.dealerKey)),
    [data, group.name],
  )
  const refs = useMemo(
    () =>
      rank(
        data.listings
          .filter((l) => l.groups.includes(group.name))
          .map((l) => l.ref)
          .filter(isPresent),
      ),
    [data, group.name],
  )

  return (
    <>
      <h2>{group.name}</h2>
      <Section title="Activity">
        <Facts
          items={[
            ['Messages', count(group.messages)],
            ['Dealers', count(group.dealers)],
            ['First message', day(group.firstMessage)],
            ['Latest message', day(group.lastMessage)],
            ['WTB requests', count(group.wanted)],
          ]}
        />
      </Section>
      <Section title="Listings">
        <Facts
          items={[
            ['All listings', count(group.listings)],
            ['Open', count(group.open)],
            ['Sold', `${count(group.sold)} (${percent(group.sellThrough)} sell-through)`],
            ['Median ask', money(group.medianAsk)],
            ['Average vs ref median', signedPercent(group.avgVsMedian)],
          ]}
        />
      </Section>
      <Section title="Most active dealers">
        <ul className="list">
          {dealers.map(([key, messages]) => (
            <li key={key} className="spread">
              <DealerLink id={key} />
              <span className="numeric">{plural(messages, 'message')}</span>
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Most listed refs">
        {refs.length === 0 && <Empty>No refs read from this group yet.</Empty>}
        <ul className="list">
          {refs.map(([ref, listings]) => (
            <li key={ref} className="spread">
              <span>
                <Link to={{ kind: 'ref', id: ref }}>{ref}</Link>{' '}
                <span className="muted">{data.refs.get(ref)?.model}</span>
              </span>
              <span className="numeric">{plural(listings, 'listing')}</span>
            </li>
          ))}
        </ul>
      </Section>
    </>
  )
}
