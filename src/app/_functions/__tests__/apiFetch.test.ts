import { apiFetch } from '../apiFetch'

describe('apiFetch', () => {
  const originalFetch = global.fetch
  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_HOST = 'https://api.example.com'
    window.localStorage.clear()
    global.fetch = jest.fn().mockResolvedValue({ ok: true })
  })
  afterEach(() => {
    global.fetch = originalFetch
  })

  test('sends the session cookie and never a token header', async () => {
    window.localStorage.setItem('session-token', 'should-not-be-sent')
    await apiFetch('/patient')

    const [url, init] = (global.fetch as jest.Mock).mock.calls[0]
    expect(url).toBe('https://api.example.com/patient')
    expect(init.credentials).toBe('include')
    expect(init.headers['session-token']).toBeUndefined()
    expect(init.headers.Authorization).toBeUndefined()
  })

  test('does not send cookies to third-party URLs', async () => {
    await apiFetch('https://other.example.org/data')
    const [, init] = (global.fetch as jest.Mock).mock.calls[0]
    expect(init.credentials).toBe('omit')
  })

  test('does not send cookies to a look-alike host that starts with the API host', async () => {
    await apiFetch('https://api.example.com.attacker.test/data')
    const [, init] = (global.fetch as jest.Mock).mock.calls[0]
    expect(init.credentials).toBe('omit')
  })
})
