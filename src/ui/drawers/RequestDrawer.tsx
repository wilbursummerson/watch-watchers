import { REQUEST_WINDOW_DAYS } from '../../domain/pairings.ts'
import { DAY } from '../../domain/stats.ts'
import type { WantedRequest } from '../../domain/types.ts'
import { useWorkspace } from '../../state/workspace.ts'
import { DealerLink, Empty, Facts, Gallery, RefLink, Section } from '../common.tsx'
import { ago, askText, dateTime, shortWatch, wantedText } from '../format.ts'
import { PairingCard } from '../PairingCard.tsx'

export function RequestDrawer({ request }: { request: WantedRequest }) {
  const { data, pairings } = useWorkspace()
  const own = pairings.filter((pairing) => pairing.request.id === request.id)
  const expired = data.asOf - request.at > REQUEST_WINDOW_DAYS * DAY
  return (
    <>
      <h2>Wanted: {wantedText(request.targets)}</h2>
      <Facts
        items={[
          ['Buyer', <DealerLink id={request.dealerKey} />],
          ['Budget', request.budget ? askText(request.budget) : 'Not given'],
          ['Year', request.yearFrom ? `${request.yearFrom} or newer` : 'Any'],
          ['Posted', `${dateTime(request.at)} (${ago(request.at, data.asOf)})`],
          ['Groups', request.groups.join(', ')],
        ]}
      />
      <Section title="Message">
        <blockquote className="message">{request.text}</blockquote>
      </Section>
      <Section title="Watches wanted">
        <ul className="list">
          {request.targets.map((target) => (
            <li key={shortWatch(target)} className="spread">
              <span>{target.model === target.brand ? target.brand : `${target.brand} ${target.model}`}</span>
              {target.ref ? <RefLink watch={target} /> : <span className="muted">Any ref</span>}
            </li>
          ))}
        </ul>
      </Section>
      {request.photos.length > 0 && (
        <Section title="Photos">
          <Gallery photos={request.photos} />
        </Section>
      )}
      <Section title={`Pairings (${own.length})`}>
        {own.length > 0 ? (
          <div className="stack">
            {own.map((pairing) => (
              <PairingCard key={pairing.id} pairing={pairing} compact />
            ))}
          </div>
        ) : (
          <Empty>
            {expired
              ? `This request is more than ${REQUEST_WINDOW_DAYS} days old, so it gets no new suggestions.`
              : 'No open listing from another dealer matches. Adding more group exports may find one.'}
          </Empty>
        )}
      </Section>
    </>
  )
}
