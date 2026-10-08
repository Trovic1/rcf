import { classifyFcmFailure } from './fcm'

test('a token Google no longer knows is removed', () => {
  expect(classifyFcmFailure(404, '{"error":{"status":"NOT_FOUND","details":[{"errorCode":"UNREGISTERED"}]}}')).toBe('invalid-token')
  expect(classifyFcmFailure(400, '{"error":{"status":"INVALID_ARGUMENT","message":"The registration token is not a valid FCM registration token"}}')).toBe('invalid-token')
})

test('a bad message is our bug, not the phone: the token is kept', () => {
  expect(classifyFcmFailure(400, '{"error":{"status":"INVALID_ARGUMENT","message":"Invalid value at \'message.data[0].value\'"}}')).toBe('error')
  expect(classifyFcmFailure(503, 'unavailable')).toBe('error')
})
