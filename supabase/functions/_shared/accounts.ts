// Password resets by admins (members sign in with phone + password and there is no SMS, so a forgotten password
// is reset by an admin, who sends the member a temporary one). No imports: runs in Deno and in Vitest.

export type Role = 'organizer' | 'executive' | 'admin'
export type Status = 'pending' | 'approved' | 'deactivated'

/**
 * Admins can reset anyone else's password; executives only organizers' (so an executive can't take over an
 * admin's account). Nobody resets their own here (they use Change password), and deactivated members can't sign in.
 */
export function resetRefusal(
  caller: { id: string; role: Role; status: Status } | null,
  target: { id: string; role: Role; status: Status } | null,
): string | null {
  if (!caller || caller.status !== 'approved' || caller.role === 'organizer') return 'Only admins and executives can reset passwords.'
  if (!target) return 'Member not found.'
  if (target.id === caller.id) return 'Use Change password on your Member pass for your own password.'
  if (target.status === 'deactivated') return 'This member is deactivated. Reactivate them first.'
  if (caller.role === 'executive' && target.role !== 'organizer') return "Only an admin can reset an executive's or admin's password."
  return null
}

// no look-alike characters (0/o, 1/l/i), so it can be read out or typed from a WhatsApp message
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'

/** A temporary password like "k7mq2-9xtbe": 10 random characters, easy to type on a phone. */
export function tempPassword(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  const out: string[] = []
  // rejection sampling keeps every character equally likely
  while (out.length < 10) {
    for (const b of random(16)) {
      if (b < 248 && out.length < 10) out.push(ALPHABET[b % ALPHABET.length])
    }
  }
  return `${out.slice(0, 5).join('')}-${out.slice(5).join('')}`
}
