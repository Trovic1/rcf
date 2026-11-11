import { parseObsQr } from './obsQr'

test('reads address, port and password from the OBS connect QR', () => {
  expect(parseObsQr('obsws://192.168.1.20:4455/s3cretPass')).toEqual({ host: '192.168.1.20', port: 4455, password: 's3cretPass' })
})

test('no password when OBS authentication is off', () => {
  expect(parseObsQr('obsws://192.168.1.20:4455')).toEqual({ host: '192.168.1.20', port: 4455, password: '' })
})

test('keeps the password exactly, even with slashes or symbols', () => {
  expect(parseObsQr(' obsws://10.0.0.5:4460/a/b%c:d \n')).toEqual({ host: '10.0.0.5', port: 4460, password: 'a/b%c:d' })
})

test('defaults the port to 4455', () => {
  expect(parseObsQr('obsws://church-laptop/pw')).toEqual({ host: 'church-laptop', port: 4455, password: 'pw' })
})

test('rejects anything that is not an OBS connect code', () => {
  for (const bad of ['', 'https://example.com', 'ws://192.168.1.20:4455', 'obsws://', 'obsws://1.2.3.4:99999/x', 'hello']) {
    expect(parseObsQr(bad)).toBeNull()
  }
})
