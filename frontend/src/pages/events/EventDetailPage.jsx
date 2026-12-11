import { useCallback, useEffect, useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Edit3,
  ExternalLink,
  Globe,
  LayoutTemplate,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Rocket,
  Ticket,
  Trash2,
  Undo2,
  Users,
  X,
} from 'lucide-react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ErrorState } from '../../components/common/ErrorState'
import { MediaImage } from '../../components/common/MediaImage'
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
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { EventThumbnail } from '../../components/ui/EventThumbnail'
import { extractApiErrorMessage } from '../../services/api'
import { isRequestCanceled } from '../../services/dashboardService'
import {
  cancelEvent,
  deleteEvent,
  getEventById,
  publishEvent,
  unpublishEvent,
} from '../../services/eventService'
import { formatDateTime } from '../../utils/dateFormat'
import {
  EVENT_STATUS_VARIANTS,
  getEventActionAvailability,
} from '../../utils/eventValidation'

export function EventDetailPage() {
  const { eventId } = useParams()
  const location = useLocation()
  const navigate = useNavigate()

  const [eventData, setEventData] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [actionNotice, setActionNotice] = useState(
    () => location.state?.notice || '',
  )
  const [actionError, setActionError] = useState('')
  const [pendingAction, setPendingAction] = useState('')
  const [confirmType, setConfirmType] = useState(null)
  const [confirmError, setConfirmError] = useState('')
  const [bannerError, setBannerError] = useState(false)

  useEffect(() => {
    const controller = new AbortController()

    getEventById(eventId, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) {
          setEventData(data)
          setLoadError('')
          setBannerError(false)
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
      const data = await getEventById(eventId)
      setEventData(data)
      setBannerError(false)
    } catch (error) {
      if (!isRequestCanceled(error)) {
        setLoadError(extractApiErrorMessage(error))
      }
    } finally {
      setIsLoading(false)
    }
  }, [eventId])

  const handlePublish = async () => {
    if (!eventData || pendingAction) return
    setActionError('')
    setActionNotice('')
    setPendingAction('publish')

    try {
      const result = await publishEvent(eventData.id)
      setEventData((prev) =>
        prev ? { ...prev, status: result.status } : prev,
      )
      setActionNotice(
        `Event published! Public landing page route: /event/${result.slug}`,
      )
    } catch (error) {
      setActionError(extractApiErrorMessage(error))
    } finally {
      setPendingAction('')
    }
  }

  const handleUnpublish = async () => {
    if (!eventData || pendingAction) return
    setActionError('')
    setActionNotice('')
    setPendingAction('unpublish')

    try {
      const updated = await unpublishEvent(eventData.id)
      setEventData(updated)
      setActionNotice(
        'Event reverted to draft status. Your slug, landing page, and ticket setup remain intact.',
      )
    } catch (error) {
      setActionError(extractApiErrorMessage(error))
    } finally {
      setPendingAction('')
    }
  }

  const handleConfirmDestructive = async () => {
    if (!eventData || !confirmType || pendingAction) return
    setConfirmError('')
    setActionError('')
    setPendingAction(confirmType)

    try {
      if (confirmType === 'cancel') {
        const updated = await cancelEvent(eventData.id)
        setEventData(updated)
        setConfirmType(null)
        setActionNotice(
          'Event marked as cancelled and registrations closed. Existing participant records remain preserved.',
        )
      } else if (confirmType === 'delete') {
        await deleteEvent(eventData.id)
        navigate('/events', {
          replace: true,
          state: { notice: `"${eventData.name}" was permanently deleted.` },
        })
      }
    } catch (error) {
      setConfirmError(extractApiErrorMessage(error))
    } finally {
      setPendingAction('')
    }
  }

  const workspaceModules = [
    {
      title: 'Landing Page Builder',
      description: 'Customize theme colors, typography, and ordered sections.',
      to: `/events/${eventId}/landing-page`,
      icon: LayoutTemplate,
    },
    {
      title: 'Registration Form Builder',
      description: 'Configure custom dynamic participant questions.',
      to: `/events/${eventId}/registration-form`,
      icon: ClipboardList,
    },
    {
      title: 'Ticket Management',
      description: 'Manage free ticket categories and capacity limits.',
      to: `/events/${eventId}/tickets`,
      icon: Ticket,
    },
    {
      title: 'Participants & CSV Export',
      description: 'Search, filter, inspect, and export registered attendees.',
      to: `/events/${eventId}/participants`,
      icon: Users,
    },
    {
      title: 'Event Analytics',
      description: 'Review registration totals and ticket capacity utilization.',
      to: `/events/${eventId}/analytics`,
      icon: BarChart3,
    },
  ]

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title={`Event #${eventId}`}
          description="Loading event configuration and details..."
          actions={
            <Link to="/events">
              <Button variant="secondary">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                All Events
              </Button>
            </Link>
          }
        />
        <Card>
          <CardContent>
            <LoadingState label="Loading event details..." fullHeight />
          </CardContent>
        </Card>
      </div>
    )
  }

  if (loadError || !eventData) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Event Details"
          description="Unable to load the requested event."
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

  const actions = getEventActionAvailability(eventData)

  return (
    <div className="space-y-6">
      <PageHeader
        title={eventData.name}
        description="Review event information, manage publication lifecycle, and configure event modules."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/events">
              <Button variant="secondary" size="sm">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                All Events
              </Button>
            </Link>
            {actions.canEdit && (
              <Link to={`/events/${eventData.id}/edit`}>
                <Button variant="secondary" size="sm">
                  <Edit3 className="h-4 w-4" aria-hidden="true" />
                  Edit Event
                </Button>
              </Link>
            )}
            {actions.canPublish && (
              <Button
                size="sm"
                disabled={Boolean(pendingAction)}
                onClick={handlePublish}
              >
                {pendingAction === 'publish' ? (
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <Rocket className="h-4 w-4" aria-hidden="true" />
                )}
                Publish Event
              </Button>
            )}
            {actions.canUnpublish && (
              <Button
                variant="secondary"
                size="sm"
                disabled={Boolean(pendingAction)}
                onClick={handleUnpublish}
              >
                {pendingAction === 'unpublish' ? (
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <Undo2 className="h-4 w-4" aria-hidden="true" />
                )}
                Unpublish
              </Button>
            )}
            {actions.canCancel && (
              <Button
                variant="ghost"
                size="sm"
                disabled={Boolean(pendingAction)}
                onClick={() => {
                  setConfirmError('')
                  setConfirmType('cancel')
                }}
                className="text-amber-700 hover:bg-amber-50 hover:text-amber-800"
              >
                <Ban className="h-4 w-4" aria-hidden="true" />
                Cancel Event
              </Button>
            )}
            {actions.canDelete && (
              <Button
                variant="danger"
                size="sm"
                disabled={Boolean(pendingAction)}
                onClick={() => {
                  setConfirmError('')
                  setConfirmType('delete')
                }}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Delete
              </Button>
            )}
          </div>
        }
      />

      {actionNotice && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
              aria-hidden="true"
            />
            <span>{actionNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionNotice('')}
            aria-label="Dismiss notification"
            className="rounded p-1 text-emerald-700 hover:bg-emerald-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
        >
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
            aria-hidden="true"
          />
          <span>{actionError}</span>
        </div>
      )}

      {/* Event Summary Card */}
      <Card>
        {eventData.banner_url && !bannerError && (
          <div className="h-48 w-full overflow-hidden rounded-t-xl border-b border-slate-100 bg-slate-100 sm:h-60">
            <MediaImage
              src={eventData.banner_url}
              alt={`${eventData.name} banner`}
              onError={() => setBannerError(true)}
              className="h-full w-full object-cover"
            />
          </div>
        )}
        <CardContent className="space-y-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-4">
              <EventThumbnail
                src={eventData.logo_url}
                alt={`${eventData.name} logo`}
                className="h-14 w-14"
              />
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant={EVENT_STATUS_VARIANTS[eventData.status] || 'default'}
                  >
                    {eventData.status}
                  </Badge>
                  <Badge variant="default">{eventData.category}</Badge>
                  <Badge variant={eventData.registration_open ? 'info' : 'default'}>
                    {eventData.registration_open
                      ? 'Registration Open'
                      : 'Registration Closed'}
                  </Badge>
                </div>
                <p className="text-xs text-slate-500">
                  Unique Slug:{' '}
                  <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-700">
                    {eventData.slug}
                  </code>
                </p>
              </div>
            </div>

            {actions.isPublished && (
              <Link to={`/event/${eventData.slug}`}>
                <Button variant="secondary" size="sm">
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  View Public Event
                </Button>
              </Link>
            )}
          </div>

          <div className="space-y-1.5">
            <h2 className="text-sm font-semibold text-slate-900">
              About This Event
            </h2>
            <p className="whitespace-pre-line text-sm leading-relaxed text-slate-600">
              {eventData.description}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-5 md:grid-cols-2">
            {/* Schedule & Location */}
            <div className="space-y-3 rounded-xl bg-slate-50/70 p-4">
              <h3 className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                Schedule & Venue
              </h3>
              <dl className="space-y-2 text-sm">
                <div className="flex items-start gap-2.5 text-slate-700">
                  <CalendarDays
                    className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600"
                    aria-hidden="true"
                  />
                  <div>
                    <dt className="text-xs text-slate-500">Event Timing</dt>
                    <dd className="font-medium text-slate-900">
                      {formatDateTime(eventData.start_at)} to{' '}
                      {formatDateTime(eventData.end_at)}
                    </dd>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 text-slate-700">
                  {eventData.mode === 'online' ? (
                    <Globe
                      className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600"
                      aria-hidden="true"
                    />
                  ) : (
                    <MapPin
                      className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600"
                      aria-hidden="true"
                    />
                  )}
                  <div>
                    <dt className="text-xs text-slate-500">
                      Venue (<span className="capitalize">{eventData.mode}</span>)
                    </dt>
                    <dd className="font-medium text-slate-900">
                      {eventData.venue}
                    </dd>
                  </div>
                </div>
                {eventData.max_registrations && (
                  <div className="text-xs text-slate-600">
                    Event Capacity Cap:{' '}
                    <span className="font-semibold text-slate-900">
                      {eventData.max_registrations}
                    </span>{' '}
                    participants
                  </div>
                )}
              </dl>
            </div>

            {/* Organizer Details */}
            <div className="space-y-3 rounded-xl bg-slate-50/70 p-4">
              <h3 className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                Organizer Contact
              </h3>
              <dl className="space-y-2 text-sm">
                <div>
                  <dt className="text-xs text-slate-500">Organizer Name</dt>
                  <dd className="font-medium text-slate-900">
                    {eventData.organizer_name}
                  </dd>
                </div>
                <div className="flex items-center gap-2 text-slate-700">
                  <Mail className="h-4 w-4 shrink-0 text-indigo-600" aria-hidden="true" />
                  <span>{eventData.contact_email}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700">
                  <Phone className="h-4 w-4 shrink-0 text-indigo-600" aria-hidden="true" />
                  <span>{eventData.contact_phone}</span>
                </div>
                <p className="pt-1 text-xs text-slate-400">
                  Created {formatDateTime(eventData.created_at)} · Updated{' '}
                  {formatDateTime(eventData.updated_at)}
                </p>
              </dl>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Event Builder & Management Modules */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">
          Event Workspace Modules
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {workspaceModules.map((mod) => {
            const IconComponent = mod.icon
            return (
              <Link key={mod.to} to={mod.to} className="group block">
                <Card className="h-full transition-colors group-hover:border-indigo-300">
                  <CardHeader>
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                        <IconComponent className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div>
                        <CardTitle className="group-hover:text-indigo-600">
                          {mod.title}
                        </CardTitle>
                        <CardDescription>{mod.description}</CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="pt-4">
                    <span className="text-xs font-medium text-indigo-600">
                      Open module &rarr;
                    </span>
                  </CardContent>
                </Card>
              </Link>
            )
          })}
        </div>
      </div>

      <ConfirmDialog
        isOpen={Boolean(confirmType)}
        title={
          confirmType === 'delete'
            ? `Delete "${eventData.name}"?`
            : `Cancel "${eventData.name}"?`
        }
        description={
          confirmType === 'delete'
            ? 'This permanently removes the event along with its landing page, registration form, ticket categories, and all participant registrations. This action cannot be undone.'
            : 'Cancelling marks the event as cancelled and closes registrations while preserving existing participant records.'
        }
        confirmLabel={
          confirmType === 'delete' ? 'Delete Event' : 'Cancel Event'
        }
        confirmVariant="danger"
        isProcessing={Boolean(pendingAction)}
        errorMessage={confirmError}
        onConfirm={handleConfirmDestructive}
        onCancel={() => {
          if (!pendingAction) {
            setConfirmType(null)
            setConfirmError('')
          }
        }}
      />
    </div>
  )
}
