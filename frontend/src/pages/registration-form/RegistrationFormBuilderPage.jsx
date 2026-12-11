import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import axios from 'axios'
import {
  AlertCircle,
  AlignLeft,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Calendar,
  CheckCircle2,
  CheckSquare,
  ChevronDownSquare,
  CircleDot,
  ClipboardList,
  Eye,
  Hash,
  Loader2,
  Lock,
  Mail,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Pencil,
  Phone,
  Plus,
  Power,
  Save,
  Trash2,
  Type,
  X,
} from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ErrorState } from '../../components/common/ErrorState'
import { LoadingState } from '../../components/common/LoadingState'
import { PageHeader } from '../../components/common/PageHeader'
import { FieldEditor } from '../../components/registration-form/FieldEditor'
import { RegistrationFormPreview } from '../../components/registration-form/RegistrationFormPreview'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card, CardContent } from '../../components/ui/Card'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { EmptyState } from '../../components/ui/EmptyState'
import { Input } from '../../components/ui/Input'
import { extractApiErrorMessage } from '../../services/api'
import { isRequestCanceled } from '../../services/dashboardService'
import { getEventById } from '../../services/eventService'
import {
  createRegistrationForm,
  getRegistrationForm,
  updateRegistrationForm,
  updateRegistrationFormStatus,
} from '../../services/registrationFormService'
import {
  FIELD_TYPE_CATALOG,
  STANDARD_PARTICIPANT_FIELDS,
  buildRegistrationFormPayload,
  createCustomField,
  createInitialStarterField,
  getFieldTypeMeta,
  hasRegistrationFormChanges,
  hydrateRegistrationForm,
  mapRegistrationFormBackendErrors,
  moveArrayItemByOffset,
  serializeFieldDefinition,
  validateRegistrationFormDraft,
} from '../../utils/registrationFormHelpers'

const FIELD_TYPE_ICONS = {
  short_text: Type,
  long_text: AlignLeft,
  email: Mail,
  phone: Phone,
  number: Hash,
  dropdown: ChevronDownSquare,
  radio: CircleDot,
  checkbox: CheckSquare,
  date: Calendar,
}

const EMPTY_VALIDATION = {
  hasErrors: false,
  title: '',
  form: '',
  fields: {},
}

function FormBuilderWorkspace({ eventId }) {
  const navigate = useNavigate()

  const [eventData, setEventData] = useState(null)
  const [savedForm, setSavedForm] = useState(null)
  const [draftForm, setDraftForm] = useState(null)
  const [formNotInitialized, setFormNotInitialized] = useState(false)
  const [initialFormTitle, setInitialFormTitle] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [isCreating, setIsCreating] = useState(false)
  const [createError, setCreateError] = useState('')

  const [selectedClientId, setSelectedClientId] = useState('')
  const [isPreviewMode, setIsPreviewMode] = useState(false)
  const [mobileView, setMobileView] = useState('fields')
  const [showLeftPanel, setShowLeftPanel] = useState(true)
  const [showRightPanel, setShowRightPanel] = useState(true)

  const [validation, setValidation] = useState(EMPTY_VALIDATION)
  const [isSaving, setIsSaving] = useState(false)
  const [isTogglingStatus, setIsTogglingStatus] = useState(false)
  const [confirmDeactivateOpen, setConfirmDeactivateOpen] = useState(false)
  const [noticeMessage, setNoticeMessage] = useState('')
  const [actionError, setActionError] = useState('')

  const [pendingNavTarget, setPendingNavTarget] = useState(null)
  const bypassNavigationGuardRef = useRef(false)

  const loadWorkspace = useCallback(
    async (signal) => {
      const eventPromise = getEventById(eventId, { signal })
      const formPromise = getRegistrationForm(eventId, { signal }).catch(
        (error) => {
          if (axios.isAxiosError(error) && error.response?.status === 404) {
            return { __notFound: true }
          }
          throw error
        },
      )
      const [loadedEvent, loadedFormResult] = await Promise.all([
        eventPromise,
        formPromise,
      ])
      return { loadedEvent, loadedFormResult }
    },
    [eventId],
  )

  useEffect(() => {
    const controller = new AbortController()

    loadWorkspace(controller.signal)
      .then(({ loadedEvent, loadedFormResult }) => {
        if (controller.signal.aborted) return
        setEventData(loadedEvent)
        setLoadError('')

        if (loadedFormResult?.__notFound) {
          setFormNotInitialized(true)
          setInitialFormTitle(`${loadedEvent.name} Registration`)
          setSavedForm(null)
          setDraftForm(null)
          setSelectedClientId('')
        } else {
          const hydrated = hydrateRegistrationForm(loadedFormResult)
          setFormNotInitialized(false)
          setSavedForm(hydrated)
          setDraftForm(hydrated)
          setSelectedClientId(hydrated.fields[0]?.clientId || '')
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted && !isRequestCanceled(error)) {
          setLoadError(extractApiErrorMessage(error))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      })

    return () => {
      controller.abort()
    }
  }, [loadWorkspace])

  const retryLoad = useCallback(async () => {
    setIsLoading(true)
    setLoadError('')
    try {
      const { loadedEvent, loadedFormResult } = await loadWorkspace()
      setEventData(loadedEvent)
      if (loadedFormResult?.__notFound) {
        setFormNotInitialized(true)
        setInitialFormTitle(`${loadedEvent.name} Registration`)
        setSavedForm(null)
        setDraftForm(null)
        setSelectedClientId('')
      } else {
        const hydrated = hydrateRegistrationForm(loadedFormResult)
        setFormNotInitialized(false)
        setSavedForm(hydrated)
        setDraftForm(hydrated)
        setSelectedClientId(hydrated.fields[0]?.clientId || '')
      }
    } catch (error) {
      if (!isRequestCanceled(error)) {
        setLoadError(extractApiErrorMessage(error))
      }
    } finally {
      setIsLoading(false)
    }
  }, [loadWorkspace])

  const hasUnsavedChanges = useMemo(
    () => hasRegistrationFormChanges(savedForm, draftForm),
    [savedForm, draftForm],
  )

  // Warn on tab close/reload when unsaved edits exist
  useEffect(() => {
    if (!hasUnsavedChanges) {
      return undefined
    }
    const handleBeforeUnload = (event) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload)
    }
  }, [hasUnsavedChanges])

  // Warn on internal link navigation inside BrowserRouter when unsaved edits exist
  useEffect(() => {
    if (!hasUnsavedChanges) {
      return undefined
    }

    const handleDocumentClick = (event) => {
      if (bypassNavigationGuardRef.current) return
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return
      }
      const anchor = event.target?.closest?.('a[href]')
      if (!anchor || anchor.target === '_blank') return
      const href = anchor.getAttribute('href')
      if (!href || !href.startsWith('/')) return
      if (href === window.location.pathname) return

      event.preventDefault()
      event.stopPropagation()
      setPendingNavTarget(href)
    }

    document.addEventListener('click', handleDocumentClick, true)
    return () => {
      document.removeEventListener('click', handleDocumentClick, true)
    }
  }, [hasUnsavedChanges])

  const handleSafeNavigate = (targetPath) => {
    if (hasUnsavedChanges) {
      setPendingNavTarget(targetPath)
      return
    }
    navigate(targetPath)
  }

  const handleConfirmLeave = () => {
    const target = pendingNavTarget
    setPendingNavTarget(null)
    if (!target) return
    bypassNavigationGuardRef.current = true
    navigate(target)
  }

  const handleCreateInitialForm = async (event) => {
    event.preventDefault()
    if (isCreating || !eventData) return

    const trimmedTitle = initialFormTitle.trim()
    if (!trimmedTitle) {
      setCreateError('Form title is required.')
      return
    }
    if (trimmedTitle.length > 200) {
      setCreateError('Form title must be 200 characters or fewer.')
      return
    }

    setCreateError('')
    setIsCreating(true)

    const starterField = serializeFieldDefinition(createInitialStarterField())

    try {
      const created = await createRegistrationForm(eventId, {
        title: trimmedTitle,
        fields_json: [starterField],
      })
      const hydrated = hydrateRegistrationForm(created)
      setSavedForm(hydrated)
      setDraftForm(hydrated)
      setFormNotInitialized(false)
      setSelectedClientId(hydrated.fields[0]?.clientId || '')
      setNoticeMessage(
        'Registration form created with a starter custom field. Add or customize fields and click Save Form when ready.',
      )
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 409) {
        await retryLoad()
      } else {
        setCreateError(extractApiErrorMessage(error))
      }
    } finally {
      setIsCreating(false)
    }
  }

  const updateDraft = (updater) => {
    setDraftForm((prev) => (prev ? updater(prev) : prev))
    setValidation(EMPTY_VALIDATION)
    if (noticeMessage) setNoticeMessage('')
    if (actionError) setActionError('')
  }

  const handleAddFieldType = (type) => {
    if (!draftForm || isSaving) return
    const nextField = createCustomField(type, draftForm.fields)
    updateDraft((prev) => ({
      ...prev,
      fields: [...prev.fields, nextField],
    }))
    setSelectedClientId(nextField.clientId)
    setMobileView('editor')
  }

  const handleChangeField = (updatedField) => {
    updateDraft((prev) => ({
      ...prev,
      fields: prev.fields.map((f) =>
        f.clientId === updatedField.clientId ? updatedField : f,
      ),
    }))
  }

  const handleMoveField = (index, offset) => {
    if (!draftForm || isSaving) return
    updateDraft((prev) => ({
      ...prev,
      fields: moveArrayItemByOffset(prev.fields, index, offset),
    }))
  }

  const handleDeleteField = (clientId) => {
    if (!draftForm || isSaving || draftForm.fields.length <= 1) return
    const nextFields = draftForm.fields.filter((f) => f.clientId !== clientId)
    updateDraft((prev) => ({
      ...prev,
      fields: nextFields,
    }))
    if (selectedClientId === clientId) {
      setSelectedClientId(nextFields[0]?.clientId || '')
    }
  }

  const handleSaveForm = async () => {
    if (!draftForm || !savedForm || !hasUnsavedChanges || isSaving) {
      return
    }

    const result = validateRegistrationFormDraft(draftForm)
    if (result.hasErrors) {
      setValidation(result)
      setActionError(
        result.form ||
          result.title ||
          'Please resolve the highlighted field errors before saving.',
      )
      const firstFailingId = Object.keys(result.fields)[0]
      if (firstFailingId) {
        setSelectedClientId(firstFailingId)
      }
      setMobileView('editor')
      return
    }

    const activeSelectedKey =
      draftForm.fields.find((f) => f.clientId === selectedClientId)?.key || ''

    setValidation(EMPTY_VALIDATION)
    setActionError('')
    setNoticeMessage('')
    setIsSaving(true)

    try {
      const payload = buildRegistrationFormPayload(draftForm)
      const updated = await updateRegistrationForm(eventId, payload)
      const authoritative = hydrateRegistrationForm(updated)
      setSavedForm(authoritative)
      setDraftForm(authoritative)
      const matching = authoritative.fields.find(
        (f) => f.key === activeSelectedKey,
      )
      setSelectedClientId(
        matching?.clientId || authoritative.fields[0]?.clientId || '',
      )
      setNoticeMessage('Registration form saved successfully.')
    } catch (error) {
      const backendValidation = mapRegistrationFormBackendErrors(
        error,
        draftForm.fields,
      )
      if (backendValidation) {
        setValidation(backendValidation)
        const firstFailingId = Object.keys(backendValidation.fields)[0]
        if (firstFailingId) {
          setSelectedClientId(firstFailingId)
        }
        setMobileView('editor')
      }
      setActionError(extractApiErrorMessage(error))
    } finally {
      setIsSaving(false)
    }
  }

  const performStatusToggle = async (nextActive) => {
    if (isTogglingStatus || !draftForm) return
    setActionError('')
    setNoticeMessage('')
    setIsTogglingStatus(true)

    try {
      const updated = await updateRegistrationFormStatus(eventId, nextActive)
      const isActive = Boolean(updated.is_active)
      setSavedForm((prev) => (prev ? { ...prev, is_active: isActive } : prev))
      setDraftForm((prev) => (prev ? { ...prev, is_active: isActive } : prev))
      setConfirmDeactivateOpen(false)
      setNoticeMessage(
        isActive
          ? 'Registration form activated.'
          : 'Registration form deactivated. Public publishing and active registrations require an active form.',
      )
    } catch (error) {
      setActionError(extractApiErrorMessage(error))
      setConfirmDeactivateOpen(false)
    } finally {
      setIsTogglingStatus(false)
    }
  }

  const handleStatusButtonClick = () => {
    if (!draftForm || isTogglingStatus) return
    if (draftForm.is_active) {
      setConfirmDeactivateOpen(true)
    } else {
      performStatusToggle(true)
    }
  }

  const selectedIndex = useMemo(
    () =>
      draftForm?.fields?.findIndex((f) => f.clientId === selectedClientId) ?? -1,
    [draftForm, selectedClientId],
  )
  const selectedField =
    selectedIndex >= 0 ? draftForm.fields[selectedIndex] : null

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Registration Form Builder"
          description="Loading event registration form configuration..."
          actions={
            <Link to={`/events/${eventId}`}>
              <Button variant="secondary">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back to Event
              </Button>
            </Link>
          }
        />
        <Card>
          <CardContent>
            <LoadingState
              label="Loading registration form builder..."
              fullHeight
            />
          </CardContent>
        </Card>
      </div>
    )
  }

  if (loadError || !eventData) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Registration Form Builder"
          description="Unable to load registration form workspace."
          actions={
            <Link to="/events">
              <Button variant="secondary">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back to Events
              </Button>
            </Link>
          }
        />
        <ErrorState
          title="Could not load registration form"
          message={loadError || 'Event not found.'}
          onRetry={retryLoad}
        />
      </div>
    )
  }

  if (formNotInitialized) {
    return (
      <div className="space-y-6">
        <PageHeader
          title={`Registration Form — ${eventData.name}`}
          description="Create a dynamic registration form to collect custom attendee information."
          actions={
            <Link to={`/events/${eventId}`}>
              <Button variant="secondary">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back to Event
              </Button>
            </Link>
          }
        />

        {createError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
              aria-hidden="true"
            />
            <span>{createError}</span>
          </div>
        )}

        <Card>
          <CardContent className="p-6">
            <EmptyState
              icon={ClipboardList}
              title="No registration form configured yet"
              description={`Initialize the dynamic form for "${eventData.name}". Standard participant fields (Full Name, Email, Phone) are always built in, and we'll initialize with a starter custom field you can edit or replace.`}
              action={
                <form
                  onSubmit={handleCreateInitialForm}
                  className="mx-auto mt-2 flex w-full max-w-md flex-col gap-3 text-left"
                >
                  <Input
                    id="init-rf-title"
                    label="Form Title"
                    required
                    maxLength={200}
                    disabled={isCreating}
                    value={initialFormTitle}
                    onChange={(e) => setInitialFormTitle(e.target.value)}
                    placeholder="e.g. Attendee Registration Form"
                  />
                  <Button type="submit" size="lg" disabled={isCreating}>
                    {isCreating ? (
                      <>
                        <Loader2
                          className="h-4 w-4 animate-spin"
                          aria-hidden="true"
                        />
                        Creating Form...
                      </>
                    ) : (
                      <>
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        Create Form
                      </>
                    )}
                  </Button>
                </form>
              }
            />
          </CardContent>
        </Card>
      </div>
    )
  }

  const centerPanelColSpan =
    showLeftPanel && showRightPanel
      ? 'lg:col-span-4'
      : showLeftPanel || showRightPanel
        ? 'lg:col-span-7'
        : 'lg:col-span-12'

  return (
    <div className="space-y-5">
      {/* Builder Header */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-[var(--shadow-card)] sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => handleSafeNavigate(`/events/${eventId}`)}
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back to Event
              </Button>
              <Badge variant={draftForm?.is_active ? 'success' : 'warning'}>
                {draftForm?.is_active ? 'Form Active' : 'Form Inactive'}
              </Badge>
              <Badge variant={hasUnsavedChanges ? 'warning' : 'success'}>
                {hasUnsavedChanges ? 'Unsaved Changes' : 'Saved'}
              </Badge>
            </div>
            <h1 className="truncate text-xl font-semibold tracking-tight text-slate-900">
              Registration Form — {eventData.name}
            </h1>
            <p className="text-xs text-slate-500">
              {draftForm?.fields?.length || 0} custom field(s) configured +
              standard Full Name, Email, and Phone fields
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isPreviewMode && (
              <div className="hidden items-center gap-1 lg:flex">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowLeftPanel((prev) => !prev)}
                  title={
                    showLeftPanel
                      ? 'Collapse fields panel'
                      : 'Expand fields panel'
                  }
                >
                  {showLeftPanel ? (
                    <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
                  )}
                  Fields
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowRightPanel((prev) => !prev)}
                  title={
                    showRightPanel
                      ? 'Collapse preview panel'
                      : 'Expand preview panel'
                  }
                >
                  {showRightPanel ? (
                    <PanelRightClose className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <PanelRightOpen className="h-4 w-4" aria-hidden="true" />
                  )}
                  Preview
                </Button>
              </div>
            )}

            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={isTogglingStatus || isSaving}
              onClick={handleStatusButtonClick}
            >
              {isTogglingStatus ? (
                <Loader2
                  className="h-3.5 w-3.5 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <Power className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {draftForm?.is_active ? 'Deactivate Form' : 'Activate Form'}
            </Button>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setIsPreviewMode((prev) => !prev)}
            >
              {isPreviewMode ? (
                <>
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  Exit Preview
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  Preview Mode
                </>
              )}
            </Button>

            <Button
              type="button"
              size="sm"
              disabled={!hasUnsavedChanges || isSaving}
              onClick={handleSaveForm}
            >
              {isSaving ? (
                <>
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    aria-hidden="true"
                  />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  Save Form
                </>
              )}
            </Button>
          </div>
        </div>
      </div>

      {noticeMessage && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
              aria-hidden="true"
            />
            <span>{noticeMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setNoticeMessage('')}
            aria-label="Dismiss status message"
            className="rounded p-1 text-emerald-700 hover:bg-emerald-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
              aria-hidden="true"
            />
            <span>{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError('')}
            aria-label="Dismiss error alert"
            className="rounded p-1 text-rose-700 hover:bg-rose-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {isPreviewMode ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
            Preview Mode renders your current{' '}
            <span className="font-semibold text-slate-900">
              {hasUnsavedChanges ? 'unsaved draft form' : 'saved form'}
            </span>
            . Submitting the preview does not call registration APIs.
          </div>
          <RegistrationFormPreview
            event={eventData}
            draft={draftForm}
            isFullPreview
          />
        </div>
      ) : (
        <>
          {/* Mobile / Tablet Panel Tabs */}
          <div
            role="tablist"
            aria-label="Registration form builder panels"
            className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5 lg:hidden"
          >
            {[
              { id: 'fields', label: 'Fields' },
              { id: 'editor', label: 'Editor' },
              { id: 'preview', label: 'Preview' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={mobileView === tab.id}
                onClick={() => setMobileView(tab.id)}
                className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                  mobileView === tab.id
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
            {/* LEFT PANEL: Available Field Types + Configured Fields Order */}
            <Card
              className={`${
                mobileView === 'fields' ? 'block' : 'hidden'
              } ${showLeftPanel ? 'lg:col-span-3 lg:block' : 'lg:hidden'}`}
            >
              <CardContent className="space-y-5 p-4">
                <div>
                  <p className="mb-2.5 text-xs font-semibold tracking-wider text-slate-400 uppercase">
                    Add Field Type
                  </p>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-1">
                    {FIELD_TYPE_CATALOG.map((item) => {
                      const IconComponent =
                        FIELD_TYPE_ICONS[item.type] || Type
                      return (
                        <button
                          key={item.type}
                          type="button"
                          disabled={isSaving}
                          onClick={() => handleAddFieldType(item.type)}
                          className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left transition-colors hover:border-indigo-300 hover:bg-indigo-50/50 disabled:opacity-50"
                        >
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-indigo-50 text-indigo-600">
                            <IconComponent
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold text-slate-900">
                              {item.label}
                            </p>
                            <p className="truncate text-[11px] text-slate-500">
                              {item.description}
                            </p>
                          </div>
                          <Plus
                            className="h-3.5 w-3.5 shrink-0 text-slate-400"
                            aria-hidden="true"
                          />
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Configured Custom Fields List */}
                <div className="space-y-2 border-t border-slate-100 pt-4">
                  <p className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
                    Custom Fields Order ({draftForm?.fields?.length || 0})
                  </p>

                  {!draftForm?.fields?.length ? (
                    <p className="rounded-lg border border-dashed border-slate-200 p-3 text-center text-xs text-slate-500">
                      Click any field type above to add a custom field.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {draftForm.fields.map((field, index) => {
                        const isSelected = field.clientId === selectedClientId
                        const hasFieldError = Boolean(
                          validation.fields?.[field.clientId],
                        )
                        const typeLabel = getFieldTypeMeta(field.type).label

                        return (
                          <li
                            key={field.clientId}
                            className={`rounded-xl border p-2.5 transition-colors ${
                              hasFieldError
                                ? 'border-rose-300 bg-rose-50/40'
                                : isSelected
                                  ? 'border-indigo-500 bg-indigo-50/60'
                                  : 'border-slate-200 bg-white hover:border-slate-300'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedClientId(field.clientId)
                                  setMobileView('editor')
                                }}
                                className="min-w-0 flex-1 text-left"
                              >
                                <p className="truncate text-xs font-semibold text-slate-900">
                                  {field.label?.trim() || 'Untitled Field'}
                                </p>
                                <p className="mt-0.5 truncate font-mono text-[10px] text-slate-500">
                                  {field.key || 'missing_key'} · {typeLabel}
                                </p>
                              </button>

                              <div className="flex shrink-0 items-center gap-0.5">
                                <button
                                  type="button"
                                  disabled={index === 0 || isSaving}
                                  onClick={() => handleMoveField(index, -1)}
                                  aria-label={`Move ${field.label || 'field'} up`}
                                  title="Move up"
                                  className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30"
                                >
                                  <ArrowUp
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                </button>
                                <button
                                  type="button"
                                  disabled={
                                    index === draftForm.fields.length - 1 ||
                                    isSaving
                                  }
                                  onClick={() => handleMoveField(index, 1)}
                                  aria-label={`Move ${field.label || 'field'} down`}
                                  title="Move down"
                                  className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30"
                                >
                                  <ArrowDown
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                </button>
                                <button
                                  type="button"
                                  disabled={
                                    draftForm.fields.length <= 1 || isSaving
                                  }
                                  onClick={() =>
                                    handleDeleteField(field.clientId)
                                  }
                                  aria-label={`Remove ${field.label || 'field'}`}
                                  title={
                                    draftForm.fields.length <= 1
                                      ? 'At least one custom field is required'
                                      : 'Remove field'
                                  }
                                  className="rounded p-1 text-rose-500 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-30"
                                >
                                  <Trash2
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                </button>
                              </div>
                            </div>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* CENTER PANEL: Form Settings, Reserved Standard Fields & Active Field Editor */}
            <div
              className={`space-y-5 ${
                mobileView === 'editor' ? 'block' : 'hidden'
              } lg:block ${centerPanelColSpan}`}
            >
              <Card>
                <CardContent className="space-y-4 p-5">
                  <Input
                    id="rf-form-title"
                    label="Form Title"
                    required
                    maxLength={200}
                    disabled={isSaving}
                    value={draftForm?.title || ''}
                    error={validation.title}
                    placeholder="e.g. Attendee Registration Form"
                    onChange={(e) =>
                      updateDraft((prev) => ({ ...prev, title: e.target.value }))
                    }
                  />

                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                      <Lock
                        className="h-3.5 w-3.5 text-slate-500"
                        aria-hidden="true"
                      />
                      Standard Participant Fields (Always Included)
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Full Name, Email Address, and Phone Number are built into
                      every registration and stored directly on participant
                      records. Their keys (
                      <code className="font-mono">full_name</code>,{' '}
                      <code className="font-mono">email</code>,{' '}
                      <code className="font-mono">phone</code>) are reserved.
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {STANDARD_PARTICIPANT_FIELDS.map((std) => (
                        <Badge key={std.key} variant="default">
                          {std.label} ({std.key}
                          {std.required ? ', required' : ''})
                        </Badge>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-5">
                  {selectedField ? (
                    <FieldEditor
                      key={selectedField.clientId}
                      field={selectedField}
                      index={selectedIndex}
                      totalFields={draftForm?.fields?.length || 0}
                      fieldErrors={validation.fields?.[selectedField.clientId]}
                      disabled={isSaving}
                      onChangeField={handleChangeField}
                      onMoveField={handleMoveField}
                      onDeleteField={handleDeleteField}
                    />
                  ) : (
                    <EmptyState
                      icon={ClipboardList}
                      title="Select or add a custom field"
                      description="Choose a field from Custom Fields Order or add a new field type from the left panel."
                    />
                  )}
                </CardContent>
              </Card>
            </div>

            {/* RIGHT PANEL: Live Participant Form Preview */}
            <div
              className={`space-y-3 ${
                mobileView === 'preview' ? 'block' : 'hidden'
              } ${showRightPanel ? 'lg:col-span-5 lg:block' : 'lg:hidden'}`}
            >
              <div className="rounded-xl border border-slate-200/80 bg-white px-4 py-2.5">
                <p className="text-xs font-semibold text-slate-900">
                  Live Participant Form Preview
                </p>
                <p className="text-[11px] text-slate-500">
                  Updates instantly as you configure fields and options
                  (preview-only)
                </p>
              </div>
              <div className="lg:sticky lg:top-20">
                <RegistrationFormPreview
                  event={eventData}
                  draft={draftForm}
                />
              </div>
            </div>
          </div>
        </>
      )}

      <ConfirmDialog
        isOpen={confirmDeactivateOpen}
        title="Deactivate registration form?"
        description="This marks the registration form as inactive (distinct from cancelling the event or closing event registration). Active forms are required to publish an event and accept public registrations."
        confirmLabel="Deactivate Form"
        cancelLabel="Keep Active"
        confirmVariant="danger"
        isProcessing={isTogglingStatus}
        onConfirm={() => performStatusToggle(false)}
        onCancel={() => {
          if (!isTogglingStatus) {
            setConfirmDeactivateOpen(false)
          }
        }}
      />

      <ConfirmDialog
        isOpen={Boolean(pendingNavTarget)}
        title="Discard unsaved form changes?"
        description="You have unsaved changes to this registration form. Leaving now will discard them."
        confirmLabel="Leave Without Saving"
        cancelLabel="Stay on Page"
        confirmVariant="danger"
        onConfirm={handleConfirmLeave}
        onCancel={() => setPendingNavTarget(null)}
      />
    </div>
  )
}

export function RegistrationFormBuilderPage() {
  const { eventId } = useParams()
  return <FormBuilderWorkspace key={eventId} eventId={eventId} />
}
