import { droppedPercent, isAudioInput, meterFromMul, timecode, wsUrl } from './format'

test('wsUrl accepts an IP, an IP with port, or a full URL', () => {
  expect(wsUrl('192.168.1.20')).toBe('ws://192.168.1.20:4455')
  expect(wsUrl(' 192.168.1.20:4456 ')).toBe('ws://192.168.1.20:4456')
  expect(wsUrl('192.168.1.20', 4460)).toBe('ws://192.168.1.20:4460')
  expect(wsUrl('ws://obs.local:4455/')).toBe('ws://obs.local:4455')
})

test('timecode shows minutes, then hours when needed', () => {
  expect(timecode(65_000)).toBe('01:05')
  expect(timecode(3_723_000)).toBe('1:02:03')
  expect(timecode(-5)).toBe('00:00')
})

test('droppedPercent rounds to one decimal and copes with no frames', () => {
  expect(droppedPercent(3, 1000)).toBe(0.3)
  expect(droppedPercent(0, 0)).toBe(0)
})

test('meter maps -60..0 dB onto 0..1', () => {
  expect(meterFromMul(1)).toBe(1)
  expect(meterFromMul(0.001)).toBeCloseTo(0, 5)
  expect(meterFromMul(0.0316)).toBeCloseTo(0.5, 1)
  expect(meterFromMul(0)).toBe(0)
})

test('only audio inputs go in the mixer', () => {
  expect(isAudioInput('wasapi_input_capture')).toBe(true)
  expect(isAudioInput('coreaudio_output_capture')).toBe(true)
  expect(isAudioInput('dshow_input')).toBe(false)
  expect(isAudioInput('browser_source')).toBe(false)
})
