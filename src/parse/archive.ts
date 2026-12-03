/** Reads single files out of a zip without loading the rest of it. */

export interface ByteSource {
  size: number
  read(start: number, end: number): Promise<Uint8Array<ArrayBuffer>>
}

export function blobSource(blob: Blob): ByteSource {
  return {
    size: blob.size,
    read: async (start, end) => new Uint8Array(await blob.slice(start, end).arrayBuffer()),
  }
}

export function httpSource(url: string, size: number): ByteSource {
  return {
    size,
    read: async (start, end) => {
      if (end <= start) return new Uint8Array()
      const response = await fetch(url, { headers: { Range: `bytes=${start}-${end - 1}` } })
      if (response.status !== 206) throw new Error(`Could not read the export (${response.status})`)
      return new Uint8Array(await response.arrayBuffer())
    },
  }
}

interface Entry {
  name: string
  compressed: boolean
  compressedSize: number
  headerOffset: number
}

const END_RECORD = 0x06054b50
const ZIP64_LOCATOR = 0x07064b50
const CENTRAL_ENTRY = 0x02014b50
const ZIP64_EXTRA = 0x0001
const MAX_U32 = 0xffffffff
/** The end record is 22 bytes plus a comment of up to 64 KB. */
const TAIL_SIZE = 22 + 0xffff

const viewOf = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)

async function locateDirectory(source: ByteSource): Promise<{ offset: number; size: number }> {
  const tailStart = Math.max(0, source.size - TAIL_SIZE)
  const view = viewOf(await source.read(tailStart, source.size))
  let end = view.byteLength - 22
  while (end >= 0 && view.getUint32(end, true) !== END_RECORD) end -= 1
  if (end < 0) throw new Error('This file is not a complete zip archive')

  const locator = end - 20
  if (locator >= 0 && view.getUint32(locator, true) === ZIP64_LOCATOR) {
    const recordOffset = Number(view.getBigUint64(locator + 8, true))
    const record = viewOf(await source.read(recordOffset, recordOffset + 56))
    return { size: Number(record.getBigUint64(40, true)), offset: Number(record.getBigUint64(48, true)) }
  }
  return { size: view.getUint32(end + 12, true), offset: view.getUint32(end + 16, true) }
}

/** Archives over 4 GB keep the true sizes in an extra field. */
function applyZip64(entry: Entry, fullSize: number, extra: DataView) {
  for (let at = 0; at + 4 <= extra.byteLength; at += 4 + extra.getUint16(at + 2, true)) {
    if (extra.getUint16(at, true) !== ZIP64_EXTRA) continue
    let field = at + 4
    if (fullSize === MAX_U32) field += 8
    if (entry.compressedSize === MAX_U32) {
      entry.compressedSize = Number(extra.getBigUint64(field, true))
      field += 8
    }
    if (entry.headerOffset === MAX_U32) entry.headerOffset = Number(extra.getBigUint64(field, true))
    return
  }
}

function readEntries(directory: Uint8Array): Map<string, Entry> {
  const view = viewOf(directory)
  const decoder = new TextDecoder()
  const entries = new Map<string, Entry>()
  let at = 0
  while (at + 46 <= view.byteLength && view.getUint32(at, true) === CENTRAL_ENTRY) {
    const nameEnd = at + 46 + view.getUint16(at + 28, true)
    const extraEnd = nameEnd + view.getUint16(at + 30, true)
    const path = decoder.decode(directory.subarray(at + 46, nameEnd))
    const entry: Entry = {
      name: path.split('/').pop() ?? path,
      compressed: view.getUint16(at + 10, true) !== 0,
      compressedSize: view.getUint32(at + 20, true),
      headerOffset: view.getUint32(at + 42, true),
    }
    applyZip64(entry, view.getUint32(at + 24, true), viewOf(directory.subarray(nameEnd, extraEnd)))
    if (entry.name) entries.set(entry.name, entry)
    at = extraEnd + view.getUint16(at + 32, true)
  }
  return entries
}

export class ZipArchive {
  private readonly source: ByteSource
  private readonly entries: Map<string, Entry>

  private constructor(source: ByteSource, entries: Map<string, Entry>) {
    this.source = source
    this.entries = entries
  }

  static async open(source: ByteSource): Promise<ZipArchive> {
    const { offset, size } = await locateDirectory(source)
    return new ZipArchive(source, readEntries(await source.read(offset, offset + size)))
  }

  get names(): string[] {
    return [...this.entries.keys()]
  }

  async file(name: string): Promise<Blob | null> {
    const entry = this.entries.get(name)
    if (!entry) return null
    // The local header repeats the name and extra field, with lengths that can differ.
    const header = viewOf(await this.source.read(entry.headerOffset, entry.headerOffset + 30))
    const start = entry.headerOffset + 30 + header.getUint16(26, true) + header.getUint16(28, true)
    const blob = new Blob([await this.source.read(start, start + entry.compressedSize)])
    if (!entry.compressed) return blob
    return new Response(blob.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob()
  }

  /** iOS names the transcript _chat.txt; Android names it after the group. */
  async transcript(): Promise<string> {
    const name = this.names.find((n) => n === '_chat.txt') ?? this.names.find((n) => /\.txt$/i.test(n))
    const blob = name ? await this.file(name) : null
    if (!blob) throw new Error('No chat text found in this zip')
    return blob.text()
  }
}
