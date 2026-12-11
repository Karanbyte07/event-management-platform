import { useState } from 'react'
import axios from 'axios'
import {
  AlertCircle,
  CalendarClock,
  Loader2,
  Lock,
  LockOpen,
  Save,
  Sliders,
} from 'lucide-react'
import { extractApiErrorMessage, extractFieldErrors } from '../../services/api'
import { updateEvent } from '../../services/eventService'
import { updateRegistrationStatus } from '../../services/ticketService'
import { formatDateTime } from '../../utils/dateFormat'
import {
  buildRegistrationSettingsPayload,
  getUnavailableReasonInfo,
  mapEventToRegistrationSettingsForm,
  validateRegistrationSettingsForm,
} from '../../utils/ticketValidation'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../ui/Card'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { Input } from '../ui/Input'

export function EventRegistrationSettingsCard({
  eventData,
  availability,
  onUpdated,
}) {
  const [form, setForm] = useState(() =>
    mapEventToRegistrationSettingsForm(eventData),
  )
  const [fieldErrors, setFieldErrors] = useState({})
  const [apiError, setApiError] = useState('')
  const [statusNotice, setStatusNotice] = useState('')
  const [isSavingSettings, setIsSavingSettings] = useState(false)
  const [isTogglingOpen, setIsTogglingOpen] = useState(false)
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false)

  const totalRegistered = availability?.total_registered ?? 0
  const isCancelled = eventData?.status === 'cancelled'
  const isManuallyOpen = Boolean(eventData?.registration_open)
  const overallReasonInfo = getUnavailableReasonInfo(
    availability?.unavailable_reason,
  )

  const handleFieldChange = (field, value) => {
    setForm((prev) => ({
      ...prev,
      [field]: value,
    }))
    if (
      fieldErrors[field] ||
      (['startDate', 'startTime', 'endDate', 'endTime'].includes(field) &&
        (fieldErrors.startDate || fieldErrors.endDate))
    ) {
      setFieldErrors((prev) => {
        const next = { ...prev }
        delete next[field]
        if (['startDate', 'startTime', 'endDate', 'endTime'].includes(field)) {
          delete next.startDate
          delete next.startTime
          delete next.endDate
          delete next.endTime
        }
        return next
      })
    }
    if (apiError) setApiError('')
    if (statusNotice) setStatusNotice('')
  }

  const clearWindowBoundary = (which) => {
    if (which === 'start') {
      setForm((prev) => ({ ...prev, startDate: '', startTime: '' }))
      setFieldErrors((prev) => {
        const next = { ...prev }
        delete next.startDate
        delete next.startTime
        return next
      })
    } else {
      setForm((prev) => ({ ...prev, endDate: '', endTime: '' }))
      setFieldErrors((prev) => {
        const next = { ...prev }
        delete next.endDate
        delete next.endTime
        return next
      })
    }
    setApiError('')
    setStatusNotice('')
  }

  const handleSaveSettings = async (event) => {
    event.preventDefault()
    if (isSavingSettings || !eventData) return

    const errors = validateRegistrationSettingsForm(form, {
      totalRegistered,
      eventStartAt: eventData.start_at,
      eventEndAt: eventData.end_at,
    })
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      setApiError('')
      setStatusNotice('')
      return
    }

    const updates = buildRegistrationSettingsPayload(eventData, form)
    if (Object.keys(updates).length === 0) {
      setFieldErrors({})
      setApiError('')
      setStatusNotice('No registration settings changes to save.')
      return
    }

    setFieldErrors({})
    setApiError('')
    setStatusNotice('')
    setIsSavingSettings(true)

    try {
      await updateEvent(eventData.id, updates)
      await onUpdated('Event registration settings saved successfully.')
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 422) {
        const rawFields = extractFieldErrors(error)
        const mapped = { ...rawFields }
        if (rawFields.registration_start_at && !mapped.startDate) {
          mapped.startDate = rawFields.registration_start_at
        }
        if (rawFields.registration_end_at && !mapped.endDate) {
          mapped.endDate = rawFields.registration_end_at
        }
        setFieldErrors(mapped)
      }
      setApiError(extractApiErrorMessage(error))
    } finally {
      setIsSavingSettings(false)
    }
  }

  const performRegistrationToggle = async (nextOpen) => {
    if (isTogglingOpen || !eventData) return
    setApiError('')
    setStatusNotice('')
    setIsTogglingOpen(true)

    try {
      const resp = await updateRegistrationStatus(eventData.id, nextOpen)
      setConfirmCloseOpen(false)
      await onUpdated(
        resp.registration_open
          ? 'Manual registration acceptance opened.'
          : 'Registrations manually closed for this event.',
      )
    } catch (error) {
      setConfirmCloseOpen(false)
      setApiError(extractApiErrorMessage(error))
    } finally {
      setIsTogglingOpen(false)
    }
  }

  const handleToggleButton = () => {
    if (isTogglingOpen || isCancelled) return
    if (isManuallyOpen) {
      setConfirmCloseOpen(true)
    } else {
      performRegistrationToggle(true)
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
            <Sliders className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <CardTitle>Event Registration Settings</CardTitle>
            <CardDescription>
              Configure maximum capacity, registration window dates, and
              manual open/close state.
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        {/* Registration Status & Manual Toggle Control */}
        <div className="flex flex-col gap-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                Public Availability:
              </span>
              <Badge variant={overallReasonInfo.variant}>
                {overallReasonInfo.label}
              </Badge>
              <Badge variant={isManuallyOpen ? 'info' : 'default'}>
                {isManuallyOpen ? 'Manually Open' : 'Manually Closed'}
              </Badge>
            </div>
            <p className="text-xs text-slate-600">
              {overallReasonInfo.description}
            </p>
            {isCancelled && (
              <p className="text-xs font-medium text-rose-700">
                Cancelled events cannot reopen registrations.
              </p>
            )}
          </div>

          <Button
            type="button"
            variant={isManuallyOpen ? 'secondary' : 'primary'}
            disabled={isTogglingOpen || (!isManuallyOpen && isCancelled)}
            onClick={handleToggleButton}
            className="shrink-0"
          >
            {isTogglingOpen ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : isManuallyOpen ? (
              <Lock className="h-4 w-4" aria-hidden="true" />
            ) : (
              <LockOpen className="h-4 w-4" aria-hidden="true" />
            )}
            {isManuallyOpen ? 'Close Registration' : 'Open Registration'}
          </Button>
        </div>

        {apiError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
              aria-hidden="true"
            />
            <span>{apiError}</span>
          </div>
        )}

        {statusNotice && (
          <div
            role="status"
            className="rounded-lg border border-indigo-200 bg-indigo-50 p-3 text-xs text-indigo-900"
          >
            {statusNotice}
          </div>
        )}

        <form onSubmit={handleSaveSettings} noValidate className="space-y-5">
          <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
              <CalendarClock
                className="h-3.5 w-3.5 text-indigo-600"
                aria-hidden="true"
              />
              Event Schedule Reference:
            </span>{' '}
            {formatDateTime(eventData?.start_at)} to{' '}
            {formatDateTime(eventData?.end_at)}. Registration start must not
            exceed event start, and registration end must not exceed event end.
          </div>

          <Input
            id="settings-max-registrations"
            name="max_registrations"
            label="Maximum Event Registrations (Leave blank for Unlimited)"
            type="number"
            min={Math.max(1, totalRegistered)}
            step={1}
            value={form.max_registrations}
            error={fieldErrors.max_registrations}
            helperText={
              totalRegistered > 0
                ? `Current valid registrations: ${totalRegistered}. Leave empty for unlimited event-wide capacity (limited only by ticket categories).`
                : 'Leave empty for unlimited event-wide capacity beyond individual ticket tier limits.'
            }
            disabled={isSavingSettings}
            placeholder="Unlimited"
            onChange={(e) =>
              handleFieldChange('max_registrations', e.target.value)
            }
          />

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Registration Start Window */}
            <div className="space-y-3 rounded-xl border border-slate-200/80 p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-700">
                  Registration Start (Optional)
                </p>
                {(form.startDate || form.startTime) && (
                  <button
                    type="button"
                    disabled={isSavingSettings}
                    onClick={() => clearWindowBoundary('start')}
                    className="text-xs font-medium text-indigo-600 hover:text-indigo-500"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  id="settings-reg-start-date"
                  label="Start Date"
                  type="date"
                  value={form.startDate}
                  error={fieldErrors.startDate}
                  disabled={isSavingSettings}
                  onChange={(e) =>
                    handleFieldChange('startDate', e.target.value)
                  }
                />
                <Input
                  id="settings-reg-start-time"
                  label="Start Time"
                  type="time"
                  value={form.startTime}
                  error={fieldErrors.startTime}
                  disabled={isSavingSettings}
                  onChange={(e) =>
                    handleFieldChange('startTime', e.target.value)
                  }
                />
              </div>
            </div>

            {/* Registration End Window */}
            <div className="space-y-3 rounded-xl border border-slate-200/80 p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-700">
                  Registration End (Optional)
                </p>
                {(form.endDate || form.endTime) && (
                  <button
                    type="button"
                    disabled={isSavingSettings}
                    onClick={() => clearWindowBoundary('end')}
                    className="text-xs font-medium text-indigo-600 hover:text-indigo-500"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  id="settings-reg-end-date"
                  label="End Date"
                  type="date"
                  value={form.endDate}
                  error={fieldErrors.endDate}
                  disabled={isSavingSettings}
                  onChange={(e) =>
                    handleFieldChange('endDate', e.target.value)
                  }
                />
                <Input
                  id="settings-reg-end-time"
                  label="End Time"
                  type="time"
                  value={form.endTime}
                  error={fieldErrors.endTime}
                  disabled={isSavingSettings}
                  onChange={(e) =>
                    handleFieldChange('endTime', e.target.value)
                  }
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end border-t border-slate-100 pt-4">
            <Button type="submit" disabled={isSavingSettings}>
              {isSavingSettings ? (
                <>
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                  Saving Settings...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" aria-hidden="true" />
                  Save Registration Settings
                </>
              )}
            </Button>
          </div>
        </form>
      </CardContent>

      <ConfirmDialog
        isOpen={confirmCloseOpen}
        title="Close event registrations?"
        description="Closing registrations stops new public participant signups immediately, even if ticket seats remain and registration window dates are open. Existing participants remain preserved."
        confirmLabel="Close Registration"
        cancelLabel="Keep Open"
        confirmVariant="danger"
        isProcessing={isTogglingOpen}
        onConfirm={() => performRegistrationToggle(false)}
        onCancel={() => {
          if (!isTogglingOpen) {
            setConfirmCloseOpen(false)
          }
        }}
      />
    </Card>
  )
}
