import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { useAuth } from '../../lib/auth/AuthProvider'
import type { Member } from '../../lib/types'
import { fetchDirectory, saveMyBiodata } from './biodataApi'
import BiodataPage from './BiodataPage'
import MyBiodata from './MyBiodata'
import TeamPage from './TeamPage'

vi.mock('../../lib/auth/AuthProvider', () => ({ useAuth: vi.fn() }))
vi.mock('./biodataApi', () => ({ saveMyBiodata: vi.fn(), fetchDirectory: vi.fn() }))

const m = (o: Partial<Member> = {}): Member => ({
  id: 'me', full_name: 'Ada Obi', phone: '+2348031234567', unit: null, level: 200, role: 'organizer', status: 'approved', created_at: '', ...o,
})

test('an existing member completes their bio-data once; the gate is a required choice', async () => {
  const patchMember = vi.fn()
  vi.mocked(useAuth).mockReturnValue({ member: m(), patchMember, signOut: vi.fn() } as never)
  vi.mocked(saveMyBiodata).mockResolvedValue({ department: 'Physics', dob: '2004-02-29', lodge: 'Hill Top', gate: 'west', birth_month: 2, birth_day: 29 })
  render(<MemoryRouter><BiodataPage /></MemoryRouter>)
  await userEvent.type(screen.getByLabelText('Department'), 'Physics')
  await userEvent.type(screen.getByLabelText('Date of birth'), '2004-02-29')
  await userEvent.type(screen.getByLabelText('Location'), 'Hill Top')
  await userEvent.click(screen.getByRole('button', { name: 'Save and continue' }))
  expect(await screen.findByText('Choose the gate you stay near.')).toBeInTheDocument()
  expect(saveMyBiodata).not.toHaveBeenCalled()
  await userEvent.selectOptions(screen.getByLabelText('Gate'), 'west')
  await userEvent.click(screen.getByRole('button', { name: 'Save and continue' }))
  expect(saveMyBiodata).toHaveBeenCalledWith({ department: 'Physics', dob: '2004-02-29', lodge: 'Hill Top', gate: 'west' })
  expect(patchMember).toHaveBeenCalledWith(expect.objectContaining({ gate: 'west', birth_month: 2, birth_day: 29 }))
})

test('the Member pass shows bio-data and links to the team directory', () => {
  vi.mocked(useAuth).mockReturnValue({ member: m({ department: 'Physics', dob: '2004-02-14', lodge: 'Grace Lodge', gate: 'south' }) } as never)
  render(<MemoryRouter><MyBiodata /></MemoryRouter>)
  expect(screen.getByText('Physics')).toBeInTheDocument()
  expect(screen.getByText('14 February 2004')).toBeInTheDocument()
  expect(screen.getByText('Grace Lodge · South gate')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /Team directory/ })).toHaveAttribute('href', '/team')
})

test('everyone can see the team directory, and search it', async () => {
  vi.mocked(fetchDirectory).mockResolvedValue([
    m({ id: 'a', full_name: 'Ada Obi', department: 'Physics', lodge: 'Grace Lodge', gate: 'south', dob: '2004-02-14' }),
    m({ id: 'b', full_name: 'Bayo Ade', level: 400, unit: 'sound', department: 'Law', lodge: 'Unity Hostel', gate: 'north' }),
  ])
  render(<MemoryRouter><TeamPage /></MemoryRouter>)
  const ada = (await screen.findByText('Ada Obi')).closest('li')!
  expect(within(ada).getByText('Grace Lodge · South gate')).toBeInTheDocument()
  expect(within(ada).getByText(/Born 14 February 2004/)).toBeInTheDocument()
  await userEvent.type(screen.getByPlaceholderText('Name, department or lodge'), 'law')
  expect(screen.queryByText('Ada Obi')).not.toBeInTheDocument()
  expect(screen.getByText('Bayo Ade')).toBeInTheDocument()
})
