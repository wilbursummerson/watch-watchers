import { useEffect, useRef, type ComponentType, type ReactNode } from 'react'
import { useWorkspace, type RecordLink, type Workspace } from '../../state/workspace.ts'
import { Empty } from '../common.tsx'
import { DealerDrawer } from './DealerDrawer.tsx'
import { GroupDrawer } from './GroupDrawer.tsx'
import { ListingDrawer } from './ListingDrawer.tsx'
import { OwnedDrawer } from './OwnedDrawer.tsx'
import { PairingDrawer } from './PairingDrawer.tsx'
import { RefDrawer } from './RefDrawer.tsx'
import { RequestDrawer } from './RequestDrawer.tsx'

const TITLES: Record<RecordLink['kind'], string> = {
  listing: 'Listing',
  dealer: 'Dealer',
  ref: 'Reference',
  group: 'Group',
  pairing: 'Pairing',
  request: 'Wanted request',
  owned: 'My stock',
}

/** The record's body, or null when it is no longer in the loaded exports. */
function bodyOf({ kind, id }: RecordLink, { data, pairings }: Workspace): ReactNode {
  switch (kind) {
    case 'listing': {
      const listing = data.listings.find((item) => item.id === id)
      return listing ? <ListingDrawer listing={listing} /> : null
    }
    case 'dealer': {
      const dealer = data.dealers.get(id)
      return dealer ? <DealerDrawer dealer={dealer} /> : null
    }
    case 'ref': {
      const stats = data.refs.get(id)
      return stats ? <RefDrawer stats={stats} /> : null
    }
    case 'group': {
      const group = data.groups.find((item) => item.name === id)
      return group ? <GroupDrawer group={group} /> : null
    }
    case 'pairing': {
      const pairing = pairings.find((item) => item.id === id)
      return pairing ? <PairingDrawer pairing={pairing} /> : null
    }
    case 'request': {
      const request = data.requests.find((item) => item.id === id)
      return request ? <RequestDrawer request={request} /> : null
    }
    case 'owned':
      return <OwnedDrawer id={id} />
  }
}

interface Props {
  record: RecordLink
  canGoBack: boolean
  onBack: () => void
  onClose: () => void
  Boundary: ComponentType<{ children: ReactNode }>
}

export function Drawer({ record, canGoBack, onBack, onClose, Boundary }: Props) {
  const workspace = useWorkspace()
  const panel = useRef<HTMLElement>(null)
  const recordKey = `${record.kind}:${record.id}`

  useEffect(() => {
    const opener = document.activeElement
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
    }
  }, [])

  useEffect(() => {
    panel.current?.scrollTo(0, 0)
    panel.current?.focus({ preventScroll: true })
  }, [recordKey])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <aside ref={panel} className="drawer" aria-label={`${TITLES[record.kind]} details`} tabIndex={-1}>
      <div className="drawer-bar">
        {canGoBack && (
          <button type="button" className="button" onClick={onBack}>
            Back
          </button>
        )}
        <span className="muted">{TITLES[record.kind]}</span>
        <button type="button" className="button" onClick={onClose}>
          Close
        </button>
      </div>
      <Boundary key={recordKey}>
        {bodyOf(record, workspace) ?? <Empty>This record is no longer in the loaded exports.</Empty>}
      </Boundary>
    </aside>
  )
}
