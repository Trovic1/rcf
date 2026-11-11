import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ObsState } from './obsClient'
import ObsPage from './ObsPage'
import { obs, saveConnection, useObs } from './obsStore'
import { canScan, scanQrCode } from './scanQr'

vi.mock('./obsStore', () => ({
  obs: {
    getState: vi.fn(() => ({ status: 'idle' })), connect: vi.fn().mockResolvedValue(undefined), disconnect: vi.fn(), setScene: vi.fn().mockResolvedValue(undefined),
    startStream: vi.fn().mockResolvedValue(undefined), stopStream: vi.fn().mockResolvedValue(undefined),
    startRecord: vi.fn().mockResolvedValue(undefined), stopRecord: vi.fn().mockResolvedValue(undefined),
    toggleMute: vi.fn().mockResolvedValue(undefined),
  },
  useObs: vi.fn(),
  loadSavedConnection: vi.fn(() => null),
  saveConnection: vi.fn(),
}))

vi.mock('./scanQr', () => ({ canScan: vi.fn(() => false), scanQrCode: vi.fn() }))

const idle: ObsState = {
  status: 'idle', error: null, scenes: [], program: null,
  streaming: { active: false, startedAt: null }, recording: { active: false, startedAt: null }, inputs: [], stats: null,
}
const connected: ObsState = {
  ...idle, status: 'connected', scenes: ['Lyrics Fullscreen', 'Pulpit Close', 'Wide Shot'], program: 'Wide Shot',
  inputs: [{ name: 'Pulpit Mic', muted: false, level: 0.6 }, { name: 'Mic/Aux', muted: true, level: 0 }],
  stats: { cpu: 8.2, fps: 30, dropped: 0.3 },
}

function show(state: ObsState) {
  vi.mocked(useObs).mockReturnValue(state)
  render(<ObsPage />)
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(canScan).mockReturnValue(false)
})

test('connecting uses the typed address and remembers it', async () => {
  show(idle)
  await userEvent.type(screen.getByLabelText('OBS laptop address'), '192.168.1.20')
  await userEvent.type(screen.getByLabelText('Password'), 'secret')
  await userEvent.click(screen.getByRole('button', { name: 'Connect' }))
  expect(obs.connect).toHaveBeenCalledWith({ host: '192.168.1.20', port: 4455, password: 'secret' })
})

test('scenes show with the on-air one marked, and a tap switches', async () => {
  show(connected)
  const scenes = screen.getByRole('region', { name: 'Scenes' })
  expect(within(scenes).getByRole('button', { name: 'Wide Shot, on air' })).toHaveAttribute('aria-pressed', 'true')
  await userEvent.click(within(scenes).getByRole('button', { name: 'Pulpit Close' }))
  expect(obs.setScene).toHaveBeenCalledWith('Pulpit Close')
})

test('going live needs a hold, not a tap', () => {
  vi.useFakeTimers()
  show(connected)
  const live = screen.getByRole('button', { name: 'Hold to go live' })
  fireEvent.pointerDown(live)
  fireEvent.pointerUp(live)
  expect(obs.startStream).not.toHaveBeenCalled()
  fireEvent.pointerDown(live)
  act(() => vi.advanceTimersByTime(1300))
  expect(obs.startStream).toHaveBeenCalled()
  vi.useRealTimers()
})

test('while live the strip says LIVE and the button ends the stream', () => {
  show({ ...connected, streaming: { active: true, startedAt: Date.now() - 65_000 } })
  const strip = screen.getByRole('region', { name: 'Live status' })
  expect(within(strip).getByText('Live')).toBeInTheDocument()
  expect(within(strip).getByText(/01:0[5-6]/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Hold to end stream' })).toBeInTheDocument()
})

test('mute buttons toggle each audio source', async () => {
  show(connected)
  const audio = screen.getByRole('region', { name: 'Audio' })
  await userEvent.click(within(audio).getByRole('button', { name: 'Mute Pulpit Mic' }))
  expect(obs.toggleMute).toHaveBeenCalledWith('Pulpit Mic')
  expect(within(audio).getByRole('button', { name: 'Unmute Mic/Aux' })).toBeInTheDocument()
})

test('controls are off while reconnecting', () => {
  show({ ...connected, status: 'reconnecting' })
  expect(screen.getByRole('button', { name: 'Hold to go live' })).toBeDisabled()
  expect(within(screen.getByRole('region', { name: 'Scenes' })).getByRole('button', { name: 'Pulpit Close' })).toBeDisabled()
  expect(screen.getAllByText(/Reconnecting/i).length).toBeGreaterThan(0)
})

test('a dropped connection is announced loudly, not just greyed out', () => {
  show({ ...connected, status: 'reconnecting', error: 'Lost connection to OBS. Reconnecting…' })
  const alert = screen.getByRole('alert')
  expect(alert).toHaveTextContent(/Lost connection to OBS/)
  expect(alert).toHaveTextContent(/paused/i)
})

test('a drop is announced even before OBS gives a reason', () => {
  show({ ...connected, status: 'reconnecting', error: null })
  expect(screen.getByRole('alert')).toHaveTextContent(/Lost connection to OBS/)
})

test('a failed action is still shown while it reconnects (e.g. go-live may not have happened)', async () => {
  vi.mocked(obs.startStream).mockRejectedValueOnce(new Error('OBS did not respond, so that may not have happened. Reconnecting…'))
  vi.useFakeTimers()
  vi.mocked(useObs).mockReturnValue(connected)
  const { rerender } = render(<ObsPage />)
  fireEvent.pointerDown(screen.getByRole('button', { name: 'Hold to go live' }))
  await act(async () => { vi.advanceTimersByTime(1300) })
  vi.useRealTimers()
  vi.mocked(useObs).mockReturnValue({ ...connected, status: 'reconnecting' })
  rerender(<ObsPage />)
  expect(await screen.findByText(/may not have happened/)).toBeInTheDocument()
  expect(screen.getByText(/Lost connection to OBS/)).toBeInTheDocument()
})

test('the website has no scan button (no camera scanner there)', () => {
  show(idle)
  expect(screen.queryByRole('button', { name: /Scan OBS QR/ })).not.toBeInTheDocument()
})

test('scanning the OBS connect QR fills the details and connects', async () => {
  vi.mocked(canScan).mockReturnValue(true)
  vi.mocked(scanQrCode).mockResolvedValue({ kind: 'code', text: 'obsws://192.168.1.20:4455/s3cret' })
  show(idle)
  await userEvent.click(screen.getByRole('button', { name: 'Scan OBS QR code' }))
  const config = { host: '192.168.1.20', port: 4455, password: 's3cret' }
  expect(saveConnection).toHaveBeenCalledWith(config)
  expect(obs.connect).toHaveBeenCalledWith(config)
  expect(screen.getByLabelText('OBS laptop address')).toHaveValue('192.168.1.20')
})

test('a QR that is not from OBS says where to find the right one, and does not connect', async () => {
  vi.mocked(canScan).mockReturnValue(true)
  vi.mocked(scanQrCode).mockResolvedValue({ kind: 'code', text: 'https://example.com' })
  show(idle)
  await userEvent.click(screen.getByRole('button', { name: 'Scan OBS QR code' }))
  expect(await screen.findByText(/Show Connect Info, and scan the QR there/)).toBeInTheDocument()
  expect(obs.connect).not.toHaveBeenCalled()
})

test('the first scan may need the scanner to download; it says so', async () => {
  vi.mocked(canScan).mockReturnValue(true)
  vi.mocked(scanQrCode).mockResolvedValue({ kind: 'preparing' })
  show(idle)
  await userEvent.click(screen.getByRole('button', { name: 'Scan OBS QR code' }))
  expect(await screen.findByText(/Getting the scanner ready/)).toBeInTheDocument()
})
