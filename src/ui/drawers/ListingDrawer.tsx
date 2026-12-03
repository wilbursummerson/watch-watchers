import type { Listing } from '../../domain/types.ts'
import { dealerOf, useWorkspace } from '../../state/workspace.ts'
import { PairingCard } from '../PairingCard.tsx'
import { DealerLink, Empty, Facts, Gallery, Link, RefLink, Section, StatusBadge, VersusMedian } from '../common.tsx'
import {
  NONE,
  ago,
  askText,
  dateTime,
  duration,
  money,
  percent,
  plural,
  sellerMessage,
  setLabel,
  signedMoney,
  signedPercent,
  watchName,
  wantedText,
  whatsAppLink,
} from '../format.ts'
import { otherRequestsForRef, priceHistory } from '../inventoryFilter.ts'

function Caveats({ listing }: { listing: Listing }) {
  return (
    <>
      {listing.soldConfidence === 'likely' && (
        <p className="note">
          Likely sold: the seller posted “sold” while several of their watches were live, and exports don’t show which
          one they meant. This was the one they had posted most recently.
        </p>
      )}
      {listing.priceSuspect && (
        <p className="note">
          Check price: this ask is far from the usual price for the ref. It could be a special dial, parts, or a price
          the app misread, so it is left out of medians and pairings.
        </p>
      )}
    </>
  )
}

function KeyFacts({ listing }: { listing: Listing }) {
  const { data } = useWorkspace()
  const stats = listing.ref ? data.refs.get(listing.ref) : undefined
  return (
    <Facts
      items={[
        ['Ask', askText(listing.price)],
        ['vs median', <VersusMedian listing={listing} />],
        ['Ref median', stats ? `${money(stats.medianAsk)} (${plural(stats.sampleSize, 'ask')})` : NONE],
        ['Ref', <RefLink watch={listing} />],
        ['Brand', listing.brand],
        ['Model', listing.model],
        ['Year', listing.year ?? NONE],
        ['Set', setLabel(listing.set)],
        ['Unworn', listing.unworn ? 'Yes' : 'Not stated'],
        ['First posted', dateTime(listing.firstPosted)],
        ['Last posted', ago(listing.lastPosted, data.asOf)],
        ['Price drops', listing.priceDrops],
        ...(listing.soldAt === null ? [] : [['Marked sold', dateTime(listing.soldAt)] satisfies [string, string]]),
        [
          'Groups',
          <span className="wrap">
            {listing.groups.map((name) => (
              <Link key={name} to={{ kind: 'group', id: name }}>
                {name}
              </Link>
            ))}
          </span>,
        ],
      ]}
    />
  )
}

function PriceHistory({ listing }: { listing: Listing }) {
  const steps = priceHistory(listing).reverse()
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>Posted</th>
            <th>Group</th>
            <th className="numeric">Price</th>
            <th className="numeric">Change</th>
          </tr>
        </thead>
        <tbody>
          {steps.map((step, index) => (
            <tr key={index}>
              <td>{dateTime(step.at)}</td>
              <td>{step.group}</td>
              <td className="numeric">{money(step.price)}</td>
              <td className="numeric">{step.change ? signedMoney(step.change) : NONE}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function SellerCard({ listing }: { listing: Listing }) {
  const { data } = useWorkspace()
  const dealer = dealerOf(data, listing.dealerKey)
  const link = whatsAppLink(dealer.phone, sellerMessage(listing))
  return (
    <div className="card stack">
      <div className="spread">
        <strong>
          <DealerLink id={dealer.key} />
        </strong>
        {link && (
          <a className="button button-primary" href={link} target="_blank" rel="noreferrer">
            Message seller
          </a>
        )}
      </div>
      <Facts
        items={[
          ['Listings', dealer.listings.length],
          ['Sold', `${dealer.soldCount} (${percent(dealer.sellThrough)})`],
          [
            'Median time to sell',
            dealer.timedSales > 0
              ? `${duration(dealer.medianHoursToSell)} (${plural(dealer.timedSales, 'sale')})`
              : NONE,
          ],
          ['Pricing', dealer.position ? `${dealer.position} (${signedPercent(dealer.avgVsMedian)})` : NONE],
          ['Last active', ago(dealer.lastSeen, data.asOf)],
          ['Groups', dealer.groups.length],
        ]}
      />
    </div>
  )
}

function MatchingRequests({ listing }: { listing: Listing }) {
  const { data, pairings } = useWorkspace()
  const matches = pairings.filter((pairing) => pairing.listing.id === listing.id)
  const others = otherRequestsForRef(data.requests, listing, new Set(matches.map((p) => p.request.id)))
  if (matches.length === 0 && others.length === 0) return <Empty>No WTB requests match this watch.</Empty>
  return (
    <div className="stack">
      {matches.map((pairing) => (
        <PairingCard key={pairing.id} pairing={pairing} compact />
      ))}
      {others.length > 0 && (
        <>
          <p className="note">Other requests for this ref that are not current pairings:</p>
          <ul className="list">
            {others.map((request) => (
              <li key={request.id} className="spread">
                <span>
                  <DealerLink id={request.dealerKey} /> wanted{' '}
                  <Link to={{ kind: 'request', id: request.id }}>{wantedText(request.targets)}</Link>
                </span>
                <span className="muted">{ago(request.at, data.asOf)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}

export function ListingDrawer({ listing }: { listing: Listing }) {
  const latest = listing.posts[listing.posts.length - 1]
  // A follow-up such as "now £9,250" says little alone, so the fullest post is shown with it.
  const fullest = listing.posts.reduce((best, post) => (post.text.length > best.text.length ? post : best), {
    text: '',
    at: 0,
  })
  return (
    <>
      <h2>{watchName(listing)}</h2>
      <div className="row">
        <StatusBadge listing={listing} />
        <strong>{askText(listing.price)}</strong>
      </div>
      <Caveats listing={listing} />
      <Gallery photos={listing.photos} />
      <KeyFacts listing={listing} />
      <Section title="Message">
        <p className="message">{fullest.text}</p>
        {latest && latest.text !== fullest.text && (
          <>
            <p className="note">Latest post, {dateTime(latest.at)}</p>
            <p className="message">{latest.text}</p>
          </>
        )}
      </Section>
      <Section title="Price history" note={plural(listing.posts.length, 'post')}>
        <PriceHistory listing={listing} />
      </Section>
      <Section title="Seller">
        <SellerCard listing={listing} />
      </Section>
      <Section title="Matching WTB requests">
        <MatchingRequests listing={listing} />
      </Section>
    </>
  )
}
