import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Edit3,
  Layers,
  Loader2,
  Plus,
  Power,
  Ticket,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { ErrorState } from '../../components/common/ErrorState'
import { LoadingState } from '../../components/common/LoadingState'
import { PageHeader } from '../../components/common/PageHeader'
import { EventRegistrationSettingsCard } from '../../components/tickets/EventRegistrationSettingsCard'
import { TicketCategoryModal } from '../../components/tickets/TicketCategoryModal'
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
import { EmptyState } from '../../components/ui/EmptyState'
import { StatCard } from '../../components/ui/StatCard'
import { extractApiErrorMessage } from '../../services/api'
import { isRequestCanceled } from '../../services/dashboardService'
import { getEventById } from '../../services/eventService'
import {
  deleteTicketCategory,
  getTicketAvailability,
  getTicketCategories,
  updateTicketStatus,
} from '../../services/ticketService'
import { getUnavailableReasonInfo } from '../../utils/ticketValidation'

function TicketsListSkeleton() {
  return (
    <div
      className="grid grid-cols-1 gap-4 md:grid-cols-2"
      role="status"
      aria-label="Loading ticket categories"
    >
      {Array.from({ length: 2 }).map((_, idx) => (
        <Card key={idx}>
          <CardContent className="space-y-4 p-5">
            <div className="flex justify-between gap-3">
              <div className="space-y-2">
                <div className="h-5 w-36 animate-pulse rounded bg-slate-200" />
                <div className="h-3.5 w-52 animate-pulse rounded bg-slate-100" />
              </div>
              <div className="h-6 w-14 animate-pulse rounded-full bg-slate-200" />
            </div>
            <div className="h-2.5 w-full animate-pulse rounded-full bg-slate-100" />
            <div className="flex gap-2 pt-2">
              <div className="h-8 w-16 animate-pulse rounded-lg bg-slate-100" />
              <div className="h-8 w-20 animate-pulse rounded-lg bg-slate-100" />
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

function TicketsWorkspace({ eventId }) {
  const [eventData, setEventData] = useState(null)
  const [categories, setCategories] = useState([])
  const [availability, setAvailability] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [noticeMessage, setNoticeMessage] = useState('')
  const [actionError, setActionError] = useState('')

  const [modalState, setModalState] = useState({ isOpen: false, ticket: null })
  const [confirmState, setConfirmState] = useState({
    isOpen: false,
    type: null,
    ticket: null,
    error: '',
  })
  const [pendingTicketAction, setPendingTicketAction] = useState(null)

  const fetchWorkspaceData = useCallback(
    async (signal) => {
      const [eventResp, categoriesResp, availabilityResp] = await Promise.all([
        getEventById(eventId, { signal }),
        getTicketCategories(eventId, { signal }),
        getTicketAvailability(eventId, { signal }),
      ])
      return {
        eventResp,
        categoriesResp,
        availabilityResp,
      }
    },
    [eventId],
  )

  useEffect(() => {
    const controller = new AbortController()

    fetchWorkspaceData(controller.signal)
      .then(({ eventResp, categoriesResp, availabilityResp }) => {
        if (controller.signal.aborted) return
        setEventData(eventResp)
        setCategories(categoriesResp?.items || [])
        setAvailability(availabilityResp)
        setLoadError('')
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
  }, [fetchWorkspaceData])

  const refreshWorkspace = useCallback(
    async (successNotice = '') => {
      try {
        const { eventResp, categoriesResp, availabilityResp } =
          await fetchWorkspaceData()
        setEventData(eventResp)
        setCategories(categoriesResp?.items || [])
        setAvailability(availabilityResp)
        setLoadError('')
        if (successNotice) {
          setNoticeMessage(successNotice)
        }
      } catch (error) {
        if (!isRequestCanceled(error)) {
          setActionError(extractApiErrorMessage(error))
        }
      }
    },
    [fetchWorkspaceData],
  )

  const retryLoad = useCallback(async () => {
    setIsLoading(true)
    setLoadError('')
    try {
      const { eventResp, categoriesResp, availabilityResp } =
        await fetchWorkspaceData()
      setEventData(eventResp)
      setCategories(categoriesResp?.items || [])
      setAvailability(availabilityResp)
    } catch (error) {
      if (!isRequestCanceled(error)) {
        setLoadError(extractApiErrorMessage(error))
      }
    } finally {
      setIsLoading(false)
    }
  }, [fetchWorkspaceData])

  const handleModalSaved = async (_ticketResp, message) => {
    setModalState({ isOpen: false, ticket: null })
    setActionError('')
    await refreshWorkspace(message)
  }

  const handleActivateDirect = async (ticket) => {
    if (pendingTicketAction) return
    setActionError('')
    setNoticeMessage('')
    setPendingTicketAction({ ticketId: ticket.id, type: 'status' })

    try {
      await updateTicketStatus(eventId, ticket.id, true)
      await refreshWorkspace(`Ticket category "${ticket.name}" activated.`)
    } catch (error) {
      setActionError(extractApiErrorMessage(error))
    } finally {
      setPendingTicketAction(null)
    }
  }

  const openConfirmDialog = (type, ticket) => {
    setActionError('')
    setConfirmState({
      isOpen: true,
      type,
      ticket,
      error: '',
    })
  }

  const handleConfirmAction = async () => {
    const targetTicket = confirmState.ticket
    const actionType = confirmState.type
    if (!targetTicket || !actionType || pendingTicketAction) return

    setActionError('')
    setNoticeMessage('')
    setPendingTicketAction({ ticketId: targetTicket.id, type: actionType })

    try {
      if (actionType === 'deactivate') {
        await updateTicketStatus(eventId, targetTicket.id, false)
        setConfirmState({ isOpen: false, type: null, ticket: null, error: '' })
        await refreshWorkspace(
          `Ticket category "${targetTicket.name}" deactivated. Existing registrations remain preserved.`,
        )
      } else if (actionType === 'delete') {
        await deleteTicketCategory(eventId, targetTicket.id)
        setConfirmState({ isOpen: false, type: null, ticket: null, error: '' })
        await refreshWorkspace(
          `Ticket category "${targetTicket.name}" deleted.`,
        )
      }
    } catch (error) {
      const msg = extractApiErrorMessage(error)
      setConfirmState((prev) => ({
        ...prev,
        error: msg,
      }))
      setActionError(msg)
    } finally {
      setPendingTicketAction(null)
    }
  }

  const availabilityByTicketId = useMemo(() => {
    const map = new Map()
    for (const item of availability?.tickets || []) {
      map.set(item.ticket_category_id, item)
    }
    return map
  }, [availability])

  const totalAllocatedSeats = useMemo(
    () => categories.reduce((sum, item) => sum + (item.quantity || 0), 0),
    [categories],
  )
  const totalRegistered = availability?.total_registered ?? 0
  const maxRegistrations = availability?.max_registrations ?? null
  const eventSeatsRemainingDisplay =
    maxRegistrations == null ? 'Unlimited' : (availability?.event_remaining ?? 0)

  const overallCapacityDenominator =
    maxRegistrations != null ? maxRegistrations : totalAllocatedSeats
  const overallUtilizationPct =
    overallCapacityDenominator > 0
      ? Math.min(
          100,
          Math.round((totalRegistered / overallCapacityDenominator) * 100),
        )
      : 0

  if (loadError && !eventData && !isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Ticket Management"
          description="Unable to load event ticket categories and capacity settings."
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
          title="Could not load ticket management"
          message={loadError}
          onRetry={retryLoad}
        />
      </div>
    )
  }

  const settingsCardKey = eventData
    ? `${eventData.max_registrations ?? 'u'}-${eventData.registration_start_at ?? 'n'}-${eventData.registration_end_at ?? 'n'}`
    : 'loading'

  const overallReasonInfo = getUnavailableReasonInfo(
    availability?.unavailable_reason,
  )

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Ticket Management${eventData?.name ? ` — ${eventData.name}` : ''}`}
        description="Configure free ticket tiers, monitor remaining seat counts, and manage overall registration limits."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link to={`/events/${eventId}`}>
              <Button variant="secondary" size="sm">
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back to Event
              </Button>
            </Link>
            {eventData && (
              <Badge variant={eventData.registration_open ? 'info' : 'default'}>
                {eventData.registration_open
                  ? 'Registration Open'
                  : 'Registration Closed'}
              </Badge>
            )}
            <Button
              size="sm"
              disabled={isLoading || !eventData}
              onClick={() => setModalState({ isOpen: true, ticket: null })}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Ticket Category
            </Button>
          </div>
        }
      />

      {noticeMessage && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
              aria-hidden="true"
            />
            <span>{noticeMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setNoticeMessage('')}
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
          className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
              aria-hidden="true"
            />
            <span>{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError('')}
            aria-label="Dismiss error alert"
            className="rounded p-1 text-rose-700 hover:bg-rose-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Capacity Overview Summary Cards */}
      <section
        aria-label="Ticket capacity overview"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <StatCard
          label="Total Allocated Seats"
          value={totalAllocatedSeats}
          icon={Ticket}
          isLoading={isLoading}
          accentClass="bg-indigo-50 text-indigo-600"
        />
        <StatCard
          label="Total Registered"
          value={totalRegistered}
          icon={Users}
          isLoading={isLoading}
          accentClass="bg-violet-50 text-violet-600"
        />
        <StatCard
          label="Event Seats Remaining"
          value={eventSeatsRemainingDisplay}
          icon={Layers}
          isLoading={isLoading}
          accentClass="bg-emerald-50 text-emerald-600"
        />
        <StatCard
          label="Ticket Categories"
          value={categories.length}
          icon={Ticket}
          isLoading={isLoading}
          accentClass="bg-slate-100 text-slate-700"
        />
      </section>

      {/* Overall Capacity Progress Bar */}
      {!isLoading && availability && (
        <Card>
          <CardContent className="space-y-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-slate-900">
                  {maxRegistrations != null
                    ? `Event Capacity Usage (${totalRegistered} of ${maxRegistrations} seats filled)`
                    : `Unlimited Event Capacity (${totalRegistered} registered · ${totalAllocatedSeats} allocated category seats)`}
                </p>
                <p className="text-xs text-slate-500">
                  {overallReasonInfo.description}
                </p>
              </div>
              <Badge variant={overallReasonInfo.variant}>
                {overallReasonInfo.label}
              </Badge>
            </div>

            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full transition-all ${
                  maxRegistrations != null &&
                  totalRegistered >= maxRegistrations
                    ? 'bg-rose-500'
                    : 'bg-indigo-600'
                }`}
                style={{ width: `${overallUtilizationPct}%` }}
              />
            </div>
          </CardContent>
        </Card>
      )}

      {/* Ticket Categories List */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Free Ticket Categories ({categories.length})</CardTitle>
            <CardDescription>
              All ticket categories are free. Seat availability respects both
              category quantities and overall event limits.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <TicketsListSkeleton />
          ) : categories.length === 0 ? (
            <EmptyState
              icon={Ticket}
              title="No ticket categories yet"
              description="Add at least one active free ticket category (such as General Pass, Student Pass, or VIP) before publishing this event."
              action={
                <Button
                  onClick={() => setModalState({ isOpen: true, ticket: null })}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add Ticket Category
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {categories.map((cat) => {
                const avail = availabilityByTicketId.get(cat.id)
                const registeredCount =
                  avail?.registered_count ?? cat.registered_count ?? 0
                const categoryRemaining =
                  avail?.category_remaining ?? cat.remaining_seats ?? 0
                const effectiveRemaining =
                  avail?.effective_remaining ?? categoryRemaining
                const isSoldOut = categoryRemaining <= 0
                const isBusy = pendingTicketAction?.ticketId === cat.id
                const utilizationPct =
                  cat.quantity > 0
                    ? Math.min(
                        100,
                        Math.round((registeredCount / cat.quantity) * 100),
                      )
                    : 0
                const ticketReasonInfo = getUnavailableReasonInfo(
                  avail?.unavailable_reason,
                )

                return (
                  <div
                    key={cat.id}
                    className={`flex flex-col justify-between gap-4 rounded-xl border p-5 transition-colors ${
                      cat.is_active
                        ? 'border-slate-200/80 bg-white'
                        : 'border-slate-200 bg-slate-50/70'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="truncate text-base font-semibold text-slate-900">
                              {cat.name}
                            </h3>
                            <Badge variant="success">FREE</Badge>
                          </div>
                          {cat.description ? (
                            <p className="text-xs text-slate-600">
                              {cat.description}
                            </p>
                          ) : (
                            <p className="text-xs text-slate-400 italic">
                              No description provided
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant={cat.is_active ? 'success' : 'default'}>
                            {cat.is_active ? 'Active' : 'Inactive'}
                          </Badge>
                          {isSoldOut && <Badge variant="danger">Sold Out</Badge>}
                        </div>
                      </div>

                      {/* Seat Stats & Progress */}
                      <div className="space-y-2 rounded-lg bg-slate-50 p-3">
                        <div className="grid grid-cols-3 gap-2 text-center text-xs">
                          <div>
                            <p className="text-slate-500">Quantity</p>
                            <p className="mt-0.5 font-semibold text-slate-900">
                              {cat.quantity}
                            </p>
                          </div>
                          <div>
                            <p className="text-slate-500">Registered</p>
                            <p className="mt-0.5 font-semibold text-slate-900">
                              {registeredCount}
                            </p>
                          </div>
                          <div>
                            <p className="text-slate-500">Remaining</p>
                            <p
                              className={`mt-0.5 font-semibold ${
                                effectiveRemaining <= 0
                                  ? 'text-rose-600'
                                  : 'text-emerald-700'
                              }`}
                            >
                              {effectiveRemaining}
                            </p>
                          </div>
                        </div>

                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                          <div
                            className={`h-full rounded-full transition-all ${
                              isSoldOut ? 'bg-rose-500' : 'bg-indigo-600'
                            }`}
                            style={{ width: `${utilizationPct}%` }}
                          />
                        </div>

                        {avail && (
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
                            <span className="text-slate-500">
                              Public status:
                            </span>
                            <Badge variant={ticketReasonInfo.variant}>
                              {avail.is_available
                                ? 'Available for Registration'
                                : ticketReasonInfo.label}
                            </Badge>
                          </div>
                        )}

                        {effectiveRemaining < categoryRemaining && (
                          <p className="text-[11px] text-amber-700">
                            Capped by event limit ({categoryRemaining} category
                            seats left, {availability?.event_remaining ?? 0}{' '}
                            event seats left).
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Category Actions */}
                    <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={Boolean(pendingTicketAction)}
                        onClick={() =>
                          setModalState({ isOpen: true, ticket: cat })
                        }
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        Edit
                      </Button>

                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={Boolean(pendingTicketAction)}
                        onClick={() =>
                          cat.is_active
                            ? openConfirmDialog('deactivate', cat)
                            : handleActivateDirect(cat)
                        }
                      >
                        {isBusy && pendingTicketAction?.type === 'status' ? (
                          <Loader2
                            className="h-3.5 w-3.5 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <Power className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {cat.is_active ? 'Deactivate' : 'Activate'}
                      </Button>

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={Boolean(pendingTicketAction)}
                        onClick={() => openConfirmDialog('delete', cat)}
                        className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Delete
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Event Registration Settings & Open/Close Control */}
      {isLoading ? (
        <Card>
          <CardContent>
            <LoadingState label="Loading registration settings..." />
          </CardContent>
        </Card>
      ) : eventData ? (
        <EventRegistrationSettingsCard
          key={settingsCardKey}
          eventData={eventData}
          availability={availability}
          onUpdated={refreshWorkspace}
        />
      ) : null}

      <TicketCategoryModal
        isOpen={modalState.isOpen}
        eventId={eventId}
        ticket={modalState.ticket}
        onClose={() => setModalState({ isOpen: false, ticket: null })}
        onSaved={handleModalSaved}
      />

      <ConfirmDialog
        isOpen={confirmState.isOpen}
        title={
          confirmState.type === 'delete'
            ? `Delete "${confirmState.ticket?.name || ''}"?`
            : `Deactivate "${confirmState.ticket?.name || ''}"?`
        }
        description={
          confirmState.type === 'delete'
            ? 'Unused ticket categories can be permanently deleted. Categories that already have participant registrations cannot be deleted—deactivate them instead to preserve participant history.'
            : 'Inactive categories will not accept new participant registrations, while existing registrations remain completely unaffected.'
        }
        confirmLabel={
          confirmState.type === 'delete' ? 'Delete Category' : 'Deactivate'
        }
        confirmVariant="danger"
        isProcessing={Boolean(pendingTicketAction)}
        errorMessage={confirmState.error}
        onConfirm={handleConfirmAction}
        onCancel={() => {
          if (!pendingTicketAction) {
            setConfirmState({
              isOpen: false,
              type: null,
              ticket: null,
              error: '',
            })
          }
        }}
      />
    </div>
  )
}

export function TicketsManagementPage() {
  const { eventId } = useParams()
  return <TicketsWorkspace key={eventId} eventId={eventId} />
}
