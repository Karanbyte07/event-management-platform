import { AlertCircle, RefreshCw } from 'lucide-react'
import { Button } from '../ui/Button'

export function ErrorState({
  title = 'Unable to load data',
  message,
  onRetry,
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-start justify-between gap-4 rounded-xl border border-rose-200 bg-rose-50 px-5 py-4 sm:flex-row sm:items-center"
    >
      <div className="flex items-start gap-3">
        <AlertCircle
          className="mt-0.5 h-5 w-5 shrink-0 text-rose-600"
          aria-hidden="true"
        />
        <div>
          <p className="text-sm font-semibold text-rose-900">{title}</p>
          {message && (
            <p className="mt-0.5 text-sm text-rose-700">{message}</p>
          )}
        </div>
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Retry
        </Button>
      )}
    </div>
  )
}
