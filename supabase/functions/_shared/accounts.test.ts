import { resetRefusal, tempPassword } from './accounts'

const m = (id: string, role: 'organizer' | 'executive' | 'admin', status: 'pending' | 'approved' | 'deactivated' = 'approved') => ({ id, role, status })

test('admins reset anyone else; executives only organizers; nobody their own', () => {
  expect(resetRefusal(m('a', 'admin'), m('o', 'organizer'))).toBeNull()
  expect(resetRefusal(m('a', 'admin'), m('e', 'executive'))).toBeNull()
  expect(resetRefusal(m('a', 'admin'), m('a2', 'admin'))).toBeNull()
  expect(resetRefusal(m('a', 'admin'), m('p', 'organizer', 'pending'))).toBeNull()
  expect(resetRefusal(m('e', 'executive'), m('o', 'organizer'))).toBeNull()
  expect(resetRefusal(m('e', 'executive'), m('a', 'admin'))).toMatch(/Only an admin/)
  expect(resetRefusal(m('e', 'executive'), m('e2', 'executive'))).toMatch(/Only an admin/)
  expect(resetRefusal(m('a', 'admin'), m('a', 'admin'))).toMatch(/Change password/)
  expect(resetRefusal(m('o', 'organizer'), m('o2', 'organizer'))).toMatch(/Only admins and executives/)
  expect(resetRefusal(m('a', 'admin', 'deactivated'), m('o', 'organizer'))).toMatch(/Only admins and executives/)
  expect(resetRefusal(m('a', 'admin'), m('o', 'organizer', 'deactivated'))).toMatch(/deactivated/)
  expect(resetRefusal(m('a', 'admin'), null)).toBe('Member not found.')
  expect(resetRefusal(null, m('o', 'organizer'))).toMatch(/Only admins/)
})

test('temporary passwords are 10 random easy-to-read characters', () => {
  const seen = new Set<string>()
  for (let i = 0; i < 200; i++) {
    const p = tempPassword()
    expect(p).toMatch(/^[a-hj-km-np-z2-9]{5}-[a-hj-km-np-z2-9]{5}$/)
    seen.add(p)
  }
  expect(seen.size).toBe(200)
})

test('skips biased bytes so every character is equally likely', () => {
  let call = 0
  const bytes = (n: number) => {
    call++
    // first batch: only bytes >= 248 (all rejected); second: zeros → 'a'
    return new Uint8Array(n).fill(call === 1 ? 250 : 0)
  }
  expect(tempPassword(bytes)).toBe('aaaaa-aaaaa')
})
