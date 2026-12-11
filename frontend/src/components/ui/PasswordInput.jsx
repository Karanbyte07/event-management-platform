import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Input } from './Input'

export function PasswordInput({
  id,
  label,
  error,
  helperText,
  required = false,
  ...props
}) {
  const [isVisible, setIsVisible] = useState(false)

  return (
    <Input
      id={id}
      label={label}
      type={isVisible ? 'text' : 'password'}
      error={error}
      helperText={helperText}
      required={required}
      rightAdornment={
        <button
          type="button"
          onClick={() => setIsVisible((prev) => !prev)}
          aria-label={isVisible ? `Hide ${label || 'password'}` : `Show ${label || 'password'}`}
          aria-pressed={isVisible}
          className="rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
        >
          {isVisible ? (
            <EyeOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Eye className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      }
      {...props}
    />
  )
}
