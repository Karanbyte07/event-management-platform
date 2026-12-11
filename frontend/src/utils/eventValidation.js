import { validateEmail, validatePhone } from './authValidation.js'

export const EMPTY_EVENT_FORM = {
  name: '',
  description: '',
  category: '',
  startDate: '',
  startTime: '',
  endDate: '',
  endTime: '',
  venue: '',
  mode: 'offline',
  organizer_name: '',
  contact_email: '',
  contact_phone: '',
  banner_url: '',
  logo_url: '',
}

export function mapEventToForm(event) {
  const startParts = splitIsoToLocalDateAndTime(event?.start_at)
  const endParts = splitIsoToLocalDateAndTime(event?.end_at)
  return {
    name: event?.name ?? '',
    description: event?.description ?? '',
    category: event?.category ?? '',
    startDate: startParts.date,
    startTime: startParts.time,
    endDate: endParts.date,
    endTime: endParts.time,
    venue: event?.venue ?? '',
    mode: event?.mode ?? 'offline',
    organizer_name: event?.organizer_name ?? '',
    contact_email: event?.contact_email ?? '',
    contact_phone: event?.contact_phone ?? '',
    banner_url: event?.banner_url ?? '',
    logo_url: event?.logo_url ?? '',
  }
}

export function clearEventFieldError(prevErrors, field) {
  const isDateField = ['startDate', 'startTime', 'endDate', 'endTime'].includes(
    field,
  )
  if (
    !prevErrors[field] &&
    (!isDateField ||
      (!prevErrors.startDate &&
        !prevErrors.endDate &&
        !prevErrors.startTime &&
        !prevErrors.endTime))
  ) {
    return prevErrors
  }
  const next = { ...prevErrors }
  delete next[field]
  if (isDateField) {
    delete next.startDate
    delete next.endDate
    delete next.startTime
    delete next.endTime
  }
  return next
}

export function mapBackendEventFieldErrors(rawErrors) {
  const mapped = { ...rawErrors }
  if (rawErrors?.start_at && !mapped.startDate) {
    mapped.startDate = rawErrors.start_at
  }
  if (rawErrors?.end_at && !mapped.endDate) {
    mapped.endDate = rawErrors.end_at
  }
  return mapped
}

export const EVENT_MODES = [
  { value: 'offline', label: 'Offline (In-Person)' },
  { value: 'online', label: 'Online (Virtual)' },
]

export const EVENT_CATEGORY_SUGGESTIONS = [
  'Conference',
  'Workshop',
  'Hackathon',
  'Meetup',
  'Webinar',
  'Festival',
  'Competition',
  'Community',
]

function pad2(value) {
  return String(value).padStart(2, '0')
}

export function parseLocalDateTime(dateStr, timeStr) {
  const cleanDate = String(dateStr ?? '').trim()
  const cleanTime = String(timeStr ?? '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    return null
  }
  if (!/^\d{2}:\d{2}(:\d{2})?$/.test(cleanTime)) {
    return null
  }

  const [year, month, day] = cleanDate.split('-').map(Number)
  const [hour, minute, second = 0] = cleanTime.split(':').map(Number)
  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59 ||
    second < 0 ||
    second > 59
  ) {
    return null
  }

  const localDate = new Date(year, month - 1, day, hour, minute, second, 0)
  if (
    Number.isNaN(localDate.getTime()) ||
    localDate.getFullYear() !== year ||
    localDate.getMonth() !== month - 1 ||
    localDate.getDate() !== day ||
    localDate.getHours() !== hour ||
    localDate.getMinutes() !== minute
  ) {
    return null
  }

  return localDate
}

export function toTimezoneAwareIso(dateStr, timeStr) {
  const localDate = parseLocalDateTime(dateStr, timeStr)
  if (!localDate) {
    return ''
  }

  // Compute local offset for this exact timestamp without shifting wall-clock time to UTC
  const offsetMinutes = -localDate.getTimezoneOffset()
  const sign = offsetMinutes >= 0 ? '+' : '-'
  const absOffset = Math.abs(offsetMinutes)
  const offsetHours = pad2(Math.floor(absOffset / 60))
  const offsetMins = pad2(absOffset % 60)

  return (
    `${localDate.getFullYear()}-${pad2(localDate.getMonth() + 1)}-${pad2(localDate.getDate())}` +
    `T${pad2(localDate.getHours())}:${pad2(localDate.getMinutes())}:${pad2(localDate.getSeconds())}` +
    `${sign}${offsetHours}:${offsetMins}`
  )
}

export function splitIsoToLocalDateAndTime(isoValue) {
  if (!isoValue) {
    return { date: '', time: '' }
  }
  const parsed = new Date(isoValue)
  if (Number.isNaN(parsed.getTime())) {
    return { date: '', time: '' }
  }
  return {
    date: `${parsed.getFullYear()}-${pad2(parsed.getMonth() + 1)}-${pad2(parsed.getDate())}`,
    time: `${pad2(parsed.getHours())}:${pad2(parsed.getMinutes())}`,
  }
}

export function validateOptionalHttpUrl(value, label) {
  const trimmed = String(value ?? '').trim()
  if (!trimmed) {
    return ''
  }
  if (trimmed.length > 500) {
    return `${label} must be 500 characters or fewer.`
  }
  if (/^\/api\/media\/[0-9a-f-]{36}$/i.test(trimmed)) {
    return ''
  }
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return `${label} must start with http:// or https://.`
    }
  } catch {
    return `Enter a valid URL starting with http:// or https://.`
  }
  return ''
}

export function validateEventStep(step, values) {
  const errors = {}

  if (step === 1) {
    const name = String(values?.name ?? '').trim()
    if (!name) {
      errors.name = 'Event name is required.'
    } else if (name.length > 200) {
      errors.name = 'Event name must be 200 characters or fewer.'
    }

    const description = String(values?.description ?? '').trim()
    if (!description) {
      errors.description = 'Event description is required.'
    }

    const category = String(values?.category ?? '').trim()
    if (!category) {
      errors.category = 'Event category is required.'
    } else if (category.length > 100) {
      errors.category = 'Event category must be 100 characters or fewer.'
    }
  }

  if (step === 2) {
    const startLocal = parseLocalDateTime(values?.startDate, values?.startTime)
    if (!String(values?.startDate ?? '').trim()) {
      errors.startDate = 'Start date is required.'
    } else if (!startLocal && String(values?.startTime ?? '').trim()) {
      errors.startDate = 'Enter a valid start date.'
    }
    if (!String(values?.startTime ?? '').trim()) {
      errors.startTime = 'Start time is required.'
    } else if (!startLocal && !errors.startDate) {
      errors.startTime = 'Enter a valid start time.'
    }

    const endLocal = parseLocalDateTime(values?.endDate, values?.endTime)
    if (!String(values?.endDate ?? '').trim()) {
      errors.endDate = 'End date is required.'
    } else if (!endLocal && String(values?.endTime ?? '').trim()) {
      errors.endDate = 'Enter a valid end date.'
    }
    if (!String(values?.endTime ?? '').trim()) {
      errors.endTime = 'End time is required.'
    } else if (!endLocal && !errors.endDate) {
      errors.endTime = 'Enter a valid end time.'
    }

    if (startLocal && endLocal && endLocal.getTime() <= startLocal.getTime()) {
      errors.endDate = 'End date and time must be later than the start date and time.'
    }

    const venue = String(values?.venue ?? '').trim()
    if (!venue) {
      errors.venue = 'Venue or meeting location is required.'
    } else if (venue.length > 300) {
      errors.venue = 'Venue must be 300 characters or fewer.'
    }

    if (values?.mode !== 'online' && values?.mode !== 'offline') {
      errors.mode = 'Select whether the event is online or offline.'
    }
  }

  if (step === 3) {
    const organizerName = String(values?.organizer_name ?? '').trim()
    if (!organizerName) {
      errors.organizer_name = 'Organizer name is required.'
    } else if (organizerName.length > 150) {
      errors.organizer_name = 'Organizer name must be 150 characters or fewer.'
    }

    const emailError = validateEmail(values?.contact_email)
    if (emailError) {
      errors.contact_email = emailError
    }

    const phoneError = validatePhone(values?.contact_phone)
    if (phoneError) {
      errors.contact_phone = phoneError
    }

    const bannerError = validateOptionalHttpUrl(
      values?.banner_url,
      'Banner URL',
    )
    if (bannerError) {
      errors.banner_url = bannerError
    }

    const logoError = validateOptionalHttpUrl(values?.logo_url, 'Logo URL')
    if (logoError) {
      errors.logo_url = logoError
    }
  }

  return errors
}

export function validateAllEventSteps(values) {
  return {
    ...validateEventStep(1, values),
    ...validateEventStep(2, values),
    ...validateEventStep(3, values),
  }
}

export function buildEventCreatePayload(values) {
  const bannerUrl = String(values?.banner_url ?? '').trim()
  const logoUrl = String(values?.logo_url ?? '').trim()

  return {
    name: String(values?.name ?? '').trim(),
    description: String(values?.description ?? '').trim(),
    category: String(values?.category ?? '').trim(),
    start_at: toTimezoneAwareIso(values?.startDate, values?.startTime),
    end_at: toTimezoneAwareIso(values?.endDate, values?.endTime),
    venue: String(values?.venue ?? '').trim(),
    mode: values?.mode === 'online' ? 'online' : 'offline',
    organizer_name: String(values?.organizer_name ?? '').trim(),
    contact_email: String(values?.contact_email ?? '').trim().toLowerCase(),
    contact_phone: String(values?.contact_phone ?? '').trim(),
    banner_url: bannerUrl || null,
    logo_url: logoUrl || null,
  }
}

export const EVENT_STATUS_VARIANTS = {
  published: 'success',
  draft: 'warning',
  cancelled: 'danger',
}

export function getEventActionAvailability(event) {
  const status = event?.status
  return {
    isDraft: status === 'draft',
    isPublished: status === 'published',
    isCancelled: status === 'cancelled',
    canEdit: Boolean(event) && status !== 'cancelled',
    canPublish: status === 'draft',
    canUnpublish: status === 'published',
    canCancel: status === 'draft' || status === 'published',
    canDelete: Boolean(event),
  }
}

export function buildEventUpdatePayload(initialEvent, values) {
  const next = buildEventCreatePayload(values)
  if (!initialEvent) {
    return next
  }

  const updates = {}
  const textFields = [
    'name',
    'description',
    'category',
    'venue',
    'mode',
    'organizer_name',
    'contact_phone',
  ]

  for (const field of textFields) {
    if (next[field] !== (initialEvent[field] ?? '')) {
      updates[field] = next[field]
    }
  }

  const initialEmail = String(initialEvent.contact_email ?? '').trim().toLowerCase()
  if (next.contact_email !== initialEmail) {
    updates.contact_email = next.contact_email
  }

  const initialBanner = initialEvent.banner_url ?? null
  if (next.banner_url !== initialBanner) {
    updates.banner_url = next.banner_url
  }

  const initialLogo = initialEvent.logo_url ?? null
  if (next.logo_url !== initialLogo) {
    updates.logo_url = next.logo_url
  }

  const initialStart = splitIsoToLocalDateAndTime(initialEvent.start_at)
  if (
    String(values?.startDate ?? '').trim() !== initialStart.date ||
    String(values?.startTime ?? '').trim() !== initialStart.time
  ) {
    updates.start_at = next.start_at
  }

  const initialEnd = splitIsoToLocalDateAndTime(initialEvent.end_at)
  if (
    String(values?.endDate ?? '').trim() !== initialEnd.date ||
    String(values?.endTime ?? '').trim() !== initialEnd.time
  ) {
    updates.end_at = next.end_at
  }

  return updates
}
