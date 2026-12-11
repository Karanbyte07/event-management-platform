import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import axios from 'axios'
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  Eye,
  EyeOff,
  LayoutTemplate,
  Loader2,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Pencil,
  Plus,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ErrorState } from '../../components/common/ErrorState'
import { LoadingState } from '../../components/common/LoadingState'
import { PageHeader } from '../../components/common/PageHeader'
import { LandingPagePreview } from '../../components/landing-page/LandingPagePreview'
import { SectionEditor } from '../../components/landing-page/SectionEditor'
import { ThemeSettingsEditor } from '../../components/landing-page/ThemeSettingsEditor'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card, CardContent } from '../../components/ui/Card'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { EmptyState } from '../../components/ui/EmptyState'
import { extractApiErrorMessage } from '../../services/api'
import { isRequestCanceled } from '../../services/dashboardService'
import { getEventById } from '../../services/eventService'
import {
  addSection,
  deleteSection,
  getLandingPage,
  getLandingPagePreview,
  initializeLandingPage,
  reorderSections,
  updateLandingPage,
  updateSection,
} from '../../services/landingPageService'
import {
  SECTION_TYPE_CATALOG,
  buildSectionCreatePayload,
  computeLandingPageDiff,
  createDraftSection,
  getSectionTypeMeta,
  hydratePageToState,
  moveSectionByOffset,
  normalizeSectionContent,
  validateLandingPageDraft,
} from '../../utils/landingPageHelpers'

function findMatchingSelectedKey(draftSections, oldKey, savedPage) {
  if (oldKey === 'theme') return 'theme'
  if (draftSections.some((s) => s.clientKey === oldKey)) {
    return oldKey
  }
  const previous = (savedPage?.sections || []).find((s) => s.clientKey === oldKey)
  if (previous?.id) {
    const remapped = draftSections.find((s) => s.id === previous.id)
    if (remapped) return remapped.clientKey
  }
  return 'theme'
}

function BuilderWorkspace({ eventId }) {
  const navigate = useNavigate()

  const [eventData, setEventData] = useState(null)
  const [savedPage, setSavedPage] = useState(null)
  const [draftPage, setDraftPage] = useState(null)
  const [pageNotInitialized, setPageNotInitialized] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [isInitializing, setIsInitializing] = useState(false)
  const [initError, setInitError] = useState('')

  const [selectedPanelKey, setSelectedPanelKey] = useState('theme')
  const [newSectionType, setNewSectionType] = useState('about')
  const [isPreviewMode, setIsPreviewMode] = useState(false)
  const [mobileView, setMobileView] = useState('sections')
  const [showLeftPanel, setShowLeftPanel] = useState(true)
  const [showRightPanel, setShowRightPanel] = useState(true)

  const [validationErrors, setValidationErrors] = useState({})
  const [isSaving, setIsSaving] = useState(false)
  const [saveNotice, setSaveNotice] = useState('')
  const [saveError, setSaveError] = useState('')
  const [savedPreviewVerifyNotice, setSavedPreviewVerifyNotice] = useState('')
  const [isVerifyingPreview, setIsVerifyingPreview] = useState(false)

  const [pendingNavTarget, setPendingNavTarget] = useState(null)
  const bypassNavigationGuardRef = useRef(false)

  const loadWorkspace = useCallback(async (signal) => {
    const eventPromise = getEventById(eventId, { signal })
    const pagePromise = getLandingPage(eventId, { signal }).catch((error) => {
      if (axios.isAxiosError(error) && error.response?.status === 404) {
        return { __notFound: true, detail: extractApiErrorMessage(error) }
      }
      throw error
    })

    const [loadedEvent, loadedPageResult] = await Promise.all([
      eventPromise,
      pagePromise,
    ])
    return { loadedEvent, loadedPageResult }
  }, [eventId])

  useEffect(() => {
    const controller = new AbortController()

    loadWorkspace(controller.signal)
      .then(({ loadedEvent, loadedPageResult }) => {
        if (controller.signal.aborted) return
        setEventData(loadedEvent)
        setLoadError('')
        if (loadedPageResult?.__notFound) {
          setPageNotInitialized(true)
          setSavedPage(null)
          setDraftPage(null)
        } else {
          const hydrated = hydratePageToState(loadedPageResult)
          setPageNotInitialized(false)
          setSavedPage(hydrated)
          setDraftPage(hydrated)
          setSelectedPanelKey('theme')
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
      const { loadedEvent, loadedPageResult } = await loadWorkspace()
      setEventData(loadedEvent)
      if (loadedPageResult?.__notFound) {
        setPageNotInitialized(true)
        setSavedPage(null)
        setDraftPage(null)
      } else {
        const hydrated = hydratePageToState(loadedPageResult)
        setPageNotInitialized(false)
        setSavedPage(hydrated)
        setDraftPage(hydrated)
        setSelectedPanelKey('theme')
      }
    } catch (error) {
      if (!isRequestCanceled(error)) {
        setLoadError(extractApiErrorMessage(error))
      }
    } finally {
      setIsLoading(false)
    }
  }, [loadWorkspace])

  const diff = useMemo(
    () => computeLandingPageDiff(savedPage, draftPage),
    [savedPage, draftPage],
  )
  const hasUnsavedChanges = Boolean(draftPage && diff.hasChanges)

  // Browser close / reload warning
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

  // In-app link click warning inside BrowserRouter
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

  const handleInitializePage = async () => {
    if (isInitializing || !eventData) return
    setIsInitializing(true)
    setInitError('')

    try {
      const created = await initializeLandingPage(eventId, {
        template_name: 'default',
        page_title: eventData.name,
      })
      const hydrated = hydratePageToState(created)
      setSavedPage(hydrated)
      setDraftPage(hydrated)
      setPageNotInitialized(false)
      setSelectedPanelKey('theme')
      setSaveNotice('Landing page initialized with the default template.')
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 409) {
        await retryLoad()
      } else {
        setInitError(extractApiErrorMessage(error))
      }
    } finally {
      setIsInitializing(false)
    }
  }

  const handleDraftChange = (nextDraft) => {
    setDraftPage(nextDraft)
    setValidationErrors({})
    if (saveNotice) setSaveNotice('')
    if (saveError) setSaveError('')
    if (savedPreviewVerifyNotice) setSavedPreviewVerifyNotice('')
  }

  const handleAddSection = () => {
    if (!draftPage || isSaving) return
    const newSection = createDraftSection(
      newSectionType,
      draftPage.sections.length,
    )
    const nextSections = [...draftPage.sections, newSection].map((s, idx) => ({
      ...s,
      sort_order: idx,
    }))
    handleDraftChange({
      ...draftPage,
      sections: nextSections,
    })
    setSelectedPanelKey(newSection.clientKey)
    setMobileView('editor')
  }

  const handleUpdateSection = (updatedSection) => {
    if (!draftPage) return
    handleDraftChange({
      ...draftPage,
      sections: draftPage.sections.map((s) =>
        s.clientKey === updatedSection.clientKey ? updatedSection : s,
      ),
    })
  }

  const handleDeleteSection = (clientKey) => {
    if (!draftPage || isSaving) return
    const remaining = draftPage.sections
      .filter((s) => s.clientKey !== clientKey)
      .map((s, idx) => ({ ...s, sort_order: idx }))
    handleDraftChange({
      ...draftPage,
      sections: remaining,
    })
    if (selectedPanelKey === clientKey) {
      setSelectedPanelKey(remaining[0]?.clientKey || 'theme')
    }
  }

  const handleMoveSection = (index, offset) => {
    if (!draftPage || isSaving) return
    const reordered = moveSectionByOffset(draftPage.sections, index, offset)
    handleDraftChange({
      ...draftPage,
      sections: reordered,
    })
  }

  const handleToggleVisibility = (clientKey) => {
    if (!draftPage || isSaving) return
    handleDraftChange({
      ...draftPage,
      sections: draftPage.sections.map((s) =>
        s.clientKey === clientKey ? { ...s, is_visible: !s.is_visible } : s,
      ),
    })
  }

  const handleVerifySavedPreview = async () => {
    if (isVerifyingPreview || pageNotInitialized) return
    setIsVerifyingPreview(true)
    setSavedPreviewVerifyNotice('')
    setSaveError('')
    try {
      const preview = await getLandingPagePreview(eventId)
      setSavedPreviewVerifyNotice(
        `Saved backend preview verified (${preview.sections.length} visible section(s), theme font "${preview.theme.font_family}").`,
      )
    } catch (error) {
      setSaveError(extractApiErrorMessage(error))
    } finally {
      setIsVerifyingPreview(false)
    }
  }

  const handleSaveChanges = async () => {
    if (!draftPage || !savedPage || !diff.hasChanges || isSaving) {
      return
    }

    const errors = validateLandingPageDraft(draftPage)
    if (Object.keys(errors).length > 0) {
      setValidationErrors(errors)
      setSaveError('Please fix the highlighted validation errors before saving.')
      if (errors.sections && Object.keys(errors.sections).length > 0) {
        const firstSectionKey = Object.keys(errors.sections)[0]
        setSelectedPanelKey(firstSectionKey)
      } else {
        setSelectedPanelKey('theme')
      }
      setMobileView('editor')
      return
    }

    setValidationErrors({})
    setSaveError('')
    setSaveNotice('')
    setSavedPreviewVerifyNotice('')
    setIsSaving(true)

    let workingSaved = structuredClone(savedPage)
    let workingDraft = structuredClone(draftPage)
    let completedOps = 0

    try {
      // Step 1: Save page metadata & theme changes
      if (diff.metadataUpdates) {
        const updatedPageResp = await updateLandingPage(
          eventId,
          diff.metadataUpdates,
        )
        const hydratedMeta = hydratePageToState(updatedPageResp)
        workingSaved = {
          ...workingSaved,
          page_title: hydratedMeta.page_title,
          tagline: hydratedMeta.tagline,
          theme_json: hydratedMeta.theme_json,
        }
        workingDraft = {
          ...workingDraft,
          page_title: hydratedMeta.page_title,
          tagline: hydratedMeta.tagline,
          theme_json: hydratedMeta.theme_json,
        }
        completedOps += 1
      }

      // Step 2: Delete removed sections on server first
      for (const delId of diff.deletedIds) {
        await deleteSection(eventId, delId)
        workingSaved = {
          ...workingSaved,
          sections: workingSaved.sections.filter((s) => s.id !== delId),
        }
        completedOps += 1
      }

      // Step 3: Update modified existing sections
      for (const { section, payload } of diff.updatedSections) {
        const updatedSec = await updateSection(eventId, section.id, payload)
        const hydratedSec = {
          clientKey: section.clientKey,
          id: updatedSec.id,
          page_id: updatedSec.page_id,
          section_type: updatedSec.section_type,
          title: updatedSec.title ?? '',
          content_json: normalizeSectionContent(
            updatedSec.section_type,
            updatedSec.content_json,
          ),
          sort_order: updatedSec.sort_order,
          is_visible: Boolean(updatedSec.is_visible),
        }
        workingSaved = {
          ...workingSaved,
          sections: workingSaved.sections.map((s) =>
            s.id === hydratedSec.id ? hydratedSec : s,
          ),
        }
        completedOps += 1
      }

      // Step 4: Add newly created sections cleanly in array order
      for (let i = 0; i < workingDraft.sections.length; i += 1) {
        const draftSec = workingDraft.sections[i]
        if (draftSec.id != null) continue

        const createdSec = await addSection(
          eventId,
          buildSectionCreatePayload(draftSec),
        )
        const promotedSec = {
          clientKey: draftSec.clientKey,
          id: createdSec.id,
          page_id: createdSec.page_id,
          section_type: createdSec.section_type,
          title: createdSec.title ?? '',
          content_json: normalizeSectionContent(
            createdSec.section_type,
            createdSec.content_json,
          ),
          sort_order: createdSec.sort_order,
          is_visible: Boolean(createdSec.is_visible),
        }
        workingDraft.sections[i] = promotedSec
        workingSaved = {
          ...workingSaved,
          sections: [...workingSaved.sections, promotedSec],
        }
        completedOps += 1
      }

      // Step 5: Atomically persist final section ordering if changed
      const postMutDiff = computeLandingPageDiff(workingSaved, workingDraft)
      if (postMutDiff.needsReorder && workingDraft.sections.length > 0) {
        const orderedIds = workingDraft.sections.map((s) => s.id)
        const reorderedResp = await reorderSections(eventId, orderedIds)
        workingSaved = {
          ...workingSaved,
          sections: reorderedResp.map((sec) => ({
            clientKey: `sec-${sec.id}`,
            id: sec.id,
            page_id: sec.page_id,
            section_type: sec.section_type,
            title: sec.title ?? '',
            content_json: normalizeSectionContent(
              sec.section_type,
              sec.content_json,
            ),
            sort_order: sec.sort_order,
            is_visible: Boolean(sec.is_visible),
          })),
        }
        completedOps += 1
      }

      // Refresh authoritative state from server
      const freshPage = await getLandingPage(eventId)
      const authoritative = hydratePageToState(freshPage)
      const nextSelectedKey = findMatchingSelectedKey(
        authoritative.sections,
        selectedPanelKey,
        workingDraft,
      )
      setSavedPage(authoritative)
      setDraftPage(authoritative)
      setSelectedPanelKey(nextSelectedKey)
      setSaveNotice('Landing page changes saved successfully.')
    } catch (error) {
      // Preserve partial persistence progress so retries never duplicate adds or re-delete items
      setSavedPage(workingSaved)
      setDraftPage(workingDraft)
      const detail = extractApiErrorMessage(error)
      if (completedOps > 0) {
        setSaveError(
          `Partially saved (${completedOps} change(s) persisted), but an error occurred: ${detail} Remaining unsaved edits are still preserved—review and click Save Changes again.`,
        )
      } else {
        setSaveError(`Could not save changes: ${detail}`)
      }
    } finally {
      setIsSaving(false)
    }
  }

  const selectedSection = useMemo(
    () =>
      draftPage?.sections?.find((s) => s.clientKey === selectedPanelKey) || null,
    [draftPage, selectedPanelKey],
  )

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Landing Page Builder"
          description="Loading event landing page configuration..."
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
            <LoadingState label="Loading landing page builder..." fullHeight />
          </CardContent>
        </Card>
      </div>
    )
  }

  if (loadError || !eventData) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Landing Page Builder"
          description="Unable to load landing page workspace."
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
          title="Could not load landing page builder"
          message={loadError || 'Event not found.'}
          onRetry={retryLoad}
        />
      </div>
    )
  }

  if (pageNotInitialized) {
    return (
      <div className="space-y-6">
        <PageHeader
          title={`Landing Page Builder — ${eventData.name}`}
          description="Initialize a customizable landing page before adding sections and theme styles."
          actions={
            <Link to={`/events/${eventId}`}>
              <Button variant="secondary">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back to Event
              </Button>
            </Link>
          }
        />

        {initError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
              aria-hidden="true"
            />
            <span>{initError}</span>
          </div>
        )}

        <Card>
          <CardContent>
            <EmptyState
              icon={LayoutTemplate}
              title="No landing page configured yet"
              description={`Initialize the default landing page template for "${eventData.name}" to customize colors, typography, and content sections.`}
              action={
                <Button
                  size="lg"
                  disabled={isInitializing}
                  onClick={handleInitializePage}
                >
                  {isInitializing ? (
                    <>
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        aria-hidden="true"
                      />
                      Initializing...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                      Initialize Landing Page
                    </>
                  )}
                </Button>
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
      {/* Builder Top Header */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-[var(--shadow-card)] sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => handleSafeNavigate(`/events/${eventId}`)}
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back to Event
              </Button>
              <Badge variant={hasUnsavedChanges ? 'warning' : 'success'}>
                {hasUnsavedChanges ? 'Unsaved Changes' : 'Saved'}
              </Badge>
            </div>
            <h1 className="truncate text-xl font-semibold tracking-tight text-slate-900">
              {eventData.name}
            </h1>
            <p className="text-xs text-slate-500">
              Landing Page Builder · {draftPage?.sections?.length || 0} section(s)
              {hasUnsavedChanges
                ? ' · Remember to save before leaving this page.'
                : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isPreviewMode && (
              <div className="hidden items-center gap-1.5 lg:flex">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowLeftPanel((prev) => !prev)}
                  title={showLeftPanel ? 'Collapse sections panel' : 'Expand sections panel'}
                >
                  {showLeftPanel ? (
                    <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
                  )}
                  Sections
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowRightPanel((prev) => !prev)}
                  title={showRightPanel ? 'Collapse live preview' : 'Expand live preview'}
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
              onClick={handleSaveChanges}
            >
              {isSaving ? (
                <>
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    aria-hidden="true"
                  />
                  Saving Changes...
                </>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  Save Changes
                </>
              )}
            </Button>
          </div>
        </div>
      </div>

      {saveNotice && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
              aria-hidden="true"
            />
            <span>{saveNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setSaveNotice('')}
            aria-label="Dismiss save confirmation"
            className="rounded p-1 text-emerald-700 hover:bg-emerald-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {saveError && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
              aria-hidden="true"
            />
            <span>{saveError}</span>
          </div>
          <button
            type="button"
            onClick={() => setSaveError('')}
            aria-label="Dismiss error alert"
            className="rounded p-1 text-rose-700 hover:bg-rose-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {savedPreviewVerifyNotice && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs text-indigo-900"
        >
          <span>{savedPreviewVerifyNotice}</span>
          <button
            type="button"
            onClick={() => setSavedPreviewVerifyNotice('')}
            aria-label="Dismiss preview verification notice"
            className="rounded p-0.5 text-indigo-700 hover:bg-indigo-100"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Full Preview Mode */}
      {isPreviewMode ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3">
            <p className="text-xs text-slate-600">
              Preview Mode hides editing controls. Displayed content reflects
              your current{' '}
              <span className="font-semibold text-slate-900">
                {hasUnsavedChanges ? 'unsaved draft state' : 'saved page state'}
              </span>
              .
            </p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={isVerifyingPreview}
              onClick={handleVerifySavedPreview}
            >
              {isVerifyingPreview ? (
                <Loader2
                  className="h-3.5 w-3.5 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Verify Saved Preview
            </Button>
          </div>

          <LandingPagePreview event={eventData} draft={draftPage} isFullPreview />
        </div>
      ) : (
        <>
          {/* Mobile / Tablet Panel Switcher */}
          <div
            role="tablist"
            aria-label="Builder panels"
            className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5 lg:hidden"
          >
            {[
              { id: 'sections', label: 'Sections' },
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

          {/* Three-Panel Editor Grid */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
            {/* LEFT PANEL: Section Navigation & Theme Toggle */}
            <Card
              className={`${
                mobileView === 'sections' ? 'block' : 'hidden'
              } ${showLeftPanel ? 'lg:col-span-3 lg:block' : 'lg:hidden'}`}
            >
              <CardContent className="space-y-5 p-4">
                {/* Page & Theme Navigation Item */}
                <div>
                  <p className="mb-2 text-xs font-semibold tracking-wider text-slate-400 uppercase">
                    Page Settings
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPanelKey('theme')
                      setMobileView('editor')
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl border p-3 text-left transition-colors ${
                      selectedPanelKey === 'theme'
                        ? 'border-indigo-500 bg-indigo-50/70 text-indigo-950'
                        : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-2 text-sm font-semibold">
                      <Palette
                        className="h-4 w-4 text-indigo-600"
                        aria-hidden="true"
                      />
                      Title &amp; Theme
                    </span>
                    <span
                      className="h-4 w-4 shrink-0 rounded-full border border-slate-300"
                      style={{
                        backgroundColor: draftPage?.theme_json?.primary_color,
                      }}
                      aria-hidden="true"
                    />
                  </button>
                </div>

                {/* Add Section Control */}
                <div className="space-y-2 border-t border-slate-100 pt-4">
                  <label
                    htmlFor="add-section-type"
                    className="block text-xs font-semibold tracking-wider text-slate-400 uppercase"
                  >
                    Add Section
                  </label>
                  <div className="flex gap-2">
                    <select
                      id="add-section-type"
                      value={newSectionType}
                      disabled={isSaving}
                      onChange={(e) => setNewSectionType(e.target.value)}
                      className="block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                    >
                      {SECTION_TYPE_CATALOG.map((item) => (
                        <option key={item.type} value={item.type}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                    <Button
                      type="button"
                      size="sm"
                      disabled={isSaving}
                      onClick={handleAddSection}
                      className="shrink-0"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Add
                    </Button>
                  </div>
                </div>

                {/* Sections List */}
                <div className="space-y-2 border-t border-slate-100 pt-4">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
                      Sections ({draftPage?.sections?.length || 0})
                    </p>
                  </div>

                  {!draftPage?.sections?.length ? (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-4 text-center">
                      <p className="text-xs font-medium text-slate-700">
                        No sections yet
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        Pick a section type above and click Add to build your
                        landing page.
                      </p>
                    </div>
                  ) : (
                    <ul className="space-y-2">
                      {draftPage.sections.map((section, index) => {
                        const isSelected = selectedPanelKey === section.clientKey
                        const meta = getSectionTypeMeta(section.section_type)
                        const isUnsavedNew = section.id == null

                        return (
                          <li
                            key={section.clientKey}
                            className={`rounded-xl border p-2.5 transition-colors ${
                              isSelected
                                ? 'border-indigo-500 bg-indigo-50/60'
                                : 'border-slate-200 bg-white hover:border-slate-300'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedPanelKey(section.clientKey)
                                  setMobileView('editor')
                                }}
                                className="min-w-0 flex-1 text-left"
                              >
                                <p className="truncate text-xs font-semibold text-slate-900">
                                  {section.title?.trim() || meta.defaultTitle}
                                </p>
                                <div className="mt-1 flex flex-wrap items-center gap-1">
                                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                                    {meta.label}
                                  </span>
                                  {!section.is_visible && (
                                    <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
                                      Hidden
                                    </span>
                                  )}
                                  {isUnsavedNew && (
                                    <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700">
                                      New
                                    </span>
                                  )}
                                </div>
                              </button>

                              <div className="flex shrink-0 items-center gap-0.5">
                                <button
                                  type="button"
                                  disabled={index === 0 || isSaving}
                                  onClick={() => handleMoveSection(index, -1)}
                                  aria-label={`Move ${meta.label} section up`}
                                  title="Move up"
                                  className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30"
                                >
                                  <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  disabled={
                                    index === draftPage.sections.length - 1 ||
                                    isSaving
                                  }
                                  onClick={() => handleMoveSection(index, 1)}
                                  aria-label={`Move ${meta.label} section down`}
                                  title="Move down"
                                  className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30"
                                >
                                  <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  disabled={isSaving}
                                  onClick={() =>
                                    handleToggleVisibility(section.clientKey)
                                  }
                                  aria-label={
                                    section.is_visible
                                      ? `Hide ${meta.label} section`
                                      : `Show ${meta.label} section`
                                  }
                                  title={
                                    section.is_visible ? 'Hide' : 'Show'
                                  }
                                  className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                                >
                                  {section.is_visible ? (
                                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                  ) : (
                                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  disabled={isSaving}
                                  onClick={() =>
                                    handleDeleteSection(section.clientKey)
                                  }
                                  aria-label={`Remove ${meta.label} section`}
                                  title="Remove section"
                                  className="rounded p-1 text-rose-500 hover:bg-rose-50 hover:text-rose-700"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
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

            {/* CENTER PANEL: Selected Section Editor OR Theme Settings */}
            <Card
              className={`${
                mobileView === 'editor' ? 'block' : 'hidden'
              } lg:block ${centerPanelColSpan}`}
            >
              <CardContent className="p-5">
                {selectedPanelKey === 'theme' || !selectedSection ? (
                  <ThemeSettingsEditor
                    draft={draftPage}
                    errors={validationErrors}
                    onChangeDraft={handleDraftChange}
                  />
                ) : (
                  <SectionEditor
                    section={selectedSection}
                    eventId={eventData.id}
                    sectionError={
                      validationErrors.sections?.[selectedSection.clientKey]
                    }
                    onChangeSection={handleUpdateSection}
                    onDeleteSection={handleDeleteSection}
                  />
                )}
              </CardContent>
            </Card>

            {/* RIGHT PANEL: Instant Live Preview */}
            <div
              className={`space-y-3 ${
                mobileView === 'preview' ? 'block' : 'hidden'
              } ${showRightPanel ? 'lg:col-span-5 lg:block' : 'lg:hidden'}`}
            >
              <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white px-4 py-2.5">
                <div>
                  <p className="text-xs font-semibold text-slate-900">
                    Live Preview
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Reflects local edits instantly before saving
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isVerifyingPreview}
                  onClick={handleVerifySavedPreview}
                >
                  {isVerifyingPreview ? (
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  Saved Preview
                </Button>
              </div>

              <div className="lg:sticky lg:top-20">
                <LandingPagePreview event={eventData} draft={draftPage} />
              </div>
            </div>
          </div>
        </>
      )}

      <ConfirmDialog
        isOpen={Boolean(pendingNavTarget)}
        title="Discard unsaved changes?"
        description="You have unsaved landing page edits that have not been saved yet. Leaving now will discard them."
        confirmLabel="Leave Without Saving"
        cancelLabel="Stay on Page"
        confirmVariant="danger"
        onConfirm={handleConfirmLeave}
        onCancel={() => setPendingNavTarget(null)}
      />
    </div>
  )
}

export function LandingPageBuilderPage() {
  const { eventId } = useParams()
  return <BuilderWorkspace key={eventId} eventId={eventId} />
}
