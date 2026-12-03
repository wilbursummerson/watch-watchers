import { deflateRawSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { ZipArchive, blobSource } from '../src/parse/archive.ts'

/** A minimal zip writer, so no real export is needed. */
function zip(files: { name: string; body: string; deflate?: boolean }[]): Blob {
  const local: Buffer[] = []
  const central: Buffer[] = []
  let offset = 0
  for (const { name, body, deflate } of files) {
    const data = deflate ? deflateRawSync(Buffer.from(body)) : Buffer.from(body)
    const header = Buffer.alloc(30)
    header.writeUInt32LE(0x04034b50, 0)
    header.writeUInt16LE(deflate ? 8 : 0, 8)
    header.writeUInt16LE(Buffer.byteLength(name), 26)
    local.push(header, Buffer.from(name), data)

    const record = Buffer.alloc(46)
    record.writeUInt32LE(0x02014b50, 0)
    record.writeUInt16LE(deflate ? 8 : 0, 10)
    record.writeUInt32LE(data.length, 20)
    record.writeUInt32LE(Buffer.byteLength(body), 24)
    record.writeUInt16LE(Buffer.byteLength(name), 28)
    record.writeUInt32LE(offset, 42)
    central.push(record, Buffer.from(name))
    offset += 30 + Buffer.byteLength(name) + data.length
  }
  const directory = Buffer.concat(central)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt32LE(directory.length, 12)
  end.writeUInt32LE(offset, 16)
  return new Blob([Buffer.concat([...local, directory, end])])
}

describe('ZipArchive', () => {
  it('reads stored and deflated files', async () => {
    const archive = await ZipArchive.open(
      blobSource(
        zip([
          { name: 'photo.jpg', body: 'pixels' },
          { name: '_chat.txt', body: 'hello £ '.repeat(50), deflate: true },
        ]),
      ),
    )
    expect(await (await archive.file('photo.jpg'))?.text()).toBe('pixels')
    expect(await archive.transcript()).toBe('hello £ '.repeat(50))
    expect(await archive.file('missing.jpg')).toBeNull()
  })

  it('explains a file that is not a zip', async () => {
    await expect(ZipArchive.open(blobSource(new Blob(['nope'])))).rejects.toThrow('not a complete zip')
  })
})
