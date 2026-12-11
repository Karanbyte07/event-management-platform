import { useCallback, useEffect, useState } from 'react'
import {
  Activity,
  ArrowRight,
  Calendar,
  CalendarDays,
  CalendarPlus,
  History,
  MapPin,
  TicketCheck,
  Users,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { ErrorState } from '../../components/common/ErrorState'
import { MediaImage } from '../../components/common/MediaImage'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'
import { StatCard } from '../../components/ui/StatCard'
import { useAuth } from '../../hooks/useAuth'
import { extractApiErrorMessage } from '../../services/api'
import {
  getDashboardSummary,
  isRequestCanceled,
} from '../../services/dashboardService'
import {
  formatCurrentDate,
  formatDateTime,
  formatShortDate,
} from '../../utils/dateFormat'

const STATUS_VARIANTS = {
  published: 'success',
  draft: 'warning',
  cancelled: 'danger',
}

function EventThumbnail({ bannerUrl, name }) {
  const [failed, setFailed] = useState(false)

  if (!bannerUrl || failed) {
    return (
      <div className="flex h-14 w-20 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-indigo-50/70 text-indigo-600">
        <CalendarDays className="h-5 w-5" aria-hidden="true" />
      </div>
    )
  }

  return (
    <MediaImage
      src={bannerUrl}
      alt={`${name} banner`}
      onError={() => setFailed(true)}
      className="h-14 w-20 shrink-0 rounded-lg border border-slate-200 bg-slate-100 object-cover"
    />
  )
}

function SectionSkeleton({ rows = 3 }) {
  return (
    <div className="space-y-3" role="status" aria-label="Loading section data">
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          className="flex items-center justify-between gap-4 rounded-lg border border-slate-100 p-3"
        >
          <div className="flex-1 space-y-2">
            <div className="h-4 w-2/3 animate-pulse rounded bg-slate-200" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-slate-100" />
          </div>
          <div className="h-6 w-16 animate-pulse rounded-full bg-slate-200" />
        </div>
      ))}
    </div>
  )
}

export function DashboardPage() {
  const { organization } = useAuth()
  const [summary, setSummary] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    const controller = new AbortController()

    getDashboardSummary({ signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) {
          setSummary(data)
          setErrorMessage('')
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted && !isRequestCanceled(error)) {
          setErrorMessage(extractApiErrorMessage(error))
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
  }, [])

  const handleRetry = useCallback(async () => {
    setIsLoading(true)
    setErrorMessage('')
    try {
      const data = await getDashboardSummary()
      setSummary(data)
    } catch (error) {
      if (!isRequestCanceled(error)) {
        setErrorMessage(extractApiErrorMessage(error))
      }
    } finally {
      setIsLoading(false)
    }
  }, [])

  const currentDateLabel = formatCurrentDate()
  const hasLoadErrorWithoutData = Boolean(errorMessage && !summary && !isLoading)

  const stats = summary?.stats ?? {
    total_events: hasLoadErrorWithoutData ? null : 0,
    active_events: hasLoadErrorWithoutData ? null : 0,
    total_registrations: hasLoadErrorWithoutData ? null : 0,
  }
  const upcomingEvents = summary?.upcoming_events ?? []
  const pastEvents = summary?.past_events ?? []
  const recentRegistrations = summary?.recent_registrations ?? []

  return (
    <div className="space-y-6">
      {/* Welcome Section */}
      <section className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-[var(--shadow-card)]">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
              <Calendar className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
              <span>{currentDateLabel}</span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              {organization?.name
                ? `Welcome back, ${organization.name}`
                : 'Welcome back'}
            </h1>
            <p className="text-sm text-slate-500">
              Monitor upcoming schedules, active publications, and participant
              registrations for your organization.
            </p>
          </div>
          <div className="shrink-0">
            <Link to="/events/new" className="inline-block w-full sm:w-auto">
              <Button size="lg" className="w-full sm:w-auto">
                <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                Create Event
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {errorMessage && (
        <ErrorState
          title="Could not load dashboard summary"
          message={errorMessage}
          onRetry={handleRetry}
        />
      )}

      {/* Statistics Cards */}
      <section
        aria-label="Organization metrics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
      >
        <StatCard
          label="Total Events"
          value={stats.total_events}
          icon={CalendarDays}
          isLoading={isLoading}
          accentClass="bg-indigo-50 text-indigo-600"
        />
        <StatCard
          label="Active Events"
          value={stats.active_events}
          icon={Activity}
          isLoading={isLoading}
          accentClass="bg-emerald-50 text-emerald-600"
        />
        <StatCard
          label="Total Registrations"
          value={stats.total_registrations}
          icon={Users}
          isLoading={isLoading}
          accentClass="bg-violet-50 text-violet-600"
        />
      </section>

      {!hasLoadErrorWithoutData && (
        <>
          {/* Upcoming & Past Events Grid */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Upcoming Events */}
            <Card className="lg:col-span-7">
              <CardHeader>
                <div>
                  <CardTitle>Upcoming Events</CardTitle>
                  <CardDescription>
                    Events scheduled to start soon for your organization
                  </CardDescription>
                </div>
                <Link
                  to="/events"
                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-500"
                >
                  View All
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <SectionSkeleton rows={3} />
                ) : upcomingEvents.length === 0 ? (
                  <EmptyState
                    icon={CalendarDays}
                    title="No upcoming events yet"
                    description="Create your first event to build a landing page, registration form, and free ticket tiers."
                    action={
                      <Link to="/events/new">
                        <Button size="sm">Create Event</Button>
                      </Link>
                    }
                  />
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {upcomingEvents.map((event) => (
                      <li key={event.id} className="py-3.5 first:pt-0 last:pb-0">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div className="flex min-w-0 items-start gap-3.5">
                            <EventThumbnail
                              bannerUrl={event.banner_url}
                              name={event.name}
                            />
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <Link
                                  to={`/events/${event.id}`}
                                  className="truncate text-sm font-semibold text-slate-900 hover:text-indigo-600"
                                >
                                  {event.name}
                                </Link>
                                <Badge variant="default">{event.category}</Badge>
                              </div>
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                                <span className="inline-flex items-center gap-1">
                                  <CalendarDays
                                    className="h-3.5 w-3.5 text-slate-400"
                                    aria-hidden="true"
                                  />
                                  {formatShortDate(event.start_at)} to{' '}
                                  {formatShortDate(event.end_at)}
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <MapPin
                                    className="h-3.5 w-3.5 text-slate-400"
                                    aria-hidden="true"
                                  />
                                  {event.venue}
                                </span>
                              </div>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
                            <Badge
                              variant={STATUS_VARIANTS[event.status] || 'default'}
                            >
                              {event.status}
                            </Badge>
                            <Link
                              to={`/events/${event.id}`}
                              className="text-xs font-medium text-indigo-600 hover:text-indigo-500"
                            >
                              Details
                            </Link>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            {/* Past Events */}
            <Card className="lg:col-span-5">
              <CardHeader>
                <div>
                  <CardTitle>Past Events</CardTitle>
                  <CardDescription>
                    Recently concluded events owned by your organization
                  </CardDescription>
                </div>
                <Link
                  to="/events"
                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-500"
                >
                  View All
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <SectionSkeleton rows={3} />
                ) : pastEvents.length === 0 ? (
                  <EmptyState
                    icon={History}
                    title="No past events yet"
                    description="Concluded events will appear here after their scheduled end date."
                  />
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {pastEvents.map((event) => (
                      <li
                        key={event.id}
                        className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                      >
                        <div className="min-w-0 space-y-1">
                          <Link
                            to={`/events/${event.id}`}
                            className="block truncate text-sm font-medium text-slate-900 hover:text-indigo-600"
                          >
                            {event.name}
                          </Link>
                          <p className="text-xs text-slate-500">
                            {formatShortDate(event.start_at)} –{' '}
                            {formatShortDate(event.end_at)}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2.5">
                          <Badge
                            variant={STATUS_VARIANTS[event.status] || 'default'}
                          >
                            {event.status}
                          </Badge>
                          <Link
                            to={`/events/${event.id}`}
                            className="text-xs font-medium text-indigo-600 hover:text-indigo-500"
                          >
                            View details
                          </Link>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Recent Registrations */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Recent Registrations</CardTitle>
                <CardDescription>
                  Latest participant signups across your organization&apos;s
                  events
                </CardDescription>
              </div>
              <Link
                to="/events"
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-500"
              >
                Browse Events
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <SectionSkeleton rows={4} />
              ) : recentRegistrations.length === 0 ? (
                <EmptyState
                  icon={TicketCheck}
                  title="No registrations yet"
                  description="Participant registrations will appear here once an event is published and accepting signups."
                  action={
                    <Link to="/events">
                      <Button variant="secondary" size="sm">
                        Manage Events
                      </Button>
                    </Link>
                  }
                />
              ) : (
                <>
                  {/* Desktop Table */}
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-100 text-xs font-medium tracking-wider text-slate-400 uppercase">
                          <th className="pr-4 pb-3">Participant</th>
                          <th className="pr-4 pb-3">Event</th>
                          <th className="pr-4 pb-3">Ticket</th>
                          <th className="pr-4 pb-3">Code</th>
                          <th className="pr-4 pb-3">Registered</th>
                          <th className="pb-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {recentRegistrations.map((reg) => (
                          <tr key={reg.id} className="hover:bg-slate-50/70">
                            <td className="py-3.5 pr-4">
                              <p className="font-medium text-slate-900">
                                {reg.full_name}
                              </p>
                              <p className="text-xs text-slate-500">
                                {reg.email}
                              </p>
                            </td>
                            <td className="py-3.5 pr-4">
                              <Link
                                to={`/events/${reg.event_id}`}
                                className="font-medium text-slate-700 hover:text-indigo-600"
                              >
                                {reg.event_name}
                              </Link>
                            </td>
                            <td className="py-3.5 pr-4">
                              <Badge variant="info">
                                {reg.ticket_category_name}
                              </Badge>
                            </td>
                            <td className="py-3.5 pr-4">
                              <code className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-700">
                                {reg.registration_code}
                              </code>
                            </td>
                            <td className="py-3.5 pr-4 text-xs text-slate-500">
                              {formatDateTime(reg.created_at)}
                            </td>
                            <td className="py-3.5 text-right">
                              <Link
                                to={`/events/${reg.event_id}/participants`}
                                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-500"
                              >
                                View Participants
                                <ArrowRight
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                              </Link>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Stacked Cards */}
                  <div className="space-y-3 md:hidden">
                    {recentRegistrations.map((reg) => (
                      <div
                        key={reg.id}
                        className="rounded-lg border border-slate-200/80 bg-slate-50/40 p-4 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900">
                              {reg.full_name}
                            </p>
                            <p className="truncate text-xs text-slate-500">
                              {reg.email}
                            </p>
                          </div>
                          <Badge variant="info">
                            {reg.ticket_category_name}
                          </Badge>
                        </div>

                        <div className="space-y-1 text-xs text-slate-600">
                          <p>
                            <span className="font-medium text-slate-700">
                              Event:{' '}
                            </span>
                            <Link
                              to={`/events/${reg.event_id}`}
                              className="font-medium text-indigo-600 hover:text-indigo-500"
                            >
                              {reg.event_name}
                            </Link>
                          </p>
                          <p className="flex items-center gap-2">
                            <span className="font-medium text-slate-700">
                              Code:
                            </span>
                            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-700">
                              {reg.registration_code}
                            </code>
                          </p>
                          <p>
                            <span className="font-medium text-slate-700">
                              Registered:{' '}
                            </span>
                            {formatDateTime(reg.created_at)}
                          </p>
                        </div>

                        <div className="border-t border-slate-200/70 pt-2">
                          <Link
                            to={`/events/${reg.event_id}/participants`}
                            className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-500"
                          >
                            View Participants
                            <ArrowRight
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
