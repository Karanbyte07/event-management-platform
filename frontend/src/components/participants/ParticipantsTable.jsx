import { ChevronLeft, ChevronRight, UserRound } from 'lucide-react'
import { EmptyState } from '../ui/EmptyState'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Card, CardContent } from '../ui/Card'
import { formatDateTime } from '../../utils/dateFormat'

const STATUS_VARIANTS = {
  confirmed: 'success',
  checked_in: 'info',
  pending: 'warning',
  cancelled: 'danger',
}

function getVisibleRange(total, skip, count) {
  if (!total || !count) {
    return '0'
  }
  return `${skip + 1}-${skip + count}`
}

export function ParticipantsTable({
  participants,
  total,
  skip,
  limit,
  isLoading,
  error,
  hasFilters,
  onRetry,
  onSelectParticipant,
  onPageChange,
  onClearFilters,
}) {
  return (
    <Card>
      <CardContent className="p-0">
        {error ? (
          <div className="p-5">
            <div
              role="alert"
              className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <p className="text-sm text-rose-800">{error}</p>
              <Button variant="secondary" size="sm" onClick={onRetry}>
                Retry
              </Button>
            </div>
          </div>
        ) : isLoading ? (
          <div
            role="status"
            aria-label="Loading participants"
            className="space-y-3 p-5"
          >
            {Array.from({ length: 5 }).map((_, index) => (
              <div
                key={index}
                className="h-12 animate-pulse rounded-lg bg-slate-100"
              />
            ))}
          </div>
        ) : participants.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={UserRound}
              title={hasFilters ? 'No matching participants' : 'No registrations yet'}
              description={
                hasFilters
                  ? 'Try adjusting your search or filters.'
                  : 'Participants will appear here after they register for this event.'
              }
              action={
                hasFilters ? (
                  <Button variant="secondary" size="sm" onClick={onClearFilters}>
                    Clear filters
                  </Button>
                ) : null
              }
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-[900px] w-full text-left text-sm">
                <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  <tr>
                    <th scope="col" className="px-5 py-3.5">Participant</th>
                    <th scope="col" className="px-5 py-3.5">Ticket</th>
                    <th scope="col" className="px-5 py-3.5">Registration</th>
                    <th scope="col" className="px-5 py-3.5">Registered</th>
                    <th scope="col" className="px-5 py-3.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {participants.map((participant) => (
                    <tr
                      key={participant.id}
                      className="transition-colors hover:bg-slate-50/70"
                    >
                      <td className="px-5 py-4">
                        <button
                          type="button"
                          onClick={() => onSelectParticipant(participant)}
                          className="text-left"
                        >
                          <span className="block font-medium text-indigo-700 hover:text-indigo-900 hover:underline">
                            {participant.full_name}
                          </span>
                          <span className="mt-0.5 block text-xs text-slate-500">
                            {participant.email}
                          </span>
                          {participant.phone && (
                            <span className="mt-0.5 block text-xs text-slate-400">
                              {participant.phone}
                            </span>
                          )}
                        </button>
                      </td>
                      <td className="px-5 py-4 text-slate-700">
                        {participant.ticket_category_name}
                      </td>
                      <td className="px-5 py-4">
                        <span className="block font-mono text-xs font-medium text-slate-800">
                          {participant.registration_code}
                        </span>
                        <span className="mt-1 block text-xs text-slate-400">
                          ID {participant.id}
                        </span>
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap text-slate-600">
                        {formatDateTime(participant.created_at)}
                      </td>
                      <td className="px-5 py-4">
                        <Badge variant={STATUS_VARIANTS[participant.status]}>
                          {String(participant.status || 'unknown').replaceAll('_', ' ')}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-col gap-3 border-t border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-slate-500">
                Showing {getVisibleRange(total, skip, participants.length)} of {total}
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={isLoading || skip <= 0}
                  onClick={() => onPageChange(Math.max(0, skip - limit))}
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={isLoading || skip + participants.length >= total}
                  onClick={() => onPageChange(skip + limit)}
                >
                  Next
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
