import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import SignInPage from './SignInPage'
import { signIn } from './api'
import { APK_URL } from '../../lib/appUpdate'

vi.mock('./api', () => ({ signIn: vi.fn() }))

function renderPage() {
  render(<MemoryRouter><SignInPage /></MemoryRouter>)
}

test('submits phone and password', async () => {
  vi.mocked(signIn).mockResolvedValue()
  renderPage()
  await userEvent.type(screen.getByLabelText('Phone number'), '0803 123 4567')
  await userEvent.type(screen.getByLabelText('Password'), 'secret123')
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  expect(signIn).toHaveBeenCalledWith('0803 123 4567', 'secret123')
})

test('shows the error message when sign-in fails', async () => {
  vi.mocked(signIn).mockRejectedValue(new Error('Wrong phone number or password.'))
  renderPage()
  await userEvent.type(screen.getByLabelText('Phone number'), '08031234567')
  await userEvent.type(screen.getByLabelText('Password'), 'nope')
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Wrong phone number or password.')
})

test('on the website, Android users can download the app', () => {
  renderPage()
  expect(screen.getByRole('link', { name: 'Get the Android app' })).toHaveAttribute('href', APK_URL)
})
