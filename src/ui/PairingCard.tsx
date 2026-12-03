import type { Pairing } from '../domain/types.ts'
import { STAGES, updatePairing, type Stage } from '../state/crm.ts'
import { pairingRecord, useWorkspace } from '../state/workspace.ts'
import { Badge, DealerLink, Link, StatusBadge } from './common.tsx'
import { askText, shortWatch, signedMoney } from './format.ts'

export const PAIRING_DRAG_TYPE = 'application/x-watch-pairing'

export function StageSelect({ id }: { id: string }) {
  const { crm } = useWorkspace()
  return (
    <select
      aria-label="Stage"
      value={pairingRecord(crm, id).stage}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
      onChange={(event) => updatePairing(id, { stage: event.target.value as Stage })}
    >
      {STAGES.map((stage) => (
        <option key={stage}>{stage}</option>
      ))}
    </select>
  )
}

export function MatchBadges({ pairing }: { pairing: Pairing }) {
  return (
    <>
      <Badge tone={pairing.match === 'exact' ? 'good' : 'neutral'}>
        {pairing.match === 'exact' ? 'Exact ref' : 'Same family'}
      </Badge>
      {pairing.crossGroup && (
        <Badge tone="accent" title="Buyer and seller share no loaded group, so they probably can’t see each other’s posts">
          Different groups
        </Badge>
      )}
    </>
  )
}

export function marginText({ margin, marginBasis }: Pairing): string {
  if (margin === null) return 'Not enough data'
  return `${signedMoney(margin)} ${marginBasis === 'budget' ? 'vs budget' : 'vs ref median'}`
}

/** `compact` leaves out the budget and the stage control, for lists inside other views. */
export function PairingCard({ pairing, compact = false }: { pairing: Pairing; compact?: boolean }) {
  const { open } = useWorkspace()
  const { listing, request } = pairing
  const link = { kind: 'pairing', id: pairing.id } as const
  return (
    <article
      className={`pair-card clickable${pairing.crossGroup ? ' cross' : ''}`}
      draggable={!compact}
      onDragStart={(event) => {
        event.dataTransfer.setData(PAIRING_DRAG_TYPE, pairing.id)
        event.dataTransfer.effectAllowed = 'move'
      }}
      onClick={() => open(link)}
    >
      <div className="spread">
        <Link to={link}>
          <span className={listing.ref ? 'ref' : undefined}>{shortWatch(listing)}</span>
        </Link>
        <span className="score" title="Match score out of 100">
          {pairing.score}
        </span>
      </div>
      {listing.ref && listing.model !== listing.brand && <strong>{listing.model}</strong>}
      <div className="pair-route">
        <DealerLink id={request.dealerKey} />
        <span aria-label="buys from">→</span>
        <DealerLink id={listing.dealerKey} />
      </div>
      <div className="row wrap">
        <MatchBadges pairing={pairing} />
        {listing.status !== 'open' && <StatusBadge listing={listing} />}
      </div>
      {pairing.match === 'family' && <div className="muted">Wanted: {shortWatch(pairing.target)}</div>}
      <div className="spread">
        <span className="muted">Ask</span>
        <span className="numeric">{askText(listing.price)}</span>
      </div>
      {!compact && (
        <div className="spread">
          <span className="muted">Budget</span>
          <span className="numeric">{request.budget ? askText(request.budget) : 'Not given'}</span>
        </div>
      )}
      <div className="spread">
        <span className="muted">{pairing.marginBasis === 'median' ? 'vs median' : 'Spread'}</span>
        <span
          className={`numeric${pairing.margin !== null && pairing.margin > 0 ? ' text-good' : ''}`}
          title={marginText(pairing)}
        >
          {signedMoney(pairing.margin)}
        </span>
      </div>
      {!compact && <StageSelect id={pairing.id} />}
    </article>
  )
}
