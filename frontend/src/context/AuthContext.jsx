import { useCallback, useEffect, useMemo, useState } from 'react'
import { AuthContext } from './authContextValue'
import api, {
  UNAUTHORIZED_EVENT,
  clearStoredAccessToken,
  getStoredAccessToken,
} from '../services/api'

export function AuthProvider({ children }) {
  const [organization, setOrganization] = useState(null)
  const [isLoading, setIsLoading] = useState(() =>
    Boolean(getStoredAccessToken()),
  )

  const logout = useCallback(() => {
    clearStoredAccessToken()
    setOrganization(null)
    setIsLoading(false)
  }, [])

  const refreshOrganization = useCallback(async () => {
    const token = getStoredAccessToken()
    if (!token) {
      setOrganization(null)
      setIsLoading(false)
      return null
    }

    setIsLoading(true)
    try {
      const response = await api.get('/auth/me')
      setOrganization(response.data)
      return response.data
    } catch {
      clearStoredAccessToken()
      setOrganization(null)
      return null
    } finally {
      setIsLoading(false)
    }
  }, [])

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
      isAuthenticated: Boolean(organization),
      isLoading,
      refreshOrganization,
      logout,
    }),
    [organization, isLoading, refreshOrganization, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
