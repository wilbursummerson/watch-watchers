import { describe, expect, it } from 'vitest'
import { cleanSender, dealerKeyOf, groupNameFromFile, parseChat, phoneDigits } from '../src/parse/messages.ts'

const LRM = '‎'

describe('parseChat', () => {
  it('reads iOS exports with multi-line text and attachments', () => {
    const chat = [
      `[01/12/2026, 09:15:53] ~ Sam Time: 126610LN\r`,
      '2022',
      `£9,500 ${LRM}<attached: 0001-PHOTO.jpg>\r`,
      `${LRM}[01/12/2026, 09:15:54] ~ Sam Time: ${LRM}<attached: 0002-PHOTO.jpg>\r`,
    ].join('\n')
    const [first, second] = parseChat(chat, 'Group A')
    expect(first).toMatchObject({
      sender: 'Sam Time',
      text: '126610LN\n2022\n£9,500',
      attachments: ['0001-PHOTO.jpg'],
    })
    expect(first?.at).toBe(new Date(2026, 11, 1, 9, 15, 53).getTime())
    expect(second).toMatchObject({ text: '', attachments: ['0002-PHOTO.jpg'] })
  })

  it('reads Android exports and month-first dates', () => {
    const messages = parseChat('12/25/26, 1:05 PM - Sam: hello\n12/26/26, 12:05 AM - Sam: there', 'G')
    expect(messages.map((m) => m.at)).toEqual([
      new Date(2026, 11, 25, 13, 5).getTime(),
      new Date(2026, 11, 26, 0, 5).getTime(),
    ])
  })

  it('drops system notices but keeps posts whose photo was omitted', () => {
    const chat = [
      `[01/12/2026, 09:00:00] Sam: ${LRM}This message was deleted.`,
      `[01/12/2026, 09:00:01] G: ${LRM}Messages are end-to-end encrypted.`,
      `${LRM}[01/12/2026, 09:00:02] Sam: 16610 £6000 ${LRM}image omitted`,
    ].join('\n')
    expect(parseChat(chat, 'G').map((m) => m.text)).toEqual(['16610 £6000'])
  })
})

describe('senders', () => {
  it('merges the saved and unsaved form of one name', () => {
    expect(dealerKeyOf(cleanSender('~ Sam Time'))).toBe(dealerKeyOf(cleanSender('Sam Time')))
  })

  it('only treats numbers as phones', () => {
    expect(phoneDigits(cleanSender('‪+44 7700 900123‬'))).toBe('447700900123')
    expect(phoneDigits('Dealer 247')).toBeNull()
  })

  it('takes the group name from the export file', () => {
    expect(groupNameFromFile('WhatsApp Chat - UK TRADE (1).zip')).toBe('UK TRADE')
    expect(groupNameFromFile('WhatsApp Chat with UK TRADE.txt')).toBe('UK TRADE')
  })
})
