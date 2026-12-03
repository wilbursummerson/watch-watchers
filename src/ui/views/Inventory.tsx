import { useMemo } from 'react'
import type { Listing } from '../../domain/types.ts'
import { NO_FILTERS, useWorkspace, type InventoryFilters } from '../../state/workspace.ts'
import { DataTable, type Column } from '../DataTable.tsx'
import { Badge, DealerLink, Link, RefLink, StatusBadge, Thumb, VersusMedian } from '../common.tsx'
import { NONE, ago, askText, plural, setLabel } from '../format.ts'
import { brandOptions, filterListings, modelOptions } from '../inventoryFilter.ts'

type Option = readonly [value: string, label: string]

const SET_OPTIONS: Option[] = [
  ['full', 'Full set'],
  ['partial', 'Card or box'],
  ['watch', 'Watch only'],
]

const same = (value: string): Option => [value, value]

function Select(props: { label: string; all: string; value: string; options: Option[]; onChange: (value: string) => void }) {
  return (
    <label className="field">
      {props.label}
      <select value={props.value} onChange={(event) => props.onChange(event.target.value)}>
        <option value="">{props.all}</option>
        {props.options.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    </label>
  )
}

function PriceInput(props: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="field">
      {props.label}
      <input
        inputMode="numeric"
        size={8}
        placeholder="£"
        value={props.value}
        onChange={(event) => props.onChange(event.target.value)}
      />
    </label>
  )
}

function Check(props: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="check">
      <input type="checkbox" checked={props.checked} onChange={(event) => props.onChange(event.target.checked)} />
      {props.label}
    </label>
  )
}

function Filters() {
  const { data, filters, setFilters } = useWorkspace()
  const set = (change: Partial<InventoryFilters>) => setFilters({ ...filters, ...change })
  const brands = useMemo(() => brandOptions(data.listings).map(same), [data])
  const models = useMemo(() => modelOptions(data.listings, filters.brand).map(same), [data, filters.brand])
  const dealers = useMemo(
    () =>
      [...data.dealers.values()]
        .filter((dealer) => dealer.listings.length > 0)
        .map((dealer): Option => [dealer.key, dealer.name])
        .sort((a, b) => a[1].localeCompare(b[1])),
    [data],
  )
  const changed = Object.entries(filters).some(([key, value]) => value !== NO_FILTERS[key as keyof InventoryFilters])

  return (
    <div className="filters filter-bar">
      <Select
        label="Brand"
        all="All brands"
        value={filters.brand}
        options={brands}
        onChange={(brand) => {
          const keepModel = modelOptions(data.listings, brand).includes(filters.model)
          set({ brand, model: keepModel ? filters.model : '' })
        }}
      />
      <Select label="Model" all="All models" value={filters.model} options={models} onChange={(model) => set({ model })} />
      <PriceInput label="Ask from" value={filters.minPrice} onChange={(minPrice) => set({ minPrice })} />
      <PriceInput label="Ask to" value={filters.maxPrice} onChange={(maxPrice) => set({ maxPrice })} />
      <Select
        label="Group"
        all="All groups"
        value={filters.group}
        options={data.groups.map((group) => same(group.name))}
        onChange={(group) => set({ group })}
      />
      <Select label="Dealer" all="All dealers" value={filters.dealer} options={dealers} onChange={(dealer) => set({ dealer })} />
      <Select label="Set" all="Any set" value={filters.set} options={SET_OPTIONS} onChange={(value) => set({ set: value })} />
      <Check label="Unworn" checked={filters.unworn} onChange={(unworn) => set({ unworn })} />
      <Check
        label="Below median only"
        checked={filters.belowMedian}
        onChange={(belowMedian) => set({ belowMedian })}
      />
      <Check
        label="Include sold and stale"
        checked={filters.includeClosed}
        onChange={(includeClosed) => set({ includeClosed })}
      />
      {changed && (
        <button type="button" className="button" onClick={() => setFilters(NO_FILTERS)}>
          Clear
        </button>
      )}
    </div>
  )
}

function buildColumns(asOf: number, dealerName: (key: string) => string, withStatus: boolean): Column<Listing>[] {
  const columns: Column<Listing>[] = [
    { key: 'photo', header: 'Photo', render: (l) => <Thumb photo={l.photos[0]} /> },
    { key: 'ref', header: 'Ref', sort: (l) => l.ref, render: (l) => <RefLink watch={l} /> },
    { key: 'model', header: 'Model', sort: (l) => l.model, render: (l) => l.model },
    { key: 'brand', header: 'Brand', sort: (l) => l.brand, render: (l) => l.brand },
    { key: 'price', header: 'Ask', numeric: true, sort: (l) => l.price?.gbp ?? null, render: (l) => askText(l.price) },
    {
      key: 'median',
      header: 'vs ref median',
      numeric: true,
      sort: (l) => l.vsMedian,
      render: (l) => <VersusMedian listing={l} />,
    },
    { key: 'year', header: 'Year', numeric: true, sort: (l) => l.year, render: (l) => l.year ?? NONE },
    { key: 'set', header: 'Set', sort: (l) => (l.set ? setLabel(l.set) : null), render: (l) => setLabel(l.set) },
    {
      key: 'unworn',
      header: 'Unworn',
      sort: (l) => (l.unworn ? 0 : 1),
      render: (l) => (l.unworn ? <Badge>Unworn</Badge> : <span className="muted">{NONE}</span>),
    },
    {
      key: 'dealer',
      header: 'Dealer',
      sort: (l) => dealerName(l.dealerKey),
      render: (l) => <DealerLink id={l.dealerKey} />,
    },
    {
      key: 'group',
      header: 'Group',
      sort: (l) => l.groups[0] ?? null,
      render: (l) => (
        <span className="wrap">
          {l.groups.map((name) => (
            <Link key={name} to={{ kind: 'group', id: name }}>
              {name}
            </Link>
          ))}
        </span>
      ),
    },
    { key: 'posted', header: 'Posted', numeric: true, sort: (l) => l.lastPosted, render: (l) => ago(l.lastPosted, asOf) },
    {
      key: 'drops',
      header: 'Price drops',
      numeric: true,
      sort: (l) => l.priceDrops,
      render: (l) => l.priceDrops || <span className="muted">0</span>,
    },
  ]
  if (withStatus) {
    columns.splice(1, 0, { key: 'status', header: 'Status', sort: (l) => l.status, render: (l) => <StatusBadge listing={l} /> })
  }
  return columns
}

export function Inventory() {
  const { data, filters, open } = useWorkspace()
  const rows = useMemo(() => filterListings(data.listings, filters), [data, filters])
  const columns = useMemo(
    () => buildColumns(data.asOf, (key) => data.dealers.get(key)?.name ?? key, filters.includeClosed),
    [data, filters.includeClosed],
  )
  return (
    <>
      <header className="view-head">
        <div>
          <h1>Stock on the floor</h1>
          <p>Every watch posted across your groups, reposts merged into one line, priced against the market.</p>
        </div>
        <span className="pill" role="status">
          {plural(rows.length, filters.includeClosed ? 'listing' : 'open listing')}
        </span>
      </header>
      <Filters />
      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(listing) => listing.id}
        onOpen={(listing) => open({ kind: 'listing', id: listing.id })}
        initialSort={{ key: 'posted', descending: true }}
        empty="No listings match these filters."
      />
    </>
  )
}
