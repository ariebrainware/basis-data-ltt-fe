import { getApiHost } from './apiHost'

function normalizeHeaders(headers?: HeadersInit): Record<string, string> {
  const out: Record<string, string> = {}
  if (!headers) return out
  if (headers instanceof Headers) {
    headers.forEach((v, k) => (out[k] = v))
  } else if (Array.isArray(headers)) {
    headers.forEach(([k, v]) => (out[k] = String(v)))
  } else {
    Object.assign(out, headers as Record<string, string>)
  }
  return out
}

export async function apiFetch(
  path: string,
  init: RequestInit = {}
): Promise<Response> {
  const url = path.startsWith('http') ? path : `${getApiHost()}${path}`
  const defaultHeaders: Record<string, string> = {
    Accept: 'application/json',
  }

  const incoming = normalizeHeaders(init.headers)
  const headers: Record<string, string> = { ...defaultHeaders, ...incoming }

  // If body exists, is not FormData, and no content-type set, assume JSON
  if (
    init.body &&
    !(init.body instanceof FormData) &&
    !Object.keys(headers).some((k) => k.toLowerCase() === 'content-type')
  ) {
    headers['Content-Type'] = 'application/json'
  }

  // The session travels in the API's HttpOnly cookie. Third-party absolute
  // URLs never get it; /login needs it so the browser stores the new cookie.
  const sameApi = !/^https?:/i.test(path) || isApiOrigin(path)
  const credentials: RequestCredentials =
    init.credentials ?? (sameApi ? 'include' : 'omit')

  return fetch(url, { ...init, headers, credentials })
}

// Compare parsed origins, not string prefixes: https://api.example.com.evil.test
// must not count as https://api.example.com. Unparseable URLs get no cookies.
function isApiOrigin(absoluteUrl: string): boolean {
  try {
    return new URL(absoluteUrl).origin === new URL(getApiHost()).origin
  } catch {
    return false
  }
}
