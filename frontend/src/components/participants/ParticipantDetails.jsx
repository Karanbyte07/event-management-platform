import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { extractApiErrorMessage } from '../../services/api'
import { isRequestCanceled } from '../../services/dashboardService'
import { getParticipantDetails } from '../../services/participantService'
import { formatDateTime } from '../../utils/dateFormat'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'

const STATUS_VARIANTS = {
  confirmed: 'success',
  checked_in: 'info',
  pending: 'warning',
  cancelled: 'danger',
}

function formatAnswer(value) {
  if (value == null || value === '') {
    return '—'
  }
  if (Array.isArray(value)) {
    return value.length ? value.join(', ') : '—'
  }
  if (typeof value === 'object') {
    return JSON.stringify(value)
  }
  return String(value)
}

export function ParticipantDetails({ eventId, participant, onClose }) {
  const [detail, setDetail] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!participant) return undefined

    const controller = new AbortController()

    getParticipantDetails(eventId, participant.id, {
      signal: controller.signal,
    })
      .then(setDetail)
      .catch((requestError) => {
        if (!controller.signal.aborted && !isRequestCanceled(requestError)) {
          setError(extractApiErrorMessage(requestError))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      })

    return () => controller.abort()
  }, [eventId, participant])

  if (!participant) {
    return null
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 sm:items-center sm:p-5"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="participant-details-title"
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl"
      >
        <header className="sticky top-0 flex items-start justify-between gap-4 border-b border-slate-100 bg-white px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2
              id="participant-details-title"
              className="truncate text-lg font-semibold text-slate-900"
            >
              {participant.full_name}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Registration details and submitted answers
            </p>
          </div>
          <button
            type="button"
            aria-label="Close participant details"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        <div className="space-y-6 p-5 sm:p-6">
          {isLoading ? (
            <div role="status" className="space-y-3">
              <div className="h-20 animate-pulse rounded-xl bg-slate-100" />
              <div className="h-28 animate-pulse rounded-xl bg-slate-100" />
            </div>
          ) : error ? (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
            >
              {error}
            </div>
          ) : detail ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-medium text-slate-900">{detail.event.name}</p>
                  <p className="mt-1 text-sm text-slate-500">
                    {detail.ticket_category_name}
                  </p>
                </div>
                <Badge variant={STATUS_VARIANTS[detail.status]}>
                  {String(detail.status || 'unknown').replaceAll('_', ' ')}
                </Badge>
              </div>

              <dl className="grid grid-cols-1 gap-x-6 gap-y-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-medium text-slate-500">Email</dt>
                  <dd className="mt-1 break-all text-sm text-slate-900">{detail.email}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-500">Phone</dt>
                  <dd className="mt-1 text-sm text-slate-900">{detail.phone || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-500">Registration ID</dt>
                  <dd className="mt-1 font-mono text-sm text-slate-900">
                    {detail.registration_code} (ID {detail.id})
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-500">Registered</dt>
                  <dd className="mt-1 text-sm text-slate-900">
                    {formatDateTime(detail.created_at)}
                  </dd>
                </div>
              </dl>

              <div>
                <h3 className="mb-3 text-sm font-semibold text-slate-900">
                  Registration answers
                </h3>
                {detail.answers?.length ? (
                  <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 px-4">
                    {detail.answers.map((answer) => (
                      <div key={answer.field_key} className="grid gap-1 py-3 sm:grid-cols-2 sm:gap-4">
                        <dt className="text-sm font-medium text-slate-600">
                          {answer.field_label || answer.field_key}
                        </dt>
                        <dd className="break-words text-sm text-slate-900">
                          {formatAnswer(answer.answer_value)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                ) : (
                  <p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500">
                    No custom answers were submitted.
                  </p>
                )}
              </div>
            </>
          ) : null}

          <div className="flex justify-end border-t border-slate-100 pt-4">
            <Button type="button" variant="secondary" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      </section>
    </div>
  )
}
