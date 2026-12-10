import { Loader2 } from 'lucide-react'

export function LoadingState({ label = 'Loading...', fullHeight = false }) {
  return (
    <div
      className={`flex flex-col items-center justify-center gap-2.5 text-slate-500 ${
        fullHeight ? 'min-h-[16rem] py-12' : 'py-8'
      }`}
      role="status"
      aria-live="polite"
    >
      <Loader2
        className="h-6 w-6 animate-spin text-indigo-600"
        aria-hidden="true"
      />
      {label && <span className="text-sm font-medium">{label}</span>}
    </div>
  )
}
