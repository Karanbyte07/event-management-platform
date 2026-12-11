import { Clock, Lock, TicketX } from 'lucide-react'
import { getPublicUnavailableInfo } from '../../utils/publicRegistrationHelpers'
import { Badge } from '../ui/Badge'

function renderStatusIcon(reason) {
  if (
    reason === 'registration_not_started' ||
    reason === 'registration_deadline_passed'
  ) {
    return <Clock className="h-6 w-6" aria-hidden="true" />
  }
  if (
    reason === 'event_capacity_reached' ||
    reason === 'ticket_category_sold_out' ||
    reason === 'no_active_tickets'
  ) {
    return <TicketX className="h-6 w-6" aria-hidden="true" />
  }
  return <Lock className="h-6 w-6" aria-hidden="true" />
}

export function RegistrationClosed({ unavailableReason }) {
  const info = getPublicUnavailableInfo(unavailableReason)

  return (
    <div
      role="status"
      className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50/80 px-6 py-10 text-center"
    >
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-200/70 text-slate-700">
        {renderStatusIcon(unavailableReason)}
      </div>
      <Badge variant={info.variant}>{info.title}</Badge>
      <h3 className="mt-3 text-base font-semibold text-slate-900">
        {info.title}
      </h3>
      <p className="mt-1.5 max-w-md text-sm text-slate-600">{info.message}</p>
    </div>
  )
}
