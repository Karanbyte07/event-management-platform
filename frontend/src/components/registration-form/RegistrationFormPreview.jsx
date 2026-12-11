import { ClipboardList, Lock } from 'lucide-react'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { STANDARD_PARTICIPANT_FIELDS } from '../../utils/registrationFormHelpers'

function PreviewInputControl({ field }) {
  const controlId = `preview-field-${field.key}`
  const commonClasses =
    'block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none'

  switch (field.type) {
    case 'long_text':
      return (
        <textarea
          id={controlId}
          rows={3}
          placeholder={field.placeholder || ''}
          className={commonClasses}
        />
      )
    case 'email':
      return (
        <input
          id={controlId}
          type="email"
          placeholder={field.placeholder || 'name@example.com'}
          className={commonClasses}
        />
      )
    case 'phone':
      return (
        <input
          id={controlId}
          type="tel"
          placeholder={field.placeholder || '+91 9876543210'}
          className={commonClasses}
        />
      )
    case 'number':
      return (
        <input
          id={controlId}
          type="number"
          placeholder={field.placeholder || '0'}
          className={commonClasses}
        />
      )
    case 'dropdown': {
      const opts = Array.isArray(field.options) ? field.options : []
      return (
        <select id={controlId} defaultValue="" className={commonClasses}>
          <option value="" disabled>
            {field.placeholder || 'Select an option...'}
          </option>
          {opts.map((opt, idx) => (
            <option key={`${opt}-${idx}`} value={opt}>
              {opt || `Option ${idx + 1}`}
            </option>
          ))}
        </select>
      )
    }
    case 'radio': {
      const opts = Array.isArray(field.options) ? field.options : []
      return (
        <fieldset className="space-y-2">
          <legend className="sr-only">{field.label}</legend>
          {opts.map((opt, idx) => (
            <label
              key={`${opt}-${idx}`}
              className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm text-slate-800"
            >
              <input
                type="radio"
                name={controlId}
                value={opt}
                className="h-4 w-4 text-indigo-600 focus:ring-indigo-500"
              />
              <span>{opt || `Option ${idx + 1}`}</span>
            </label>
          ))}
        </fieldset>
      )
    }
    case 'checkbox': {
      const opts = Array.isArray(field.options) ? field.options : []
      return (
        <fieldset className="space-y-2">
          <legend className="sr-only">{field.label}</legend>
          {opts.map((opt, idx) => (
            <label
              key={`${opt}-${idx}`}
              className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm text-slate-800"
            >
              <input
                type="checkbox"
                name={controlId}
                value={opt}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>{opt || `Option ${idx + 1}`}</span>
            </label>
          ))}
        </fieldset>
      )
    }
    case 'date':
      return <input id={controlId} type="date" className={commonClasses} />
    case 'short_text':
    default:
      return (
        <input
          id={controlId}
          type="text"
          placeholder={field.placeholder || ''}
          className={commonClasses}
        />
      )
  }
}

export function RegistrationFormPreview({
  event,
  draft,
  isFullPreview = false,
}) {
  const fields = Array.isArray(draft?.fields) ? draft.fields : []

  return (
    <div
      className={`rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 ${
        isFullPreview ? 'mx-auto max-w-2xl shadow-md' : ''
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-indigo-600">
            <ClipboardList className="h-4 w-4" aria-hidden="true" />
            <span>{event?.name || 'Event Registration'}</span>
          </div>
          <h2 className="text-lg font-semibold text-slate-900">
            {draft?.title?.trim() || 'Untitled Registration Form'}
          </h2>
        </div>
        <Badge variant={draft?.is_active ? 'success' : 'warning'}>
          {draft?.is_active ? 'Active' : 'Inactive'}
        </Badge>
      </div>

      <form
        onSubmit={(eventSubmit) => eventSubmit.preventDefault()}
        className="mt-5 space-y-5"
        noValidate
      >
        {/* Reserved Standard Participant Fields */}
        <div className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
          <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-slate-500 uppercase">
            <Lock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            Standard Participant Information
          </p>
          <div className="space-y-3">
            {STANDARD_PARTICIPANT_FIELDS.map((std) => (
              <div key={std.key} className="space-y-1.5">
                <label
                  htmlFor={`preview-std-${std.key}`}
                  className="block text-sm font-medium text-slate-700"
                >
                  {std.label}
                  {std.required && (
                    <span className="ml-0.5 text-rose-500" aria-hidden="true">
                      *
                    </span>
                  )}
                </label>
                <input
                  id={`preview-std-${std.key}`}
                  type={
                    std.type === 'email'
                      ? 'email'
                      : std.type === 'phone'
                        ? 'tel'
                        : 'text'
                  }
                  placeholder={std.placeholder}
                  className="block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Custom Dynamic Fields */}
        <div className="space-y-4">
          <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
            Additional Registration Questions ({fields.length})
          </p>

          {fields.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
              Add custom questions from the left panel to preview them here.
            </p>
          ) : (
            fields.map((field) => (
              <div key={field.clientId} className="space-y-1.5">
                <label
                  htmlFor={`preview-field-${field.key}`}
                  className="block text-sm font-medium text-slate-700"
                >
                  {field.label?.trim() || 'Untitled Field'}
                  {field.required && (
                    <span className="ml-0.5 text-rose-500" aria-hidden="true">
                      *
                    </span>
                  )}
                </label>
                <PreviewInputControl field={field} />
              </div>
            ))
          )}
        </div>

        <div className="border-t border-slate-100 pt-4">
          <Button type="submit" className="w-full" disabled>
            Submit Registration (Preview Only)
          </Button>
        </div>
      </form>
    </div>
  )
}
