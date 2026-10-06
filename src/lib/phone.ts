const AUTH_EMAIL_DOMAIN = 'phone.rcfmedia.app'

/** Returns +234XXXXXXXXXX for a valid Nigerian mobile number, otherwise null. */
export function normalizeNigerianPhone(input: string): string | null {
  const compact = input.replace(/[\s\-()]/g, '')
  let rest: string
  if (/^\+234\d{10}$/.test(compact)) rest = compact.slice(4)
  else if (/^234\d{10}$/.test(compact)) rest = compact.slice(3)
  else if (/^0\d{10}$/.test(compact)) rest = compact.slice(1)
  else return null
  // Nigerian mobile numbers start 70x, 80x, 81x, 90x, 91x
  if (!/^[789]/.test(rest)) return null
  return `+234${rest}`
}

/** Supabase auth needs an email; we derive one from the phone so login is phone + password. */
export function phoneToAuthEmail(e164: string): string {
  return `${e164.slice(1)}@${AUTH_EMAIL_DOMAIN}`
}

export function formatPhone(e164: string): string {
  const local = `0${e164.slice(4)}`
  return `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`
}
