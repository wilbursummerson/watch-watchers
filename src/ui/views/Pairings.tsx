import { useMemo, useState } from 'react'
import { REQUEST_WINDOW_DAYS } from '../../domain/pairings.ts'
import type { Pairing } from '../../domain/types.ts'
import { STAGES, updatePairing, type Stage } from '../../state/crm.ts'
import { pairingRecord, useWorkspace } from '../../state/workspace.ts'
import { DealerLink, Empty, Tabs } from '../common.tsx'
import { DataTable, type Column } from '../DataTable.tsx'
import { ago, money, plural, shortWatch } from '../format.ts'
import { MatchBadges, PAIRING_DRAG_TYPE, PairingCard, StageSelect, marginText } from '../PairingCard.tsx'

type Layout = 'board' | 'list'

const FEW_PAIRINGS = 25

function Coverage({ total }: { total: number }) {
  const { data } = useWorkspace()
  const oneGroup = data.groups.length < 2
  if (!oneGroup && total >= FEW_PAIRINGS) return null
  return (
    <p className="note">
      {oneGroup
        ? 'Only one group is loaded, so no pairing can be between different groups. '
        : 'There are few buying requests in the loaded groups. '}
      Add more exports, especially a WTB/NTQ group, to get more pairings.
    </p>
  )
}

function StageColumn({ stage, pairings }: { stage: Stage; pairings: Pairing[] }) {
  const [over, setOver] = useState(false)
  return (
    <section
      className={`kanban-column${over ? ' over' : ''}`}
      aria-label={stage}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes(PAIRING_DRAG_TYPE)) return
        event.preventDefault()
        event.dataTransfer.dropEffect = 'move'
        setOver(true)
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false)
      }}
      onDrop={(event) => {
        event.preventDefault()
        setOver(false)
        const id = event.dataTransfer.getData(PAIRING_DRAG_TYPE)
        if (id) updatePairing(id, { stage })
      }}
    >
      <h2 className="spread">
        {stage} <span className="muted">{pairings.length}</span>
      </h2>
      {pairings.map((pairing) => (
        <PairingCard key={pairing.id} pairing={pairing} />
      ))}
      {pairings.length === 0 && <Empty>None</Empty>}
    </section>
  )
}

export function Pairings() {
  const { data, pairings, crm, open } = useWorkspace()
  const [layout, setLayout] = useState<Layout>('board')
  const [exactOnly, setExactOnly] = useState(false)
  const [crossOnly, setCrossOnly] = useState(false)

  const shown = useMemo(
    () => pairings.filter((p) => (!exactOnly || p.match === 'exact') && (!crossOnly || p.crossGroup)),
    [pairings, exactOnly, crossOnly],
  )

  const columns = useMemo<Column<Pairing>[]>(
    () => [
      { key: 'score', header: 'Score', numeric: true, sort: (p) => p.score, render: (p) => p.score },
      {
        key: 'watch',
        header: 'Watch',
        sort: (p) => shortWatch(p.listing),
        render: (p) => shortWatch(p.listing),
      },
      {
        key: 'match',
        header: 'Match',
        sort: (p) => `${p.match}${p.crossGroup ? 0 : 1}`,
        render: (p) => (
          <span className="row wrap">
            <MatchBadges pairing={p} />
          </span>
        ),
      },
      {
        key: 'buyer',
        header: 'Buyer',
        sort: (p) => data.dealers.get(p.request.dealerKey)?.name ?? null,
        render: (p) => <DealerLink id={p.request.dealerKey} />,
      },
      {
        key: 'seller',
        header: 'Seller',
        sort: (p) => data.dealers.get(p.listing.dealerKey)?.name ?? null,
        render: (p) => <DealerLink id={p.listing.dealerKey} />,
      },
      {
        key: 'ask',
        header: 'Ask',
        numeric: true,
        sort: (p) => p.listing.price?.gbp ?? null,
        render: (p) => money(p.listing.price?.gbp),
      },
      {
        key: 'budget',
        header: 'Budget',
        numeric: true,
        sort: (p) => p.request.budget?.gbp ?? null,
        render: (p) => money(p.request.budget?.gbp),
      },
      { key: 'margin', header: 'Est. margin', numeric: true, sort: (p) => p.margin, render: marginText },
      {
        key: 'requested',
        header: 'Requested',
        numeric: true,
        sort: (p) => p.request.at,
        render: (p) => ago(p.request.at, data.asOf),
      },
      {
        key: 'stage',
        header: 'Stage',
        sort: (p) => STAGES.indexOf(pairingRecord(crm, p.id).stage),
        render: (p) => <StageSelect id={p.id} />,
      },
    ],
    [data, crm],
  )

  return (
    <>
      <header className="view-head">
        <div>
          <h1>Deals in hand</h1>
          <p>
            {plural(shown.length, 'buyer and seller pairing')} from requests in the last {REQUEST_WINDOW_DAYS} days.
            Drag a deal along as you work it; anything you touch stays after the watch sells.
          </p>
        </div>
        <Tabs
          label="Layout"
          options={[
            ['board', 'Board'],
            ['list', 'List'],
          ]}
          value={layout}
          onChange={setLayout}
        />
      </header>
      <div className="filters">
        <label className="check">
          <input type="checkbox" checked={exactOnly} onChange={(event) => setExactOnly(event.target.checked)} />
          Exact refs only
        </label>
        <label className="check">
          <input type="checkbox" checked={crossOnly} onChange={(event) => setCrossOnly(event.target.checked)} />
          Different groups only
        </label>
      </div>
      <Coverage total={pairings.length} />
      {layout === 'board' ? (
        <div className="kanban">
          {STAGES.map((stage) => (
            <StageColumn
              key={stage}
              stage={stage}
              pairings={shown.filter((p) => pairingRecord(crm, p.id).stage === stage)}
            />
          ))}
        </div>
      ) : (
        <DataTable
          rows={shown}
          columns={columns}
          rowKey={(p) => p.id}
          onOpen={(p) => open({ kind: 'pairing', id: p.id })}
          initialSort={{ key: 'score', descending: true }}
          empty="No pairings match these filters."
        />
      )}
    </>
  )
}
