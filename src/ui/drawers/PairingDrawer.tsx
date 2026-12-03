import { useState } from 'react'
import type { Dealer, Pairing } from '../../domain/types.ts'
import { parseAmount } from '../../parse/amount.ts'
import { updatePairing } from '../../state/crm.ts'
import { dealerOf, pairingRecord, useWorkspace } from '../../state/workspace.ts'
import { DealerLink, Facts, Link, RefLink, Section, StatusBadge, VersusMedian } from '../common.tsx'
import { askText, buyerMessage, dateTime, sellerMessage, shortWatch, watchName, whatsAppLink } from '../format.ts'
import { MatchBadges, StageSelect, marginText } from '../PairingCard.tsx'

function AgreedPrice({ id, saved }: { id: string; saved: number | null }) {
  const [text, setText] = useState(saved === null ? '' : String(saved))
  const invalid = text.trim() !== '' && parseAmount(text) === null
  return (
    <label className="field">
      Agreed price (£)
      <input
        inputMode="decimal"
        value={text}
        aria-invalid={invalid}
        onChange={(event) => {
          const next = event.target.value
          setText(next)
          const amount = parseAmount(next)
          if (next.trim() === '' || amount !== null) updatePairing(id, { agreedPrice: amount })
        }}
      />
      {invalid && (
        <span className="note" role="alert">
          Not saved. Enter an amount such as 12500 or 12.5k.
        </span>
      )}
    </label>
  )
}

function MessageButton({ label, dealer, text }: { label: string; dealer: Dealer; text: string }) {
  const link = whatsAppLink(dealer.phone, text)
  if (!link) return null
  return (
    <a className="button button-primary" href={link} target="_blank" rel="noreferrer">
      {label}
    </a>
  )
}

export function PairingDrawer({ pairing }: { pairing: Pairing }) {
  const { data, crm } = useWorkspace()
  const { listing, request } = pairing
  const record = pairingRecord(crm, pairing.id)
  const buyer = dealerOf(data, request.dealerKey)
  const seller = dealerOf(data, listing.dealerKey)
  const unreachable = [seller.phone ? null : 'seller', buyer.phone ? null : 'buyer'].filter((role) => role !== null)
  // A later post can be just "Now £9,250", so the original is shown too.
  const first = listing.posts[0]
  const latest = listing.posts[listing.posts.length - 1]
  const posts = [first, latest !== first && latest?.text !== first?.text ? latest : undefined].filter(
    (post) => post !== undefined,
  )

  return (
    <>
      <h2>{watchName(listing)}</h2>
      <div className="row wrap">
        <MatchBadges pairing={pairing} />
        <StatusBadge listing={listing} />
      </div>
      <div className="pair-route">
        <DealerLink id={buyer.key} />
        <span aria-label="buys from">→</span>
        <DealerLink id={seller.key} />
      </div>
      <div className="row wrap">
        <MessageButton label="Message seller" dealer={seller} text={sellerMessage(listing)} />
        <MessageButton label="Message buyer" dealer={buyer} text={buyerMessage(pairing)} />
      </div>
      {unreachable.length > 0 && (
        <p className="note">
          No WhatsApp button for the {unreachable.join(' or ')}: the export shows a name, not a number.
        </p>
      )}

      <Section title="Progress">
        <div className="stack">
          <label className="field">
            Stage
            <StageSelect id={pairing.id} />
          </label>
          <AgreedPrice id={pairing.id} saved={record.agreedPrice} />
          <label className="field">
            Notes
            <textarea
              rows={4}
              value={record.notes}
              onChange={(event) => updatePairing(pairing.id, { notes: event.target.value })}
            />
          </label>
        </div>
      </Section>

      <Section title="Numbers">
        <Facts
          items={[
            ['Ask', askText(listing.price)],
            ['Budget', request.budget ? askText(request.budget) : 'Not given'],
            ['Estimated margin', marginText(pairing)],
            ['Ask vs ref median', <VersusMedian listing={listing} />],
            ['Wanted', shortWatch(pairing.target)],
            ['Offered ref', <RefLink watch={listing} />],
          ]}
        />
      </Section>

      <Section title={`Score: ${pairing.score} out of 100`}>
        <ul className="list">
          {pairing.breakdown.map((part) => (
            <li key={part.label} className="spread">
              <span>{part.label}</span>
              <span className="numeric">
                {part.points} / {part.max}
              </span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Buyer’s request" note={`${dateTime(request.at)} in ${request.groups.join(', ')}`}>
        <blockquote className="message">{request.text}</blockquote>
        <Link to={{ kind: 'request', id: request.id }}>Open request</Link>
      </Section>

      <Section title="Seller’s listing" note={`Posted in ${listing.groups.join(', ')}`}>
        {posts.map((post) => (
          <div key={post.at}>
            <p className="note">{dateTime(post.at)}</p>
            <blockquote className="message">{post.text}</blockquote>
          </div>
        ))}
        <Link to={{ kind: 'listing', id: listing.id }}>Open listing</Link>
      </Section>
    </>
  )
}
