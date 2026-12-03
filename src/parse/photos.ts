import type { ChatMessage, PhotoRef } from '../domain/types.ts'

/** Photos sent this close together belong to one burst. */
const BURST_GAP_MS = 2 * 60 * 1000
const IMAGE = /\.(?:jpe?g|png|webp)$/i

const isPhotoOnly = (message: ChatMessage) => message.text === '' && message.attachments.length > 0

function photosOf(message: ChatMessage): PhotoRef[] {
  return message.attachments
    .filter((file) => IMAGE.test(file) && !file.includes('STICKER'))
    .map((file) => ({ group: message.group, file }))
}

function splitBursts(messages: ChatMessage[]): ChatMessage[][] {
  const bursts: ChatMessage[][] = []
  const latest = new Map<string, ChatMessage[]>()
  for (const message of messages) {
    const key = `${message.group}|${message.dealerKey}`
    const open = latest.get(key)
    const previous = open?.[open.length - 1]
    if (open && previous && message.at - previous.at <= BURST_GAP_MS) {
      open.push(message)
    } else {
      const burst = [message]
      latest.set(key, burst)
      bursts.push(burst)
    }
  }
  return bursts
}

/**
 * Albums arrive as separate messages. Some dealers send photos and then the text, others
 * caption the first photo and send the rest after. A burst that opens with loose photos,
 * followed by text with no photo of its own, is treated as the first kind throughout.
 */
export function assignPhotos(messages: ChatMessage[]): Map<string, PhotoRef[]> {
  const photos = new Map<string, PhotoRef[]>()
  for (const burst of splitBursts(messages)) {
    const texts = burst.filter((message) => message.text !== '')
    if (texts.length === 0) continue
    for (const message of texts) photos.set(message.id, photosOf(message))

    const firstText = texts[0]
    const opensLoose = burst[0] !== undefined && isPhotoOnly(burst[0])
    const photosFirst = opensLoose && firstText?.attachments.length === 0
    for (const [index, message] of burst.entries()) {
      if (!isPhotoOnly(message)) continue
      const next = burst.slice(index + 1).find((other) => other.text !== '')
      const previous = burst.slice(0, index).findLast((other) => other.text !== '')
      const owner = photosFirst ? (next ?? previous) : (previous ?? next)
      if (owner) photos.get(owner.id)?.push(...photosOf(message))
    }
  }
  return photos
}
