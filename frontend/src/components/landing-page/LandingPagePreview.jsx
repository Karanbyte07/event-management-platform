import { useState } from 'react'
import {
  CalendarDays,
  CheckCircle2,
  ExternalLink,
  Globe,
  HelpCircle,
  Mail,
  MapPin,
  Phone,
  Sparkles,
  User,
} from 'lucide-react'
import { formatDateTime } from '../../utils/dateFormat'
import {
  DEFAULT_THEME,
  FONT_STACKS,
  normalizeHexColor,
} from '../../utils/landingPageHelpers'
import { MediaImage } from '../common/MediaImage'
import { resolveImageUrl } from '../../services/mediaService'

function isSafeHttpUrl(url) {
  if (!url) return false
  try {
    const parsed = new URL(String(url).trim())
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

function AvatarImage({ src, name, accentColor }) {
  const [failedSrc, setFailedSrc] = useState('')
  if (src && resolveImageUrl(src) && failedSrc !== src) {
    return (
      <MediaImage
        src={src}
        alt={name}
        onError={() => setFailedSrc(src)}
        className="h-14 w-14 shrink-0 rounded-full border border-slate-200 object-cover"
      />
    )
  }
  return (
    <div
      className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-white"
      style={{ backgroundColor: accentColor }}
    >
      <User className="h-6 w-6" aria-hidden="true" />
    </div>
  )
}

function SectionRenderer({ section, primaryColor }) {
  const content = section.content_json || {}
  const heading = section.title

  return (
    <section className="space-y-4 border-t border-slate-200/40 pt-6 first:border-t-0 first:pt-0">
      {heading && (
        <div className="space-y-1.5">
          <h2 className="text-lg font-bold tracking-tight">{heading}</h2>
          <div
            className="h-1 w-10 rounded-full"
            style={{ backgroundColor: primaryColor }}
          />
        </div>
      )}

      {section.section_type === 'about' && (
        <div className="space-y-3">
          {content.summary && (
            <p className="whitespace-pre-line text-sm leading-relaxed opacity-85">
              {content.summary}
            </p>
          )}
          {Array.isArray(content.highlights) &&
            content.highlights.some((h) => String(h).trim()) && (
              <ul className="space-y-2">
                {content.highlights
                  .filter((h) => String(h).trim())
                  .map((item, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 text-sm opacity-90"
                    >
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0"
                        style={{ color: primaryColor }}
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
              </ul>
            )}
        </div>
      )}

      {section.section_type === 'schedule' && (
        <div className="space-y-2.5">
          {(content.items || []).map((item, idx) => (
            <div
              key={idx}
              className="rounded-lg border border-slate-200/60 bg-white/10 p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-semibold">
                  {item.title || 'Untitled Session'}
                </span>
                {item.time && (
                  <span
                    className="rounded-full px-2.5 py-0.5 text-xs font-medium text-white"
                    style={{ backgroundColor: primaryColor }}
                  >
                    {item.time}
                  </span>
                )}
              </div>
              {item.description && (
                <p className="mt-1.5 text-xs leading-relaxed opacity-80">
                  {item.description}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {section.section_type === 'speakers' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {(content.items || []).map((speaker, idx) => (
            <div
              key={idx}
              className="flex items-start gap-3 rounded-lg border border-slate-200/60 p-3.5"
            >
              <AvatarImage
                src={speaker.photo_url}
                name={speaker.name || 'Speaker'}
                accentColor={primaryColor}
              />
              <div className="min-w-0 space-y-0.5">
                <p className="truncate text-sm font-semibold">
                  {speaker.name || 'Guest Speaker'}
                </p>
                {speaker.role && (
                  <p
                    className="truncate text-xs font-medium"
                    style={{ color: primaryColor }}
                  >
                    {speaker.role}
                  </p>
                )}
                {speaker.bio && (
                  <p className="mt-1 line-clamp-3 text-xs opacity-80">
                    {speaker.bio}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {section.section_type === 'sponsors' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {(content.items || []).map((sponsor, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between gap-3 rounded-lg border border-slate-200/60 p-3.5"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">
                  {sponsor.name || 'Partner'}
                </p>
                {sponsor.website_url && isSafeHttpUrl(sponsor.website_url) && (
                  <a
                    href={sponsor.website_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-0.5 inline-flex items-center gap-1 text-xs underline"
                    style={{ color: primaryColor }}
                  >
                    Visit website
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                )}
              </div>
              {sponsor.logo_url && resolveImageUrl(sponsor.logo_url) && (
                <MediaImage
                  src={sponsor.logo_url}
                  alt={sponsor.name || 'Sponsor logo'}
                  className="h-10 max-w-24 shrink-0 rounded object-contain"
                />
              )}
            </div>
          ))}
        </div>
      )}

      {section.section_type === 'venue' && (
        <div className="space-y-2 rounded-lg border border-slate-200/60 p-4 text-sm">
          {content.venue_name && (
            <p className="font-semibold">{content.venue_name}</p>
          )}
          {content.address && (
            <p className="flex items-start gap-2 text-xs opacity-85">
              <MapPin
                className="mt-0.5 h-3.5 w-3.5 shrink-0"
                style={{ color: primaryColor }}
                aria-hidden="true"
              />
              <span className="whitespace-pre-line">{content.address}</span>
            </p>
          )}
          {content.details && (
            <p className="text-xs opacity-80">{content.details}</p>
          )}
          {content.map_url && isSafeHttpUrl(content.map_url) && (
            <a
              href={content.map_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium underline"
              style={{ color: primaryColor }}
            >
              Open Map &amp; Directions
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          )}
        </div>
      )}

      {section.section_type === 'faqs' && (
        <div className="space-y-2.5">
          {(content.items || []).map((faq, idx) => (
            <div
              key={idx}
              className="rounded-lg border border-slate-200/60 p-3.5"
            >
              <p className="flex items-start gap-2 text-sm font-semibold">
                <HelpCircle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  style={{ color: primaryColor }}
                  aria-hidden="true"
                />
                <span>{faq.question || 'Question'}</span>
              </p>
              {faq.answer && (
                <p className="mt-1.5 pl-6 text-xs leading-relaxed opacity-80">
                  {faq.answer}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {section.section_type === 'contact' && (
        <div className="space-y-2 rounded-lg border border-slate-200/60 p-4 text-sm">
          {content.heading && (
            <p className="font-semibold">{content.heading}</p>
          )}

          <div className="flex flex-wrap gap-4 text-xs opacity-85">
            {content.email && (
              <span className="inline-flex items-center gap-1.5">
                <Mail
                  className="h-3.5 w-3.5"
                  style={{ color: primaryColor }}
                  aria-hidden="true"
                />
                {content.email}
              </span>
            )}
            {content.phone && (
              <span className="inline-flex items-center gap-1.5">
                <Phone
                  className="h-3.5 w-3.5"
                  style={{ color: primaryColor }}
                  aria-hidden="true"
                />
                {content.phone}
              </span>
            )}
          </div>
          {content.additional_info && (
            <p className="whitespace-pre-line text-xs opacity-80">
              {content.additional_info}
            </p>
          )}
        </div>
      )}

      {section.section_type === 'image' && content.image_url && (
        <figure className="space-y-2">
          <MediaImage
            src={content.image_url}
            alt={content.caption || heading || 'Event image'}
            className="max-h-96 w-full rounded-xl object-cover"
          />
          {content.caption && (
            <figcaption className="text-sm opacity-80">
              {content.caption}
            </figcaption>
          )}
        </figure>
      )}
    </section>
  )
}

export function LandingPagePreview({ event, draft, isFullPreview = false }) {
  const [bannerFailed, setBannerFailed] = useState('')
  const rawTheme = draft?.theme_json || DEFAULT_THEME
  const primaryColor =
    normalizeHexColor(rawTheme.primary_color) || DEFAULT_THEME.primary_color
  const backgroundColor =
    normalizeHexColor(rawTheme.background_color) ||
    DEFAULT_THEME.background_color
  const textColor =
    normalizeHexColor(rawTheme.text_color) || DEFAULT_THEME.text_color
  const fontFamily =
    FONT_STACKS[rawTheme.font_family] || FONT_STACKS[DEFAULT_THEME.font_family]

  const visibleSections = (draft?.sections || []).filter((s) => s.is_visible)
  const hiddenCount = (draft?.sections || []).length - visibleSections.length
  const bannerUrl = event?.banner_url
  const showBannerImage =
    bannerUrl && resolveImageUrl(bannerUrl) && bannerFailed !== bannerUrl

  return (
    <div
      className={`overflow-hidden rounded-xl border border-slate-200 shadow-xs ${
        isFullPreview ? 'mx-auto max-w-4xl shadow-md' : ''
      }`}
      style={{
        backgroundColor,
        color: textColor,
        fontFamily,
      }}
    >
      {/* Hero / Banner */}
      <div className="relative overflow-hidden border-b border-slate-200/30">
        {showBannerImage ? (
          <div className="h-44 w-full bg-slate-900 sm:h-52">
            <MediaImage
              src={bannerUrl}
              alt={`${event?.name || 'Event'} banner`}
              onError={() => setBannerFailed(bannerUrl)}
              className="h-full w-full object-cover opacity-85"
            />
          </div>
        ) : (
          <div
            className="h-24 w-full"
            style={{
              background: `linear-gradient(135deg, ${primaryColor}, ${primaryColor}CC)`,
            }}
          />
        )}

        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
            {event?.category && (
              <span
                className="rounded-full px-2.5 py-0.5 text-white"
                style={{ backgroundColor: primaryColor }}
              >
                {event.category}
              </span>
            )}
            {event?.mode && (
              <span className="inline-flex items-center gap-1 rounded-full border border-current/20 px-2.5 py-0.5 capitalize opacity-80">
                <Globe className="h-3 w-3" aria-hidden="true" />
                {event.mode}
              </span>
            )}
          </div>

          <h1 className="mt-3 text-2xl font-bold tracking-tight">
            {draft?.page_title?.trim() || event?.name || 'Untitled Event'}
          </h1>

          {draft?.tagline?.trim() && (
            <p className="mt-1.5 text-sm font-medium opacity-80">
              {draft.tagline}
            </p>
          )}

          {event?.description && (
            <p className="mt-3 line-clamp-3 text-sm leading-relaxed opacity-85">
              {event.description}
            </p>
          )}

          {event && (
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs opacity-80">
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays
                  className="h-3.5 w-3.5"
                  style={{ color: primaryColor }}
                  aria-hidden="true"
                />
                {formatDateTime(event.start_at)} – {formatDateTime(event.end_at)}
              </span>
              {event.venue && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin
                    className="h-3.5 w-3.5"
                    style={{ color: primaryColor }}
                    aria-hidden="true"
                  />
                  {event.venue}
                </span>
              )}
            </div>
          )}

          <div className="mt-5">
            <span
              className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white shadow-xs"
              style={{ backgroundColor: primaryColor }}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Register Now (Free)
            </span>
          </div>
        </div>
      </div>

      {/* Rendered Visible Sections */}
      <div className="space-y-6 p-5 sm:p-6">
        {visibleSections.length === 0 ? (
          <div className="rounded-lg border border-dashed border-current/20 p-6 text-center text-xs opacity-70">
            No visible sections configured yet. Add sections or toggle
            visibility to see them rendered here.
          </div>
        ) : (
          visibleSections.map((section) => (
            <SectionRenderer
              key={section.clientKey}
              section={section}
              primaryColor={primaryColor}
            />
          ))
        )}

        {hiddenCount > 0 && !isFullPreview && (
          <p className="border-t border-slate-200/40 pt-3 text-center text-[11px] opacity-60">
            {hiddenCount} hidden {hiddenCount === 1 ? 'section' : 'sections'}{' '}
            excluded from public view
          </p>
        )}
      </div>
    </div>
  )
}
