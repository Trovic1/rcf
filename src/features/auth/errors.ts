const MESSAGES: Array<[RegExp, string]> = [
  [/already registered/i, 'This phone number already has an account. Sign in instead.'],
  [/invalid login credentials/i, 'Wrong phone number or password.'],
  [/failed to fetch|network/i, 'Could not reach the server. Check your internet and try again.'],
  [/database error saving new user/i, 'Could not create your profile. Check your details and try again.'],
]

export function friendlyAuthError(message: string): string {
  return MESSAGES.find(([re]) => re.test(message))?.[1] ?? message
}
