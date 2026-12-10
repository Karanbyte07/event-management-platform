import { useCallback, useEffect, useMemo, useState } from 'react'
import { AuthContext } from './authContextValue'
import api, {
  UNAUTHORIZED_EVENT,
  clearStoredAccessToken,
  getStoredAccessToken,
  setStoredAccessToken,
} from '../services/api'

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => getStoredAccessToken())
  const [organization, setOrganization] = useState(null)
  const [isLoading, setIsLoading] = useState(() =>
    Boolean(getStoredAccessToken()),
  )

  const logout = useCallback(() => {
    clearStoredAccessToken()
    setToken(null)
    setOrganization(null)
    setIsLoading(false)
  }, [])

  const fetchCurrentOrganization = useCallback(async () => {
    const activeToken = getStoredAccessToken()
    if (!activeToken) {
      setToken(null)
      setOrganization(null)
      setIsLoading(false)
      return null
    }

    setIsLoading(true)
    try {
      const response = await api.get('/auth/me')
      setToken(activeToken)
      setOrganization(response.data)
      return response.data
    } catch {
      clearStoredAccessToken()
      setToken(null)
      setOrganization(null)
      return null
    } finally {
      setIsLoading(false)
    }
  }, [])

  const login = useCallback(
    async ({ email, password }) => {
      const response = await api.post('/auth/login', { email, password })
      const accessToken = response.data?.access_token
      if (!accessToken) {
        throw new Error('Authentication response did not include an access token.')
      }

      setStoredAccessToken(accessToken)
      setToken(accessToken)
      const profile = await fetchCurrentOrganization()
      if (!profile) {
        clearStoredAccessToken()
        setToken(null)
        throw new Error('Unable to load organization profile after sign-in.')
      }
      return profile
    },
    [fetchCurrentOrganization],
  )

  useEffect(() => {
    if (!getStoredAccessToken()) {
      return
    }

    let cancelled = false
    api
      .get('/auth/me')
      .then((response) => {
        if (!cancelled) {
          setOrganization(response.data)
        }
      })
      .catch(() => {
        if (!cancelled) {
          clearStoredAccessToken()
          setToken(null)
          setOrganization(null)
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const handleUnauthorized = () => {
      setToken(null)
      setOrganization(null)
      setIsLoading(false)
    }
    window.addEventListener(UNAUTHORIZED_EVENT, handleUnauthorized)
    return () => {
      window.removeEventListener(UNAUTHORIZED_EVENT, handleUnauthorized)
    }
  }, [])

  const value = useMemo(
    () => ({
      organization,
      token,
      isAuthenticated: Boolean(organization && token),
      isLoading,
      login,
      logout,
      fetchCurrentOrganization,
      refreshOrganization: fetchCurrentOrganization,
    }),
    [organization, token, isLoading, login, logout, fetchCurrentOrganization],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
