import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  Clock,
  Image,
  Loader2,
  MapPin,
  Save,
  UserCheck,
} from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ErrorState } from '../../components/common/ErrorState'
import { PageHeader } from '../../components/common/PageHeader'
import {
  BasicInfoFields,
  DateTimeFields,
  EventMediaFields,
  LocationFields,
  OrganizerInfoFields,
} from '../../components/events/EventFormSections'
import { Badge } from '../../components/ui/Badge'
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
import { isRequestCanceled } from '../../services/dashboardService'
import { getEventById, updateEvent } from '../../services/eventService'
import {
  EMPTY_EVENT_FORM,
  EVENT_STATUS_VARIANTS,
  buildEventUpdatePayload,
  clearEventFieldError,
  mapBackendEventFieldErrors,
  mapEventToForm,
  validateAllEventSteps,
} from '../../utils/eventValidation'

function EditEventSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="Loading event form">
      {Array.from({ length: 4 }).map((_, index) => (
        <Card key={index}>
          <CardHeader>
            <div className="space-y-2">
              <div className="h-5 w-44 animate-pulse rounded bg-slate-200" />
              <div className="h-3.5 w-72 animate-pulse rounded bg-slate-100" />
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="h-10 w-full animate-pulse rounded-lg bg-slate-100" />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="h-10 w-full animate-pulse rounded-lg bg-slate-100" />
              <div className="h-10 w-full animate-pulse rounded-lg bg-slate-100" />
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

function EventEditForm({ eventId }) {
  const navigate = useNavigate()

  const [initialEvent, setInitialEvent] = useState(null)
  const [form, setForm] = useState(EMPTY_EVENT_FORM)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [apiError, setApiError] = useState('')
  const [infoMessage, setInfoMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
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
          setIsLoading(false)
        }
      })

    return () => {
      controller.abort()
    }
  }, [eventId])

  const retryLoad = useCallback(async () => {
    setIsLoading(true)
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
      setIsLoading(false)
    }
  }, [eventId])

  const handleFieldChange = (field, value) => {
    setForm((prev) => ({
      ...prev,
      [field]: value,
    }))
    setFieldErrors((prev) => clearEventFieldError(prev, field))
    if (apiError) setApiError('')
    if (infoMessage) setInfoMessage('')
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (isSubmitting || !initialEvent) {
      return
    }

    const errors = validateAllEventSteps(form)
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      setApiError('Please fix the highlighted validation errors before saving.')
      setInfoMessage('')
      return
    }

    const updates = buildEventUpdatePayload(initialEvent, form)
    if (Object.keys(updates).length === 0) {
      setFieldErrors({})
      setApiError('')
      setInfoMessage(
        'No changes detected. Modify any field to update or click Cancel to return.',
      )
      return
    }

    setFieldErrors({})
    setApiError('')
    setInfoMessage('')
    setIsSubmitting(true)

    try {
      const updated = await updateEvent(eventId, updates)
      navigate(`/events/${updated.id}`, {
        replace: true,
        state: { notice: 'Event updated successfully.' },
      })
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 422) {
        setFieldErrors(mapBackendEventFieldErrors(extractFieldErrors(error)))
      }
      setApiError(extractApiErrorMessage(error))
    } finally {
      setIsSubmitting(false)
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Edit Event"
          description="Loading existing event details..."
          actions={
            <Link to={`/events/${eventId}`}>
              <Button variant="secondary">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back to Event
              </Button>
            </Link>
          }
        />
        <EditEventSkeleton />
      </div>
    )
  }

  if (loadError || !initialEvent) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Edit Event"
          description="Unable to load the requested event for editing."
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
          message={loadError || 'Event not found.'}
          onRetry={retryLoad}
        />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Edit Event"
        description={`Updating "${initialEvent.name}". Modified fields are saved via partial update while keeping your slug and status unchanged.`}
        actions={
          <Link to={`/events/${eventId}`}>
            <Button variant="secondary">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Event
            </Button>
          </Link>
        }
      />

      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
        <Badge variant="default">Slug: {initialEvent.slug}</Badge>
        <Badge
          variant={EVENT_STATUS_VARIANTS[initialEvent.status] || 'default'}
        >
          Status: {initialEvent.status}
        </Badge>
      </div>

      {initialEvent.status === 'cancelled' && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900"
        >
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
            aria-hidden="true"
          />
          <span>
            This event is currently cancelled. Updating event details will keep
            its cancelled status and closed registration state preserved.
          </span>
        </div>
      )}

      {apiError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-900"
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
          className="flex items-start gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50 p-3.5 text-sm text-indigo-900"
        >
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600"
            aria-hidden="true"
          />
          <span>{infoMessage}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        {/* 1. Basic Information */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <CalendarDays
                className="h-5 w-5 text-indigo-600"
                aria-hidden="true"
              />
              <div>
                <CardTitle>Basic Information</CardTitle>
                <CardDescription>
                  Update event name, description, and category.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <BasicInfoFields
              form={form}
              fieldErrors={fieldErrors}
              disabled={isSubmitting}
              onFieldChange={handleFieldChange}
            />
          </CardContent>
        </Card>

        {/* 2. Date & Time */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <Clock className="h-5 w-5 text-indigo-600" aria-hidden="true" />
              <div>
                <CardTitle>Date &amp; Time</CardTitle>
                <CardDescription>
                  Update start and end schedule in your local timezone.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <DateTimeFields
              form={form}
              fieldErrors={fieldErrors}
              disabled={isSubmitting}
              onFieldChange={handleFieldChange}
            />
          </CardContent>
        </Card>

        {/* 3. Location */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <MapPin
                className="h-5 w-5 text-indigo-600"
                aria-hidden="true"
              />
              <div>
                <CardTitle>Location</CardTitle>
                <CardDescription>
                  Adjust event venue or switch between online and offline modes.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <LocationFields
              form={form}
              fieldErrors={fieldErrors}
              disabled={isSubmitting}
              onFieldChange={handleFieldChange}
            />
          </CardContent>
        </Card>

        {/* 4. Organizer Information */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <UserCheck
                className="h-5 w-5 text-indigo-600"
                aria-hidden="true"
              />
              <div>
                <CardTitle>Organizer Information</CardTitle>
                <CardDescription>
                  Update public organizer name and participant contact channels.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <OrganizerInfoFields
              form={form}
              fieldErrors={fieldErrors}
              disabled={isSubmitting}
              onFieldChange={handleFieldChange}
            />
          </CardContent>
        </Card>

        {/* 5. Event Media */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <Image
                className="h-5 w-5 text-indigo-600"
                aria-hidden="true"
              />
              <div>
                <CardTitle>Event Media</CardTitle>
                <CardDescription>
                  Optional public image URLs for your event banner and logo.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <EventMediaFields
              form={form}
              fieldErrors={fieldErrors}
              eventId={initialEvent.id}
              disabled={isSubmitting}
              onFieldChange={handleFieldChange}
            />
          </CardContent>
        </Card>

        {/* Direct Edit Action Bar */}
        <div className="flex flex-col-reverse gap-3 rounded-xl border border-slate-200/80 bg-white p-4 shadow-[var(--shadow-card)] sm:flex-row sm:items-center sm:justify-end">
          <Button
            type="button"
            variant="secondary"
            disabled={isSubmitting}
            onClick={() => navigate(`/events/${eventId}`)}
            className="w-full sm:w-auto"
          >
            Cancel
          </Button>
          <Button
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
                Updating Event...
              </>
            ) : (
              <>
                <Save className="h-4 w-4" aria-hidden="true" />
                Update Event
              </>
            )}
          </Button>
        </div>
      </form>
    </div>
  )
}

export function EventEditPage() {
  const { eventId } = useParams()
  return <EventEditForm key={eventId} eventId={eventId} />
}
