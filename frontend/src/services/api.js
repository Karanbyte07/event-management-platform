import axios from 'axios'

export const TOKEN_STORAGE_KEY = 'event_platform_access_token'
export const UNAUTHORIZED_EVENT = 'auth:unauthorized'

const rawBaseUrl =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api'
export const API_BASE_URL = rawBaseUrl.replace(/\/+$/, '')

export function getStoredAccessToken() {
  try {
    return window.sessionStorage.getItem(TOKEN_STORAGE_KEY)
  } catch {
    return null
  }
}

export function setStoredAccessToken(token) {
  try {
    if (token) {
      window.sessionStorage.setItem(TOKEN_STORAGE_KEY, token)
    }
  } catch {
    // Ignore storage quota or restricted-context errors
  }
}

export function clearStoredAccessToken() {
  try {
    window.sessionStorage.removeItem(TOKEN_STORAGE_KEY)
  } catch {
    // Ignore storage errors
  }
}

export function extractApiErrorMessage(error) {
  if (!error) {
    return 'An unexpected error occurred.'
  }

  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.detail
    if (typeof detail === 'string' && detail.trim()) {
      return detail
    }
    if (Array.isArray(detail) && detail.length > 0) {
      const firstMessage = detail[0]?.msg
      if (typeof firstMessage === 'string' && firstMessage.trim()) {
        return firstMessage
      }
    }
    if (error.code === 'ECONNABORTED') {
      return 'Request timed out. Please try again.'
    }
    if (!error.response) {
      return 'Unable to reach the server. Please verify the backend is running.'
    }
    return `Request failed with status ${error.response.status}.`
  }

  return error.message || 'An unexpected error occurred.'
}

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
})

api.interceptors.request.use(
  (config) => {
    const token = getStoredAccessToken()
    if (token) {
      config.headers = config.headers ?? {}
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => Promise.reject(error),
)

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      clearStoredAccessToken()
      window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT))
    }
    return Promise.reject(error)
  },
)

export default api
