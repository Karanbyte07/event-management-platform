import { useEffect, useState } from 'react'
import {
  Activity,
  CalendarDays,
  CalendarPlus,
  MapPin,
  TicketCheck,
  Users,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { LoadingSpinner } from '../../components/common/LoadingSpinner'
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
import { EmptyState } from '../../components/ui/EmptyState'
import api, { extractApiErrorMessage } from '../../services/api'

const STATUS_VARIANTS = {
  published: 'success',
  draft: 'warning',
  cancelled: 'danger',
}

function formatDate(isoValue) {
  if (!isoValue) return ''
  return new Date(isoValue).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export function DashboardPage() {
  const [summary, setSummary] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    let cancelled = false

    api
      .get('/dashboard/summary')
      .then((response) => {
        if (!cancelled) {
          setSummary(response.data)
          setErrorMessage('')
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setErrorMessage(extractApiErrorMessage(error))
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

  const stats = summary?.stats ?? {
    total_events: 0,
    active_events: 0,
    total_registrations: 0,
  }
  const upcomingEvents = summary?.upcoming_events ?? []
  const recentRegistrations = summary?.recent_registrations ?? []

  const statCards = [
    {
      label: 'Total Events',
      value: stats.total_events,
      icon: CalendarDays,
      accent: 'bg-indigo-50 text-indigo-600',
    },
    {
      label: 'Active Events',
      value: stats.active_events,
      icon: Activity,
      accent: 'bg-emerald-50 text-emerald-600',
    },
    {
      label: 'Total Registrations',
      value: stats.total_registrations,
      icon: Users,
      accent: 'bg-violet-50 text-violet-600',
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview"
        description="Monitor your organization events, active publications, and recent participant signups."
        actions={
          <Link to="/events/new">
            <Button>
              <CalendarPlus className="h-4 w-4" aria-hidden="true" />
              Create Event
            </Button>
          </Link>
        }
      />

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {errorMessage}
        </div>
      )}

      {/* Summary Metric Cards */}
      <section
        aria-label="Organization metrics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
      >
        {statCards.map((card) => {
          const IconComponent = card.icon
          return (
            <Card key={card.label}>
              <CardContent className="flex items-center justify-between p-5">
                <div>
                  <p className="text-sm font-medium text-slate-500">
                    {card.label}
                  </p>
                  <p className="mt-1.5 text-3xl font-semibold tracking-tight text-slate-900">
                    {isLoading ? '—' : card.value}
                  </p>
                </div>
                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-xl ${card.accent}`}
                >
                  <IconComponent className="h-5 w-5" aria-hidden="true" />
                </div>
              </CardContent>
            </Card>
          )
        })}
      </section>

      {isLoading ? (
        <Card>
          <CardContent>
            <LoadingSpinner label="Loading organization dashboard..." />
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          {/* Upcoming Events */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Upcoming Events</CardTitle>
                <CardDescription>
                  Scheduled events starting soon for your organization
                </CardDescription>
              </div>
              <Link
                to="/events"
                className="text-xs font-medium text-indigo-600 hover:text-indigo-500"
              >
                View all
              </Link>
            </CardHeader>
            <CardContent>
              {upcomingEvents.length === 0 ? (
                <EmptyState
                  icon={CalendarDays}
                  title="No upcoming events yet"
                  description="Create your first event to configure its landing page, registration form, and free tickets."
                  action={
                    <Link to="/events/new">
                      <Button size="sm">Create Event</Button>
                    </Link>
                  }
                />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {upcomingEvents.map((event) => (
                    <li
                      key={event.id}
                      className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <Link
                          to={`/events/${event.id}`}
                          className="truncate text-sm font-medium text-slate-900 hover:text-indigo-600"
                        >
                          {event.name}
                        </Link>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                          <span>{formatDate(event.start_at)}</span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                            {event.venue}
                          </span>
                        </div>
                      </div>
                      <Badge variant={STATUS_VARIANTS[event.status] || 'default'}>
                        {event.status}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {/* Recent Registrations */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Recent Registrations</CardTitle>
                <CardDescription>
                  Latest participant signups across your events
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {recentRegistrations.length === 0 ? (
                <EmptyState
                  icon={TicketCheck}
                  title="No registrations yet"
                  description="Participant registrations will appear here once an event is published and accepting signups."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-100 text-xs font-medium uppercase tracking-wider text-slate-400">
                        <th className="pb-2.5 pr-4">Participant</th>
                        <th className="pb-2.5 pr-4">Event</th>
                        <th className="pb-2.5">Ticket</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {recentRegistrations.map((reg) => (
                        <tr key={reg.id}>
                          <td className="py-3 pr-4">
                            <p className="font-medium text-slate-900">
                              {reg.full_name}
                            </p>
                            <p className="text-xs text-slate-500">{reg.email}</p>
                          </td>
                          <td className="py-3 pr-4 text-slate-700">
                            {reg.event_name}
                          </td>
                          <td className="py-3">
                            <Badge variant="info">
                              {reg.ticket_category_name}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}
