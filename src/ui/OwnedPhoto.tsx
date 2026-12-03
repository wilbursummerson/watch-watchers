import { useEffect, useState } from 'react'
import type { PhotoRef } from '../domain/types.ts'
import { ownedPhotoUrl } from '../state/ownedPhotos.ts'
import { Thumb } from './common.tsx'

function useOwnedPhoto(id: string | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    setUrl(null)
    if (!id) return
    let live = true
    let current: string | null = null
    void ownedPhotoUrl(id).then((next) => {
      if (live) setUrl((current = next))
      else if (next) URL.revokeObjectURL(next)
    })
    return () => {
      live = false
      if (current) URL.revokeObjectURL(current)
    }
  }, [id])
  return url
}

/** Stands in for a missing photo. */
function Dial() {
  return (
    <svg className="dial" viewBox="0 0 40 40" aria-hidden="true">
      <path d="M15 8 L16 1 H24 L25 8 M15 32 L16 39 H24 L25 32" />
      <circle cx="20" cy="20" r="12.5" />
      <path d="M20 12 V20 L25 23" />
    </svg>
  )
}

/** `example` is a chat photo, shown only for demo watches. */
export function OwnedThumb({ id, example }: { id: string | undefined; example?: PhotoRef }) {
  const url = useOwnedPhoto(id)
  if (!id && example) return <Thumb photo={example} />
  return <span className="thumb">{url ? <img src={url} alt="" /> : <Dial />}</span>
}

export function OwnedGallery({ ids }: { ids: string[] }) {
  const [selected, setSelected] = useState(0)
  const index = Math.min(selected, ids.length - 1)
  const url = useOwnedPhoto(ids[index])
  if (ids.length === 0) return null
  return (
    <div className="gallery">
      <div className="photo-full">{url && <img src={url} alt="Your photo of this watch" />}</div>
      {ids.length > 1 && (
        <div className="gallery-strip">
          {ids.map((id, position) => (
            <button
              key={id}
              type="button"
              aria-label={`Photo ${position + 1}`}
              aria-pressed={position === index}
              onClick={() => setSelected(position)}
            >
              <OwnedThumb id={id} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
