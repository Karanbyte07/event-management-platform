import { Card, CardContent } from './Card'

export function StatCard({
  label,
  value,
  icon,
  isLoading = false,
  accentClass = 'bg-indigo-50 text-indigo-600',
}) {
  const IconComponent = icon
  return (
    <Card>
      <CardContent className="flex items-center justify-between p-5">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-500">{label}</p>
          {isLoading ? (
            <div
              role="status"
              aria-label={`Loading ${label}`}
              className="mt-2 h-8 w-20 animate-pulse rounded-md bg-slate-200"
            />
          ) : (
            <p className="mt-1.5 text-3xl font-semibold tracking-tight text-slate-900">
              {value ?? '—'}
            </p>
          )}
        </div>
        {IconComponent && (
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${accentClass}`}
          >
            <IconComponent className="h-5 w-5" aria-hidden="true" />
          </div>
        )}
      </CardContent>
    </Card>
  )
}
