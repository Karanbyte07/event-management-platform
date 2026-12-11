import { CalendarClock, Ticket, Users, UsersRound } from 'lucide-react'
import { formatDateTime } from '../../utils/dateFormat'
import { getUnavailableReasonInfo } from '../../utils/ticketValidation'
import { Badge } from '../ui/Badge'
import { StatCard } from '../ui/StatCard'

export function ParticipantStats({
  analytics,
  availability,
  isLoading,
}) {
  const statusInfo = getUnavailableReasonInfo(
    availability?.unavailable_reason,
  )
  const eventCapacity = analytics?.event_capacity
  const availableTicketCount =
    availability?.tickets?.filter((ticket) => ticket.is_available).length ?? 0
  const ticketCount = availability?.tickets?.length ?? 0

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total registrations"
          value={analytics?.total_registrations}
          icon={Users}
          isLoading={isLoading}
        />
        <StatCard
          label="Ticket categories"
          value={analytics?.total_ticket_categories}
          icon={Ticket}
          isLoading={isLoading}
        />
        <StatCard
          label="Allocated ticket seats"
          value={analytics?.total_allocated_seats}
          icon={UsersRound}
          isLoading={isLoading}
        />
        <StatCard
          label="Event seats remaining"
          value={
            eventCapacity == null
              ? 'Unlimited'
              : (analytics?.event_remaining_seats ?? 0)
          }
          icon={CalendarClock}
          isLoading={isLoading}
        />
      </div>

      {availability && (
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-slate-800">
                Event registration window
              </span>
              <Badge
                variant={availability.is_registration_open ? 'success' : 'warning'}
              >
                {availability.is_registration_open ? 'Window open' : 'Window closed'}
              </Badge>
              <Badge variant={availability.registration_open ? 'info' : 'default'}>
                {availability.registration_open ? 'Manual switch open' : 'Manual switch closed'}
              </Badge>
            </div>
            <p className="text-xs text-slate-500">{statusInfo.description}</p>
            <p className="text-xs text-slate-500">
              Ticket categories currently accepting registrations:{' '}
              {availableTicketCount} of {ticketCount}
            </p>
            <p className="text-xs text-slate-500">
              Registration window:{' '}
              {availability.registration_start_at
                ? formatDateTime(availability.registration_start_at)
                : 'No start date'}{' '}
              –{' '}
              {availability.registration_end_at
                ? formatDateTime(availability.registration_end_at)
                : 'No end date'}
            </p>
          </div>
          <p className="text-xs text-slate-500">
            Total event cap:{' '}
            <span className="font-medium text-slate-700">
              {eventCapacity == null ? 'Unlimited' : eventCapacity}
            </span>
          </p>
        </div>
      )}
    </div>
  )
}
