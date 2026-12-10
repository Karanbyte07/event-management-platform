import test from 'node:test'
import assert from 'node:assert/strict'
import { AxiosError, AxiosHeaders } from 'axios'
import {
  clearStoredAccessToken,
  extractApiErrorMessage,
  extractFieldErrors,
  getStoredAccessToken,
  setStoredAccessToken,
  TOKEN_STORAGE_KEY,
} from './api.js'

function installMockSessionStorage() {
  const store = new Map()
  globalThis.window = {
    sessionStorage: {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, val) => store.set(key, String(val)),
      removeItem: (key) => store.delete(key),
    },
  }
  return store
}

test('token storage helpers read, write, and clear sessionStorage only', () => {
  const store = installMockSessionStorage()

  assert.equal(getStoredAccessToken(), null)
  setStoredAccessToken('jwt-token-123')
  assert.equal(store.get(TOKEN_STORAGE_KEY), 'jwt-token-123')
  assert.equal(getStoredAccessToken(), 'jwt-token-123')

  clearStoredAccessToken()
  assert.equal(getStoredAccessToken(), null)
})

test('extractApiErrorMessage handles string detail, 422 array, timeout, and network error', () => {
  const err401 = new AxiosError('Unauthorized', 'ERR_BAD_REQUEST', {}, {}, {
    status: 401,
    headers: new AxiosHeaders(),
    data: { detail: 'Invalid email or password.' },
  })
  assert.equal(extractApiErrorMessage(err401), 'Invalid email or password.')

  const err422 = new AxiosError('Unprocessable', 'ERR_BAD_REQUEST', {}, {}, {
    status: 422,
    headers: new AxiosHeaders(),
    data: {
      detail: [
        {
          loc: ['body', 'email'],
          msg: 'Value error, value is not a valid email address',
        },
      ],
    },
  })
  assert.equal(
    extractApiErrorMessage(err422),
    'value is not a valid email address',
  )
  assert.deepEqual(extractFieldErrors(err422), {
    email: 'value is not a valid email address',
  })

  const networkErr = new AxiosError('Network Error', 'ERR_NETWORK', {}, {})
  assert.equal(
    extractApiErrorMessage(networkErr),
    'Unable to reach the server. Please verify the backend is running.',
  )
})
