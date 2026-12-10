export function Input({
  id,
  label,
  error,
  helperText,
  rightAdornment = null,
  className = '',
  required = false,
  ...props
}) {
  const feedbackId = id ? `${id}-feedback` : undefined
  const hasFeedback = Boolean(error || helperText)

  return (
    <div className="space-y-1.5">
      {label && (
        <label
          htmlFor={id}
          className="block text-sm font-medium text-slate-700"
        >
          {label}
          {required && (
            <span className="ml-0.5 text-rose-500" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      <div className="relative">
        <input
          id={id}
          required={required}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={hasFeedback ? feedbackId : undefined}
          className={`block w-full rounded-lg border bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-50 ${
            rightAdornment ? 'pr-10' : ''
          } ${error ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20' : 'border-slate-300'} ${className}`}
          {...props}
        />
        {rightAdornment && (
          <div className="absolute inset-y-0 right-0 flex items-center pr-2.5">
            {rightAdornment}
          </div>
        )}
      </div>
      {error ? (
        <p id={feedbackId} role="alert" className="text-xs text-rose-600">
          {error}
        </p>
      ) : helperText ? (
        <p id={feedbackId} className="text-xs text-slate-500">
          {helperText}
        </p>
      ) : null}
    </div>
  )
}
