import { CheckCircle2, Ticket } from 'lucide-react'
import { Badge } from '../ui/Badge'

export function PublicTicketSelection({
  tickets,
  selectedTicketId,
  eventRemaining,
  error,
  disabled = false,
  primaryColor = '#4F46E5',
  onSelectTicket,
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <Ticket className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            Select a Ticket Category
          </h3>
          <p className="text-xs text-slate-500">
            Choose an available free ticket category to continue.
          </p>
        </div>
        {eventRemaining != null && (
          <Badge variant={eventRemaining <= 5 ? 'warning' : 'info'}>
            {eventRemaining} event {eventRemaining === 1 ? 'seat' : 'seats'} left
          </Badge>
        )}
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
        >
          {error}
        </p>
      )}

      {!Array.isArray(tickets) || tickets.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-sm text-slate-500">
          No ticket categories are available for this event.
        </p>
      ) : (
        <div
          role="radiogroup"
          aria-label="Available ticket categories"
          className="grid grid-cols-1 gap-3 sm:grid-cols-2"
        >
          {tickets.map((ticket) => {
            const isEligible = Boolean(ticket.is_available)
            const isSelected =
              isEligible && Number(selectedTicketId) === Number(ticket.id)

            return (
              <label
                key={ticket.id}
                className={`relative flex flex-col justify-between gap-3 rounded-xl border p-4 transition-colors ${
                  !isEligible
                    ? 'cursor-not-allowed border-slate-200 bg-slate-50/80 opacity-65'
                    : isSelected
                      ? 'cursor-pointer border-indigo-600 bg-indigo-50/40 ring-2 ring-indigo-500/20'
                      : 'cursor-pointer border-slate-200 bg-white hover:border-slate-300'
                }`}
                style={
                  isSelected
                    ? { borderColor: primaryColor }
                    : undefined
                }
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <input
                      type="radio"
                      name="ticket_category_id"
                      value={ticket.id}
                      checked={isSelected}
                      disabled={disabled || !isEligible}
                      onChange={() => onSelectTicket(ticket.id)}
                      className="mt-1 h-4 w-4 text-indigo-600 focus:ring-indigo-500"
                    />
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          {ticket.name}
                        </span>
                        <Badge variant="success">FREE</Badge>
                      </div>
                      {ticket.description && (
                        <p className="text-xs text-slate-600">
                          {ticket.description}
                        </p>
                      )}
                    </div>
                  </div>

                  {isSelected && (
                    <CheckCircle2
                      className="h-4 w-4 shrink-0"
                      style={{ color: primaryColor }}
                      aria-hidden="true"
                    />
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs">
                  <span className="text-slate-500">
                    {ticket.remaining_seats} of {ticket.quantity} seats remaining
                  </span>
                  {isEligible ? (
                    <Badge variant="info">Available</Badge>
                  ) : (
                    <Badge variant="danger">Sold Out</Badge>
                  )}
                </div>
              </label>
            )
          })}
        </div>
      )}
    </div>
  )
}
