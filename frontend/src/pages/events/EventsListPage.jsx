import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  Ban,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  Filter,
  Globe,
  Loader2,
  MapPin,
  Rocket,
  Search,
  Trash2,
  Undo2,
  X,
} from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { ErrorState } from '../../components/common/ErrorState'
import { PageHeader } from '../../components/common/PageHeader'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card, CardContent } from '../../components/ui/Card'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { EmptyState } from '../../components/ui/EmptyState'
import { EventThumbnail } from '../../components/ui/EventThumbnail'
import { extractApiErrorMessage } from '../../services/api'
import { isRequestCanceled } from '../../services/dashboardService'
import {
  cancelEvent,
  deleteEvent,
  getEvents,
  publishEvent,
  unpublishEvent,
} from '../../services/eventService'
import { formatDateTime, formatShortDate } from '../../utils/dateFormat'
import {
  EVENT_CATEGORY_SUGGESTIONS,
  EVENT_STATUS_VARIANTS,
  getEventActionAvailability,
} from '../../utils/eventValidation'

const PAGE_SIZE = 10

function EventsListSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="Loading events">
      {Array.from({ length: 4 }).map((_, index) => (
        <Card key={index}>
          <CardContent className="p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-4">
                <div className="h-16 w-24 shrink-0 animate-pulse rounded-lg bg-slate-200" />
                <div className="space-y-2">
                  <div className="h-5 w-48 animate-pulse rounded bg-slate-200" />
                  <div className="h-3.5 w-72 animate-pulse rounded bg-slate-100" />
                  <div className="h-3.5 w-40 animate-pulse rounded bg-slate-100" />
                </div>
              </div>
              <div className="flex gap-2">
                <div className="h-8 w-20 animate-pulse rounded-lg bg-slate-200" />
                <div className="h-8 w-20 animate-pulse rounded-lg bg-slate-100" />
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

export function EventsListPage() {
  const location = useLocation()

  const [eventsData, setEventsData] = useState({
    items: [],
    total: 0,
    skip: 0,
    limit: PAGE_SIZE,
  })
  const [skip, setSkip] = useState(0)
  const [statusFilter, setStatusFilter] = useState('')
  const [categoryInput, setCategoryInput] = useState('')
  const [appliedCategory, setAppliedCategory] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [refreshNonce, setRefreshNonce] = useState(0)

  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [actionNotice, setActionNotice] = useState(
    () => location.state?.notice || '',
  )
  const [actionError, setActionError] = useState(null)
  const [pendingAction, setPendingAction] = useState(null)
  const [confirmState, setConfirmState] = useState({
    isOpen: false,
    type: null,
    event: null,
    error: '',
  })

  useEffect(() => {
    const controller = new AbortController()

    getEvents({
      skip,
      limit: PAGE_SIZE,
      status: statusFilter || undefined,
      category: appliedCategory || undefined,
      signal: controller.signal,
    })
      .then((data) => {
        if (!controller.signal.aborted) {
          setEventsData(data)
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
  }, [skip, statusFilter, appliedCategory, refreshNonce])

  const triggerReload = useCallback(() => {
    setIsLoading(true)
    setLoadError('')
    setRefreshNonce((prev) => prev + 1)
  }, [])

  const handleStatusChange = (nextStatus) => {
    setIsLoading(true)
    setStatusFilter(nextStatus)
    setSkip(0)
  }

  const handleCategorySubmit = (event) => {
    event.preventDefault()
    const trimmed = categoryInput.trim()
    if (trimmed === appliedCategory) {
      return
    }
    setIsLoading(true)
    setAppliedCategory(trimmed)
    setSkip(0)
  }

  const handleClearFilters = () => {
    const needsServerReset = Boolean(statusFilter || appliedCategory || skip !== 0)
    setSearchQuery('')
    setCategoryInput('')
    setStatusFilter('')
    setAppliedCategory('')
    setSkip(0)
    if (needsServerReset) {
      setIsLoading(true)
    }
  }

  const handlePublish = async (eventItem) => {
    if (pendingAction) return
    setActionError(null)
    setActionNotice('')
    setPendingAction({ eventId: eventItem.id, type: 'publish' })

    try {
      const published = await publishEvent(eventItem.id)
      setEventsData((prev) => ({
        ...prev,
        items: prev.items.map((item) =>
          item.id === eventItem.id ? { ...item, status: published.status } : item,
        ),
      }))
      setActionNotice(
        `"${eventItem.name}" is now published and accessible at /event/${published.slug}.`,
      )
    } catch (error) {
      setActionError({
        eventId: eventItem.id,
        message: extractApiErrorMessage(error),
      })
    } finally {
      setPendingAction(null)
    }
  }

  const handleUnpublish = async (eventItem) => {
    if (pendingAction) return
    setActionError(null)
    setActionNotice('')
    setPendingAction({ eventId: eventItem.id, type: 'unpublish' })

    try {
      const updated = await unpublishEvent(eventItem.id)
      setEventsData((prev) => ({
        ...prev,
        items: prev.items.map((item) =>
          item.id === eventItem.id ? updated : item,
        ),
      }))
      setActionNotice(
        `"${eventItem.name}" was reverted to draft status. Its slug and setup remain preserved.`,
      )
    } catch (error) {
      setActionError({
        eventId: eventItem.id,
        message: extractApiErrorMessage(error),
      })
    } finally {
      setPendingAction(null)
    }
  }

  const openConfirmModal = (type, eventItem) => {
    setActionError(null)
    setConfirmState({
      isOpen: true,
      type,
      event: eventItem,
      error: '',
    })
  }

  const closeConfirmModal = () => {
    if (pendingAction) return
    setConfirmState({
      isOpen: false,
      type: null,
      event: null,
      error: '',
    })
  }

  const handleConfirmAction = async () => {
    const targetEvent = confirmState.event
    const actionType = confirmState.type
    if (!targetEvent || !actionType || pendingAction) {
      return
    }

    setActionError(null)
    setActionNotice('')
    setPendingAction({ eventId: targetEvent.id, type: actionType })

    try {
      if (actionType === 'cancel') {
        const updated = await cancelEvent(targetEvent.id)
        setEventsData((prev) => ({
          ...prev,
          items: prev.items.map((item) =>
            item.id === targetEvent.id ? updated : item,
          ),
        }))
        setActionNotice(
          `"${targetEvent.name}" has been cancelled. Existing participant records remain preserved.`,
        )
        setConfirmState({ isOpen: false, type: null, event: null, error: '' })
      } else if (actionType === 'delete') {
        await deleteEvent(targetEvent.id)
        setConfirmState({ isOpen: false, type: null, event: null, error: '' })
        setActionNotice(`"${targetEvent.name}" was permanently deleted.`)

        const remainingOnPage = eventsData.items.length - 1
        setIsLoading(true)
        if (remainingOnPage <= 0 && skip > 0) {
          setSkip(Math.max(0, skip - PAGE_SIZE))
        } else {
          setRefreshNonce((prev) => prev + 1)
        }
      }
    } catch (error) {
      setConfirmState((prev) => ({
        ...prev,
        error: extractApiErrorMessage(error),
      }))
    } finally {
      setPendingAction(null)
    }
  }

  const visibleEvents = useMemo(() => {
    const normalizedSearch = searchQuery.trim().toLowerCase()
    if (!normalizedSearch) {
      return eventsData.items
    }
    return eventsData.items.filter((event) =>
      event.name.toLowerCase().includes(normalizedSearch),
    )
  }, [eventsData.items, searchQuery])

  const hasAnyFilter = Boolean(
    searchQuery.trim() ||
      statusFilter ||
      appliedCategory ||
      categoryInput.trim(),
  )
  const totalCount = eventsData.total ?? 0
  const currentPage = Math.floor(skip / PAGE_SIZE) + 1
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE))
  const canGoPrev = skip > 0
  const canGoNext = skip + PAGE_SIZE < totalCount

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Events"
        description="Manage draft, published, and cancelled events for your organization."
        actions={
          <Link to="/events/new">
            <Button>
              <CalendarPlus className="h-4 w-4" aria-hidden="true" />
              Create Event
            </Button>
          </Link>
        }
      />

      {/* Search & Filters */}
      <Card>
        <CardContent className="p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
            <div className="md:col-span-5">
              <label
                htmlFor="events-search"
                className="mb-1.5 block text-xs font-medium text-slate-600"
              >
                Search by Event Name
              </label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="events-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter loaded events by name..."
                  className="block w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                />
              </div>
            </div>

            <div className="md:col-span-3">
              <label
                htmlFor="events-status-filter"
                className="mb-1.5 block text-xs font-medium text-slate-600"
              >
                Status
              </label>
              <select
                id="events-status-filter"
                value={statusFilter}
                onChange={(e) => handleStatusChange(e.target.value)}
                className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              >
                <option value="">All statuses</option>
                <option value="draft">Draft</option>
                <option value="published">Published</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>

            <form
              onSubmit={handleCategorySubmit}
              className="flex gap-2 md:col-span-4"
            >
              <div className="flex-1">
                <label
                  htmlFor="events-category-filter"
                  className="mb-1.5 block text-xs font-medium text-slate-600"
                >
                  Category
                </label>
                <input
                  id="events-category-filter"
                  type="text"
                  list="events-filter-category-list"
                  value={categoryInput}
                  onChange={(e) => setCategoryInput(e.target.value)}
                  placeholder="Exact category (e.g. Workshop)"
                  className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                />
                <datalist id="events-filter-category-list">
                  {EVENT_CATEGORY_SUGGESTIONS.map((cat) => (
                    <option key={cat} value={cat} />
                  ))}
                </datalist>
              </div>
              <div className="flex items-end gap-1.5">
                <Button type="submit" variant="secondary" size="md">
                  <Filter className="h-4 w-4" aria-hidden="true" />
                  Apply
                </Button>
                {hasAnyFilter && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="md"
                    onClick={handleClearFilters}
                    title="Clear all filters"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                    Clear
                  </Button>
                )}
              </div>
            </form>
          </div>
        </CardContent>
      </Card>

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
          className="flex flex-col justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
              aria-hidden="true"
            />
            <span>{actionError.message}</span>
          </div>
          {actionError.eventId && (
            <Link
              to={`/events/${actionError.eventId}`}
              className="shrink-0 text-xs font-semibold text-rose-800 underline hover:text-rose-950"
            >
              Open Event Modules
            </Link>
          )}
        </div>
      )}

      {loadError && (
        <ErrorState
          title="Could not load events"
          message={loadError}
          onRetry={triggerReload}
        />
      )}

      {isLoading ? (
        <EventsListSkeleton />
      ) : loadError ? null : totalCount === 0 && !statusFilter && !appliedCategory ? (
        <Card>
          <CardContent>
            <EmptyState
              icon={CalendarDays}
              title="No events created yet"
              description="Start by creating your first event in four simple steps, then customize its landing page, registration form, and free tickets."
              action={
                <Link to="/events/new">
                  <Button>
                    <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                    Create Your First Event
                  </Button>
                </Link>
              }
            />
          </CardContent>
        </Card>
      ) : visibleEvents.length === 0 ? (
        <Card>
          <CardContent>
            <EmptyState
              icon={Search}
              title="No matching events found"
              description="No events on this view match your current search or filter selection."
              action={
                <Button variant="secondary" onClick={handleClearFilters}>
                  Clear Filters
                </Button>
              }
            />
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {visibleEvents.map((eventItem) => {
            const actions = getEventActionAvailability(eventItem)
            const isRowBusy = pendingAction?.eventId === eventItem.id

            return (
              <Card key={eventItem.id}>
                <CardContent className="p-5">
                  <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-start">
                      <EventThumbnail
                        src={eventItem.banner_url}
                        alt={`${eventItem.name} banner`}
                      />
                      <div className="min-w-0 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            to={`/events/${eventItem.id}`}
                            className="truncate text-base font-semibold text-slate-900 hover:text-indigo-600"
                          >
                            {eventItem.name}
                          </Link>
                          <Badge
                            variant={
                              EVENT_STATUS_VARIANTS[eventItem.status] || 'default'
                            }
                          >
                            {eventItem.status}
                          </Badge>
                          <Badge variant="default">{eventItem.category}</Badge>
                          <Badge
                            variant={
                              eventItem.registration_open ? 'info' : 'default'
                            }
                          >
                            {eventItem.registration_open
                              ? 'Registration Open'
                              : 'Registration Closed'}
                          </Badge>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600">
                          <span className="inline-flex items-center gap-1">
                            <CalendarDays
                              className="h-3.5 w-3.5 text-slate-400"
                              aria-hidden="true"
                            />
                            {formatDateTime(eventItem.start_at)} to{' '}
                            {formatDateTime(eventItem.end_at)}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            {eventItem.mode === 'online' ? (
                              <Globe
                                className="h-3.5 w-3.5 text-slate-400"
                                aria-hidden="true"
                              />
                            ) : (
                              <MapPin
                                className="h-3.5 w-3.5 text-slate-400"
                                aria-hidden="true"
                              />
                            )}
                            <span className="capitalize">
                              {eventItem.mode}:
                            </span>{' '}
                            {eventItem.venue}
                          </span>
                        </div>

                        <p className="text-xs text-slate-400">
                          Created {formatShortDate(eventItem.created_at)} ·
                          Slug: <code className="font-mono">{eventItem.slug}</code>
                        </p>
                      </div>
                    </div>

                    {/* Contextual Event Actions */}
                    <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 lg:shrink-0 lg:border-t-0 lg:pt-0">
                      <Link to={`/events/${eventItem.id}`}>
                        <Button variant="secondary" size="sm">
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          View Details
                        </Button>
                      </Link>

                      {actions.canEdit && (
                        <Link to={`/events/${eventItem.id}/edit`}>
                          <Button variant="secondary" size="sm">
                            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            Edit
                          </Button>
                        </Link>
                      )}

                      {actions.canPublish && (
                        <Button
                          size="sm"
                          disabled={Boolean(pendingAction)}
                          onClick={() => handlePublish(eventItem)}
                        >
                          {isRowBusy && pendingAction?.type === 'publish' ? (
                            <Loader2
                              className="h-3.5 w-3.5 animate-spin"
                              aria-hidden="true"
                            />
                          ) : (
                            <Rocket
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          )}
                          Publish
                        </Button>
                      )}

                      {actions.canUnpublish && (
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={Boolean(pendingAction)}
                          onClick={() => handleUnpublish(eventItem)}
                        >
                          {isRowBusy && pendingAction?.type === 'unpublish' ? (
                            <Loader2
                              className="h-3.5 w-3.5 animate-spin"
                              aria-hidden="true"
                            />
                          ) : (
                            <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          Unpublish
                        </Button>
                      )}

                      {actions.canCancel && (
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={Boolean(pendingAction)}
                          onClick={() => openConfirmModal('cancel', eventItem)}
                          className="text-amber-700 hover:bg-amber-50 hover:text-amber-800"
                        >
                          <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                          Cancel
                        </Button>
                      )}

                      {actions.canDelete && (
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={Boolean(pendingAction)}
                          onClick={() => openConfirmModal('delete', eventItem)}
                          className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Delete
                        </Button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            )
          })}

          {/* Pagination Footer */}
          {totalCount > PAGE_SIZE && (
            <div className="flex flex-col items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-5 py-3.5 sm:flex-row">
              <p className="text-xs text-slate-600">
                Showing {skip + 1}–{Math.min(skip + PAGE_SIZE, totalCount)} of{' '}
                {totalCount} events (Page {currentPage} of {totalPages})
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!canGoPrev || isLoading}
                  onClick={() => {
                    setIsLoading(true)
                    setSkip(Math.max(0, skip - PAGE_SIZE))
                  }}
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!canGoNext || isLoading}
                  onClick={() => {
                    setIsLoading(true)
                    setSkip(skip + PAGE_SIZE)
                  }}
                >
                  Next
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        isOpen={confirmState.isOpen}
        title={
          confirmState.type === 'delete'
            ? `Delete "${confirmState.event?.name || ''}"?`
            : `Cancel "${confirmState.event?.name || ''}"?`
        }
        description={
          confirmState.type === 'delete'
            ? 'This permanently removes the event along with its landing page, registration form, ticket categories, and all participant registrations. This action cannot be undone.'
            : 'Cancelling marks the event as cancelled and closes public registrations while preserving existing participant records.'
        }
        confirmLabel={
          confirmState.type === 'delete' ? 'Delete Event' : 'Cancel Event'
        }
        confirmVariant="danger"
        isProcessing={Boolean(pendingAction)}
        errorMessage={confirmState.error}
        onConfirm={handleConfirmAction}
        onCancel={closeConfirmModal}
      />
    </div>
  )
}
