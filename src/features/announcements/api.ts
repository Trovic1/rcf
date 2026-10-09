import { supabase } from '../../lib/supabase'
import type { Unit } from '../../lib/types'

export interface Announcement {
  id: string
  title: string
  body: string
  /** null = everyone */
  audience_units: Unit[] | null
  send_at: string
  sent_at: string | null
  recipients: number
  created_by: string
  created_at: string
}

function check<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message)
  return result.data
}

/** Announcements this member may see (executives also see scheduled ones), newest first. */
export async function fetchAnnouncements(limit = 50): Promise<Announcement[]> {
  return check(await supabase.from('announcements').select('*').order('send_at', { ascending: false }).limit(limit)) as Announcement[]
}

export async function fetchReadIds(memberId: string): Promise<Set<string>> {
  const rows = check(await supabase.from('announcement_reads').select('announcement_id').eq('member_id', memberId)) as Array<{ announcement_id: string }>
  return new Set(rows.map((r) => r.announcement_id))
}

export async function markRead(announcementId: string, memberId: string): Promise<void> {
  check(await supabase.from('announcement_reads').upsert({ announcement_id: announcementId, member_id: memberId }))
}

export interface NewAnnouncement {
  title: string
  body: string
  audience_units: Unit[] | null
  /** Left out for "send now", so the server's clock is used. */
  send_at?: string
}

export async function createAnnouncement(input: NewAnnouncement, memberId: string): Promise<Announcement> {
  return check(await supabase.from('announcements').insert({ ...input, created_by: memberId }).select().single()) as Announcement
}

/** Pushes an announcement to its audience right away. Returns how many members' phones received it. */
export async function sendNow(id: string): Promise<number> {
  const { data, error } = await supabase.functions.invoke('send-reminders', { body: { mode: 'announce', id } })
  if (error) throw new Error('Saved, but could not reach the notification service. It will go out within 5 minutes.')
  const result = data as { recipients?: number; alreadySent?: boolean; retrying?: boolean; error?: string }
  if (result.error) throw new Error(result.error)
  if (result.alreadySent) throw new Error('It was already sent a moment ago by the scheduler.')
  if (result.retrying) throw new Error(`Sent to ${result.recipients ?? 0} so far. Some phones could not be reached yet; it will retry within 5 minutes.`)
  return result.recipients ?? 0
}

/** Cancels a scheduled announcement. One the scheduler already sent stays (members have it). */
export async function deleteAnnouncement(id: string): Promise<void> {
  const deleted = check(await supabase.from('announcements').delete().eq('id', id).is('sent_at', null).select('id')) as Array<{ id: string }>
  if (!deleted.length) throw new Error('It has already gone out, so it can no longer be cancelled.')
}
