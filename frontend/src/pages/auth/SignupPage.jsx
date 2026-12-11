import { useEffect, useState } from 'react'
import axios from 'axios'
import { AlertCircle, Building2, Loader2 } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { Card, CardContent } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { PasswordInput } from '../../components/ui/PasswordInput'
import api, {
  extractApiErrorMessage,
  extractFieldErrors,
} from '../../services/api'
import {
  buildSignupPayload,
  validateSignupForm,
} from '../../utils/authValidation'

const INITIAL_FORM = {
  name: '',
  email: '',
  phone: '',
  password: '',
  confirmPassword: '',
  logo_url: '',
  description: '',
}

export function SignupPage() {
  const navigate = useNavigate()

  const [form, setForm] = useState(INITIAL_FORM)
  const [fieldErrors, setFieldErrors] = useState({})
  const [apiError, setApiError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [logoFile, setLogoFile] = useState(null)
  const [logoPreview, setLogoPreview] = useState('')
  const [uploadProgress, setUploadProgress] = useState(0)

  useEffect(() => {
    return () => {
      if (logoPreview) URL.revokeObjectURL(logoPreview)
    }
  }, [logoPreview])

  const handleFieldChange = (field, value) => {
    setForm((prev) => ({
      ...prev,
      [field]: value,
    }))

    if (fieldErrors[field] || (field === 'password' && fieldErrors.confirmPassword)) {
      setFieldErrors((prev) => {
        const next = { ...prev }
        delete next[field]
        if (field === 'password') {
          delete next.confirmPassword
        }
        return next
      })
    }

    if (apiError) {
      setApiError('')
    }
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (isSubmitting) {
      return
    }

    const errors = validateSignupForm(form)
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      setApiError('')
      return
    }

    setFieldErrors({})
    setApiError('')
    setIsSubmitting(true)

    const payload = buildSignupPayload(form)

    try {
      let response
      if (logoFile) {
        const formData = new FormData()
        Object.entries(payload).forEach(([key, value]) => {
          if (value !== null && value !== undefined) {
            formData.append(key, String(value))
          }
        })
        formData.append('file', logoFile)
        response = await api.post('/auth/signup-with-logo', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
          onUploadProgress: (progressEvent) => {
            if (progressEvent.total) {
              setUploadProgress(
                Math.round((progressEvent.loaded / progressEvent.total) * 100),
              )
            }
          },
        })
      } else {
        response = await api.post('/auth/signup', payload)
      }
      navigate('/login', {
        replace: true,
        state: {
          signupSuccess: true,
          email: response.data?.email || payload.email,
        },
      })
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const statusCode = error.response?.status
        const message = extractApiErrorMessage(error)
        if (statusCode === 409) {
          setFieldErrors((prev) => ({
            ...prev,
            email: message || 'An organization with this email already exists.',
          }))
          setApiError(
            message || 'An organization with this email already exists.',
          )
        } else if (statusCode === 422) {
          setFieldErrors(extractFieldErrors(error))
          setApiError(message)
        } else {
          setApiError(message)
        }
      } else {
        setApiError(extractApiErrorMessage(error))
      }
    } finally {
      setIsSubmitting(false)
      setUploadProgress(0)
    }
  }

  const descriptionFeedbackId = 'signup-description-feedback'

  return (
    <div className="flex min-h-screen flex-col justify-center bg-[var(--color-canvas)] px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-lg">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--color-sidebar)] text-white shadow-sm">
            <Building2 className="h-6 w-6 text-indigo-400" aria-hidden="true" />
          </div>
          <p className="text-xs font-semibold tracking-wider text-indigo-600 uppercase">
            EventFlow Organizer Portal
          </p>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900">
            Create Organization Account
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">
            Set up your organizer profile to publish events and manage attendee
            registrations.
          </p>
        </div>

        <Card>
          <CardContent className="space-y-5">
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
                id="signup-name"
                name="name"
                label="Organization Name"
                type="text"
                autoComplete="organization"
                required
                maxLength={150}
                value={form.name}
                error={fieldErrors.name}
                disabled={isSubmitting}
                placeholder="Tech Club"
                onChange={(event) =>
                  handleFieldChange('name', event.target.value)
                }
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  id="signup-email"
                  name="email"
                  label="Work Email"
                  type="email"
                  autoComplete="email"
                  required
                  maxLength={255}
                  value={form.email}
                  error={fieldErrors.email}
                  disabled={isSubmitting}
                  placeholder="techclub@example.com"
                  onChange={(event) =>
                    handleFieldChange('email', event.target.value)
                  }
                />

                <Input
                  id="signup-phone"
                  name="phone"
                  label="Phone Number"
                  type="tel"
                  autoComplete="tel"
                  required
                  maxLength={30}
                  value={form.phone}
                  error={fieldErrors.phone}
                  disabled={isSubmitting}
                  placeholder="9876543210"
                  onChange={(event) =>
                    handleFieldChange('phone', event.target.value)
                  }
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <PasswordInput
                  id="signup-password"
                  name="password"
                  label="Password"
                  autoComplete="new-password"
                  required
                  maxLength={128}
                  value={form.password}
                  error={fieldErrors.password}
                  helperText="8 to 128 characters."
                  disabled={isSubmitting}
                  placeholder="Minimum 8 characters"
                  onChange={(event) =>
                    handleFieldChange('password', event.target.value)
                  }
                />

                <PasswordInput
                  id="signup-confirm-password"
                  name="confirmPassword"
                  label="Confirm Password"
                  autoComplete="new-password"
                  required
                  maxLength={128}
                  value={form.confirmPassword}
                  error={fieldErrors.confirmPassword}
                  disabled={isSubmitting}
                  placeholder="Re-enter password"
                  onChange={(event) =>
                    handleFieldChange('confirmPassword', event.target.value)
                  }
                />
              </div>

              <Input
                id="signup-logo-url"
                name="logo_url"
                label="Logo URL (Optional)"
                type="url"
                maxLength={500}
                value={form.logo_url}
                error={fieldErrors.logo_url}
                helperText="Public image URL starting with https:// or http://"
                disabled={isSubmitting}
                placeholder="https://example.com/logo.png"
                onChange={(event) =>
                  handleFieldChange('logo_url', event.target.value)
                }
              />

              <div className="space-y-2">
                <label
                  htmlFor="signup-logo-file"
                  className="block text-sm font-medium text-slate-700"
                >
                  Organization logo image (Optional)
                </label>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  {logoPreview && (
                    <img
                      src={logoPreview}
                      alt="Organization logo preview"
                      className="h-20 w-20 rounded-lg border border-slate-200 bg-white object-contain p-1"
                    />
                  )}
                  <input
                    id="signup-logo-file"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={isSubmitting}
                    onChange={(event) => {
                      const file = event.target.files?.[0] || null
                      if (logoPreview) URL.revokeObjectURL(logoPreview)
                      setLogoFile(file)
                      setLogoPreview(file ? URL.createObjectURL(file) : '')
                    }}
                    className="block w-full min-w-0 text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-3 file:py-2 file:text-sm file:font-medium file:text-indigo-700 hover:file:bg-indigo-100"
                  />
                </div>
                <p className="text-xs text-slate-500">
                  PNG, JPEG, or WebP. Maximum 5 MB.
                </p>
                {isSubmitting && logoFile && (
                  <p role="status" className="text-xs text-indigo-700">
                    Uploading organization logo: {uploadProgress}%
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="signup-description"
                  className="block text-sm font-medium text-slate-700"
                >
                  Description (Optional)
                </label>
                <textarea
                  id="signup-description"
                  name="description"
                  rows={3}
                  value={form.description}
                  disabled={isSubmitting}
                  aria-invalid={fieldErrors.description ? 'true' : undefined}
                  aria-describedby={
                    fieldErrors.description ? descriptionFeedbackId : undefined
                  }
                  placeholder="Briefly describe your organization or events you host"
                  onChange={(event) =>
                    handleFieldChange('description', event.target.value)
                  }
                  className={`block w-full rounded-lg border bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-50 ${
                    fieldErrors.description
                      ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20'
                      : 'border-slate-300'
                  }`}
                />
                {fieldErrors.description && (
                  <p
                    id={descriptionFeedbackId}
                    role="alert"
                    className="text-xs text-rose-600"
                  >
                    {fieldErrors.description}
                  </p>
                )}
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
                    Creating Organization...
                  </>
                ) : (
                  'Create Organization Account'
                )}
              </Button>
            </form>

            <p className="border-t border-slate-100 pt-4 text-center text-sm text-slate-500">
              Already have an organization account?{' '}
              <Link
                to="/login"
                className="font-medium text-indigo-600 hover:text-indigo-500"
              >
                Sign in
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
