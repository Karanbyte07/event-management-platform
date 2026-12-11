import { useCallback, useEffect, useState } from 'react'
import {
  ArrowLeft,
  BarChart3,
  Ticket,
} from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { ParticipantDetails } from '../../components/participants/ParticipantDetails'
import { ParticipantExportButton } from '../../components/participants/ParticipantExportButton'
import { ParticipantFilters } from '../../components/participants/ParticipantFilters'
import { ParticipantStats } from '../../components/participants/ParticipantStats'
import { ParticipantsTable } from '../../components/participants/ParticipantsTable'
import { ErrorState } from '../../components/common/ErrorState'
import { LoadingState } from '../../components/common/LoadingState'
import { PageHeader } from '../../components/common/PageHeader'
import { Button } from '../../components/ui/Button'
import { Card, CardContent } from '../../components/ui/Card'
import { extractApiErrorMessage } from '../../services/api'
import { isRequestCanceled } from '../../services/dashboardService'
import { getEventById } from '../../services/eventService'
import {
  getEventAnalytics,
  getEventRegistrations,
} from '../../services/participantService'
import {
  getTicketAvailability,
  getTicketCategories,
} from '../../services/ticketService'

const PAGE_SIZE = 20
const EMPTY_FILTERS = {
  search: '',
  ticketCategoryId: '',
  registeredFrom: '',
  registeredTo: '',
}

function ParticipantsWorkspace({ eventId }) {
  const [eventData, setEventData] = useState(null)
  const [ticketCategories, setTicketCategories] = useState([])
  const [analytics, setAnalytics] = useState(null)
  const [availability, setAvailability] = useState(null)
  const [isLoadingSummary, setIsLoadingSummary] = useState(true)
  const [summaryError, setSummaryError] = useState('')

  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [skip, setSkip] = useState(0)
  const [listData, setListData] = useState({
    items: [],
    total: 0,
    skip: 0,
    limit: PAGE_SIZE,
  })
  const [isLoadingList, setIsLoadingList] = useState(true)
  const [listError, setListError] = useState('')
  const [listRefresh, setListRefresh] = useState(0)
  const [selectedParticipant, setSelectedParticipant] = useState(null)
  const [exportError, setExportError] = useState('')
  const [exportNotice, setExportNotice] = useState('')

  const loadSummary = useCallback(
    async (signal) => {
      const [event, categories, analyticsData, availabilityData] =
        await Promise.all([
          getEventById(eventId, { signal }),
          getTicketCategories(eventId, { signal }),
          getEventAnalytics(eventId, { signal }),
          getTicketAvailability(eventId, { signal }),
        ])
      return {
        event,
        categories: categories?.items || [],
        analyticsData,
        availabilityData,
      }
    },
    [eventId],
  )

  useEffect(() => {
    const controller = new AbortController()
    loadSummary(controller.signal)
      .then(({ event, categories, analyticsData, availabilityData }) => {
        if (controller.signal.aborted) return
        setEventData(event)
        setTicketCategories(categories)
        setAnalytics(analyticsData)
        setAvailability(availabilityData)
        setSummaryError('')
      })
      .catch((error) => {
        if (!controller.signal.aborted && !isRequestCanceled(error)) {
          setSummaryError(extractApiErrorMessage(error))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoadingSummary(false)
      })
    return () => controller.abort()
  }, [loadSummary])

  const loadParticipants = useCallback(
    async (signal) => {
      const result = await getEventRegistrations(
        eventId,
        {
          ...filters,
          skip,
          limit: PAGE_SIZE,
        },
        { signal },
      )
      return result
    },
    [eventId, filters, skip],
  )

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      if (
        filters.registeredFrom &&
        filters.registeredTo &&
        filters.registeredFrom > filters.registeredTo
      ) {
        setListError('"From" date must be on or before the "To" date.')
        setIsLoadingList(false)
        return
      }

      setIsLoadingList(true)
      setListError('')
      loadParticipants(controller.signal)
        .then((result) => {
          if (!controller.signal.aborted) setListData(result)
        })
        .catch((error) => {
          if (!controller.signal.aborted && !isRequestCanceled(error)) {
            setListError(extractApiErrorMessage(error))
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setIsLoadingList(false)
        })
    }, filters.search ? 300 : 0)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [loadParticipants, filters.registeredFrom, filters.registeredTo, filters.search, listRefresh])

  const retrySummary = useCallback(async () => {
    setIsLoadingSummary(true)
    setSummaryError('')
    try {
      const { event, categories, analyticsData, availabilityData } =
        await loadSummary()
      setEventData(event)
      setTicketCategories(categories)
      setAnalytics(analyticsData)
      setAvailability(availabilityData)
    } catch (error) {
      if (!isRequestCanceled(error)) {
        setSummaryError(extractApiErrorMessage(error))
      }
    } finally {
      setIsLoadingSummary(false)
    }
  }, [loadSummary])

  const handleFilterChange = (key, value) => {
    setFilters((previous) => ({ ...previous, [key]: value }))
    setSkip(0)
    setIsLoadingList(true)
    setExportError('')
    setExportNotice('')
  }

  const clearFilters = () => {
    setFilters({ ...EMPTY_FILTERS })
    setSkip(0)
    setIsLoadingList(true)
    setExportError('')
    setExportNotice('')
  }

  const retryParticipants = () => {
    setIsLoadingList(true)
    setListRefresh((count) => count + 1)
  }
  const changePage = (nextSkip) => {
    setIsLoadingList(true)
    setSkip(nextSkip)
  }
  const hasFilters = Object.values(filters).some((value) => String(value).trim())

  if (summaryError && !eventData) {
    return (
      <div className="space-y-6">
        <PageHeader title="Participants" description="Event participant management." />
        <ErrorState
          title="Could not load event participant data"
          message={summaryError}
          onRetry={retrySummary}
        />
      </div>
    )
  }

  if (isLoadingSummary || !eventData) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Participants"
          description="Loading event and registration information..."
        />
        <Card>
          <CardContent>
            <LoadingState label="Loading participant workspace..." fullHeight />
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${eventData.name} — Participants`}
        description="Search, filter, inspect, and export registrations for this event."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link to={`/events/${eventId}/analytics`}>
              <Button variant="secondary" size="sm">
                <BarChart3 className="h-4 w-4" aria-hidden="true" />
                Analytics
              </Button>
            </Link>
            <Link to={`/events/${eventId}/tickets`}>
              <Button variant="secondary" size="sm">
                <Ticket className="h-4 w-4" aria-hidden="true" />
                Registration settings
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

      <ParticipantStats
        analytics={analytics}
        availability={availability}
        isLoading={isLoadingSummary}
      />

      <section aria-labelledby="participants-heading" className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2
              id="participants-heading"
              className="text-lg font-semibold text-slate-900"
            >
              Registered participants
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {listData.total} matching registration{listData.total === 1 ? '' : 's'}
            </p>
          </div>
          <ParticipantExportButton
            eventId={eventId}
            eventName={eventData.name}
            filters={filters}
            hasMatchingParticipants={listData.total > 0 && !listError}
            disabled={isLoadingList || Boolean(listError)}
            onError={(message) => {
              setExportError(message)
              setExportNotice('')
            }}
            onEmptyExport={() => {
              setExportNotice('There are no matching registrations to export.')
              setExportError('')
            }}
          />
        </div>

        {(exportError || exportNotice) && (
          <p
            role={exportError ? 'alert' : 'status'}
            className={`rounded-lg border px-3 py-2 text-sm ${
              exportError
                ? 'border-rose-200 bg-rose-50 text-rose-800'
                : 'border-indigo-200 bg-indigo-50 text-indigo-800'
            }`}
          >
            {exportError || exportNotice}
          </p>
        )}

        <ParticipantFilters
          filters={filters}
          ticketCategories={ticketCategories}
          onChange={handleFilterChange}
          onReset={clearFilters}
        />

        <ParticipantsTable
          participants={listData.items}
          total={listData.total}
          skip={listData.skip}
          limit={listData.limit}
          isLoading={isLoadingList}
          error={listError}
          hasFilters={hasFilters}
          onRetry={retryParticipants}
          onSelectParticipant={setSelectedParticipant}
          onPageChange={changePage}
          onClearFilters={clearFilters}
        />
      </section>

      <ParticipantDetails
        key={selectedParticipant?.id ?? 'closed'}
        eventId={eventId}
        participant={selectedParticipant}
        onClose={() => setSelectedParticipant(null)}
      />
    </div>
  )
}

export function ParticipantsPage() {
  const { eventId } = useParams()
  return <ParticipantsWorkspace key={eventId} eventId={eventId} />
}
