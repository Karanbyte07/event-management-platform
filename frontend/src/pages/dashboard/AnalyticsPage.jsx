import { useCallback, useEffect, useState } from 'react'
import { ArrowRight, BarChart3, CalendarDays } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ErrorState } from '../../components/common/ErrorState'
import { LoadingState } from '../../components/common/LoadingState'
import { PageHeader } from '../../components/common/PageHeader'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card, CardContent } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'
import { extractApiErrorMessage } from '../../services/api'
import { isRequestCanceled } from '../../services/dashboardService'
import { getEvents } from '../../services/eventService'
import { formatDateTime } from '../../utils/dateFormat'

const PAGE_SIZE = 20

export function AnalyticsPage() {
  const [eventPage, setEventPage] = useState({
    items: [],
    total: 0,
    skip: 0,
    limit: PAGE_SIZE,
  })
  const [requestedSkip, setRequestedSkip] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)

  const loadEvents = useCallback(
    async (signal) => getEvents({ skip: requestedSkip, limit: PAGE_SIZE, signal }),
    [requestedSkip],
  )

  useEffect(() => {
    const controller = new AbortController()
    loadEvents(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setEventPage(result)
          setError('')
        }
      })
      .catch((requestError) => {
        if (!controller.signal.aborted && !isRequestCanceled(requestError)) {
          setError(extractApiErrorMessage(requestError))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false)
      })
    return () => controller.abort()
  }, [loadEvents, refreshKey])

  const retryLoad = () => {
    setIsLoading(true)
    setRefreshKey((key) => key + 1)
  }
  const isLoadingPage = isLoading || eventPage.skip !== requestedSkip

  return (
    <div className="space-y-6">
      <PageHeader
        title="Event Analytics"
        description="Choose one of your events to review registration totals and ticket capacity."
      />

      {error ? (
        <ErrorState
          title="Could not load events"
          message={error}
          onRetry={retryLoad}
        />
      ) : isLoadingPage ? (
        <Card>
          <CardContent>
            <LoadingState label="Loading your events..." fullHeight />
          </CardContent>
        </Card>
      ) : eventPage.items.length === 0 ? (
        <Card>
          <CardContent>
            <EmptyState
              icon={BarChart3}
              title="No events to analyze"
              description="Create an event to see its registration and ticket analytics."
            />
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {eventPage.items.map((event) => (
              <Link
                key={event.id}
                to={`/events/${event.id}/analytics`}
                className="group block"
              >
                <Card className="h-full transition-colors group-hover:border-indigo-300">
                  <CardContent className="flex items-start justify-between gap-4">
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                        <CalendarDays className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="truncate text-base font-semibold text-slate-900 group-hover:text-indigo-700">
                          {event.name}
                        </h2>
                        <p className="mt-1 text-xs text-slate-500">
                          {formatDateTime(event.start_at)}
                        </p>
                        <p className="mt-2 text-sm text-slate-600">
                          {event.category}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-3">
                      <Badge
                        variant={
                          event.status === 'published'
                            ? 'success'
                            : event.status === 'cancelled'
                              ? 'danger'
                              : 'default'
                        }
                      >
                        {event.status}
                      </Badge>
                      <ArrowRight
                        className="h-4 w-4 text-slate-400 group-hover:text-indigo-600"
                        aria-hidden="true"
                      />
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 pt-4">
            <p className="text-sm text-slate-500">
              Showing {eventPage.total ? eventPage.skip + 1 : 0}–
              {eventPage.skip + eventPage.items.length} of {eventPage.total} events
            </p>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={requestedSkip === 0 || isLoadingPage}
                onClick={() =>
                  setRequestedSkip((current) =>
                    Math.max(0, current - PAGE_SIZE),
                  )
                }
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={
                  requestedSkip + eventPage.items.length >= eventPage.total ||
                  isLoadingPage
                }
                onClick={() =>
                  setRequestedSkip((current) => current + PAGE_SIZE)
                }
              >
                Next
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
