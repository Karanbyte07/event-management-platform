import {
  parseLocalDateTime,
  splitIsoToLocalDateAndTime,
  toTimezoneAwareIso,
} from './eventValidation.js'

export const UNAVAILABLE_REASON_META = {
  event_not_published: {
    label: 'Event Not Published',
    description:
      'Event is currently in draft or cancelled status; public visitors cannot register until published.',
    variant: 'warning',
  },
  registrations_manually_closed: {
    label: 'Registration Manually Closed',
    description: 'Registrations have been manually closed by the organizer.',
    variant: 'danger',
  },
  registration_not_started: {
    label: 'Registration Not Started',
    description:
      'The configured registration start date and time has not arrived yet.',
    variant: 'warning',
  },
  registration_deadline_passed: {
    label: 'Registration Deadline Passed',
    description: 'The configured registration window has ended.',
    variant: 'danger',
  },
  event_capacity_reached: {
    label: 'Event Capacity Reached',
    description:
      'Total registered participants have reached the maximum event limit.',
    variant: 'danger',
  },
  ticket_category_inactive: {
    label: 'Category Inactive',
    description:
      'This category is deactivated and cannot accept new registrations.',
    variant: 'default',
  },
  ticket_category_sold_out: {
    label: 'Category Sold Out',
    description: 'All seats allocated to this ticket category have been filled.',
    variant: 'danger',
  },
}

export function getUnavailableReasonInfo(reason) {
  if (!reason) {
    return {
      label: 'Registration Open',
      description: 'Accepting participant registrations.',
      variant: 'success',
    }
  }
  return (
    UNAVAILABLE_REASON_META[reason] || {
      label: reason.replace(/_/g, ' '),
      description: '',
      variant: 'default',
    }
  )
}

export function validateTicketCategoryForm(values, existingTicket = null) {
  const errors = {}
  const name = String(values?.name ?? '').trim()
  if (!name) {
    errors.name = 'Category name is required.'
  } else if (name.length > 120) {
    errors.name = 'Category name must be 120 characters or fewer.'
  }

  const rawQuantity = String(values?.quantity ?? '').trim()
  if (!rawQuantity) {
    errors.quantity = 'Quantity is required.'
  } else if (!/^\d+$/.test(rawQuantity)) {
    errors.quantity = 'Quantity must be a positive whole number.'
  } else {
    const qty = Number(rawQuantity)
    if (!Number.isSafeInteger(qty) || qty <= 0) {
      errors.quantity = 'Quantity must be greater than zero.'
    } else if (
      existingTicket &&
      qty < Number(existingTicket.registered_count ?? 0)
    ) {
      errors.quantity = `Quantity cannot be lower than existing registrations (${existingTicket.registered_count}).`
    }
  }

  return errors
}

export function buildTicketCategoryCreatePayload(values) {
  const trimmedDescription = String(values?.description ?? '').trim()
  return {
    name: String(values?.name ?? '').trim(),
    description: trimmedDescription || null,
    quantity: Number(String(values?.quantity ?? '').trim()),
    is_active: true,
  }
}

export function buildTicketCategoryUpdatePayload(existingTicket, values) {
  const trimmedName = String(values?.name ?? '').trim()
  const trimmedDesc = String(values?.description ?? '').trim() || null
  const qty = Number(String(values?.quantity ?? '').trim())

  if (!existingTicket) {
    return {
      name: trimmedName,
      description: trimmedDesc,
      quantity: qty,
    }
  }

  const updates = {}
  if (trimmedName !== (existingTicket.name ?? '')) {
    updates.name = trimmedName
  }
  if (trimmedDesc !== (existingTicket.description ?? null)) {
    updates.description = trimmedDesc
  }
  if (qty !== Number(existingTicket.quantity)) {
    updates.quantity = qty
  }
  return updates
}

export function mapEventToRegistrationSettingsForm(event) {
  const startParts = splitIsoToLocalDateAndTime(event?.registration_start_at)
  const endParts = splitIsoToLocalDateAndTime(event?.registration_end_at)
  return {
    max_registrations:
      event?.max_registrations != null ? String(event.max_registrations) : '',
    startDate: startParts.date,
    startTime: startParts.time,
    endDate: endParts.date,
    endTime: endParts.time,
  }
}

export function validateRegistrationSettingsForm(
  values,
  { totalRegistered = 0, eventStartAt = null, eventEndAt = null } = {},
) {
  const errors = {}

  const rawMax = String(values?.max_registrations ?? '').trim()
  if (rawMax) {
    if (!/^\d+$/.test(rawMax)) {
      errors.max_registrations =
        'Maximum registrations must be a positive integer.'
    } else {
      const maxCap = Number(rawMax)
      if (!Number.isSafeInteger(maxCap) || maxCap <= 0) {
        errors.max_registrations =
          'Maximum registrations must be greater than zero.'
      } else if (maxCap < totalRegistered) {
        errors.max_registrations = `Capacity cannot be lower than existing valid registrations (${totalRegistered}).`
      }
    }
  }

  const startDate = String(values?.startDate ?? '').trim()
  const startTime = String(values?.startTime ?? '').trim()
  const endDate = String(values?.endDate ?? '').trim()
  const endTime = String(values?.endTime ?? '').trim()

  let regStart = null
  if (startDate || startTime) {
    if (!startDate) {
      errors.startDate =
        'Provide a registration start date or clear both start fields.'
    } else if (!startTime) {
      errors.startTime =
        'Provide a registration start time or clear both start fields.'
    } else {
      regStart = parseLocalDateTime(startDate, startTime)
      if (!regStart) {
        errors.startDate = 'Enter a valid registration start date and time.'
      }
    }
  }

  let regEnd = null
  if (endDate || endTime) {
    if (!endDate) {
      errors.endDate =
        'Provide a registration end date or clear both end fields.'
    } else if (!endTime) {
      errors.endTime =
        'Provide a registration end time or clear both end fields.'
    } else {
      regEnd = parseLocalDateTime(endDate, endTime)
      if (!regEnd) {
        errors.endDate = 'Enter a valid registration end date and time.'
      }
    }
  }

  if (regStart && regEnd && regEnd.getTime() <= regStart.getTime()) {
    errors.endDate =
      'Registration end date and time must be later than the start date and time.'
  }

  if (regStart && eventStartAt) {
    const eventStartMs = new Date(eventStartAt).getTime()
    if (!Number.isNaN(eventStartMs) && regStart.getTime() > eventStartMs) {
      errors.startDate =
        'Registration start cannot be later than event start date/time.'
    }
  }

  if (regEnd && eventEndAt) {
    const eventEndMs = new Date(eventEndAt).getTime()
    if (!Number.isNaN(eventEndMs) && regEnd.getTime() > eventEndMs) {
      errors.endDate =
        'Registration end cannot be later than event end date/time.'
    }
  }

  return errors
}

export function buildRegistrationSettingsPayload(initialEvent, values) {
  const rawMax = String(values?.max_registrations ?? '').trim()
  const nextMax = rawMax ? Number(rawMax) : null

  const startDate = String(values?.startDate ?? '').trim()
  const startTime = String(values?.startTime ?? '').trim()
  const nextRegStart =
    startDate && startTime ? toTimezoneAwareIso(startDate, startTime) : null

  const endDate = String(values?.endDate ?? '').trim()
  const endTime = String(values?.endTime ?? '').trim()
  const nextRegEnd =
    endDate && endTime ? toTimezoneAwareIso(endDate, endTime) : null

  if (!initialEvent) {
    return {
      max_registrations: nextMax,
      registration_start_at: nextRegStart,
      registration_end_at: nextRegEnd,
    }
  }

  const updates = {}
  const initialMax =
    initialEvent.max_registrations != null
      ? Number(initialEvent.max_registrations)
      : null
  if (nextMax !== initialMax) {
    updates.max_registrations = nextMax
  }

  const initialStart = splitIsoToLocalDateAndTime(
    initialEvent.registration_start_at,
  )
  const hadStart = Boolean(initialStart.date && initialStart.time)
  const hasStart = Boolean(startDate && startTime)
  if (hadStart !== hasStart || (hasStart && (startDate !== initialStart.date || startTime !== initialStart.time))) {
    updates.registration_start_at = nextRegStart
  }

  const initialEnd = splitIsoToLocalDateAndTime(initialEvent.registration_end_at)
  const hadEnd = Boolean(initialEnd.date && initialEnd.time)
  const hasEnd = Boolean(endDate && endTime)
  if (hadEnd !== hasEnd || (hasEnd && (endDate !== initialEnd.date || endTime !== initialEnd.time))) {
    updates.registration_end_at = nextRegEnd
  }

  return updates
}
