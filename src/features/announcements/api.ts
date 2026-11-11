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
  /** When executives last reminded those who hadn't read it. */
  nudged_at?: string | null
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

export interface Receipt {
  /** Who it was sent to (empty for announcements from before recipients were recorded). */
  recipients: string[]
  readers: string[]
}

/** Executives/admins: who each announcement went to and who has opened it. */
export async function fetchReceipts(ids: string[]): Promise<Map<string, Receipt>> {
  const out = new Map<string, Receipt>(ids.map((id) => [id, { recipients: [], readers: [] }]))
  if (!ids.length) return out
  const [sent, read] = await Promise.all([
    supabase.from('announcement_recipients').select('announcement_id, member_id').in('announcement_id', ids),
    supabase.from('announcement_reads').select('announcement_id, member_id').in('announcement_id', ids),
  ])
  for (const r of check(sent) as Array<{ announcement_id: string; member_id: string }>) out.get(r.announcement_id)?.recipients.push(r.member_id)
  for (const r of check(read) as Array<{ announcement_id: string; member_id: string }>) out.get(r.announcement_id)?.readers.push(r.member_id)
  return out
}

export async function fetchMemberNames(): Promise<Record<string, string>> {
  const rows = check(await supabase.from('members').select('id, full_name')) as Array<{ id: string; full_name: string }>
  return Object.fromEntries(rows.map((m) => [m.id, m.full_name]))
}

/** Pushes "please read" to everyone it was sent to who hasn't opened it. Once an hour at most. */
export async function nudgeUnread(id: string): Promise<{ sent: number; unread: number; nudgedAt: string | null }> {
  const { data, error } = await supabase.functions.invoke('send-reminders', { body: { mode: 'nudge', id } })
  const result = data as { sent?: number; unread?: number; nudgedAt?: string | null; error?: string } | null
  if (result?.error) throw new Error(result.error)
  if (error) {
    // the service answers 429 with a reason; supabase-js hides the body behind a generic error
    const body = await (error as { context?: Response }).context?.json?.().catch(() => null) as { error?: string } | null
    throw new Error(body?.error ?? 'Could not reach the notification service. Check your internet.')
  }
  return { sent: result?.sent ?? 0, unread: result?.unread ?? 0, nudgedAt: result?.nudgedAt ?? null }
}
