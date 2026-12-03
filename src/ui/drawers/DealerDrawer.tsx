import { useMemo, useState, type FormEvent } from 'react'
import { pastSalesOf, type PastSales } from '../../domain/pastSales.ts'
import { topKeys, unique } from '../../domain/stats.ts'
import type { ChatMessage, Dealer, Listing, WantedRequest } from '../../domain/types.ts'
import { NEW_DEALER, updateDealer } from '../../state/crm.ts'
import { useWorkspace } from '../../state/workspace.ts'
import { Badge, Empty, Facts, Link, RefLink, Section, StatusBadge, VersusMedian } from '../common.tsx'
import {
  NONE,
  ago,
  askText,
  count,
  dateTime,
  day,
  duration,
  money,
  percent,
  plural,
  setLabel,
  signedPercent,
  wantedText,
  watchName,
} from '../format.ts'
import { PairingCard } from '../PairingCard.tsx'

const SUGGESTED_TAGS = ['trusted', 'slow payer', 'Hatton Garden']
const STOCK_BATCH = 10
const PAIRING_BATCH = 5
const TIMELINE_BATCH = 30

function MoreButton({ hidden, onClick }: { hidden: number; onClick: () => void }) {
  if (hidden <= 0) return null
  return (
    <button type="button" className="button" onClick={onClick}>
      Show more ({count(hidden)} left)
    </button>
  )
}

function Tags({ dealerKey }: { dealerKey: string }) {
  const { crm } = useWorkspace()
  const [draft, setDraft] = useState('')
  const tags = (crm.dealers[dealerKey] ?? NEW_DEALER).tags
  const inUse = Object.values(crm.dealers).flatMap((record) => record.tags)
  const suggestions = unique([...SUGGESTED_TAGS, ...inUse]).filter((tag) => !tags.includes(tag))

  const add = (value: string) => {
    const tag = value.trim()
    const exists = tags.some((own) => own.toLowerCase() === tag.toLowerCase())
    if (tag && !exists) updateDealer(dealerKey, { tags: [...tags, tag] })
    setDraft('')
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    add(draft)
  }

  return (
    <div className="stack">
      {tags.length > 0 && (
        <div className="row wrap">
          {tags.map((tag) => (
            <span key={tag} className="tag">
              {tag}
              <button
                type="button"
                className="tag-remove"
                aria-label={`Remove tag ${tag}`}
                onClick={() => updateDealer(dealerKey, { tags: tags.filter((own) => own !== tag) })}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}
      <form className="row" onSubmit={submit}>
        <input
          aria-label="New tag"
          placeholder="Add a tag"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        <button type="submit" className="button" disabled={!draft.trim()}>
          Add
        </button>
      </form>
      {suggestions.length > 0 && (
        <div className="row wrap">
          {suggestions.slice(0, 8).map((tag) => (
            <button key={tag} type="button" className="button" onClick={() => add(tag)}>
              + {tag}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function Specialisms({ dealer }: { dealer: Dealer }) {
  const { data } = useWorkspace()
  const wantedBrands = topKeys(dealer.requests.flatMap((r) => unique(r.targets.map((t) => t.brand))), 3)
  const listed = (ref: string) => dealer.listings.filter((l) => l.ref === ref).length
  const refs = dealer.topRefs.map((ref, index) => (
    <span key={ref}>
      {index > 0 && ', '}
      <Link to={{ kind: 'ref', id: ref }}>{ref}</Link> <span className="muted">×{count(listed(ref))}</span>
    </span>
  ))
  const wants = dealer.wantedRefs.map((wanted, index) => (
    <span key={wanted}>
      {index > 0 && ', '}
      {data.refs.has(wanted) ? <Link to={{ kind: 'ref', id: wanted }}>{wanted}</Link> : wanted}
    </span>
  ))
  return (
    <Facts
      items={[
        ['Sells: brands', dealer.topBrands.join(', ') || NONE],
        ['Sells: refs', refs.length > 0 ? refs : NONE],
        ['Buys: brands', wantedBrands.join(', ') || NONE],
        ['Buys: watches', wants.length > 0 ? wants : 'No WTB posts'],
      ]}
    />
  )
}

function TrackRecord({ dealer }: { dealer: Dealer }) {
  const compared = dealer.listings.filter((l) => l.vsMedian !== null).length
  const reduced = dealer.listings.filter((l) => l.priceDrops > 0).length
  const drops = dealer.listings.reduce((sum, l) => sum + l.priceDrops, 0)
  const per100 = dealer.listings.length > 0 ? Math.round((dealer.soldMarkers / dealer.listings.length) * 100) : null
  return (
    <Facts
      items={[
        ['Listings', count(dealer.listings.length)],
        ['Sold', `${count(dealer.soldCount)} (${percent(dealer.sellThrough)} sell-through)`],
        [
          'Median time to sell',
          dealer.medianHoursToSell === null
            ? 'No certain sales yet'
            : `${duration(dealer.medianHoursToSell)} (${plural(dealer.timedSales, 'sale')})`,
        ],
        ['Price drops', `${plural(drops, 'drop')} on ${plural(reduced, 'listing')}`],
        [
          'Marks things sold',
          `${plural(dealer.soldMarkers, 'time')}${per100 === null ? '' : `, ${count(per100)} per 100 listings`}`,
        ],
        [
          'Price position',
          dealer.position
            ? `${dealer.position}, ${signedPercent(dealer.avgVsMedian)} vs median (${plural(compared, 'listing')})`
            : 'Not enough comparable asks',
        ],
      ]}
    />
  )
}

function LiveStock({ listings }: { listings: Listing[] }) {
  const { data } = useWorkspace()
  const [shown, setShown] = useState(STOCK_BATCH)
  if (listings.length === 0) return <Empty>No open listings.</Empty>
  return (
    <>
      <ul className="list">
        {listings.slice(0, shown).map((listing) => (
          <li key={listing.id} className="spread">
            <span>
              <Link to={{ kind: 'listing', id: listing.id }}>{watchName(listing)}</Link>{' '}
              <span className="muted">
                {listing.year ? `${listing.year}, ` : ''}
                {ago(listing.lastPosted, data.asOf)}
              </span>{' '}
              {listing.onHold && <StatusBadge listing={listing} />}
            </span>
            <span className="numeric">
              {askText(listing.price)} <VersusMedian listing={listing} />
            </span>
          </li>
        ))}
      </ul>
      <MoreButton hidden={listings.length - shown} onClick={() => setShown(shown + STOCK_BATCH)} />
    </>
  )
}

function PastSalesList({ sales }: { sales: PastSales }) {
  return (
    <ul className="list">
      {sales.watches.map((watch) => (
        <li key={watch.id}>
          <div className="spread">
            <span>
              {watch.ref && <RefLink watch={{ ...watch, family: null, refInferred: false }} />} {watch.brand} {watch.model}
            </span>
            <span className="numeric">{watch.ask === null ? 'No price' : `Asked ${money(watch.ask)}`}</span>
          </div>
          <p className="note">
            {[watch.year, setLabel(watch.set), watch.unworn && 'Unworn'].filter(Boolean).join(', ')}. {watch.notes}
          </p>
        </li>
      ))}
    </ul>
  )
}

function Wants({ requests }: { requests: WantedRequest[] }) {
  const { data } = useWorkspace()
  if (requests.length === 0) return <Empty>No WTB requests.</Empty>
  return (
    <ul className="list">
      {requests.map((request) => (
        <li key={request.id} className="spread">
          <Link to={{ kind: 'request', id: request.id }}>{wantedText(request.targets)}</Link>
          <span className="muted">
            {request.budget ? `${askText(request.budget)}, ` : ''}
            {ago(request.at, data.asOf)}
          </span>
        </li>
      ))}
    </ul>
  )
}

interface Activity {
  id: string
  at: number
  group: string
  text: string
  files: number
}

/** Newest first. A run of photos with no text becomes one entry. */
function toActivity(messages: ChatMessage[]): Activity[] {
  const entries: Activity[] = []
  for (const message of messages) {
    const previous = entries[entries.length - 1]
    const files = message.attachments.length
    if (previous && !message.text && !previous.text && previous.group === message.group) {
      previous.files += files
      previous.at = message.at
    } else {
      entries.push({ id: message.id, at: message.at, group: message.group, text: message.text, files })
    }
  }
  return entries.reverse()
}

function Timeline({ dealerKey }: { dealerKey: string }) {
  const { data } = useWorkspace()
  const [shown, setShown] = useState(TIMELINE_BATCH)
  const activity = useMemo(
    () => toActivity(data.messages.filter((message) => message.dealerKey === dealerKey)),
    [data, dealerKey],
  )
  return (
    <>
      <ol className="timeline">
        {activity.slice(0, shown).map((entry) => (
          <li key={entry.id}>
            <time dateTime={new Date(entry.at).toISOString()}>{dateTime(entry.at)}</time>
            <div>
              {data.groups.length > 1 && <div className="muted">{entry.group}</div>}
              {entry.text && <div className="message">{entry.text}</div>}
              {entry.files > 0 && <div className="muted">{plural(entry.files, 'attachment')}</div>}
              {!entry.text && entry.files === 0 && <div className="muted">Media not in the export</div>}
            </div>
          </li>
        ))}
      </ol>
      <MoreButton hidden={activity.length - shown} onClick={() => setShown(shown + TIMELINE_BATCH)} />
    </>
  )
}

export function DealerDrawer({ dealer }: { dealer: Dealer }) {
  const { data, crm, pairings } = useWorkspace()
  const [shownPairings, setShownPairings] = useState(PAIRING_BATCH)
  const record = crm.dealers[dealer.key] ?? NEW_DEALER
  const stock = dealer.listings.filter((l) => l.status === 'open').sort((a, b) => b.lastPosted - a.lastPosted)
  const past = pastSalesOf(dealer.key)
  const requests = [...dealer.requests].sort((a, b) => b.at - a.at)
  const involved = pairings.filter(
    (pairing) => pairing.listing.dealerKey === dealer.key || pairing.request.dealerKey === dealer.key,
  )

  return (
    <>
      <h2>{dealer.name}</h2>
      {dealer.position && <Badge>{dealer.position} pricing</Badge>}

      <Section title="Profile">
        <Facts
          items={[
            ['Name', dealer.name],
            ['Number', dealer.phone ? `+${dealer.phone}` : 'Not shown in the export'],
            [
              'Groups',
              dealer.groups.map((group, index) => (
                <span key={group}>
                  {index > 0 && ', '}
                  <Link to={{ kind: 'group', id: group }}>{group}</Link>
                </span>
              )),
            ],
            ['First seen', day(dealer.firstSeen)],
            ['Last seen', `${day(dealer.lastSeen)} (${ago(dealer.lastSeen, data.asOf)})`],
            ['Posts per week', dealer.postsPerWeek.toFixed(1)],
          ]}
        />
      </Section>

      <Section title="Tags">
        <Tags dealerKey={dealer.key} />
      </Section>

      <Section title="Notes" note="Saved in this browser as you type.">
        <label className="field">
          <textarea
            aria-label="Dealer notes"
            rows={4}
            value={record.notes}
            onChange={(event) => updateDealer(dealer.key, { notes: event.target.value })}
          />
        </label>
      </Section>

      <Section title="Specialisms">
        <Specialisms dealer={dealer} />
      </Section>

      <Section title="Track record" note="Based on “sold” messages, which not every dealer posts.">
        <TrackRecord dealer={dealer} />
      </Section>

      <Section title={`Live stock (${count(stock.length)})`}>
        <LiveStock listings={stock} />
      </Section>

      {past && (
        <Section
          title={`Past sales (${count(past.watches.length)})`}
          note={`From ${past.source}. Not counted in the track record or market prices.`}
        >
          <PastSalesList sales={past} />
        </Section>
      )}

      <Section title={`Wants (${count(requests.length)})`}>
        <Wants requests={requests} />
      </Section>

      <Section title={`Pairings (${count(involved.length)})`}>
        {involved.length === 0 && <Empty>No pairings involve this dealer.</Empty>}
        <div className="stack">
          {involved.slice(0, shownPairings).map((pairing) => (
            <PairingCard key={pairing.id} pairing={pairing} compact />
          ))}
        </div>
        <MoreButton
          hidden={involved.length - shownPairings}
          onClick={() => setShownPairings(shownPairings + PAIRING_BATCH)}
        />
      </Section>

      <Section title="Activity" note={plural(dealer.messageCount, 'message')}>
        <Timeline dealerKey={dealer.key} />
      </Section>
    </>
  )
}
