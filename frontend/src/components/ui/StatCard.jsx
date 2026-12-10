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
        <div>
          <p className="text-sm font-medium text-slate-500">{label}</p>
          <p className="mt-1.5 text-3xl font-semibold tracking-tight text-slate-900">
            {isLoading ? '—' : value}
          </p>
        </div>
        {IconComponent && (
          <div
            className={`flex h-11 w-11 items-center justify-center rounded-xl ${accentClass}`}
          >
            <IconComponent className="h-5 w-5" aria-hidden="true" />
          </div>
        )}
      </CardContent>
    </Card>
  )
}
