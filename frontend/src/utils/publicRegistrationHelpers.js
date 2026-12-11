import axios from 'axios'
import { extractApiErrorMessage } from '../services/api.js'
import { validateEmail } from './authValidation.js'

export const PUBLIC_UNAVAILABLE_REASON_META = {
  event_not_published: {
    title: 'Event Not Published',
    message: 'This event is not currently published for public registration.',
    variant: 'warning',
  },
  registrations_manually_closed: {
    title: 'Registrations Closed',
    message: 'The organizer has closed registrations for this event.',
    variant: 'danger',
  },
  registration_not_started: {
    title: 'Registration Opens Soon',
    message:
      'Participant registration has not started yet. Please check back when the registration window opens.',
    variant: 'warning',
  },
  registration_deadline_passed: {
    title: 'Registration Deadline Passed',
    message: 'The registration window for this event has closed.',
    variant: 'danger',
  },
  event_capacity_reached: {
    title: 'Event Sold Out',
    message: 'Maximum event participant capacity has been reached.',
    variant: 'danger',
  },
  ticket_category_sold_out: {
    title: 'Tickets Sold Out',
    message: 'All available ticket categories for this event are currently sold out.',
    variant: 'danger',
  },
  ticket_category_inactive: {
    title: 'Ticket Unavailable',
    message: 'The selected ticket category is currently inactive.',
    variant: 'default',
  },
  registration_form_unavailable: {
    title: 'Registration Form Unavailable',
    message: 'Registration is temporarily unavailable while the organizer updates the form.',
    variant: 'warning',
  },
  no_active_tickets: {
    title: 'No Ticket Categories Available',
    message: 'No active ticket categories are currently open for registration.',
    variant: 'warning',
  },
}

const PHONE_REGEX = /^\+?[0-9\s\-().]{7,30}$/
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/

export function getPublicUnavailableInfo(reason) {
  if (!reason) {
    return {
      title: 'Registration Unavailable',
      message: 'Registrations are not currently open for this event.',
      variant: 'default',
    }
  }
  return (
    PUBLIC_UNAVAILABLE_REASON_META[reason] || {
      title: 'Registration Unavailable',
      message: reason.replace(/_/g, ' '),
      variant: 'default',
    }
  )
}

export function formatPublicRegistrationError(error) {
  const raw = extractApiErrorMessage(error)
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.detail
    if (typeof detail === 'string' && PUBLIC_UNAVAILABLE_REASON_META[detail]) {
      return PUBLIC_UNAVAILABLE_REASON_META[detail].message
    }
  }
  return raw
}

export function extractPublicRegistrationFieldErrors(error, formFields = []) {
  if (!axios.isAxiosError(error)) {
    return {}
  }

  const detail = error.response?.data?.detail
  if (Array.isArray(detail)) {
    return {}
  }
  if (typeof detail !== 'string') {
    return {}
  }

  const knownFields = new Set([
    'full_name',
    'email',
    'phone',
    ...formFields.map((field) => field.key).filter(Boolean),
  ])
  for (const key of knownFields) {
    if (detail.includes(`'${key}'`) || detail.includes(`"${key}"`)) {
      return { [key]: detail }
    }
  }
  return {}
}

export function isValidIsoCalendarDate(value) {
  const cleaned = String(value ?? '').trim()
  if (!ISO_DATE_REGEX.test(cleaned)) {
    return false
  }
  const [year, month, day] = cleaned.split('-').map(Number)
  const utcDate = new Date(Date.UTC(year, month - 1, day))
  return (
    utcDate.getUTCFullYear() === year &&
    utcDate.getUTCMonth() === month - 1 &&
    utcDate.getUTCDate() === day
  )
}

function validatePublicPhone(rawValue, label = 'Phone number') {
  const cleaned = String(rawValue ?? '').trim()
  const digitCount = cleaned.replace(/\D/g, '').length
  if (
    !cleaned ||
    cleaned.length > 30 ||
    !PHONE_REGEX.test(cleaned) ||
    digitCount < 7 ||
    digitCount > 20
  ) {
    return `${label} must be a valid phone number containing 7 to 20 digits.`
  }
  return ''
}

export function buildInitialRegistrationAnswers(fields = []) {
  const answers = {
    full_name: '',
    email: '',
    phone: '',
  }

  for (const field of fields) {
    if (!field?.key) continue
    answers[field.key] = field.type === 'checkbox' ? [] : ''
  }

  return answers
}

export function validatePublicRegistrationForm({
  ticketCategoryId,
  tickets = [],
  formFields = [],
  answers = {},
}) {
  const fieldErrors = {}
  let ticketError = ''

  const selectedTicket = tickets.find(
    (item) => Number(item.id) === Number(ticketCategoryId),
  )
  if (!selectedTicket) {
    ticketError = 'Please select a ticket category.'
  } else if (!selectedTicket.is_available) {
    ticketError = 'The selected ticket category is no longer available.'
  }

  // Standard participant fields mapped onto Registration columns
  const fullName = String(answers.full_name ?? '').trim()
  if (!fullName) {
    fieldErrors.full_name = 'Full name is required.'
  } else if (fullName.length > 150) {
    fieldErrors.full_name = 'Full name must be 150 characters or fewer.'
  }

  const emailErr = validateEmail(answers.email)
  if (emailErr) {
    fieldErrors.email = emailErr
  }

  const rawPhone = String(answers.phone ?? '').trim()
  if (rawPhone) {
    const phoneErr = validatePublicPhone(rawPhone, 'Phone number')
    if (phoneErr) {
      fieldErrors.phone = phoneErr
    }
  }

  // Dynamic custom fields matching backend RegistrationFieldDefinition rules
  for (const field of formFields) {
    const rawVal = answers[field.key]

    if (field.type === 'checkbox') {
      const selectedList = Array.isArray(rawVal) ? rawVal : []
      if (field.required && selectedList.length === 0) {
        fieldErrors[field.key] = `${field.label} requires at least one selection.`
      } else if (selectedList.length > 0 && Array.isArray(field.options)) {
        const invalidOpt = selectedList.find(
          (item) => !field.options.includes(item),
        )
        if (invalidOpt !== undefined) {
          fieldErrors[field.key] = `Please select valid options for ${field.label}.`
        }
      }
      continue
    }

    const strVal = String(rawVal ?? '').trim()
    if (!strVal) {
      if (field.required) {
        fieldErrors[field.key] = `${field.label} is required.`
      }
      continue
    }

    switch (field.type) {
      case 'short_text':
        if (strVal.length > 500) {
          fieldErrors[field.key] = `${field.label} must be 500 characters or fewer.`
        }
        break
      case 'email': {
        const err = validateEmail(strVal)
        if (err) {
          fieldErrors[field.key] = err
        }
        break
      }
      case 'phone': {
        const err = validatePublicPhone(strVal, field.label)
        if (err) {
          fieldErrors[field.key] = err
        }
        break
      }
      case 'number': {
        const parsedNum = Number(strVal)
        if (!Number.isFinite(parsedNum)) {
          fieldErrors[field.key] = `${field.label} must be a valid number.`
        }
        break
      }
      case 'dropdown':
      case 'radio':
        if (Array.isArray(field.options) && !field.options.includes(strVal)) {
          fieldErrors[field.key] = `Please choose a valid option for ${field.label}.`
        }
        break
      case 'date':
        if (!isValidIsoCalendarDate(strVal)) {
          fieldErrors[field.key] = `${field.label} must be a valid date.`
        }
        break
      case 'long_text':
      default:
        break
    }
  }

  const hasErrors = Boolean(ticketError || Object.keys(fieldErrors).length > 0)
  return {
    hasErrors,
    ticketError,
    fieldErrors,
  }
}

export function buildPublicRegistrationPayload({
  ticketCategoryId,
  formFields = [],
  answers = {},
}) {
  const payloadAnswers = {
    full_name: String(answers.full_name ?? '').trim(),
    email: String(answers.email ?? '').trim().toLowerCase(),
  }

  const cleanPhone = String(answers.phone ?? '').trim()
  if (cleanPhone) {
    payloadAnswers.phone = cleanPhone
  }

  for (const field of formFields) {
    const rawVal = answers[field.key]

    if (field.type === 'checkbox') {
      const selectedList = Array.isArray(rawVal)
        ? rawVal.map((item) => String(item).trim()).filter(Boolean)
        : []
      if (selectedList.length > 0) {
        payloadAnswers[field.key] = selectedList
      }
      continue
    }

    const strVal = String(rawVal ?? '').trim()
    if (!strVal) {
      continue
    }

    if (field.type === 'number') {
      payloadAnswers[field.key] = Number(strVal)
    } else if (field.type === 'email') {
      payloadAnswers[field.key] = strVal.toLowerCase()
    } else {
      payloadAnswers[field.key] = strVal
    }
  }

  return {
    ticket_category_id: Number(ticketCategoryId),
    answers: payloadAnswers,
  }
}
