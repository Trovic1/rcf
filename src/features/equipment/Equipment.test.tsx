import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { useAuth } from '../../lib/auth/AuthProvider'
import * as api from './api'
import EquipmentItemPage from './EquipmentItemPage'
import EquipmentPage from './EquipmentPage'

vi.mock('../../lib/auth/AuthProvider', () => ({ useAuth: vi.fn() }))
vi.mock('../admin/api', () => ({ listMembers: vi.fn().mockResolvedValue([{ id: 'ad', full_name: 'Tess Admin' }]) }))
vi.mock('./faultsApi', async (orig) => ({
  ...(await orig<typeof import('./faultsApi')>()),
  fetchFaults: vi.fn().mockResolvedValue([]), reportFault: vi.fn(), setFaultStatus: vi.fn(), faultPhotoUrl: vi.fn(),
}))
vi.mock('./api', async (orig) => ({
  ...(await orig<typeof import('./api')>()),
  fetchEquipment: vi.fn(), fetchItem: vi.fn(), addEquipment: vi.fn(), updateEquipment: vi.fn(), deleteEquipment: vi.fn(),
}))

const mics: api.Equipment = { id: 'm', name: 'Wireless mic', unit: 'sound', working: 5, needs_repair: 2, damaged: 1, notes: null, updated_at: '2026-10-09T10:00:00Z', updated_by: 'ad' }
const cables: api.Equipment = { id: 'c', name: 'HDMI cable', unit: 'multimedia', working: 4, needs_repair: 0, damaged: 0, notes: null, updated_at: '2026-10-09T10:00:00Z', updated_by: 'ad' }

function as(role: 'organizer' | 'admin') {
  vi.mocked(useAuth).mockReturnValue({ member: { id: role === 'admin' ? 'ad' : 'me', role, status: 'approved' } } as never)
}

function Landing() {
  return <p>List: {(useLocation().state as { flash?: string } | null)?.flash}</p>
}

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/equipment" element={<EquipmentPage />} />
        <Route path="/equipment/new" element={<EquipmentItemPage />} />
        <Route path="/equipment/:id" element={<EquipmentItemPage />} />
        <Route path="/landing" element={<Landing />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.mocked(api.fetchEquipment).mockResolvedValue([cables, mics])
  vi.mocked(api.fetchItem).mockResolvedValue({
    item: mics,
    changes: [{ id: 'h', changed_by: 'ad', changed_at: '2026-10-09T10:00:00Z', kind: 'added', working: 5, needs_repair: 2, damaged: 1, note: null }],
  })
  vi.mocked(api.addEquipment).mockReset().mockResolvedValue(mics)
  vi.mocked(api.updateEquipment).mockReset().mockResolvedValue(mics)
})

test('everyone sees each item with how many are working, need repair and are damaged, plus the totals', async () => {
  as('organizer')
  renderAt('/equipment')
  const row = await screen.findByRole('link', { name: /Wireless mic/ })
  expect(row).toHaveTextContent('8') // total
  expect(row).toHaveTextContent(/5 working/)
  expect(row).toHaveTextContent(/2 need repair/)
  expect(row).toHaveTextContent(/1 damaged/)
  const totals = screen.getByRole('region', { name: 'Totals' })
  expect(within(totals).getByText('12')).toBeInTheDocument() // 8 + 4
  expect(screen.queryByRole('link', { name: 'Add equipment' })).not.toBeInTheDocument()
})

test('the list can be narrowed by unit and by name', async () => {
  as('organizer')
  renderAt('/equipment')
  await screen.findByRole('link', { name: /Wireless mic/ })
  await userEvent.click(screen.getByRole('button', { name: 'Multimedia' }))
  expect(screen.queryByRole('link', { name: /Wireless mic/ })).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: /HDMI cable/ })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'All' }))
  await userEvent.type(screen.getByLabelText('Search equipment'), 'mic')
  expect(screen.queryByRole('link', { name: /HDMI cable/ })).not.toBeInTheDocument()
})

test('an admin adds an item with its counts', async () => {
  as('admin')
  renderAt('/equipment/new')
  await userEvent.type(await screen.findByLabelText('Name'), 'Stage monitor')
  await userEvent.selectOptions(screen.getByLabelText('Unit'), 'stage')
  await userEvent.clear(screen.getByLabelText('Working'))
  await userEvent.type(screen.getByLabelText('Working'), '3')
  await userEvent.click(screen.getByRole('button', { name: 'Add one more needing repair' }))
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(api.addEquipment).toHaveBeenCalledWith(
    { name: 'Stage monitor', unit: 'stage', working: 3, needs_repair: 1, damaged: 0, notes: null }, 'ad',
  )
})

test('a name and at least one item are required', async () => {
  as('admin')
  renderAt('/equipment/new')
  await userEvent.click(await screen.findByRole('button', { name: 'Save' }))
  expect(screen.getByText('Give it a name.')).toBeInTheDocument()
  expect(screen.getByText('How many do we have? Add at least one.')).toBeInTheDocument()
  expect(api.addEquipment).not.toHaveBeenCalled()
})

test('an admin records that one more needs repair, with a note, and the history shows who changed what', async () => {
  as('admin')
  renderAt('/equipment/m')
  expect(await screen.findByText(/Added by Tess Admin/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Remove one working' }))
  await userEvent.click(screen.getByRole('button', { name: 'Add one more needing repair' }))
  await userEvent.type(screen.getByLabelText('Note'), 'Battery door broken')
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(api.updateEquipment).toHaveBeenCalledWith('m', expect.objectContaining({ working: 4, needs_repair: 3, damaged: 1, notes: 'Battery door broken' }))
})

test('members can open an item to see its counts and history, but not change it', async () => {
  as('organizer')
  renderAt('/equipment/m')
  expect(await screen.findByRole('heading', { name: 'Wireless mic' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
  expect(screen.getByText(/Added by Tess Admin/)).toBeInTheDocument()
})
