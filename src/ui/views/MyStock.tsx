import { useMemo, useRef, useState } from 'react'
import {
  BUYER_WINDOW_DAYS,
  buyersFor,
  daysHeld,
  examplePhotos,
  isoDate,
  marketView,
  profit,
  summariseStock,
  type OwnedWatch,
} from '../../domain/owned.ts'
import { readStockCsv, writeStockCsv } from '../../domain/ownedCsv.ts'
import type { Dataset, PhotoRef } from '../../domain/types.ts'
import { clearDemoStock, newStockId, saveWatches, useOwnedStock } from '../../state/ownedStock.ts'
import { useWorkspace } from '../../state/workspace.ts'
import { DataTable, type Column } from '../DataTable.tsx'
import { Badge, RefLink, Tabs, VersusMedian } from '../common.tsx'
import { NEW_WATCH, OwnedStatusBadge } from '../drawers/OwnedDrawer.tsx'
import { NONE, count, money, plural, setLabel, signedMoney } from '../format.ts'
import { OwnedThumb } from '../OwnedPhoto.tsx'

interface Row {
  watch: OwnedWatch
  held: number | null
  vsMedian: number | null
  buyers: number
  example: PhotoRef | undefined
}

function buildRows(watches: OwnedWatch[], data: Dataset): Row[] {
  const today = isoDate(Date.now())
  return watches.map((watch) => ({
    watch,
    held: daysHeld(watch, today),
    vsMedian: marketView(watch, data).askVsMedian,
    buyers: buyersFor(watch, data).length,
    example: examplePhotos(watch, data)[0],
  }))
}

function buildColumns(sold: boolean): Column<Row>[] {
  const columns: Column<Row>[] = [
    { key: 'photo', header: 'Photo', render: ({ watch, example }) => <OwnedThumb id={watch.photoIds[0]} example={example} /> },
    {
      key: 'ref',
      header: 'Ref',
      sort: ({ watch }) => watch.ref,
      render: ({ watch }) => <RefLink watch={{ ...watch, family: null, refInferred: false }} />,
    },
    {
      key: 'model',
      header: 'Watch',
      sort: ({ watch }) => `${watch.brand} ${watch.model}`,
      render: ({ watch }) => `${watch.brand} ${watch.model}`,
    },
    { key: 'year', header: 'Year', numeric: true, sort: ({ watch }) => watch.year, render: ({ watch }) => watch.year ?? NONE },
    {
      key: 'set',
      header: 'Set',
      sort: ({ watch }) => watch.set && setLabel(watch.set),
      render: ({ watch }) => (
        <span className="row wrap">
          {setLabel(watch.set)}
          {watch.unworn && <Badge>Unworn</Badge>}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sort: ({ watch }) => watch.status,
      render: ({ watch }) => <OwnedStatusBadge watch={watch} />,
    },
    { key: 'cost', header: 'Cost', numeric: true, sort: ({ watch }) => watch.cost, render: ({ watch }) => money(watch.cost) },
    ...(sold
      ? [{ key: 'asked', header: 'Asked', numeric: true, sort: ({ watch }: Row) => watch.ask, render: ({ watch }: Row) => money(watch.ask) }]
      : []),
    {
      key: 'price',
      header: sold ? 'Sold for' : 'Asking',
      numeric: true,
      sort: ({ watch }) => (sold ? watch.soldPrice : watch.ask),
      render: ({ watch }) => money(sold ? watch.soldPrice : watch.ask),
    },
    {
      key: 'profit',
      header: 'Profit',
      numeric: true,
      sort: ({ watch }) => profit(watch),
      render: ({ watch }) => signedMoney(profit(watch)),
    },
  ]
  if (!sold) {
    columns.push(
      {
        key: 'median',
        header: 'Ask vs median',
        numeric: true,
        sort: (row) => row.vsMedian,
        render: (row) => <VersusMedian listing={{ vsMedian: row.vsMedian, priceSuspect: false }} />,
      },
      {
        key: 'buyers',
        header: 'Buyers',
        numeric: true,
        sort: (row) => row.buyers,
        render: (row) => (row.buyers > 0 ? <Badge tone="good">{row.buyers}</Badge> : <span className="muted">0</span>),
      },
    )
  }
  columns.push({
    key: 'held',
    header: sold ? 'Days to sell' : 'Days held',
    numeric: true,
    sort: (row) => row.held,
    render: (row) => row.held ?? NONE,
  })
  return columns
}

function downloadCsv(watches: OwnedWatch[]) {
  const url = URL.createObjectURL(new Blob([writeStockCsv(watches)], { type: 'text/csv' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `my-stock-${isoDate(Date.now())}.csv`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function Tools({ watches }: { watches: OwnedWatch[] }) {
  const { open } = useWorkspace()
  const picker = useRef<HTMLInputElement>(null)
  const [result, setResult] = useState<{ message: string; errors: string[] } | null>(null)

  const upload = async (file: File) => {
    try {
      const imported = readStockCsv(await file.text(), watches, newStockId)
      if (imported.watches.length > 0) saveWatches(imported.watches)
      setResult({ message: `${plural(imported.watches.length, 'watch', 'watches')} loaded from ${file.name}.`, errors: imported.errors })
    } catch (error) {
      setResult({ message: `Nothing was saved from ${file.name}.`, errors: [error instanceof Error ? error.message : 'Unknown error'] })
    }
  }

  return (
    <div className="stock-tools">
      <div className="row wrap">
        <button type="button" className="button" onClick={() => downloadCsv(watches)}>
          Download CSV
        </button>
        <button type="button" className="button" onClick={() => picker.current?.click()}>
          Upload CSV
        </button>
        <button type="button" className="button-primary" onClick={() => open({ kind: 'owned', id: NEW_WATCH })}>
          Add a watch
        </button>
        <input
          ref={picker}
          type="file"
          accept=".csv,text/csv"
          hidden
          aria-label="Stock CSV file"
          onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file) void upload(file)
          }}
        />
      </div>
      {result && (
        <div className={result.errors.length > 0 ? 'error' : 'note'} role="status">
          <p>{result.message}</p>
          {result.errors.map((error) => (
            <p key={error}>{error}</p>
          ))}
        </div>
      )}
    </div>
  )
}

function Kpi({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="kpi">
      <span className="kpi-label">{label}</span>
      <span className="kpi-value">{value}</span>
      <span className="kpi-note">{note}</span>
    </div>
  )
}

export function MyStock() {
  const { data, open } = useWorkspace()
  const watches = useOwnedStock()
  const [tab, setTab] = useState<'held' | 'sold'>('held')
  const summary = useMemo(() => summariseStock(watches), [watches])
  const rows = useMemo(() => buildRows(watches, data), [watches, data])
  const columns = useMemo(() => buildColumns(tab === 'sold'), [tab])
  const shown = rows.filter((row) => (row.watch.status === 'Sold') === (tab === 'sold'))
  const demo = watches.filter((watch) => watch.demo).length
  const wanted = rows.filter((row) => row.buyers > 0).length

  return (
    <>
      <header className="view-head">
        <div>
          <h1>My stock</h1>
          <p>The watches you own, priced against your groups and matched to dealers asking for them.</p>
        </div>
        <Tools watches={watches} />
      </header>
      {demo > 0 && (
        <div className="demo-banner">
          <span>
            <strong>Demo stock.</strong> {plural(demo, 'watch is', 'watches are')} made up, including the costs and sellers. Their photos are
            examples from your chats.
          </span>
          <button type="button" className="button" onClick={clearDemoStock}>
            Clear demo stock
          </button>
        </div>
      )}
      <div className="kpis">
        <Kpi label="In stock" value={count(summary.held)} note={`${count(summary.reserved)} reserved`} />
        <Kpi label="Money in stock" value={money(summary.cost)} note="What you paid" />
        <Kpi label="Asking total" value={money(summary.asking)} note="If everything sells at ask" />
        <Kpi
          label="Expected profit"
          value={signedMoney(summary.expectedProfit)}
          note={
            summary.unpriced > 0
              ? `${plural(summary.unpriced, 'watch', 'watches')} without a cost or ask left out`
              : `${signedMoney(summary.realisedProfit)} made on ${plural(summary.profitSales, 'sale')} with figures`
          }
        />
        <Kpi label="With a buyer" value={count(wanted)} note={`Exact ref asked for in ${BUYER_WINDOW_DAYS} days`} />
      </div>
      <div className="stock-tabs">
        <Tabs
          label="Which watches"
          options={[
            ['held', `In stock (${summary.held})`],
            ['sold', `Sold (${summary.sold})`],
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>
      <DataTable
        key={tab}
        rows={shown}
        columns={columns}
        rowKey={(row) => row.watch.id}
        onOpen={(row) => open({ kind: 'owned', id: row.watch.id })}
        initialSort={tab === 'held' ? { key: 'buyers', descending: true } : { key: 'held', descending: false }}
        empty={tab === 'held' ? 'No watches in stock yet. Add one, or upload a CSV.' : 'Nothing marked as sold yet.'}
      />
      <p className="note stock-note">
        Saved in this browser only. Download the CSV now and then as a backup. It does not include photos.
      </p>
    </>
  )
}
