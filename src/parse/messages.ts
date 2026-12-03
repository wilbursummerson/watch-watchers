import type { ChatMessage } from '../domain/types.ts'

// iOS:     [03/12/2026, 10:20:48] Name: text
// Android: 03/12/2026, 10:20 - Name: text
const IOS_HEADER = /^[‎‏]*\[(\d{1,2})[/.](\d{1,2})[/.](\d{2,4}),? (\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s?([ap])\.?m\.?)?\] (.*)$/i
const ANDROID_HEADER = /^[‎‏]*(\d{1,2})[/.](\d{1,2})[/.](\d{2,4}),? (\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s?([ap])\.?m\.?)? - (.*)$/i

const ATTACHED = /[‎‏]*<attached: ([^>]+)>/g
const ANDROID_ATTACHED = /^[‎‏]*(\S+\.(?:jpg|jpeg|png|webp|mp4)) \(file attached\)$/gim
const OMITTED = /[‎‏]*(?:<Media omitted>|(?:image|video|audio|sticker|GIF|document|Contact card) omitted)/g
const EDITED = /[‎‏]*<This message was edited>/g
const INVISIBLE = /[​-‏‪-‮⁠-⁩﻿]/g

interface RawMessage {
  first: number
  second: number
  year: number
  hour: number
  minute: number
  sec: number
  rest: string
}

export function cleanSender(raw: string): string {
  return raw
    .replace(INVISIBLE, '')
    .replace(/[  ]/g, ' ')
    .replace(/^\s*~\s*/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function phoneDigits(sender: string): string | null {
  if (!/^\+?[\d\s().-]+$/.test(sender)) return null
  const digits = sender.replace(/\D/g, '')
  return digits.length >= 9 && digits.length <= 15 ? digits : null
}

/** The same dealer appears with and without "~", and across groups. */
export function dealerKeyOf(sender: string): string {
  return phoneDigits(sender) ?? sender.toLowerCase()
}

export function groupNameFromFile(fileName: string): string {
  return fileName
    .replace(/\.(zip|txt)$/i, '')
    .replace(/^WhatsApp Chat\s*(?:-|with)\s*/i, '')
    .replace(/\s*\(\d+\)$/, '')
    .trim()
}

function readHeader(line: string): RawMessage | null {
  const match = IOS_HEADER.exec(line) ?? ANDROID_HEADER.exec(line)
  if (!match) return null
  const year = Number(match[3])
  let hour = Number(match[4])
  const meridiem = match[7]?.toLowerCase()
  if (meridiem === 'p' && hour < 12) hour += 12
  if (meridiem === 'a' && hour === 12) hour = 0
  return {
    first: Number(match[1]),
    second: Number(match[2]),
    year: year < 100 ? 2000 + year : year,
    hour,
    minute: Number(match[5]),
    sec: Number(match[6] ?? 0),
    rest: match[8] ?? '',
  }
}

function splitRaw(source: string): RawMessage[] {
  const raw: RawMessage[] = []
  for (const line of source.replace(/\r/g, '').split('\n')) {
    const header = readHeader(line.replace(/ /g, ' '))
    const current = raw[raw.length - 1]
    if (header) raw.push(header)
    else if (current) current.rest += `\n${line}`
  }
  return raw
}

/** Notices such as "X added you" or "This message was deleted" start with an LRM mark. */
function isSystemNotice(body: string, attachments: string[], hadOmitted: boolean): boolean {
  return body.startsWith('‎') && attachments.length === 0 && !hadOmitted
}

export function parseChat(source: string, group: string): ChatMessage[] {
  const raw = splitRaw(source)
  const monthFirst = raw.some((m) => m.second > 12) && !raw.some((m) => m.first > 12)
  const messages: ChatMessage[] = []

  for (const [index, entry] of raw.entries()) {
    const split = entry.rest.indexOf(': ')
    const headerEnd = entry.rest.indexOf('\n')
    if (split < 0 || (headerEnd >= 0 && headerEnd < split)) continue
    const sender = cleanSender(entry.rest.slice(0, split))
    const body = entry.rest.slice(split + 2)
    if (!sender || sender === group) continue

    const attachments = [...body.matchAll(ATTACHED), ...body.matchAll(ANDROID_ATTACHED)].map((m) => m[1] ?? '')
    const withoutMedia = body.replace(ATTACHED, '').replace(ANDROID_ATTACHED, '')
    const withoutOmitted = withoutMedia.replace(OMITTED, '')
    if (isSystemNotice(body, attachments, withoutOmitted !== withoutMedia)) continue

    const day = monthFirst ? entry.second : entry.first
    const month = monthFirst ? entry.first : entry.second
    messages.push({
      id: `${group}#${index}`,
      at: new Date(entry.year, month - 1, day, entry.hour, entry.minute, entry.sec).getTime(),
      sender,
      dealerKey: dealerKeyOf(sender),
      group,
      text: withoutOmitted.replace(EDITED, '').replace(INVISIBLE, '').replace(/[  ]/g, ' ').trim(),
      attachments,
    })
  }
  return messages
}
