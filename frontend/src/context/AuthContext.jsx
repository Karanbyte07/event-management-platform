import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AuthContext } from './authContextValue'
import api, {
  UNAUTHORIZED_EVENT,
  clearStoredAccessToken,
  extractApiErrorMessage,
  getStoredAccessToken,
  setStoredAccessToken,
} from '../services/api'

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => getStoredAccessToken())
  const [organization, setOrganization] = useState(null)
  const [isLoading, setIsLoading] = useState(() =>
    Boolean(getStoredAccessToken()),
  )
  const [authNotice, setAuthNotice] = useState('')

  const inFlightMeRef = useRef(null)
  const sessionGenerationRef = useRef(0)

  const clearAuthNotice = useCallback(() => {
    setAuthNotice('')
  }, [])

  const logout = useCallback(() => {
    sessionGenerationRef.current += 1
    inFlightMeRef.current = null
    clearStoredAccessToken()
    setToken(null)
    setOrganization(null)
    setAuthNotice('')
    setIsLoading(false)
  }, [])

  const requestOrganizationProfile = useCallback((activeToken, generation) => {
    let requestEntry = inFlightMeRef.current
    if (
      !requestEntry ||
      requestEntry.token !== activeToken ||
      requestEntry.generation !== generation
    ) {
      const promise = api.get('/auth/me').finally(() => {
        if (inFlightMeRef.current?.promise === promise) {
          inFlightMeRef.current = null
        }
      })
      requestEntry = { promise, token: activeToken, generation }
      inFlightMeRef.current = requestEntry
    }
    return requestEntry.promise
  }, [])

  const fetchCurrentOrganization = useCallback(
    async ({ showLoading = false, throwOnError = false } = {}) => {
      const activeToken = getStoredAccessToken()
      if (!activeToken) {
        clearStoredAccessToken()
        setToken(null)
        setOrganization(null)
        if (showLoading) {
          setIsLoading(false)
        }
        return null
      }

      const generation = sessionGenerationRef.current

      if (showLoading) {
        setIsLoading(true)
      }

      try {
        const response = await requestOrganizationProfile(
          activeToken,
          generation,
        )
        if (generation !== sessionGenerationRef.current) {
          return null
        }
        const profile = response.data
        setToken(activeToken)
        setOrganization(profile)
        return profile
      } catch (error) {
        if (generation === sessionGenerationRef.current) {
          clearStoredAccessToken()
          setToken(null)
          setOrganization(null)
        }
        if (throwOnError) {
          throw error
        }
        return null
      } finally {
        if (showLoading && generation === sessionGenerationRef.current) {
          setIsLoading(false)
        }
      }
    },
    [requestOrganizationProfile],
  )

  const login = useCallback(
    async (emailOrCredentials, maybePassword) => {
      const credentials =
        typeof emailOrCredentials === 'object' && emailOrCredentials !== null
          ? emailOrCredentials
          : { email: emailOrCredentials, password: maybePassword }

      const normalizedEmail = String(credentials.email ?? '')
        .trim()
        .toLowerCase()
      const password = String(credentials.password ?? '')

      const response = await api.post('/auth/login', {
        email: normalizedEmail,
        password,
      })

      const accessToken = response.data?.access_token
      if (!accessToken) {
        throw new Error(
          'Authentication response did not include an access token.',
        )
      }

      sessionGenerationRef.current += 1
      inFlightMeRef.current = null
      setAuthNotice('')
      setStoredAccessToken(accessToken)

      try {
        const profile = await fetchCurrentOrganization({
          showLoading: false,
          throwOnError: true,
        })
        if (!profile) {
          throw new Error('Unable to load organization profile after sign-in.')
        }
        return profile
      } catch (error) {
        clearStoredAccessToken()
        setToken(null)
        setOrganization(null)
        if (error?.response?.status === 401) {
          throw new Error(
            'Unable to verify your session after sign-in. Please try again.',
            { cause: error },
          )
        }
        const message = extractApiErrorMessage(error)
        throw new Error(
          message || 'Unable to load organization profile after sign-in.',
          { cause: error },
        )
      }
    },
    [fetchCurrentOrganization],
  )

  useEffect(() => {
    const activeToken = getStoredAccessToken()
    if (!activeToken) {
      return
    }

    const generation = sessionGenerationRef.current
    requestOrganizationProfile(activeToken, generation)
      .then((response) => {
        if (generation !== sessionGenerationRef.current) {
          return
        }
        setToken(activeToken)
        setOrganization(response.data)
      })
      .catch(() => {
        if (generation !== sessionGenerationRef.current) {
          return
        }
        clearStoredAccessToken()
        setToken(null)
        setOrganization(null)
      })
      .finally(() => {
        if (generation === sessionGenerationRef.current) {
          setIsLoading(false)
        }
      })
  }, [requestOrganizationProfile])

  useEffect(() => {
    const handleUnauthorized = () => {
      sessionGenerationRef.current += 1
      inFlightMeRef.current = null
      clearStoredAccessToken()
      setToken(null)
      setOrganization(null)
      setAuthNotice(
        'Your session expired or is no longer valid. Please sign in again.',
      )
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
      currentOrganization: organization,
      token,
      accessToken: token,
      isAuthenticated: Boolean(organization && token),
      isLoading,
      loading: isLoading,
      authNotice,
      clearAuthNotice,
      login,
      logout,
      fetchCurrentOrganization,
      refreshOrganization: fetchCurrentOrganization,
    }),
    [
      organization,
      token,
      isLoading,
      authNotice,
      clearAuthNotice,
      login,
      logout,
      fetchCurrentOrganization,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
