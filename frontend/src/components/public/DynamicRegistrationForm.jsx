import { AlertCircle, Loader2, Send } from 'lucide-react'
import { STANDARD_PARTICIPANT_FIELDS } from '../../utils/registrationFormHelpers'
import { Input } from '../ui/Input'

function DynamicFieldControl({
  field,
  value,
  error,
  disabled,
  onChange,
}) {
  const inputId = `reg-custom-${field.key}`
  const feedbackId = `${inputId}-feedback`

  const renderLabel = () => (
    <div className="space-y-1">
      <label htmlFor={inputId} className="block text-sm font-medium text-slate-700">
        {field.label}
        {field.required && (
          <span className="ml-0.5 text-rose-500" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {field.description && (
        <p className="text-xs text-slate-500">{field.description}</p>
      )}
    </div>
  )

  const renderError = () =>
    error ? (
      <p id={feedbackId} role="alert" className="text-xs text-rose-600">
        {error}
      </p>
    ) : null

  const baseControlClasses = `block w-full rounded-lg border bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-50 ${
    error ? 'border-rose-300' : 'border-slate-300'
  }`

  if (field.type === 'long_text') {
    return (
      <div className="space-y-1.5">
        {renderLabel()}
        <textarea
          id={inputId}
          name={field.key}
          rows={3}
          required={field.required}
          disabled={disabled}
          value={String(value ?? '')}
          placeholder={field.placeholder || ''}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? feedbackId : undefined}
          onChange={(e) => onChange(field.key, e.target.value)}
          className={baseControlClasses}
        />
        {renderError()}
      </div>
    )
  }

  if (field.type === 'dropdown') {
    const opts = Array.isArray(field.options) ? field.options : []
    return (
      <div className="space-y-1.5">
        {renderLabel()}
        <select
          id={inputId}
          name={field.key}
          required={field.required}
          disabled={disabled}
          value={String(value ?? '')}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? feedbackId : undefined}
          onChange={(e) => onChange(field.key, e.target.value)}
          className={baseControlClasses}
        >
          <option value="">{field.placeholder || 'Select an option...'}</option>
          {opts.map((opt, idx) => (
            <option key={`${opt}-${idx}`} value={opt}>
              {opt}
            </option>
          ))}
        </select>
        {renderError()}
      </div>
    )
  }

  if (field.type === 'radio') {
    const opts = Array.isArray(field.options) ? field.options : []
    return (
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-slate-700">
          {field.label}
          {field.required && (
            <span className="ml-0.5 text-rose-500" aria-hidden="true">
              *
            </span>
          )}
        </legend>
        <div className="space-y-2">
          {opts.map((opt, idx) => (
            <label
              key={`${opt}-${idx}`}
              className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm text-slate-800 hover:bg-slate-50"
            >
              <input
                type="radio"
                name={`reg-custom-${field.key}`}
                value={opt}
                checked={value === opt}
                disabled={disabled}
                onChange={(e) => onChange(field.key, e.target.value)}
                className="h-4 w-4 text-indigo-600 focus:ring-indigo-500"
              />
              <span>{opt}</span>
            </label>
          ))}
        </div>
        {renderError()}
      </fieldset>
    )
  }

  if (field.type === 'checkbox') {
    const opts = Array.isArray(field.options) ? field.options : []
    const selectedList = Array.isArray(value) ? value : []
    const handleToggleOption = (opt, checked) => {
      if (checked) {
        if (!selectedList.includes(opt)) {
          onChange(field.key, [...selectedList, opt])
        }
      } else {
        onChange(
          field.key,
          selectedList.filter((item) => item !== opt),
        )
      }
    }

    return (
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-slate-700">
          {field.label}
          {field.required && (
            <span className="ml-0.5 text-rose-500" aria-hidden="true">
              *
            </span>
          )}
        </legend>
        <div className="space-y-2">
          {opts.map((opt, idx) => (
            <label
              key={`${opt}-${idx}`}
              className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm text-slate-800 hover:bg-slate-50"
            >
              <input
                type="checkbox"
                name={`reg-custom-${field.key}`}
                value={opt}
                checked={selectedList.includes(opt)}
                disabled={disabled}
                onChange={(e) => handleToggleOption(opt, e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>{opt}</span>
            </label>
          ))}
        </div>
        {renderError()}
      </fieldset>
    )
  }

  const inputType =
    field.type === 'email'
      ? 'email'
      : field.type === 'phone'
        ? 'tel'
        : field.type === 'number'
          ? 'number'
          : field.type === 'date'
            ? 'date'
            : 'text'

  return (
    <Input
      id={inputId}
      name={field.key}
      label={field.label}
      type={inputType}
      step={field.type === 'number' ? 'any' : undefined}
      required={field.required}
      disabled={disabled}
      value={String(value ?? '')}
      error={error}
      helperText={field.description}
      placeholder={field.placeholder || ''}
      onChange={(e) => onChange(field.key, e.target.value)}
    />
  )
}

export function DynamicRegistrationForm({
  registrationForm,
  answers,
  fieldErrors,
  submitError,
  isSubmitting = false,
  primaryColor = '#4F46E5',
  onChangeAnswer,
  onSubmit,
}) {
  const customFields = registrationForm?.fields_json || []

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      {submitError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-900"
        >
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
            aria-hidden="true"
          />
          <span>{submitError}</span>
        </div>
      )}

      {/* Standard Participant Identity Fields */}
      <div className="space-y-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 sm:p-5">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Participant Details
          </h3>
          <p className="text-xs text-slate-500">
            Your name and email identify your registration and confirmation
            pass.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {STANDARD_PARTICIPANT_FIELDS.map((std, idx) => (
            <div
              key={std.key}
              className={idx === 0 ? 'sm:col-span-2' : undefined}
            >
              <Input
                id={`reg-std-${std.key}`}
                name={std.key}
                label={std.label}
                type={
                  std.type === 'email'
                    ? 'email'
                    : std.type === 'phone'
                      ? 'tel'
                      : 'text'
                }
                autoComplete={
                  std.key === 'full_name'
                    ? 'name'
                    : std.key === 'email'
                      ? 'email'
                      : 'tel'
                }
                required={std.required}
                disabled={isSubmitting}
                value={String(answers?.[std.key] ?? '')}
                error={fieldErrors?.[std.key]}
                helperText={std.description}
                placeholder={std.placeholder}
                onChange={(e) => onChangeAnswer(std.key, e.target.value)}
              />
            </div>
          ))}
        </div>
      </div>

      {/* Dynamic Form Custom Fields */}
      {customFields.length > 0 && (
        <div className="space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">
            {registrationForm?.title || 'Event Registration Questions'}
          </h3>
          <div className="space-y-4">
            {customFields.map((field) => (
              <DynamicFieldControl
                key={field.key}
                field={field}
                value={answers?.[field.key]}
                error={fieldErrors?.[field.key]}
                disabled={isSubmitting}
                onChange={onChangeAnswer}
              />
            ))}
          </div>
        </div>
      )}

      <div className="border-t border-slate-100 pt-4">
        <button
          type="submit"
          disabled={isSubmitting}
          style={{ backgroundColor: primaryColor }}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white shadow-xs transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Completing Registration...
            </>
          ) : (
            <>
              <Send className="h-4 w-4" aria-hidden="true" />
              Complete Free Registration
            </>
          )}
        </button>
      </div>
    </form>
  )
}
