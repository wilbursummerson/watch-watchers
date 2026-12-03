import type { ChatSource } from '../domain/dataset.ts'
import { ZipArchive, blobSource, httpSource, type ByteSource } from '../parse/archive.ts'
import { groupNameFromFile } from '../parse/messages.ts'
import { registerArchive } from './photos.ts'

interface ExportFile {
  name: string
  source: ByteSource
}

async function readExport({ name, source }: ExportFile): Promise<ChatSource> {
  const group = groupNameFromFile(name)
  if (/\.txt$/i.test(name)) {
    return { group, text: new TextDecoder().decode(await source.read(0, source.size)) }
  }
  const archive = await ZipArchive.open(source)
  registerArchive(group, archive)
  return { group, text: await archive.transcript() }
}

export interface LoadResult {
  sources: ChatSource[]
  errors: string[]
}

async function readAll(files: ExportFile[]): Promise<LoadResult> {
  const results = await Promise.allSettled(files.map(readExport))
  const result: LoadResult = { sources: [], errors: [] }
  for (const [index, outcome] of results.entries()) {
    if (outcome.status === 'fulfilled') result.sources.push(outcome.value)
    else result.errors.push(`${files[index]?.name}: ${(outcome.reason as Error).message}`)
  }
  return result
}

/** Exports sitting in the project folder, offered by the local Vite server. */
export async function loadFolderExports(): Promise<LoadResult> {
  const response = await fetch('/api/exports')
  if (!response.ok || !response.headers.get('Content-Type')?.includes('json')) return { sources: [], errors: [] }
  const list = (await response.json()) as { name: string; size: number }[]
  return readAll(
    list.map(({ name, size }) => ({ name, source: httpSource(`/api/exports/${encodeURIComponent(name)}`, size) })),
  )
}

export function loadPickedFiles(files: File[]): Promise<LoadResult> {
  return readAll(files.map((file) => ({ name: file.name, source: blobSource(file) })))
}
