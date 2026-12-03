/** The user's own photos, kept in IndexedDB because localStorage holds only about 5 MB. */

const DATABASE = 'watch-watchers'
const STORE = 'my-stock-photos'
const LONGEST_SIDE = 1600

let database: Promise<IDBDatabase> | null = null

function openDatabase(): Promise<IDBDatabase> {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  }).catch((error: unknown) => {
    database = null
    throw error
  })
  return database
}

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T> | null): Promise<T | null> {
  const transaction = (await openDatabase()).transaction(STORE, mode)
  const request = run(transaction.objectStore(STORE))
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve(request?.result ?? null)
    transaction.onerror = () => reject(transaction.error)
    transaction.onabort = () => reject(transaction.error)
  })
}

async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error(`${file.name} is not a photo this browser can read. Try a JPEG or PNG.`)
  })
  const scale = Math.min(1, LONGEST_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = new OffscreenCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale))
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas.convertToBlob({ type: 'image/jpeg', quality: 0.85 })
}

/** Reads every photo before storing any, so one bad file saves nothing. */
export async function savePhotos(files: File[]): Promise<string[]> {
  const photos = await Promise.all(files.map(async (file) => ({ id: crypto.randomUUID() as string, blob: await shrink(file) })))
  if (photos.length === 0) return []
  await withStore('readwrite', (store) => {
    for (const { id, blob } of photos) store.put(blob, id)
    return null
  })
  return photos.map((photo) => photo.id)
}

export async function deletePhotos(ids: string[]): Promise<void> {
  if (ids.length === 0) return
  try {
    await withStore('readwrite', (store) => {
      for (const id of ids) store.delete(id)
      return null
    })
  } catch (error) {
    console.error('Could not delete stock photos', error)
  }
}

/** The caller must revoke the returned URL. */
export async function ownedPhotoUrl(id: string): Promise<string | null> {
  const blob = await withStore<Blob>('readonly', (store) => store.get(id)).catch(() => null)
  return blob ? URL.createObjectURL(blob) : null
}
