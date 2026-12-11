import { useState } from 'react'
import axios from 'axios'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  Edit3,
  Loader2,
  MapPin,
  Save,
  UserCheck,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { PageHeader } from '../../components/common/PageHeader'
import {
  BasicInfoFields,
  DateTimeFields,
  EventMediaFields,
  LocationFields,
  OrganizerInfoFields,
} from '../../components/events/EventFormSections'
import { Button } from '../../components/ui/Button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../components/ui/Card'
import {
  extractApiErrorMessage,
  extractFieldErrors,
} from '../../services/api'
import { createEvent, updateEvent } from '../../services/eventService'
import { uploadMedia } from '../../services/mediaService'
import { formatDateTime } from '../../utils/dateFormat'
import {
  EMPTY_EVENT_FORM,
  buildEventCreatePayload,
  clearEventFieldError,
  mapBackendEventFieldErrors,
  toTimezoneAwareIso,
  validateAllEventSteps,
  validateEventStep,
} from '../../utils/eventValidation'

const WIZARD_STEPS = [
  { id: 1, title: 'Basic Information', description: 'Name, summary, and category' },
  { id: 2, title: 'Date & Location', description: 'Schedule, venue, and mode' },
  { id: 3, title: 'Organizer & Media', description: 'Contact details and media URLs' },
  { id: 4, title: 'Review & Save', description: 'Verify details before saving' },
]

function resolveFirstErrorStep(errors) {
  const step1Keys = ['name', 'description', 'category']
  const step2Keys = ['startDate', 'startTime', 'endDate', 'endTime', 'start_at', 'end_at', 'venue', 'mode']
  const keys = Object.keys(errors)
  if (keys.some((key) => step1Keys.includes(key))) return 1
  if (keys.some((key) => step2Keys.includes(key))) return 2
  return 3
}

export function EventCreatePage() {
  const navigate = useNavigate()

  const [step, setStep] = useState(1)
  const [form, setForm] = useState(EMPTY_EVENT_FORM)
  const [fieldErrors, setFieldErrors] = useState({})
  const [apiError, setApiError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [bannerFile, setBannerFile] = useState(null)
  const [logoFile, setLogoFile] = useState(null)
  const [bannerPreviewUrl, setBannerPreviewUrl] = useState('')
  const [logoPreviewUrl, setLogoPreviewUrl] = useState('')
  const [createdEvent, setCreatedEvent] = useState(null)
  const [uploadProgress, setUploadProgress] = useState(null)

  const handleFieldChange = (field, value) => {
    setForm((prev) => ({
      ...prev,
      [field]: value,
    }))
    setFieldErrors((prev) => clearEventFieldError(prev, field))
    if (apiError) setApiError('')
  }

  const handleContinue = () => {
    const stepErrors = validateEventStep(step, form)
    if (Object.keys(stepErrors).length > 0) {
      setFieldErrors(stepErrors)
      setApiError('')
      return
    }
    setFieldErrors({})
    setApiError('')
    setStep((prev) => Math.min(4, prev + 1))
  }

  const handleBack = () => {
    setApiError('')
    setStep((prev) => Math.max(1, prev - 1))
  }

  const handleStepSelect = (targetStep) => {
    if (isSubmitting || targetStep === step || targetStep >= step) {
      return
    }
    setFieldErrors({})
    setStep(targetStep)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (isSubmitting) {
      return
    }
    if (step < 4) {
      handleContinue()
      return
    }

    const allErrors = validateAllEventSteps(form)
    if (Object.keys(allErrors).length > 0) {
      setFieldErrors(allErrors)
      setStep(resolveFirstErrorStep(allErrors))
      return
    }

    setFieldErrors({})
    setApiError('')
    setIsSubmitting(true)

    const payload = buildEventCreatePayload(form)
    let savedEvent = createdEvent
    try {
      if (savedEvent) {
        savedEvent = await updateEvent(savedEvent.id, payload)
      } else {
        savedEvent = await createEvent(payload)
        setCreatedEvent(savedEvent)
      }

      if (bannerFile) {
        setUploadProgress({ label: 'Event banner', percent: 0 })
        const uploaded = await uploadMedia({
          file: bannerFile,
          purpose: 'event_banner',
          eventId: savedEvent.id,
          onProgress: (percent) =>
            setUploadProgress({ label: 'Event banner', percent }),
        })
        handleFieldChange('banner_url', uploaded.url)
        URL.revokeObjectURL(bannerPreviewUrl)
        setBannerFile(null)
        setBannerPreviewUrl('')
      }
      if (logoFile) {
        setUploadProgress({ label: 'Event logo', percent: 0 })
        const uploaded = await uploadMedia({
          file: logoFile,
          purpose: 'event_logo',
          eventId: savedEvent.id,
          onProgress: (percent) =>
            setUploadProgress({ label: 'Event logo', percent }),
        })
        handleFieldChange('logo_url', uploaded.url)
        URL.revokeObjectURL(logoPreviewUrl)
        setLogoFile(null)
        setLogoPreviewUrl('')
      }

      navigate(`/events/${savedEvent.id}`, {
        replace: true,
        state: { notice: 'Draft event created successfully.' },
      })
    } catch (error) {
      const errorMessage = extractApiErrorMessage(error)
      if (axios.isAxiosError(error) && error.response?.status === 422) {
        const backendFields = mapBackendEventFieldErrors(
          extractFieldErrors(error),
        )
        setFieldErrors(backendFields)
        if (Object.keys(backendFields).length > 0) {
          setStep(resolveFirstErrorStep(backendFields))
        }
      }
      setApiError(
        savedEvent
          ? `The draft was saved, but an image could not be uploaded: ${errorMessage}`
          : errorMessage,
      )
    } finally {
      setUploadProgress(null)
      setIsSubmitting(false)
    }
  }

  const startIsoPreview = toTimezoneAwareIso(form.startDate, form.startTime)
  const endIsoPreview = toTimezoneAwareIso(form.endDate, form.endTime)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Create Event"
        description="Complete the four-step setup to create a new draft event."
        actions={
          <Link to="/events">
            <Button variant="secondary">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Events
            </Button>
          </Link>
        }
      />

      {/* Stepper Indicator */}
      <nav aria-label="Event wizard steps">
        <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {WIZARD_STEPS.map((item) => {
            const isActive = item.id === step
            const isCompleted = item.id < step
            const canClick = item.id < step
            return (
              <li key={item.id}>
                <button
                  type="button"
                  disabled={!canClick && !isActive}
                  onClick={() => handleStepSelect(item.id)}
                  className={`flex w-full items-center gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                    isActive
                      ? 'border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-500/20'
                      : isCompleted
                        ? 'border-emerald-200 bg-white hover:border-indigo-300'
                        : 'border-slate-200 bg-white text-slate-500 disabled:cursor-default'
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                      isActive
                        ? 'bg-indigo-600 text-white'
                        : isCompleted
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {isCompleted ? (
                      <Check className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      item.id
                    )}
                  </span>
                  <div className="min-w-0">
                    <p
                      className={`truncate text-sm font-semibold ${
                        isActive ? 'text-indigo-950' : 'text-slate-900'
                      }`}
                    >
                      {item.title}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {item.description}
                    </p>
                  </div>
                </button>
              </li>
            )
          })}
        </ol>
      </nav>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>
              Step {step} of 4: {WIZARD_STEPS[step - 1].title}
            </CardTitle>
            <CardDescription>{WIZARD_STEPS[step - 1].description}</CardDescription>
          </div>
        </CardHeader>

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

          <form onSubmit={handleSubmit} noValidate className="space-y-6">
            {uploadProgress && (
              <p role="status" className="text-sm text-indigo-700">
                Uploading {uploadProgress.label}: {uploadProgress.percent}%
              </p>
            )}
            {step === 1 && (
              <BasicInfoFields
                form={form}
                fieldErrors={fieldErrors}
                disabled={isSubmitting}
                onFieldChange={handleFieldChange}
              />
            )}

            {step === 2 && (
              <div className="space-y-5">
                <DateTimeFields
                  form={form}
                  fieldErrors={fieldErrors}
                  disabled={isSubmitting}
                  onFieldChange={handleFieldChange}
                />
                <LocationFields
                  form={form}
                  fieldErrors={fieldErrors}
                  disabled={isSubmitting}
                  onFieldChange={handleFieldChange}
                />
              </div>
            )}

            {step === 3 && (
              <div className="space-y-4">
                <OrganizerInfoFields
                  form={form}
                  fieldErrors={fieldErrors}
                  disabled={isSubmitting}
                  onFieldChange={handleFieldChange}
                />
                <EventMediaFields
                  form={form}
                  fieldErrors={fieldErrors}
                  bannerFile={bannerFile}
                  logoFile={logoFile}
                  onMediaFileChange={(mediaType, file) => {
                    if (mediaType === 'banner') {
                      if (bannerPreviewUrl) URL.revokeObjectURL(bannerPreviewUrl)
                      setBannerFile(file)
                      setBannerPreviewUrl(URL.createObjectURL(file))
                    }
                    if (mediaType === 'logo') {
                      if (logoPreviewUrl) URL.revokeObjectURL(logoPreviewUrl)
                      setLogoFile(file)
                      setLogoPreviewUrl(URL.createObjectURL(file))
                    }
                  }}
                  bannerPreviewUrl={bannerPreviewUrl}
                  logoPreviewUrl={logoPreviewUrl}
                  disabled={isSubmitting}
                  onFieldChange={handleFieldChange}
                />
              </div>
            )}

            {step === 4 && (
              <div className="space-y-4">
                <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-4 text-xs text-indigo-950">
                  Review your event information below. New events are saved in
                  Draft status so you can build your landing page, registration
                  form, and free tickets before publishing.
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                  {/* Basic Info Summary */}
                  <div className="space-y-2.5 rounded-xl border border-slate-200 p-4">
                    <div className="flex items-center justify-between">
                      <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                        <CalendarDays
                          className="h-4 w-4 text-indigo-600"
                          aria-hidden="true"
                        />
                        Basic Information
                      </h3>
                      <button
                        type="button"
                        onClick={() => setStep(1)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-500"
                      >
                        <Edit3 className="h-3 w-3" aria-hidden="true" />
                        Edit
                      </button>
                    </div>
                    <dl className="space-y-1.5 text-xs">
                      <div>
                        <dt className="text-slate-500">Event Name</dt>
                        <dd className="font-medium text-slate-900">{form.name}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Category</dt>
                        <dd className="font-medium text-slate-900">
                          {form.category}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Description</dt>
                        <dd className="line-clamp-3 text-slate-700">
                          {form.description}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  {/* Date & Location Summary */}
                  <div className="space-y-2.5 rounded-xl border border-slate-200 p-4">
                    <div className="flex items-center justify-between">
                      <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                        <MapPin
                          className="h-4 w-4 text-indigo-600"
                          aria-hidden="true"
                        />
                        Date &amp; Location
                      </h3>
                      <button
                        type="button"
                        onClick={() => setStep(2)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-500"
                      >
                        <Edit3 className="h-3 w-3" aria-hidden="true" />
                        Edit
                      </button>
                    </div>
                    <dl className="space-y-1.5 text-xs">
                      <div>
                        <dt className="text-slate-500">Starts</dt>
                        <dd className="font-medium text-slate-900">
                          {startIsoPreview
                            ? formatDateTime(startIsoPreview)
                            : `${form.startDate} ${form.startTime}`}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Ends</dt>
                        <dd className="font-medium text-slate-900">
                          {endIsoPreview
                            ? formatDateTime(endIsoPreview)
                            : `${form.endDate} ${form.endTime}`}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Venue ({form.mode})</dt>
                        <dd className="font-medium text-slate-900">
                          {form.venue}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  {/* Organizer & Media Summary */}
                  <div className="space-y-2.5 rounded-xl border border-slate-200 p-4">
                    <div className="flex items-center justify-between">
                      <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                        <UserCheck
                          className="h-4 w-4 text-indigo-600"
                          aria-hidden="true"
                        />
                        Organizer &amp; Media
                      </h3>
                      <button
                        type="button"
                        onClick={() => setStep(3)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-500"
                      >
                        <Edit3 className="h-3 w-3" aria-hidden="true" />
                        Edit
                      </button>
                    </div>
                    <dl className="space-y-1.5 text-xs">
                      <div>
                        <dt className="text-slate-500">Organizer</dt>
                        <dd className="font-medium text-slate-900">
                          {form.organizer_name}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Contact</dt>
                        <dd className="font-medium text-slate-900">
                          {form.contact_email} · {form.contact_phone}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Media URLs</dt>
                        <dd className="truncate text-slate-700">
                          {form.banner_url || form.logo_url
                            ? `${form.banner_url ? 'Banner set' : 'No banner'} · ${
                                form.logo_url ? 'Logo set' : 'No logo'
                              }`
                            : 'None provided'}
                        </dd>
                      </div>
                    </dl>
                  </div>
                </div>
              </div>
            )}

            {/* Wizard Footer Actions */}
            <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                {step > 1 && (
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={isSubmitting}
                    onClick={handleBack}
                    className="w-full sm:w-auto"
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    Back
                  </Button>
                )}
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                {step < 4 ? (
                  <Button
                    key="wizard-continue"
                    type="button"
                    disabled={isSubmitting}
                    onClick={handleContinue}
                    className="w-full sm:w-auto"
                  >
                    Continue
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                ) : (
                  <Button
                    key="wizard-submit"
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full sm:w-auto"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2
                          className="h-4 w-4 animate-spin"
                          aria-hidden="true"
                        />
                        {uploadProgress
                          ? `Uploading ${uploadProgress.percent}%...`
                          : 'Saving Draft...'}
                      </>
                    ) : (
                      <>
                        <Save className="h-4 w-4" aria-hidden="true" />
                        Save as Draft
                      </>
                    )}
                  </Button>
                )}
              </div>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
