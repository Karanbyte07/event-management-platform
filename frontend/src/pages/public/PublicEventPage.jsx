import { useCallback, useEffect, useRef, useState } from 'react'
import axios from 'axios'
import { CalendarDays } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { ErrorState } from '../../components/common/ErrorState'
import { LoadingState } from '../../components/common/LoadingState'
import { DynamicRegistrationForm } from '../../components/public/DynamicRegistrationForm'
import { PublicEventHero } from '../../components/public/PublicEventHero'
import { PublicEventNotFound } from '../../components/public/PublicEventNotFound'
import { PublicEventSections } from '../../components/public/PublicEventSections'
import { PublicTicketSelection } from '../../components/public/PublicTicketSelection'
import { RegistrationClosed } from '../../components/public/RegistrationClosed'
import { RegistrationSuccess } from '../../components/public/RegistrationSuccess'
import { Button } from '../../components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card'
import { useAuth } from '../../hooks/useAuth'
import { extractApiErrorMessage } from '../../services/api'
import { isRequestCanceled } from '../../services/dashboardService'
import {
  getPublicEventBySlug,
  registerForPublicEvent,
} from '../../services/publicEventService'
import {
  DEFAULT_THEME,
  FONT_STACKS,
  normalizeHexColor,
} from '../../utils/landingPageHelpers'
import {
  buildInitialRegistrationAnswers,
  buildPublicRegistrationPayload,
  extractPublicRegistrationFieldErrors,
  formatPublicRegistrationError,
  validatePublicRegistrationForm,
} from '../../utils/publicRegistrationHelpers'

function pickInitialTicketId(tickets = []) {
  const firstAvailable = tickets.find((item) => item.is_available)
  return firstAvailable ? firstAvailable.id : null
}

function PublicEventView({ slug }) {
  const { isAuthenticated } = useAuth()

  const [publicData, setPublicData] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isNotFound, setIsNotFound] = useState(false)
  const [loadError, setLoadError] = useState('')

  const [selectedTicketId, setSelectedTicketId] = useState(null)
  const [answers, setAnswers] = useState(() =>
    buildInitialRegistrationAnswers([]),
  )
  const [ticketError, setTicketError] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [confirmation, setConfirmation] = useState(null)
  const submissionLock = useRef(false)

  const applyLoadedData = useCallback((data, { preserveForm = false } = {}) => {
    setPublicData(data)
    setIsNotFound(false)
    setLoadError('')

    const fields = data?.registration_form?.fields_json || []
    const tickets = data?.tickets || []

    setSelectedTicketId((prev) => {
      if (
        preserveForm &&
        prev != null &&
        tickets.some(
          (t) =>
            Number(t.id) === Number(prev) &&
            t.is_available,
        )
      ) {
        return prev
      }
      return pickInitialTicketId(tickets)
    })

    if (!preserveForm) {
      setAnswers(buildInitialRegistrationAnswers(fields))
      setTicketError('')
      setFieldErrors({})
      setSubmitError('')
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()

    getPublicEventBySlug(slug, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) {
          applyLoadedData(data)
        }
      })
      .catch((error) => {
        if (controller.signal.aborted || isRequestCanceled(error)) {
          return
        }
        if (axios.isAxiosError(error) && error.response?.status === 404) {
          setIsNotFound(true)
          setLoadError('')
        } else {
          setIsNotFound(false)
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
  }, [slug, applyLoadedData])

  const reloadPublicEvent = useCallback(
    async ({ preserveForm = false, showLoading = false } = {}) => {
      if (showLoading) {
        setIsLoading(true)
      }
      try {
        const data = await getPublicEventBySlug(slug)
        applyLoadedData(data, { preserveForm })
      } catch (error) {
        if (isRequestCanceled(error)) return
        if (axios.isAxiosError(error) && error.response?.status === 404) {
          setIsNotFound(true)
          setLoadError('')
        } else {
          setLoadError(extractApiErrorMessage(error))
        }
      } finally {
        if (showLoading) {
          setIsLoading(false)
        }
      }
    },
    [slug, applyLoadedData],
  )

  const handleSelectTicket = (ticketId) => {
    setSelectedTicketId(ticketId)
    if (ticketError) setTicketError('')
    if (submitError) setSubmitError('')
  }

  const handleChangeAnswer = (key, value) => {
    setAnswers((prev) => ({
      ...prev,
      [key]: value,
    }))
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev }
        delete next[key]
        return next
      })
    }
    if (submitError) setSubmitError('')
  }

  const handleSubmitRegistration = async (event) => {
    event.preventDefault()
    if (submissionLock.current || isSubmitting || !publicData) return

    const formFields = publicData.registration_form?.fields_json || []
    const tickets = publicData.tickets || []

    const validation = validatePublicRegistrationForm({
      ticketCategoryId: selectedTicketId,
      tickets,
      formFields,
      answers,
    })

    if (validation.hasErrors) {
      setTicketError(validation.ticketError)
      setFieldErrors(validation.fieldErrors)
      setSubmitError('Please fix the highlighted fields before submitting.')
      return
    }

    setTicketError('')
    setFieldErrors({})
    setSubmitError('')
    submissionLock.current = true
    setIsSubmitting(true)

    const payload = buildPublicRegistrationPayload({
      ticketCategoryId: selectedTicketId,
      formFields,
      answers,
    })

    try {
      const result = await registerForPublicEvent(slug, payload)
      setConfirmation(result)
      window.scrollTo?.({ top: 0, behavior: 'smooth' })
    } catch (error) {
      const backendFieldErrors = extractPublicRegistrationFieldErrors(
        error,
        formFields,
      )
      setFieldErrors(backendFieldErrors)
      setSubmitError(
        Object.keys(backendFieldErrors).length > 0
          ? 'Please review the highlighted registration details.'
          : formatPublicRegistrationError(error),
      )
      if (
        axios.isAxiosError(error) &&
        (error.response?.status === 409 || error.response?.status === 404)
      ) {
        await reloadPublicEvent({ preserveForm: true })
      }
    } finally {
      submissionLock.current = false
      setIsSubmitting(false)
    }
  }

  const handleReturnToEvent = async () => {
    setConfirmation(null)
    await reloadPublicEvent({ preserveForm: false })
  }

  const rawTheme = publicData?.landing_page?.theme_json || DEFAULT_THEME
  const primaryColor =
    normalizeHexColor(rawTheme.primary_color) || DEFAULT_THEME.primary_color
  const backgroundColor =
    normalizeHexColor(rawTheme.background_color) ||
    DEFAULT_THEME.background_color
  const textColor =
    normalizeHexColor(rawTheme.text_color) || DEFAULT_THEME.text_color
  const fontFamily =
    FONT_STACKS[rawTheme.font_family] || FONT_STACKS[DEFAULT_THEME.font_family]

  return (
    <div className="min-h-screen bg-[var(--color-canvas)]">
      {/* Public Top Navigation */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-8 w-8 items-center justify-center rounded-lg text-white"
              style={{ backgroundColor: primaryColor }}
            >
              <CalendarDays className="h-4 w-4" aria-hidden="true" />
            </div>
            <span className="text-sm font-semibold text-slate-900">
              EventFlow
            </span>
          </div>

          <Link to={isAuthenticated ? '/dashboard' : '/login'}>
            <Button variant="secondary" size="sm">
              {isAuthenticated ? 'Organizer Dashboard' : 'Organizer Sign In'}
            </Button>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        {isLoading ? (
          <Card>
            <CardContent>
              <LoadingState label="Loading event page..." fullHeight />
            </CardContent>
          </Card>
        ) : isNotFound ? (
          <PublicEventNotFound slug={slug} />
        ) : loadError || !publicData ? (
          <ErrorState
            title="Could not load event"
            message={loadError || 'Unable to load event details.'}
            onRetry={() => reloadPublicEvent({ showLoading: true })}
          />
        ) : confirmation ? (
          <RegistrationSuccess
            confirmation={confirmation}
            primaryColor={primaryColor}
            onReturnToEvent={handleReturnToEvent}
          />
        ) : (
          <div
            className="space-y-8 rounded-2xl p-4 sm:p-6"
            style={{
              backgroundColor,
              color: textColor,
              fontFamily,
            }}
          >
            <PublicEventHero
              event={publicData.event}
              landingPage={publicData.landing_page}
              registrationStatus={publicData.registration_status}
              primaryColor={primaryColor}
            />

            <PublicEventSections
              sections={publicData.landing_page?.sections || []}
              primaryColor={primaryColor}
            />

            {/* Registration & Tickets Card (always crisp high-contrast white card) */}
            <section id="registration-section">
              <Card className="text-slate-900">
                <CardHeader>
                  <CardTitle className="text-lg">
                    Event Tickets &amp; Registration
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-6">
                  {!publicData.registration_status?.can_register ? (
                    <div className="space-y-6">
                      <RegistrationClosed
                        unavailableReason={
                          publicData.registration_status?.unavailable_reason
                        }
                      />

                      {Array.isArray(publicData.tickets) &&
                        publicData.tickets.length > 0 && (
                          <PublicTicketSelection
                            tickets={publicData.tickets}
                            selectedTicketId={null}
                            eventRemaining={
                              publicData.registration_status?.event_remaining
                            }
                            disabled
                            primaryColor={primaryColor}
                            onSelectTicket={() => {}}
                          />
                        )}
                    </div>
                  ) : (
                    <div className="space-y-6">
                      <PublicTicketSelection
                        tickets={publicData.tickets}
                        selectedTicketId={selectedTicketId}
                        eventRemaining={
                          publicData.registration_status?.event_remaining
                        }
                        error={ticketError}
                        disabled={isSubmitting}
                        primaryColor={primaryColor}
                        onSelectTicket={handleSelectTicket}
                      />

                      <DynamicRegistrationForm
                        registrationForm={publicData.registration_form}
                        answers={answers}
                        fieldErrors={fieldErrors}
                        submitError={submitError}
                        isSubmitting={isSubmitting}
                        primaryColor={primaryColor}
                        onChangeAnswer={handleChangeAnswer}
                        onSubmit={handleSubmitRegistration}
                      />
                    </div>
                  )}
                </CardContent>
              </Card>
            </section>
          </div>
        )}
      </main>
    </div>
  )
}

export function PublicEventPage() {
  const { slug } = useParams()
  return <PublicEventView key={slug} slug={slug} />
}
