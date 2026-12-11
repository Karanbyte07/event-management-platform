import { useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Lock,
  Plus,
  Trash2,
  Unlock,
} from 'lucide-react'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import {
  FIELD_TYPE_CATALOG,
  getFieldTypeMeta,
  isOptionFieldType,
  moveArrayItemByOffset,
  switchFieldTypeSafely,
} from '../../utils/registrationFormHelpers'

function OptionsEditor({ field, errors, onChangeOptions }) {
  const options = Array.isArray(field.options) ? field.options : []

  const handleOptionChange = (index, value) => {
    const next = [...options]
    next[index] = value
    onChangeOptions(next)
  }

  const handleAddOption = () => {
    onChangeOptions([...options, `Option ${options.length + 1}`])
  }

  const handleRemoveOption = (index) => {
    onChangeOptions(options.filter((_, idx) => idx !== index))
  }

  const handleMoveOption = (index, offset) => {
    onChangeOptions(moveArrayItemByOffset(options, index, offset))
  }

  return (
    <div className="space-y-3 border-t border-slate-100 pt-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-slate-700">
            Choice Options <span className="text-rose-500">*</span>
          </p>
          <p className="text-xs text-slate-500">
            Provide non-empty, unique options for participants to choose from.
          </p>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={handleAddOption}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Add Option
        </Button>
      </div>

      {errors?.options && (
        <p role="alert" className="text-xs font-medium text-rose-600">
          {errors.options}
        </p>
      )}

      {options.length === 0 ? (
        <p className="rounded-lg border border-dashed border-rose-200 bg-rose-50/40 p-3 text-xs text-rose-700">
          Add at least one option for this {getFieldTypeMeta(field.type).label}{' '}
          field.
        </p>
      ) : (
        <ul className="space-y-2">
          {options.map((opt, idx) => {
            const itemError = errors?.optionItems?.[idx]
            return (
              <li key={idx} className="space-y-1">
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    aria-label={`Option ${idx + 1}`}
                    value={opt}
                    placeholder={`Option ${idx + 1}`}
                    onChange={(e) => handleOptionChange(idx, e.target.value)}
                    aria-invalid={itemError ? 'true' : undefined}
                    className={`block w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none ${
                      itemError ? 'border-rose-300' : 'border-slate-300'
                    }`}
                  />
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleMoveOption(idx, -1)}
                    aria-label={`Move option ${idx + 1} up`}
                    title="Move option up"
                    className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-35"
                  >
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === options.length - 1}
                    onClick={() => handleMoveOption(idx, 1)}
                    aria-label={`Move option ${idx + 1} down`}
                    title="Move option down"
                    className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-35"
                  >
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={options.length <= 1}
                    onClick={() => handleRemoveOption(idx)}
                    aria-label={`Remove option ${idx + 1}`}
                    title={
                      options.length <= 1
                        ? 'At least one option is required'
                        : 'Remove option'
                    }
                    className="rounded-lg border border-slate-200 p-2 text-rose-500 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-35"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
                {itemError && (
                  <p role="alert" className="text-xs text-rose-600">
                    {itemError}
                  </p>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

export function FieldEditor({
  field,
  index,
  totalFields,
  fieldErrors,
  disabled = false,
  onChangeField,
  onMoveField,
  onDeleteField,
}) {
  const [unlockPersistedKey, setUnlockPersistedKey] = useState(false)

  if (!field) {
    return null
  }

  const meta = getFieldTypeMeta(field.type)
  const isKeyLocked = Boolean(field.isPersisted && !unlockPersistedKey)
  const canDelete = totalFields > 1

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="info">{meta.label}</Badge>
          <span className="text-xs text-slate-500">
            Field {index + 1} of {totalFields}
          </span>
          {field.required && <Badge variant="warning">Required</Badge>}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={disabled || index === 0}
            onClick={() => onMoveField(index, -1)}
            aria-label="Move selected field up"
          >
            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
            Move Up
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={disabled || index === totalFields - 1}
            onClick={() => onMoveField(index, 1)}
            aria-label="Move selected field down"
          >
            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
            Move Down
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled || !canDelete}
            title={
              canDelete
                ? 'Delete custom field'
                : 'At least one custom field is required'
            }
            onClick={() => onDeleteField(field.clientId)}
            className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Delete
          </Button>
        </div>
      </div>

      <Input
        id={`rf-label-${field.clientId}`}
        label="Field Label"
        required
        maxLength={200}
        disabled={disabled}
        value={field.label}
        error={fieldErrors?.label}
        placeholder="e.g. College / Organization"
        onChange={(e) =>
          onChangeField({ ...field, label: e.target.value })
        }
      />

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor={`rf-key-${field.clientId}`}
            className="block text-sm font-medium text-slate-700"
          >
            Field Key (Machine ID) <span className="text-rose-500">*</span>
          </label>
          {field.isPersisted && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => setUnlockPersistedKey((prev) => !prev)}
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-500"
            >
              {isKeyLocked ? (
                <>
                  <Unlock className="h-3 w-3" aria-hidden="true" />
                  Unlock key
                </>
              ) : (
                <>
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  Lock key
                </>
              )}
            </button>
          )}
        </div>
        <input
          id={`rf-key-${field.clientId}`}
          type="text"
          disabled={disabled || isKeyLocked}
          maxLength={100}
          value={field.key}
          aria-invalid={fieldErrors?.key ? 'true' : undefined}
          onChange={(e) => onChangeField({ ...field, key: e.target.value })}
          placeholder="lowercase_snake_case"
          className={`block w-full rounded-lg border px-3.5 py-2 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-600 ${
            fieldErrors?.key ? 'border-rose-300' : 'border-slate-300 bg-white'
          }`}
        />
        {fieldErrors?.key ? (
          <p role="alert" className="text-xs text-rose-600">
            {fieldErrors.key}
          </p>
        ) : (
          <p className="text-xs text-slate-500">
            {isKeyLocked
              ? 'Key is locked to avoid disconnecting previously stored participant answers.'
              : 'Lowercase snake_case (a-z, 0-9, _). Reserved keys full_name, email, and phone are disallowed.'}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label
            htmlFor={`rf-type-${field.clientId}`}
            className="block text-sm font-medium text-slate-700"
          >
            Field Type <span className="text-rose-500">*</span>
          </label>
          <select
            id={`rf-type-${field.clientId}`}
            value={field.type}
            disabled={disabled}
            onChange={(e) =>
              onChangeField(switchFieldTypeSafely(field, e.target.value))
            }
            className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
          >
            {FIELD_TYPE_CATALOG.map((item) => (
              <option key={item.type} value={item.type}>
                {item.label} ({item.type})
              </option>
            ))}
          </select>
          {fieldErrors?.type && (
            <p role="alert" className="text-xs text-rose-600">
              {fieldErrors.type}
            </p>
          )}
        </div>

        <div className="flex items-end pb-1">
          <label className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2">
            <span className="text-sm font-medium text-slate-700">
              Required Field
            </span>
            <input
              type="checkbox"
              checked={Boolean(field.required)}
              disabled={disabled}
              onChange={(e) =>
                onChangeField({ ...field, required: e.target.checked })
              }
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
          </label>
        </div>
      </div>

      {meta.supportsPlaceholder && (
        <Input
          id={`rf-placeholder-${field.clientId}`}
          label="Placeholder (Optional)"
          maxLength={200}
          disabled={disabled}
          value={field.placeholder || ''}
          error={fieldErrors?.placeholder}
          placeholder={
            field.type === 'dropdown'
              ? 'e.g. Select an option...'
              : 'e.g. Enter your answer...'
          }
          onChange={(e) =>
            onChangeField({ ...field, placeholder: e.target.value })
          }
        />
      )}

      {isOptionFieldType(field.type) && (
        <OptionsEditor
          field={field}
          errors={fieldErrors}
          onChangeOptions={(nextOptions) =>
            onChangeField({
              ...field,
              options: nextOptions,
              _stashedOptions: nextOptions,
            })
          }
        />
      )}
    </div>
  )
}
