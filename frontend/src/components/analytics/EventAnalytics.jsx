import { useCallback, useEffect, useState } from 'react'
import {
  ArrowLeft,
  BarChart3,
  CalendarClock,
  Ticket,
  Users,
  UsersRound,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { ErrorState } from '../common/ErrorState'
import { LoadingState } from '../common/LoadingState'
import { PageHeader } from '../common/PageHeader'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '../ui/Card'
import { StatCard } from '../ui/StatCard'
import { extractApiErrorMessage } from '../../services/api'
import { isRequestCanceled } from '../../services/dashboardService'
import { getEventAnalytics } from '../../services/participantService'
import { getTicketAvailability } from '../../services/ticketService'
import { formatDateTime } from '../../utils/dateFormat'
import { getUnavailableReasonInfo } from '../../utils/ticketValidation'

function TicketDistribution({ categories }) {
  if (!categories.length) {
    return (
      <p className="rounded-xl border border-dashed border-slate-300 p-5 text-center text-sm text-slate-500">
        No ticket category analytics are available for this event.
      </p>
    )
  }

  return (
    <div className="space-y-5">
      {categories.map((category) => {
        const quantity = Number(category.quantity) || 0
        const registered = Number(category.registered_count) || 0
        const fill = quantity > 0
          ? Math.min(100, (registered / quantity) * 100)
          : 0

        return (
          <div key={category.ticket_category_id} className="space-y-2">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {category.category_name}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {registered} registrations of {quantity} allocated seats
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={category.is_active ? 'success' : 'default'}>
                  {category.is_active ? 'Active' : 'Inactive'}
                </Badge>
                <span className="text-xs font-medium text-slate-600">
                  {category.remaining_seats} remaining
                </span>
              </div>
            </div>
            <div
              className="h-2.5 overflow-hidden rounded-full bg-slate-100"
              role="progressbar"
              aria-label={`${category.category_name} registrations`}
              aria-valuenow={registered}
              aria-valuemin={0}
              aria-valuemax={quantity}
            >
              <div
                className="h-full rounded-full bg-indigo-600 transition-all"
                style={{ width: `${fill}%` }}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}

export function EventAnalytics({ eventId }) {
  const [analytics, setAnalytics] = useState(null)
  const [availability, setAvailability] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [errorEventId, setErrorEventId] = useState(null)

  const loadAnalytics = useCallback(
    async (signal) => {
      const [analyticsData, availabilityData] = await Promise.all([
        getEventAnalytics(eventId, { signal }),
        getTicketAvailability(eventId, { signal }),
      ])
      return { analyticsData, availabilityData }
    },
    [eventId],
  )

  useEffect(() => {
    const controller = new AbortController()
    loadAnalytics(controller.signal)
      .then(({ analyticsData, availabilityData }) => {
        if (controller.signal.aborted) return
        setAnalytics(analyticsData)
        setAvailability(availabilityData)
        setError('')
        setErrorEventId(null)
      })
      .catch((requestError) => {
        if (!controller.signal.aborted && !isRequestCanceled(requestError)) {
          setError(extractApiErrorMessage(requestError))
          setErrorEventId(Number(eventId))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false)
      })
    return () => controller.abort()
  }, [eventId, loadAnalytics])

  const retryLoad = async () => {
    setIsLoading(true)
    setError('')
    try {
      const { analyticsData, availabilityData } = await loadAnalytics()
      setAnalytics(analyticsData)
      setAvailability(availabilityData)
      setErrorEventId(null)
    } catch (requestError) {
      if (!isRequestCanceled(requestError)) {
        setError(extractApiErrorMessage(requestError))
        setErrorEventId(Number(eventId))
      }
    } finally {
      setIsLoading(false)
    }
  }

  const availabilityInfo = getUnavailableReasonInfo(
    availability?.unavailable_reason,
  )
  const categories = analytics?.ticket_categories || []
  const isCurrentEvent = analytics?.event_id === Number(eventId)
  const isCurrentAvailability = availability?.event_id === Number(eventId)
  const isLoadingCurrent = isLoading || !isCurrentEvent
  const currentError = errorEventId === Number(eventId) ? error : ''

  return (
    <div className="space-y-6">
      <PageHeader
        title={
          isCurrentEvent
            ? analytics.event_name
            : `Event #${eventId} Analytics`
        }
        description="Registration totals and ticket capacity from the event analytics API."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link to={`/events/${eventId}/participants`}>
              <Button variant="secondary" size="sm">
                <Users className="h-4 w-4" aria-hidden="true" />
                Participants
              </Button>
            </Link>
            <Link to={`/events/${eventId}/tickets`}>
              <Button variant="secondary" size="sm">
                <Ticket className="h-4 w-4" aria-hidden="true" />
                Ticket settings
              </Button>
            </Link>
            <Link to={`/events/${eventId}`}>
              <Button variant="secondary" size="sm">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Event
              </Button>
            </Link>
          </div>
        }
      />

      {currentError ? (
        <ErrorState
          title="Could not load event analytics"
          message={currentError}
          onRetry={retryLoad}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Total registrations"
              value={analytics?.total_registrations}
              icon={Users}
              isLoading={isLoadingCurrent}
            />
            <StatCard
              label="Ticket categories"
              value={analytics?.total_ticket_categories}
              icon={Ticket}
              isLoading={isLoadingCurrent}
            />
            <StatCard
              label="Allocated ticket seats"
              value={analytics?.total_allocated_seats}
              icon={UsersRound}
              isLoading={isLoadingCurrent}
            />
            <StatCard
              label="Event seats remaining"
              value={
                analytics?.event_capacity == null
                  ? 'Unlimited'
                  : (analytics?.event_remaining_seats ?? 0)
              }
              icon={CalendarClock}
              isLoading={isLoadingCurrent}
            />
          </div>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                <CardTitle>Ticket category distribution</CardTitle>
              </div>
            </CardHeader>
            <CardContent>
              {isLoadingCurrent ? (
                <LoadingState label="Loading ticket analytics..." />
              ) : (
                <TicketDistribution categories={categories} />
              )}
            </CardContent>
          </Card>

          {isCurrentAvailability && (
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Event registration window</CardTitle>
                  <p className="mt-1 text-sm text-slate-500">
                    Live registration state and configured registration window.
                  </p>
                </div>
                <Badge variant={availabilityInfo.variant}>
                  {availabilityInfo.label}
                </Badge>
              </CardHeader>
              <CardContent className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-4">
                <div>
                  <p className="text-xs font-medium text-slate-500">Manual setting</p>
                  <p className="mt-1 font-medium text-slate-900">
                    {availability.registration_open ? 'Open' : 'Closed'}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    Available ticket categories
                  </p>
                  <p className="mt-1 font-medium text-slate-900">
                    {availability.tickets.filter((ticket) => ticket.is_available).length}
                    {' of '}
                    {availability.tickets.length}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500">Opens</p>
                  <p className="mt-1 font-medium text-slate-900">
                    {availability.registration_start_at
                      ? formatDateTime(availability.registration_start_at)
                      : 'No start date configured'}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500">Closes</p>
                  <p className="mt-1 font-medium text-slate-900">
                    {availability.registration_end_at
                      ? formatDateTime(availability.registration_end_at)
                      : 'No end date configured'}
                  </p>
                </div>
                {availabilityInfo.description && (
                  <p className="text-xs text-slate-500 sm:col-span-4">
                    {availabilityInfo.description}
                  </p>
                )}
              </CardContent>
            </Card>
          )}

          {!isLoadingCurrent && (
            <p className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
              Registration activity over time and status breakdown are not
              provided by the current analytics API, so they are not charted.
            </p>
          )}
        </>
      )}
    </div>
  )
}
