import { useState } from 'react'
import {
  CheckCircle2,
  ExternalLink,
  HelpCircle,
  Mail,
  MapPin,
  Phone,
  User,
} from 'lucide-react'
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

function SpeakerAvatar({ src, name, primaryColor }) {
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
      style={{ backgroundColor: primaryColor }}
    >
      <User className="h-6 w-6" aria-hidden="true" />
    </div>
  )
}

function renderSectionBody(section, primaryColor) {
  const content = section.content_json || {}

  switch (section.section_type) {
    case 'about': {
      const description = content.summary ?? content.description ?? ''
      const highlights = Array.isArray(content.highlights)
        ? content.highlights.filter((item) => String(item).trim())
        : []
      return (
        <div className="space-y-4">
          {description && (
            <p className="whitespace-pre-line text-sm leading-relaxed opacity-85 sm:text-base">
              {description}
            </p>
          )}
          {highlights.length > 0 && (
            <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {highlights.map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 rounded-xl border border-current/15 p-3 text-sm"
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
      )
    }

    case 'schedule': {
      const items = Array.isArray(content.items) ? content.items : []
      return (
        <div className="space-y-3">
          {items.map((item, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-current/15 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold sm:text-base">
                  {item.title || 'Session'}
                </h3>
                {item.time && (
                  <span
                    className="rounded-full px-3 py-0.5 text-xs font-medium text-white"
                    style={{ backgroundColor: primaryColor }}
                  >
                    {item.time}
                  </span>
                )}
              </div>
              {item.description && (
                <p className="mt-2 text-xs leading-relaxed opacity-85 sm:text-sm">
                  {item.description}
                </p>
              )}
            </div>
          ))}
        </div>
      )
    }

    case 'speakers': {
      const items = Array.isArray(content.items) ? content.items : []
      return (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {items.map((speaker, idx) => {
            const photoUrl = speaker.photo_url ?? speaker.image_url ?? ''
            const role = speaker.role ?? speaker.designation ?? ''
            const bio = speaker.bio ?? speaker.biography ?? ''
            return (
              <div
                key={idx}
                className="flex items-start gap-4 rounded-xl border border-current/15 p-4"
              >
                <SpeakerAvatar
                  src={photoUrl}
                  name={speaker.name || 'Guest Speaker'}
                  primaryColor={primaryColor}
                />
                <div className="min-w-0 space-y-1">
                  <p className="truncate text-sm font-semibold sm:text-base">
                    {speaker.name || 'Guest Speaker'}
                  </p>
                  {role && (
                    <p
                      className="truncate text-xs font-medium sm:text-sm"
                      style={{ color: primaryColor }}
                    >
                      {role}
                    </p>
                  )}
                  {bio && (
                    <p className="text-xs leading-relaxed opacity-85 sm:text-sm">
                      {bio}
                    </p>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )
    }

    case 'sponsors': {
      const items = Array.isArray(content.items) ? content.items : []
      return (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((sponsor, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between gap-3 rounded-xl border border-current/15 p-4"
            >
              <div className="min-w-0 space-y-1">
                <p className="truncate text-sm font-semibold">
                  {sponsor.name || 'Partner'}
                </p>
                {sponsor.tier && (
                  <p className="text-xs opacity-70">{sponsor.tier}</p>
                )}
                {sponsor.website_url && isSafeHttpUrl(sponsor.website_url) && (
                  <a
                    href={sponsor.website_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium underline"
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
                  className="h-12 max-w-24 shrink-0 rounded bg-white p-1 object-contain"
                />
              )}

            </div>
          ))}
        </div>
      )
    }

    case 'venue':
      return (
        <div className="space-y-3 rounded-xl border border-current/15 p-5">
          {content.venue_name && (
            <p className="text-base font-semibold">{content.venue_name}</p>
          )}
          {content.address && (
            <p className="flex items-start gap-2 text-sm opacity-85">
              <MapPin
                className="mt-0.5 h-4 w-4 shrink-0"
                style={{ color: primaryColor }}
                aria-hidden="true"
              />
              <span className="whitespace-pre-line">{content.address}</span>
            </p>
          )}
          {content.details && (
            <p className="whitespace-pre-line text-sm opacity-85">
              {content.details}
            </p>
          )}
          {content.map_url && isSafeHttpUrl(content.map_url) && (
            <a
              href={content.map_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-medium underline"
              style={{ color: primaryColor }}
            >
              Open Map &amp; Directions
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          )}
        </div>
      )

    case 'faqs': {
      const items = Array.isArray(content.items) ? content.items : []
      return (
        <div className="space-y-3">
          {items.map((faq, idx) => (
            <div key={idx} className="rounded-xl border border-current/15 p-4">
              <p className="flex items-start gap-2 text-sm font-semibold sm:text-base">
                <HelpCircle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  style={{ color: primaryColor }}
                  aria-hidden="true"
                />
                <span>{faq.question || 'Question'}</span>
              </p>
              {faq.answer && (
                <p className="mt-2 pl-6 text-xs leading-relaxed opacity-85 sm:text-sm">
                  {faq.answer}
                </p>
              )}
            </div>
          ))}
        </div>
      )
    }

    case 'contact':
      return (
        <div className="space-y-3 rounded-xl border border-current/15 p-5">
          {content.heading && (
            <p className="text-base font-semibold">{content.heading}</p>
          )}
          <div className="flex flex-wrap gap-5 text-sm opacity-90">
            {content.email && (
              <a
                href={`mailto:${content.email}`}
                className="inline-flex items-center gap-2 hover:underline"
              >
                <Mail
                  className="h-4 w-4"
                  style={{ color: primaryColor }}
                  aria-hidden="true"
                />
                {content.email}
              </a>
            )}
            {content.phone && (
              <span className="inline-flex items-center gap-2">
                <Phone
                  className="h-4 w-4"
                  style={{ color: primaryColor }}
                  aria-hidden="true"
                />
                {content.phone}
              </span>
            )}
          </div>
          {content.additional_info && (
            <p className="whitespace-pre-line text-sm opacity-85">
              {content.additional_info}
            </p>
          )}
        </div>
      )

    case 'image':
      return content.image_url ? (
        <figure className="space-y-3">
          <MediaImage
            src={content.image_url}
            alt={content.caption || section.title || 'Event image'}
            className="max-h-[32rem] w-full rounded-xl object-cover"
          />
          {content.caption && (
            <figcaption className="text-sm opacity-80">
              {content.caption}
            </figcaption>
          )}
        </figure>
      ) : null

    default:
      return null
  }
}

export function PublicEventSections({ sections, primaryColor }) {
  if (!Array.isArray(sections) || sections.length === 0) {
    return null
  }

  const orderedSections = [...sections].sort(
    (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0),
  )

  return (
    <div className="space-y-8">
      {orderedSections.map((section, idx) => (
        <section
          key={`${section.section_type}-${section.sort_order}-${idx}`}
          className="space-y-4 rounded-2xl border border-current/15 p-6 sm:p-8"
        >
          {section.title && (
            <div className="space-y-2">
              <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
                {section.title}
              </h2>
              <div
                className="h-1 w-12 rounded-full"
                style={{ backgroundColor: primaryColor }}
              />
            </div>
          )}
          {renderSectionBody(section, primaryColor)}
        </section>
      ))}
    </div>
  )
}
