import { useState } from 'react'
import axios from 'axios'
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Loader2,
  ShieldCheck,
} from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { Card, CardContent } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { PasswordInput } from '../../components/ui/PasswordInput'
import { useAuth } from '../../hooks/useAuth'
import {
  extractApiErrorMessage,
  extractFieldErrors,
} from '../../services/api'
import { validateLoginForm } from '../../utils/authValidation'

export function LoginPage() {
  const { login, authNotice, clearAuthNotice } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  const [email, setEmail] = useState(() => location.state?.email || '')
  const [password, setPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [apiError, setApiError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [showSignupBanner, setShowSignupBanner] = useState(() =>
    Boolean(location.state?.signupSuccess),
  )

  const handleFieldChange = (field, value) => {
    if (field === 'email') {
      setEmail(value)
    } else if (field === 'password') {
      setPassword(value)
    }

    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev }
        delete next[field]
        return next
      })
    }
    if (apiError) {
      setApiError('')
    }
    if (authNotice) {
      clearAuthNotice()
    }
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (isSubmitting) {
      return
    }

    const errors = validateLoginForm({ email, password })
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      setApiError('')
      return
    }

    setFieldErrors({})
    setApiError('')
    setShowSignupBanner(false)
    clearAuthNotice()
    setIsSubmitting(true)

    try {
      await login(email.trim().toLowerCase(), password)
      navigate('/dashboard', { replace: true })
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const statusCode = error.response?.status
        if (statusCode === 401) {
          setApiError('Invalid email or password.')
        } else if (statusCode === 422) {
          setFieldErrors(extractFieldErrors(error))
          setApiError(extractApiErrorMessage(error))
        } else {
          setApiError(extractApiErrorMessage(error))
        }
      } else {
        setApiError(extractApiErrorMessage(error))
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col justify-center bg-[var(--color-canvas)] px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--color-sidebar)] text-white shadow-sm">
            <Building2 className="h-6 w-6 text-indigo-400" aria-hidden="true" />
          </div>
          <p className="text-xs font-semibold tracking-wider text-indigo-600 uppercase">
            EventFlow Organizer Portal
          </p>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900">
            Welcome back
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">
            Sign in to your organization workspace to manage events and
            registrations.
          </p>
        </div>

        <Card>
          <CardContent className="space-y-5">
            {showSignupBanner && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900"
              >
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                  aria-hidden="true"
                />
                <div className="flex-1">
                  <p className="font-medium">Organization account created</p>
                  <p className="mt-0.5 text-xs text-emerald-800">
                    Sign in with your organization credentials to access your
                    dashboard.
                  </p>
                </div>
              </div>
            )}

            {!apiError && authNotice && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
                  aria-hidden="true"
                />
                <span>{authNotice}</span>
              </div>
            )}

            {apiError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
                  aria-hidden="true"
                />
                <span>{apiError}</span>
              </div>
            )}

            <form className="space-y-4" onSubmit={handleSubmit} noValidate>
              <Input
                id="login-email"
                name="email"
                label="Organization Email"
                type="email"
                autoComplete="email"
                required
                value={email}
                error={fieldErrors.email}
                disabled={isSubmitting}
                placeholder="org@example.com"
                onChange={(event) =>
                  handleFieldChange('email', event.target.value)
                }
              />

              <PasswordInput
                id="login-password"
                name="password"
                label="Password"
                autoComplete="current-password"
                required
                value={password}
                error={fieldErrors.password}
                disabled={isSubmitting}
                placeholder="Enter your password"
                onChange={(event) =>
                  handleFieldChange('password', event.target.value)
                }
              />

              <div className="flex items-start gap-2 rounded-lg border border-slate-200/80 bg-slate-50 px-3 py-2.5 text-xs text-slate-600">
                <ShieldCheck
                  className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600"
                  aria-hidden="true"
                />
                <span>
                  Your access session is stored in this browser tab&apos;s
                  session storage and clears automatically when you sign out or
                  close the tab.
                </span>
              </div>

              <Button
                type="submit"
                className="w-full"
                size="lg"
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <>
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                    Signing In...
                  </>
                ) : (
                  'Sign In'
                )}
              </Button>
            </form>

            <p className="border-t border-slate-100 pt-4 text-center text-sm text-slate-500">
              Need an organization account?{' '}
              <Link
                to="/signup"
                className="font-medium text-indigo-600 hover:text-indigo-500"
              >
                Create Account
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
