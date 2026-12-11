import { ArrowLeft, CalendarCheck2, CheckCircle2, Mail, Ticket } from 'lucide-react'
import { formatDateTime } from '../../utils/dateFormat'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Card, CardContent } from '../ui/Card'

export function RegistrationSuccess({
  confirmation,
  primaryColor = '#4F46E5',
  onReturnToEvent,
}) {
  if (!confirmation) {
    return null
  }

  return (
    <div className="mx-auto max-w-xl py-8">
      <Card>
        <CardContent className="space-y-6 p-6 sm:p-8">
          <div className="text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
            </div>
            <Badge variant="success">Registration Confirmed</Badge>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
              You&apos;re registered!
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              Your free spot for{' '}
              <span className="font-semibold text-slate-900">
                {confirmation.event_name}
              </span>{' '}
              has been confirmed.
            </p>
          </div>

          <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-4 text-center">
            <p className="text-xs font-semibold tracking-wider text-indigo-700 uppercase">
              Unique Registration Code
            </p>
            <p
              className="mt-1.5 font-mono text-2xl font-bold tracking-wide text-slate-900"
              style={{ color: primaryColor }}
            >
              {confirmation.registration_code}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Keep this code for event check-in.
            </p>
          </div>

          <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200/80 bg-slate-50/50 px-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 py-3">
              <dt className="text-slate-500">Participant</dt>
              <dd className="font-semibold text-slate-900">
                {confirmation.participant_name}
              </dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 py-3">
              <dt className="text-slate-500">Event</dt>
              <dd className="font-medium text-slate-900">
                {confirmation.event_name}
              </dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 py-3">
              <dt className="inline-flex items-center gap-1.5 text-slate-500">
                <Ticket className="h-4 w-4 text-slate-400" aria-hidden="true" />
                Ticket Category
              </dt>
              <dd>
                <Badge variant="info">
                  {confirmation.ticket_category_name} (FREE)
                </Badge>
              </dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 py-3">
              <dt className="inline-flex items-center gap-1.5 text-slate-500">
                <CalendarCheck2
                  className="h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
                Registered On
              </dt>
              <dd className="font-medium text-slate-900">
                {formatDateTime(confirmation.registered_at)}
              </dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 py-3">
              <dt className="inline-flex items-center gap-1.5 text-slate-500">
                <Mail className="h-4 w-4 text-slate-400" aria-hidden="true" />
                Confirmation Email
              </dt>
              <dd className="font-medium text-slate-900">
                {confirmation.participant_email}
              </dd>
            </div>
          </dl>

          <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Button
              type="button"
              onClick={onReturnToEvent}
              className="w-full sm:w-auto"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Event Page
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
