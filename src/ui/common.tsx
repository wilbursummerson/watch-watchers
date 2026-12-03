import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Listing, PhotoRef, WatchIdentity } from '../domain/types.ts'
import { fullPhotoUrl, thumbnailUrl } from '../state/photos.ts'
import { useWorkspace, type RecordLink } from '../state/workspace.ts'
import { signedPercent } from './format.ts'

type Tone = 'neutral' | 'good' | 'warning' | 'critical' | 'accent'

export function Badge({ tone = 'neutral', title, children }: { tone?: Tone; title?: string; children: ReactNode }) {
  return (
    <span className={`badge badge-${tone}`} title={title}>
      {children}
    </span>
  )
}

/** A link to another record. Stops the click so it works inside clickable rows and cards. */
export function Link({ to, children }: { to: RecordLink; children: ReactNode }) {
  const { open } = useWorkspace()
  return (
    <button
      type="button"
      className="link"
      onClick={(event) => {
        event.stopPropagation()
        open(to)
      }}
      onKeyDown={(event) => {
        // Escape still has to reach the drawer.
        if (event.key === 'Enter' || event.key === ' ') event.stopPropagation()
      }}
    >
      {children}
    </button>
  )
}

export function DealerLink({ id }: { id: string }) {
  const { data } = useWorkspace()
  return <Link to={{ kind: 'dealer', id }}>{data.dealers.get(id)?.name ?? id}</Link>
}

export function RefLink({ watch }: { watch: WatchIdentity }) {
  const { data } = useWorkspace()
  if (!watch.ref) return <span className="muted">No ref</span>
  const label = (
    <span className="ref">
      {watch.ref}
      {watch.refInferred && <span title="Worked out from a nickname in the post">*</span>}
    </span>
  )
  return data.refs.has(watch.ref) ? <Link to={{ kind: 'ref', id: watch.ref }}>{label}</Link> : <span>{label}</span>
}

export function StatusBadge({ listing }: { listing: Listing }) {
  if (listing.status === 'sold') {
    return listing.soldConfidence === 'firm' ? (
      <Badge tone="good">Sold</Badge>
    ) : (
      <Badge tone="good" title="The seller posted “sold” with several watches live, or within minutes of this post. This was their latest.">
        Likely sold
      </Badge>
    )
  }
  if (listing.status === 'stale') return <Badge title="Not reposted for 30 days">Stale</Badge>
  return listing.onHold ? <Badge tone="warning">On hold</Badge> : <Badge tone="accent">Open</Badge>
}

/** Below the median reads blue and fills left; above reads orange and fills right. */
export function VersusMedian({ listing }: { listing: Pick<Listing, 'vsMedian' | 'priceSuspect'> }) {
  if (listing.priceSuspect) {
    return (
      <Badge tone="warning" title="Far from this ref’s median: a special dial, parts, or a misread price">
        Check price
      </Badge>
    )
  }
  const value = listing.vsMedian
  if (value === null) return <span className="muted" title="Fewer than 3 asks for this ref">{signedPercent(value)}</span>
  const side = value < 0 ? 'below' : 'above'
  // 10% either way fills the half-track.
  const width = Math.min(50, Math.abs(value) * 500)
  return (
    <span className="versus">
      <span className="versus-track" aria-hidden="true">
        {value !== 0 && <span className={`versus-fill ${side}`} style={{ width: `${width}%` }} />}
      </span>
      <span className={`versus-value text-${side}`}>{signedPercent(value)}</span>
    </span>
  )
}

export function Thumb({ photo }: { photo: PhotoRef | undefined }) {
  const holder = useRef<HTMLSpanElement>(null)
  const [url, setUrl] = useState<string | null>(null)
  const group = photo?.group
  const file = photo?.file
  useEffect(() => {
    setUrl(null)
    const element = holder.current
    if (!element || !group || !file) return
    let live = true
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        observer.disconnect()
        void thumbnailUrl({ group, file }).then((next) => live && setUrl(next))
      },
      { rootMargin: '200px' },
    )
    observer.observe(element)
    return () => {
      live = false
      observer.disconnect()
    }
  }, [group, file])
  return (
    <span ref={holder} className="thumb">
      {url && <img src={url} alt="" />}
    </span>
  )
}

function FullPhoto({ photo }: { photo: PhotoRef }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let current: string | null = null
    let live = true
    void fullPhotoUrl(photo).then((next) => {
      if (live) setUrl((current = next))
      else if (next) URL.revokeObjectURL(next)
    })
    return () => {
      live = false
      if (current) URL.revokeObjectURL(current)
    }
  }, [photo])
  return <div className="photo-full">{url && <img src={url} alt="Watch photo from the chat" />}</div>
}

const FIRST_PHOTOS = 12

export function Gallery({ photos }: { photos: PhotoRef[] }) {
  const [selected, setSelected] = useState(0)
  const [showAll, setShowAll] = useState(false)
  const current = photos[selected]
  if (!current) return <p className="muted">No photos in the export for this post.</p>
  const shown = showAll ? photos : photos.slice(0, FIRST_PHOTOS)
  return (
    <div className="gallery">
      <FullPhoto key={`${current.group}/${current.file}`} photo={current} />
      {photos.length > 1 && (
        <div className="gallery-strip">
          {shown.map((photo, index) => (
            <button
              key={`${photo.group}/${photo.file}`}
              type="button"
              aria-label={`Photo ${index + 1}`}
              aria-pressed={index === selected}
              onClick={() => setSelected(index)}
            >
              <Thumb photo={photo} />
            </button>
          ))}
          {shown.length < photos.length && (
            <button type="button" className="button" onClick={() => setShowAll(true)}>
              All {photos.length}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export function Section({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section className="section">
      <h3>{title}</h3>
      {note && <p className="note">{note}</p>}
      {children}
    </section>
  )
}

export function Facts({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="facts">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>
}

export function Tabs<T extends string>(props: {
  label: string
  options: readonly (readonly [T, string])[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <div className="tabs" role="group" aria-label={props.label}>
      {props.options.map(([value, label]) => (
        <button key={value} type="button" aria-pressed={value === props.value} onClick={() => props.onChange(value)}>
          {label}
        </button>
      ))}
    </div>
  )
}
