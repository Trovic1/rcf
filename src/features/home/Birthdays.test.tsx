import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useAuth } from '../../lib/auth/AuthProvider'
import { BirthdaysCard, MyBirthday } from './Birthdays'
import { fetchBirthdays, saveMyBirthday } from './birthdaysApi'

vi.mock('../../lib/auth/AuthProvider', () => ({ useAuth: vi.fn() }))
vi.mock('./birthdaysApi', () => ({ fetchBirthdays: vi.fn(), saveMyBirthday: vi.fn() }))

const lagosToday = new Date(Date.now() + 3_600_000)
const today = { month: lagosToday.getUTCMonth() + 1, day: lagosToday.getUTCDate() }

test("today's birthdays show first; nothing shows when there are none", async () => {
  vi.mocked(fetchBirthdays).mockResolvedValue([
    { id: 'a', full_name: 'Ada Obi', birth_month: today.month, birth_day: today.day },
    { id: 'z', full_name: 'Far Away', birth_month: ((today.month + 5) % 12) + 1, birth_day: 1 },
  ])
  render(<BirthdaysCard />)
  const card = await screen.findByRole('article', { name: 'Birthdays' })
  expect(within(card).getByText('Ada Obi')).toBeInTheDocument()
  expect(within(card).getByText('Today 🎉')).toBeInTheDocument()
  expect(within(card).queryByText('Far Away')).not.toBeInTheDocument()
})

test('a member adds their birthday from the Member pass', async () => {
  const patchMember = vi.fn()
  vi.mocked(useAuth).mockReturnValue({ member: { id: 'me', birth_month: null, birth_day: null }, patchMember } as never)
  vi.mocked(saveMyBirthday).mockResolvedValue()
  render(<MyBirthday />)
  await userEvent.click(screen.getByRole('button', { name: 'Add your birthday' }))
  await userEvent.selectOptions(screen.getByLabelText('Birthday month'), '2')
  await userEvent.selectOptions(screen.getByLabelText('Birthday day'), '29')
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(saveMyBirthday).toHaveBeenCalledWith(2, 29)
  expect(patchMember).toHaveBeenCalledWith({ birth_month: 2, birth_day: 29 })
})

test('half a birthday is not saved', async () => {
  vi.mocked(useAuth).mockReturnValue({ member: { id: 'me', birth_month: null, birth_day: null }, patchMember: vi.fn() } as never)
  vi.mocked(saveMyBirthday).mockReset()
  render(<MyBirthday />)
  await userEvent.click(screen.getByRole('button', { name: 'Add your birthday' }))
  await userEvent.selectOptions(screen.getByLabelText('Birthday month'), '5')
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(await screen.findByText('Pick both the day and the month, or leave both empty.')).toBeInTheDocument()
  expect(saveMyBirthday).not.toHaveBeenCalled()
})

test('switching to a shorter month clears a day it does not have', async () => {
  vi.mocked(useAuth).mockReturnValue({ member: { id: 'me', birth_month: 1, birth_day: 31 }, patchMember: vi.fn() } as never)
  render(<MyBirthday />)
  await userEvent.click(screen.getByRole('button', { name: 'Change your birthday' }))
  expect(screen.getByLabelText('Birthday day')).toHaveValue('31')
  await userEvent.selectOptions(screen.getByLabelText('Birthday month'), '4')
  expect(screen.getByLabelText('Birthday day')).toHaveValue('')
})
