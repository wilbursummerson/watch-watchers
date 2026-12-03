import type { PhotoRef } from '../domain/types.ts'
import type { ZipArchive } from '../parse/archive.ts'

const MAX_PARALLEL = 4
const THUMB_PIXELS = 160

/** Every export loaded per group: an older one may hold photos that a newer one left out. */
const archives = new Map<string, ZipArchive[]>()
const thumbs = new Map<string, Promise<string | null>>()
const waiting: (() => void)[] = []
let running = 0

export function registerArchive(group: string, archive: ZipArchive) {
  archives.set(group, [...(archives.get(group) ?? []), archive])
}

async function limited<T>(task: () => Promise<T>): Promise<T> {
  if (running >= MAX_PARALLEL) await new Promise<void>((resolve) => waiting.push(resolve))
  running += 1
  try {
    return await task()
  } finally {
    running -= 1
    waiting.shift()?.()
  }
}

async function shrink(blob: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(blob, { resizeWidth: THUMB_PIXELS, resizeQuality: 'medium' })
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0)
  bitmap.close()
  return canvas.convertToBlob({ type: 'image/jpeg', quality: 0.8 })
}

async function readPhoto(photo: PhotoRef): Promise<Blob | null> {
  for (const archive of archives.get(photo.group) ?? []) {
    const blob = await archive.file(photo.file)
    if (blob) return blob
  }
  return null
}

/** Photos average 400 KB, so tables keep only a small copy of each. */
export function thumbnailUrl(photo: PhotoRef): Promise<string | null> {
  const key = `${photo.group}/${photo.file}`
  let url = thumbs.get(key)
  if (!url) {
    url = limited(async () => {
      const blob = await readPhoto(photo)
      return blob ? URL.createObjectURL(await shrink(blob)) : null
    }).catch(() => null)
    thumbs.set(key, url)
  }
  return url
}

/** The caller must revoke the returned URL. */
export async function fullPhotoUrl(photo: PhotoRef): Promise<string | null> {
  const blob = await readPhoto(photo).catch(() => null)
  return blob ? URL.createObjectURL(new Blob([blob], { type: 'image/jpeg' })) : null
}
