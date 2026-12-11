import { useEffect, useState } from 'react'
import axios from 'axios'
import { AlertCircle, Loader2, Ticket, X } from 'lucide-react'
import { extractApiErrorMessage, extractFieldErrors } from '../../services/api'
import {
  createTicketCategory,
  updateTicketCategory,
} from '../../services/ticketService'
import {
  buildTicketCategoryCreatePayload,
  buildTicketCategoryUpdatePayload,
  validateTicketCategoryForm,
} from '../../utils/ticketValidation'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'

function TicketCategoryModalContent({ eventId, ticket, onClose, onSaved }) {
  const isEditMode = Boolean(ticket)

  const [name, setName] = useState(ticket?.name || '')
  const [description, setDescription] = useState(ticket?.description || '')
  const [quantity, setQuantity] = useState(
    ticket?.quantity != null ? String(ticket.quantity) : '',
  )
  const [fieldErrors, setFieldErrors] = useState({})
  const [apiError, setApiError] = useState('')
  const [infoMessage, setInfoMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !isSubmitting) {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isSubmitting, onClose])

  const handleFieldEdit = (field, value) => {
    if (field === 'name') setName(value)
    if (field === 'description') setDescription(value)
    if (field === 'quantity') setQuantity(value)

    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev }
        delete next[field]
        return next
      })
    }
    if (apiError) setApiError('')
    if (infoMessage) setInfoMessage('')
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (isSubmitting) return

    const values = { name, description, quantity }
    const errors = validateTicketCategoryForm(values, ticket)
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      setApiError('')
      return
    }

    setFieldErrors({})
    setApiError('')
    setInfoMessage('')

    if (isEditMode) {
      const updates = buildTicketCategoryUpdatePayload(ticket, values)
      if (Object.keys(updates).length === 0) {
        setInfoMessage('No changes detected. Modify a field or click Cancel.')
        return
      }

      setIsSubmitting(true)
      try {
        const updated = await updateTicketCategory(eventId, ticket.id, updates)
        onSaved(updated, `Updated ticket category "${updated.name}".`)
      } catch (error) {
        if (axios.isAxiosError(error) && error.response?.status === 422) {
          setFieldErrors(extractFieldErrors(error))
        }
        setApiError(extractApiErrorMessage(error))
      } finally {
        setIsSubmitting(false)
      }
      return
    }

    const payload = buildTicketCategoryCreatePayload(values)
    setIsSubmitting(true)
    try {
      const created = await createTicketCategory(eventId, payload)
      onSaved(created, `Created free ticket category "${created.name}".`)
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 422) {
        setFieldErrors(extractFieldErrors(error))
      }
      setApiError(extractApiErrorMessage(error))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ticket-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-[var(--shadow-elevated)]">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <Ticket className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2
                  id="ticket-modal-title"
                  className="text-base font-semibold text-slate-900"
                >
                  {isEditMode ? 'Edit Ticket Category' : 'Add Ticket Category'}
                </h2>
                <Badge variant="success">FREE</Badge>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                All event registrations are free of charge.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Close ticket modal"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
          {apiError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-900"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
                aria-hidden="true"
              />
              <span>{apiError}</span>
            </div>
          )}

          {infoMessage && (
            <div
              role="status"
              className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2.5 text-xs text-indigo-900"
            >
              {infoMessage}
            </div>
          )}

          <Input
            id="ticket-category-name"
            name="name"
            label="Category Name"
            required
            maxLength={120}
            value={name}
            error={fieldErrors.name}
            disabled={isSubmitting}
            placeholder="e.g. General Pass, Student Pass, VIP"
            onChange={(e) => handleFieldEdit('name', e.target.value)}
          />

          <div className="space-y-1.5">
            <label
              htmlFor="ticket-category-description"
              className="block text-sm font-medium text-slate-700"
            >
              Description (Optional)
            </label>
            <textarea
              id="ticket-category-description"
              name="description"
              rows={3}
              value={description}
              disabled={isSubmitting}
              placeholder="Explain eligibility or what this free ticket tier includes..."
              onChange={(e) => handleFieldEdit('description', e.target.value)}
              className="block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-50"
            />
          </div>

          <Input
            id="ticket-category-quantity"
            name="quantity"
            label="Seat Quantity"
            type="number"
            min={isEditMode ? Math.max(1, ticket.registered_count || 0) : 1}
            step={1}
            required
            value={quantity}
            error={fieldErrors.quantity}
            helperText={
              isEditMode && ticket.registered_count > 0
                ? `Minimum allowed: ${ticket.registered_count} (already registered participants).`
                : 'Total free seats available for this category.'
            }
            disabled={isSubmitting}
            placeholder="e.g. 100"
            onChange={(e) => handleFieldEdit('quantity', e.target.value)}
          />

          <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="secondary"
              disabled={isSubmitting}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                  {isEditMode ? 'Saving...' : 'Creating...'}
                </>
              ) : isEditMode ? (
                'Save Category'
              ) : (
                'Create Category'
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}

export function TicketCategoryModal({
  isOpen,
  eventId,
  ticket = null,
  onClose,
  onSaved,
}) {
  if (!isOpen) {
    return null
  }
  return (
    <TicketCategoryModalContent
      key={ticket ? `edit-ticket-${ticket.id}` : 'create-ticket'}
      eventId={eventId}
      ticket={ticket}
      onClose={onClose}
      onSaved={onSaved}
    />
  )
}
