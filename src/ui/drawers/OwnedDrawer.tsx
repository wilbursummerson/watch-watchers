import { useState } from 'react'
import {
  BUYER_WINDOW_DAYS,
  buyersFor,
  daysHeld,
  examplePhotos,
  isoDate,
  marketView,
  profit,
  type OwnedWatch,
} from '../../domain/owned.ts'
import { removeWatch, useOwnedStock } from '../../state/ownedStock.ts'
import { useWorkspace } from '../../state/workspace.ts'
import { Badge, DealerLink, Empty, Facts, Gallery, Link, Section, VersusMedian } from '../common.tsx'
import { NONE, ago, money, plural, signedMoney } from '../format.ts'
import { OwnedForm } from '../OwnedForm.tsx'
import { OwnedGallery } from '../OwnedPhoto.tsx'

/** The id a drawer link uses for a watch that has not been added yet. */
export const NEW_WATCH = 'new'

const MAX_RIVALS = 5

export function OwnedStatusBadge({ watch }: { watch: OwnedWatch }) {
  const tone = watch.status === 'Sold' ? 'good' : watch.status === 'Reserved' ? 'warning' : 'accent'
  return <Badge tone={tone}>{watch.status}</Badge>
}

function Market({ watch }: { watch: OwnedWatch }) {
  const { data } = useWorkspace()
  const market = marketView(watch, data)
  if (!watch.ref) return <p className="muted">Add a ref to compare this watch with your groups.</p>
  return (
    <>
      <Facts
        items={[
          ['Ref median', market.median === null ? NONE : `${money(market.median)} (${plural(market.sampleSize, 'ask')})`],
          ['Your ask vs median', <VersusMedian listing={{ vsMedian: market.askVsMedian, priceSuspect: false }} />],
          ['Open in your groups', plural(market.rivals.length, 'listing')],
        ]}
      />
      {market.median === null && <p className="note">A median needs at least 3 asks for this ref.</p>}
      {market.rivals.length > 0 && (
        <ul className="list">
          {market.rivals.slice(0, MAX_RIVALS).map((listing) => (
            <li key={listing.id} className="spread">
              <span>
                <DealerLink id={listing.dealerKey} /> <span className="muted">{ago(listing.lastPosted, data.asOf)}</span>
              </span>
              <Link to={{ kind: 'listing', id: listing.id }}>{money(listing.price?.gbp)}</Link>
            </li>
          ))}
        </ul>
      )}
      {data.refs.has(watch.ref) && <Link to={{ kind: 'ref', id: watch.ref }}>Open market data for {watch.ref}</Link>}
    </>
  )
}

function Buyers({ watch }: { watch: OwnedWatch }) {
  const { data } = useWorkspace()
  const buyers = buyersFor(watch, data)
  if (buyers.length === 0) return <p className="muted">Nobody has asked for this exact ref in that time.</p>
  return (
    <ul className="list">
      {buyers.map((request) => (
        <li key={request.id}>
          <div className="spread">
            <DealerLink id={request.dealerKey} />
            <span className="muted">{ago(request.at, data.asOf)}</span>
          </div>
          <blockquote className="message">{request.text}</blockquote>
          <Link to={{ kind: 'request', id: request.id }}>Open request</Link>
        </li>
      ))}
    </ul>
  )
}

function Remove({ id }: { id: string }) {
  const { go } = useWorkspace()
  const [asking, setAsking] = useState(false)
  if (!asking) {
    return (
      <button type="button" className="button" onClick={() => setAsking(true)}>
        Remove from my stock
      </button>
    )
  }
  return (
    <div className="row wrap">
      <span>Remove this watch and its photos for good?</span>
      <button
        type="button"
        className="button"
        onClick={() => {
          removeWatch(id)
          go('mine')
        }}
      >
        Yes, remove
      </button>
      <button type="button" className="button" onClick={() => setAsking(false)}>
        Keep it
      </button>
    </div>
  )
}

export function OwnedDrawer({ id }: { id: string }) {
  const { data, go, open } = useWorkspace()
  const watch = useOwnedStock().find((item) => item.id === id)

  if (id === NEW_WATCH) {
    return (
      <>
        <h2>Add a watch</h2>
        <p className="note">Type a ref and the brand and model fill in when the app knows them.</p>
        <OwnedForm
          watch={null}
          onSaved={(saved) => {
            go('mine')
            open({ kind: 'owned', id: saved })
          }}
        />
      </>
    )
  }
  if (!watch) return <Empty>This watch is no longer in your stock.</Empty>

  const held = daysHeld(watch, isoDate(Date.now()))
  const sold = watch.status === 'Sold'
  const examples = examplePhotos(watch, data)
  return (
    <>
      <h2>{[watch.ref, watch.brand, watch.model].filter(Boolean).join(' ')}</h2>
      <div className="row wrap">
        <OwnedStatusBadge watch={watch} />
        {watch.demo && <Badge>Demo</Badge>}
      </div>
      <OwnedGallery ids={watch.photoIds} />
      {examples.length > 0 && (
        <>
          <Gallery photos={examples} />
          <p className="note">Example photos of the same ref from your chats. Add your own below to replace them.</p>
        </>
      )}
      <Facts
        items={[
          ['Cost', money(watch.cost)],
          [sold ? 'Asked' : 'Asking', money(watch.ask)],
          ...(sold ? [['Sold for', money(watch.soldPrice)] as [string, string]] : []),
          [sold ? 'Profit' : 'Expected profit', signedMoney(profit(watch))],
          [sold ? 'Days to sell' : 'Days held', held ?? NONE],
        ]}
      />
      {!sold && (
        <Section title="Buyers" note={`Dealers who asked for this ref in the last ${BUYER_WINDOW_DAYS} days.`}>
          <Buyers watch={watch} />
        </Section>
      )}
      <Section title="Market">
        <Market watch={watch} />
      </Section>
      <Section title="Details">
        <OwnedForm watch={watch} onSaved={() => undefined} />
      </Section>
      <Section title="Remove">
        <Remove id={watch.id} />
      </Section>
    </>
  )
}
