import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  Edit3,
  Globe,
  Loader2,
  MapPin,
  Save,
  UserCheck,
} from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ErrorState } from '../../components/common/ErrorState'
import { LoadingState } from '../../components/common/LoadingState'
import { PageHeader } from '../../components/common/PageHeader'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import {
  extractApiErrorMessage,
  extractFieldErrors,
} from '../../services/api'
import { isRequestCanceled } from '../../services/dashboardService'
import {
  createEvent,
  getEventById,
  updateEvent,
} from '../../services/eventService'
import { formatDateTime } from '../../utils/dateFormat'
import {
  EVENT_CATEGORY_SUGGESTIONS,
  EVENT_MODES,
  buildEventCreatePayload,
  buildEventUpdatePayload,
  splitIsoToLocalDateAndTime,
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

const EMPTY_FORM = {
  name: '',
  description: '',
  category: '',
  startDate: '',
  startTime: '',
  endDate: '',
  endTime: '',
  venue: '',
  mode: 'offline',
  organizer_name: '',
  contact_email: '',
  contact_phone: '',
  banner_url: '',
  logo_url: '',
}

function mapEventToForm(event) {
  const startParts = splitIsoToLocalDateAndTime(event.start_at)
  const endParts = splitIsoToLocalDateAndTime(event.end_at)
  return {
    name: event.name ?? '',
    description: event.description ?? '',
    category: event.category ?? '',
    startDate: startParts.date,
    startTime: startParts.time,
    endDate: endParts.date,
    endTime: endParts.time,
    venue: event.venue ?? '',
    mode: event.mode ?? 'offline',
    organizer_name: event.organizer_name ?? '',
    contact_email: event.contact_email ?? '',
    contact_phone: event.contact_phone ?? '',
    banner_url: event.banner_url ?? '',
    logo_url: event.logo_url ?? '',
  }
}

function resolveFirstErrorStep(errors) {
  const step1Keys = ['name', 'description', 'category']
  const step2Keys = ['startDate', 'startTime', 'endDate', 'endTime', 'start_at', 'end_at', 'venue', 'mode']
  const keys = Object.keys(errors)
  if (keys.some((key) => step1Keys.includes(key))) return 1
  if (keys.some((key) => step2Keys.includes(key))) return 2
  return 3
}

function mapBackendFieldErrors(rawErrors) {
  const mapped = { ...rawErrors }
  if (rawErrors.start_at && !mapped.startDate) {
    mapped.startDate = rawErrors.start_at
  }
  if (rawErrors.end_at && !mapped.endDate) {
    mapped.endDate = rawErrors.end_at
  }
  return mapped
}

function EventWizard({ eventId }) {
  const navigate = useNavigate()
  const isEditMode = Boolean(eventId)

  const [step, setStep] = useState(1)
  const [form, setForm] = useState(EMPTY_FORM)
  const [initialEvent, setInitialEvent] = useState(null)
  const [isLoadingInitial, setIsLoadingInitial] = useState(isEditMode)
  const [loadError, setLoadError] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [apiError, setApiError] = useState('')
  const [infoMessage, setInfoMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    if (!eventId) {
      return undefined
    }

    const controller = new AbortController()
    getEventById(eventId, { signal: controller.signal })
      .then((eventData) => {
        if (!controller.signal.aborted) {
          setInitialEvent(eventData)
          setForm(mapEventToForm(eventData))
          setLoadError('')
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted && !isRequestCanceled(error)) {
          setLoadError(extractApiErrorMessage(error))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoadingInitial(false)
        }
      })

    return () => {
      controller.abort()
    }
  }, [eventId])

  const retryLoadEvent = useCallback(async () => {
    if (!eventId) return
    setIsLoadingInitial(true)
    setLoadError('')
    try {
      const eventData = await getEventById(eventId)
      setInitialEvent(eventData)
      setForm(mapEventToForm(eventData))
    } catch (error) {
      if (!isRequestCanceled(error)) {
        setLoadError(extractApiErrorMessage(error))
      }
    } finally {
      setIsLoadingInitial(false)
    }
  }, [eventId])

  const handleFieldChange = (field, value) => {
    setForm((prev) => ({
      ...prev,
      [field]: value,
    }))

    if (
      fieldErrors[field] ||
      (['startDate', 'startTime', 'endDate', 'endTime'].includes(field) &&
        (fieldErrors.endDate || fieldErrors.startDate))
    ) {
      setFieldErrors((prev) => {
        const next = { ...prev }
        delete next[field]
        if (['startDate', 'startTime', 'endDate', 'endTime'].includes(field)) {
          delete next.startDate
          delete next.endDate
          delete next.startTime
          delete next.endTime
        }
        return next
      })
    }

    if (apiError) setApiError('')
    if (infoMessage) setInfoMessage('')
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
    setInfoMessage('')
    setStep((prev) => Math.max(1, prev - 1))
  }

  const handleStepSelect = (targetStep) => {
    if (isSubmitting || targetStep === step) return
    if (targetStep < step || isEditMode) {
      if (targetStep > step) {
        for (let s = step; s < targetStep; s += 1) {
          const errs = validateEventStep(s, form)
          if (Object.keys(errs).length > 0) {
            setFieldErrors(errs)
            setStep(s)
            return
          }
        }
      }
      setFieldErrors({})
      setStep(targetStep)
    }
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
    setInfoMessage('')

    if (isEditMode) {
      const updates = buildEventUpdatePayload(initialEvent, form)
      if (Object.keys(updates).length === 0) {
        setInfoMessage('No changes were detected. Update any field before saving.')
        return
      }

      setIsSubmitting(true)
      try {
        const updated = await updateEvent(eventId, updates)
        navigate(`/events/${updated.id}`, {
          replace: true,
          state: { notice: 'Event changes saved successfully.' },
        })
      } catch (error) {
        if (axios.isAxiosError(error) && error.response?.status === 422) {
          const backendFields = mapBackendFieldErrors(extractFieldErrors(error))
          setFieldErrors(backendFields)
          if (Object.keys(backendFields).length > 0) {
            setStep(resolveFirstErrorStep(backendFields))
          }
        }
        setApiError(extractApiErrorMessage(error))
      } finally {
        setIsSubmitting(false)
      }
      return
    }

    const payload = buildEventCreatePayload(form)
    setIsSubmitting(true)
    try {
      const created = await createEvent(payload)
      navigate(`/events/${created.id}`, {
        replace: true,
        state: { notice: 'Draft event created successfully.' },
      })
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 422) {
        const backendFields = mapBackendFieldErrors(extractFieldErrors(error))
        setFieldErrors(backendFields)
        if (Object.keys(backendFields).length > 0) {
          setStep(resolveFirstErrorStep(backendFields))
        }
      }
      setApiError(extractApiErrorMessage(error))
    } finally {
      setIsSubmitting(false)
    }
  }

  const backTarget = isEditMode ? `/events/${eventId}` : '/events'
  const startIsoPreview = toTimezoneAwareIso(form.startDate, form.startTime)
  const endIsoPreview = toTimezoneAwareIso(form.endDate, form.endTime)

  if (isLoadingInitial) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Edit Event"
          description="Loading existing event details..."
          actions={
            <Link to={backTarget}>
              <Button variant="secondary">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back
              </Button>
            </Link>
          }
        />
        <Card>
          <CardContent>
            <LoadingState label="Loading event configuration..." fullHeight />
          </CardContent>
        </Card>
      </div>
    )
  }

  if (loadError) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Edit Event"
          description="Unable to retrieve the requested event."
          actions={
            <Link to="/events">
              <Button variant="secondary">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back to Events
              </Button>
            </Link>
          }
        />
        <ErrorState
          title="Could not load event"
          message={loadError}
          onRetry={retryLoadEvent}
        />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={isEditMode ? `Edit Event: ${initialEvent?.name || ''}` : 'Create Event'}
        description={
          isEditMode
            ? 'Update event details using partial updates. Your existing slug and status remain preserved.'
            : 'Complete the four-step setup to create a new draft event.'
        }
        actions={
          <Link to={backTarget}>
            <Button variant="secondary">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              {isEditMode ? 'Back to Event' : 'Back to Events'}
            </Button>
          </Link>
        }
      />

      {isEditMode && initialEvent && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
          <Badge variant="default">Slug: {initialEvent.slug}</Badge>
          <Badge
            variant={
              initialEvent.status === 'published'
                ? 'success'
                : initialEvent.status === 'cancelled'
                  ? 'danger'
                  : 'warning'
            }
          >
            Status: {initialEvent.status}
          </Badge>
        </div>
      )}

      {/* Stepper Indicator */}
      <nav aria-label="Event wizard steps">
        <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {WIZARD_STEPS.map((item) => {
            const isActive = item.id === step
            const isCompleted = item.id < step
            const canClick = item.id < step || isEditMode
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

          {infoMessage && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-lg border border-indigo-200 bg-indigo-50 p-3 text-sm text-indigo-900"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600"
                aria-hidden="true"
              />
              <span>{infoMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-6">
            {step === 1 && (
              <div className="space-y-4">
                <Input
                  id="event-name"
                  name="name"
                  label="Event Name"
                  required
                  maxLength={200}
                  value={form.name}
                  error={fieldErrors.name}
                  disabled={isSubmitting}
                  placeholder="e.g. TechFest 2027"
                  onChange={(e) => handleFieldChange('name', e.target.value)}
                />

                <div className="space-y-1.5">
                  <label
                    htmlFor="event-description"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Event Description
                    <span className="ml-0.5 text-rose-500" aria-hidden="true">
                      *
                    </span>
                  </label>
                  <textarea
                    id="event-description"
                    name="description"
                    rows={5}
                    required
                    value={form.description}
                    disabled={isSubmitting}
                    aria-invalid={fieldErrors.description ? 'true' : undefined}
                    aria-describedby={
                      fieldErrors.description
                        ? 'event-description-feedback'
                        : undefined
                    }
                    placeholder="Describe your event schedule, key highlights, and audience"
                    onChange={(e) =>
                      handleFieldChange('description', e.target.value)
                    }
                    className={`block w-full rounded-lg border bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-50 ${
                      fieldErrors.description
                        ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20'
                        : 'border-slate-300'
                    }`}
                  />
                  {fieldErrors.description && (
                    <p
                      id="event-description-feedback"
                      role="alert"
                      className="text-xs text-rose-600"
                    >
                      {fieldErrors.description}
                    </p>
                  )}
                </div>

                <div>
                  <Input
                    id="event-category"
                    name="category"
                    label="Event Category"
                    required
                    maxLength={100}
                    list="event-category-list"
                    value={form.category}
                    error={fieldErrors.category}
                    helperText="Choose a preset or enter a custom category name."
                    disabled={isSubmitting}
                    placeholder="e.g. Conference"
                    onChange={(e) =>
                      handleFieldChange('category', e.target.value)
                    }
                  />
                  <datalist id="event-category-list">
                    {EVENT_CATEGORY_SUGGESTIONS.map((cat) => (
                      <option key={cat} value={cat} />
                    ))}
                  </datalist>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    id="event-start-date"
                    name="startDate"
                    label="Event Start Date"
                    type="date"
                    required
                    value={form.startDate}
                    error={fieldErrors.startDate}
                    disabled={isSubmitting}
                    onChange={(e) =>
                      handleFieldChange('startDate', e.target.value)
                    }
                  />
                  <Input
                    id="event-start-time"
                    name="startTime"
                    label="Event Start Time"
                    type="time"
                    required
                    value={form.startTime}
                    error={fieldErrors.startTime}
                    disabled={isSubmitting}
                    onChange={(e) =>
                      handleFieldChange('startTime', e.target.value)
                    }
                  />
                  <Input
                    id="event-end-date"
                    name="endDate"
                    label="Event End Date"
                    type="date"
                    required
                    value={form.endDate}
                    error={fieldErrors.endDate}
                    disabled={isSubmitting}
                    onChange={(e) =>
                      handleFieldChange('endDate', e.target.value)
                    }
                  />
                  <Input
                    id="event-end-time"
                    name="endTime"
                    label="Event End Time"
                    type="time"
                    required
                    value={form.endTime}
                    error={fieldErrors.endTime}
                    disabled={isSubmitting}
                    onChange={(e) =>
                      handleFieldChange('endTime', e.target.value)
                    }
                  />
                </div>

                <Input
                  id="event-venue"
                  name="venue"
                  label="Venue / Location"
                  required
                  maxLength={300}
                  value={form.venue}
                  error={fieldErrors.venue}
                  helperText={
                    form.mode === 'online'
                      ? 'Provide the meeting platform name or virtual room location.'
                      : 'Provide the physical hall, campus, or city address.'
                  }
                  disabled={isSubmitting}
                  placeholder={
                    form.mode === 'online'
                      ? 'Zoom Webinar / YouTube Live'
                      : 'Main Auditorium, Bangalore'
                  }
                  onChange={(e) => handleFieldChange('venue', e.target.value)}
                />

                <fieldset className="space-y-2">
                  <legend className="text-sm font-medium text-slate-700">
                    Event Mode
                    <span className="ml-0.5 text-rose-500" aria-hidden="true">
                      *
                    </span>
                  </legend>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {EVENT_MODES.map((option) => {
                      const selected = form.mode === option.value
                      const IconComponent =
                        option.value === 'online' ? Globe : MapPin
                      return (
                        <label
                          key={option.value}
                          className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 transition-colors ${
                            selected
                              ? 'border-indigo-500 bg-indigo-50/70 text-indigo-950 ring-1 ring-indigo-500/20'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="radio"
                            name="mode"
                            value={option.value}
                            checked={selected}
                            disabled={isSubmitting}
                            onChange={(e) =>
                              handleFieldChange('mode', e.target.value)
                            }
                            className="h-4 w-4 text-indigo-600 focus:ring-indigo-500"
                          />
                          <IconComponent
                            className={`h-4 w-4 shrink-0 ${
                              selected ? 'text-indigo-600' : 'text-slate-400'
                            }`}
                            aria-hidden="true"
                          />
                          <span className="text-sm font-medium">
                            {option.label}
                          </span>
                        </label>
                      )
                    })}
                  </div>
                  {fieldErrors.mode && (
                    <p role="alert" className="text-xs text-rose-600">
                      {fieldErrors.mode}
                    </p>
                  )}
                </fieldset>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-4">
                <Input
                  id="event-organizer-name"
                  name="organizer_name"
                  label="Organizer Name"
                  required
                  maxLength={150}
                  value={form.organizer_name}
                  error={fieldErrors.organizer_name}
                  disabled={isSubmitting}
                  placeholder="e.g. Tech Club Organizing Committee"
                  onChange={(e) =>
                    handleFieldChange('organizer_name', e.target.value)
                  }
                />

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    id="event-contact-email"
                    name="contact_email"
                    label="Contact Email"
                    type="email"
                    required
                    maxLength={255}
                    value={form.contact_email}
                    error={fieldErrors.contact_email}
                    disabled={isSubmitting}
                    placeholder="events@example.com"
                    onChange={(e) =>
                      handleFieldChange('contact_email', e.target.value)
                    }
                  />
                  <Input
                    id="event-contact-phone"
                    name="contact_phone"
                    label="Contact Phone"
                    type="tel"
                    required
                    maxLength={30}
                    value={form.contact_phone}
                    error={fieldErrors.contact_phone}
                    disabled={isSubmitting}
                    placeholder="9876543210"
                    onChange={(e) =>
                      handleFieldChange('contact_phone', e.target.value)
                    }
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    id="event-banner-url"
                    name="banner_url"
                    label="Event Banner URL (Optional)"
                    type="url"
                    maxLength={500}
                    value={form.banner_url}
                    error={fieldErrors.banner_url}
                    helperText="Image URL starting with https:// or http:// (direct file upload is not enabled yet)."
                    disabled={isSubmitting}
                    placeholder="https://example.com/banner.jpg"
                    onChange={(e) =>
                      handleFieldChange('banner_url', e.target.value)
                    }
                  />
                  <Input
                    id="event-logo-url"
                    name="logo_url"
                    label="Event Logo URL (Optional)"
                    type="url"
                    maxLength={500}
                    value={form.logo_url}
                    error={fieldErrors.logo_url}
                    helperText="Optional https:// or http:// logo image URL."
                    disabled={isSubmitting}
                    placeholder="https://example.com/logo.png"
                    onChange={(e) =>
                      handleFieldChange('logo_url', e.target.value)
                    }
                  />
                </div>
              </div>
            )}

            {step === 4 && (
              <div className="space-y-4">
                <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-4 text-xs text-indigo-950">
                  {isEditMode
                    ? 'Review your changes below. Clicking Save Changes will send only updated fields while keeping your event slug and publication status intact.'
                    : 'Review your event information below. New events are saved in Draft status so you can build your landing page, registration form, and free tickets before publishing.'}
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                  {/* Basic Info Summary */}
                  <div className="rounded-xl border border-slate-200 p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                        <CalendarDays className="h-4 w-4 text-indigo-600" aria-hidden="true" />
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
                        <dd className="font-medium text-slate-900">{form.category}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Description</dt>
                        <dd className="line-clamp-3 text-slate-700">{form.description}</dd>
                      </div>
                    </dl>
                  </div>

                  {/* Date & Location Summary */}
                  <div className="rounded-xl border border-slate-200 p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                        <MapPin className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                        Date & Location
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
                          {startIsoPreview ? formatDateTime(startIsoPreview) : `${form.startDate} ${form.startTime}`}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Ends</dt>
                        <dd className="font-medium text-slate-900">
                          {endIsoPreview ? formatDateTime(endIsoPreview) : `${form.endDate} ${form.endTime}`}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Venue ({form.mode})</dt>
                        <dd className="font-medium text-slate-900">{form.venue}</dd>
                      </div>
                    </dl>
                  </div>

                  {/* Organizer & Media Summary */}
                  <div className="rounded-xl border border-slate-200 p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                        <UserCheck className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                        Organizer & Media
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
                        <dd className="font-medium text-slate-900">{form.organizer_name}</dd>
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
                        {isEditMode ? 'Saving Changes...' : 'Saving Draft...'}
                      </>
                    ) : (
                      <>
                        <Save className="h-4 w-4" aria-hidden="true" />
                        {isEditMode ? 'Save Changes' : 'Save as Draft'}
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

export function EventCreatePage() {
  const { eventId } = useParams()
  return (
    <EventWizard
      key={eventId ? `edit-${eventId}` : 'create'}
      eventId={eventId}
    />
  )
}
