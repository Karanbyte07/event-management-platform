import { useState } from 'react'
import {
  ArrowDownCircle,
  CalendarDays,
  Globe,
  Mail,
  MapPin,
  Phone,
  UserCheck,
} from 'lucide-react'
import { formatDateTime } from '../../utils/dateFormat'
import { getPublicUnavailableInfo } from '../../utils/publicRegistrationHelpers'

function isSafeHttpUrl(url) {
  if (!url) return false
  try {
    const parsed = new URL(String(url).trim())
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

export function PublicEventHero({
  event,
  landingPage,
  registrationStatus,
  primaryColor,
}) {
  const [bannerFailed, setBannerFailed] = useState('')
  const [logoFailed, setLogoFailed] = useState('')

  const showBanner =
    event?.banner_url &&
    isSafeHttpUrl(event.banner_url) &&
    bannerFailed !== event.banner_url
  const showLogo =
    event?.logo_url &&
    isSafeHttpUrl(event.logo_url) &&
    logoFailed !== event.logo_url

  const canRegister = Boolean(registrationStatus?.can_register)
  const unavailableInfo = getPublicUnavailableInfo(
    registrationStatus?.unavailable_reason,
  )

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200/50 shadow-sm">
      {showBanner ? (
        <div className="h-52 w-full bg-slate-900 sm:h-72">
          <img
            src={event.banner_url}
            alt={`${event.name} banner`}
            onError={() => setBannerFailed(event.banner_url)}
            className="h-full w-full object-cover"
          />
        </div>
      ) : (
        <div
          className="h-32 w-full sm:h-40"
          style={{
            background: `linear-gradient(135deg, ${primaryColor}, ${primaryColor}BF)`,
          }}
        />
      )}

      <div className="space-y-5 p-6 sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4">
            {showLogo && (
              <img
                src={event.logo_url}
                alt={`${event.name} logo`}
                onError={() => setLogoFailed(event.logo_url)}
                className="h-16 w-16 shrink-0 rounded-xl border border-slate-200 bg-white object-cover p-1 shadow-xs"
              />
            )}

            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
                {event?.category && (
                  <span
                    className="rounded-full px-3 py-0.5 text-white"
                    style={{ backgroundColor: primaryColor }}
                  >
                    {event.category}
                  </span>
                )}
                {event?.mode && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-current/25 px-3 py-0.5 capitalize opacity-85">
                    <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                    {event.mode}
                  </span>
                )}
                <span className="rounded-full border border-current/25 px-3 py-0.5 opacity-85">
                  {canRegister ? 'Registration Open' : unavailableInfo.title}
                </span>
              </div>

              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                {landingPage?.page_title || event?.name}
              </h1>

              {landingPage?.tagline && (
                <p className="text-base font-medium opacity-85">
                  {landingPage.tagline}
                </p>
              )}
            </div>
          </div>

          <a
            href="#registration-section"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-opacity hover:opacity-90"
            style={{ backgroundColor: primaryColor }}
          >
            <ArrowDownCircle className="h-4 w-4" aria-hidden="true" />
            {canRegister ? 'Register Now' : 'View Tickets & Status'}
          </a>
        </div>

        {event?.description && (
          <p className="whitespace-pre-line text-sm leading-relaxed opacity-85 sm:text-base">
            {event.description}
          </p>
        )}

        <div className="grid grid-cols-1 gap-4 border-t border-current/15 pt-5 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <div className="flex items-start gap-2.5">
            <CalendarDays
              className="mt-0.5 h-4 w-4 shrink-0"
              style={{ color: primaryColor }}
              aria-hidden="true"
            />
            <div>
              <p className="text-xs font-semibold tracking-wider uppercase opacity-65">
                Date &amp; Time
              </p>
              <p className="mt-0.5 text-xs font-medium sm:text-sm">
                {formatDateTime(event.start_at)} to {formatDateTime(event.end_at)}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <MapPin
              className="mt-0.5 h-4 w-4 shrink-0"
              style={{ color: primaryColor }}
              aria-hidden="true"
            />
            <div>
              <p className="text-xs font-semibold tracking-wider uppercase opacity-65">
                Venue (<span className="capitalize">{event.mode}</span>)
              </p>
              <p className="mt-0.5 text-xs font-medium sm:text-sm">
                {event.venue}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2.5 sm:col-span-2 lg:col-span-1">
            <UserCheck
              className="mt-0.5 h-4 w-4 shrink-0"
              style={{ color: primaryColor }}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold tracking-wider uppercase opacity-65">
                Organizer
              </p>
              <p className="mt-0.5 truncate text-xs font-medium sm:text-sm">
                {event.organizer_name}
              </p>
              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs opacity-80">
                <span className="inline-flex items-center gap-1">
                  <Mail className="h-3 w-3" aria-hidden="true" />
                  {event.contact_email}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Phone className="h-3 w-3" aria-hidden="true" />
                  {event.contact_phone}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
