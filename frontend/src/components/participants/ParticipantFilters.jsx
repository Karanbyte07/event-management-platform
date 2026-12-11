import { RotateCcw, Search } from 'lucide-react'
import { Input } from '../ui/Input'

export function ParticipantFilters({
  filters,
  ticketCategories,
  onChange,
  onReset,
}) {
  const hasFilters = Object.values(filters).some((value) =>
    String(value ?? '').trim(),
  )

  return (
    <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4 md:grid-cols-2 xl:grid-cols-5">
      <div className="md:col-span-2 xl:col-span-2">
        <Input
          id="participant-search"
          label="Search participants"
          type="search"
          maxLength={255}
          value={filters.search}
          placeholder="Name, email, or phone"
          rightAdornment={<Search className="h-4 w-4 text-slate-400" />}
          onChange={(event) => onChange('search', event.target.value)}
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="participant-ticket-filter"
          className="block text-sm font-medium text-slate-700"
        >
          Ticket category
        </label>
        <select
          id="participant-ticket-filter"
          value={filters.ticketCategoryId}
          onChange={(event) =>
            onChange('ticketCategoryId', event.target.value)
          }
          className="block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
        >
          <option value="">All categories</option>
          {ticketCategories.map((ticket) => (
            <option key={ticket.id} value={ticket.id}>
              {ticket.name}
            </option>
          ))}
        </select>
      </div>

      <Input
        id="participant-registered-from"
        label="Registered from"
        type="date"
        value={filters.registeredFrom}
        onChange={(event) => onChange('registeredFrom', event.target.value)}
      />

      <Input
        id="participant-registered-to"
        label="Registered to"
        type="date"
        value={filters.registeredTo}
        onChange={(event) => onChange('registeredTo', event.target.value)}
      />

      <div className="flex items-end md:col-span-2 xl:col-span-5">
        <button
          type="button"
          onClick={onReset}
          disabled={!hasFilters}
          className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-white hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          Clear filters
        </button>
      </div>
    </div>
  )
}
