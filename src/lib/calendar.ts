import { Capacitor } from '@capacitor/core'
import { shareFile } from './share'

/** One duty as a calendar entry. Times are ISO instants. */
export interface CalendarItem {
  id: string
  title: string
  details: string
  start: string
  end: string
}

/** "20261110T170000Z" */
function utcStamp(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}

/** Google Calendar "new event" link with everything filled in; the person just taps Save. */
export function googleCalendarUrl(item: CalendarItem): string {
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: item.title,
    dates: `${utcStamp(item.start)}/${utcStamp(item.end)}`,
    details: item.details,
    ctz: 'Africa/Lagos',
  })
  return `https://calendar.google.com/calendar/render?${params.toString()}`
}

function escapeIcs(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1')
}

/** A one-event .ics file (iPhone, Outlook, laptops), with an alert an hour before. */
export function icsFile(item: CalendarItem, now: Date = new Date()): string {
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//RCF FUTA//OC-HUB//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    // the same duty added twice updates the one entry instead of duplicating it
    `UID:${item.id}@oc-hub`,
    `DTSTAMP:${utcStamp(now.toISOString())}`,
    `DTSTART:${utcStamp(item.start)}`,
    `DTEND:${utcStamp(item.end)}`,
    `SUMMARY:${escapeIcs(item.title)}`,
    `DESCRIPTION:${escapeIcs(item.details)}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcs(item.title)}`,
    'TRIGGER:-PT1H',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}

/** Android app: opens Google Calendar. Website: downloads an .ics file the phone or laptop opens in its calendar. */
export async function addToCalendar(item: CalendarItem): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    // an outside link: Capacitor hands it to Android (Calendar app or browser), as the update banner's download link does
    const a = document.createElement('a')
    a.href = googleCalendarUrl(item)
    a.click()
    return
  }
  const slug = item.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  await shareFile(new Blob([icsFile(item)], { type: 'text/calendar' }), `${slug || 'duty'}.ics`)
}
