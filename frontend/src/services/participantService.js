import api from './api.js'

const DEFAULT_PAGE_SIZE = 20
const EXPORT_LIMIT = 10000

function toUtcDateBoundary(value, isEndOfDay) {
  if (!value) {
    return undefined
  }

  const time = isEndOfDay ? '23:59:59.999' : '00:00:00.000'
  const parsed = new Date(`${value}T${time}Z`)
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== value
  ) {
    throw new Error('Registration date filters must be valid calendar dates.')
  }
  return parsed.toISOString()
}

export function buildParticipantQueryParams({
  search = '',
  ticketCategoryId = '',
  registeredFrom = '',
  registeredTo = '',
  skip = 0,
  limit = DEFAULT_PAGE_SIZE,
} = {}) {
  const params = { skip, limit }
  const cleanedSearch = String(search).trim()
  if (cleanedSearch) {
    params.search = cleanedSearch
  }
  if (ticketCategoryId !== '' && ticketCategoryId != null) {
    params.ticket_category_id = Number(ticketCategoryId)
  }

  const from = toUtcDateBoundary(registeredFrom, false)
  const to = toUtcDateBoundary(registeredTo, true)
  if (from) {
    params.registered_from = from
  }
  if (to) {
    params.registered_to = to
  }
  return params
}

export async function getEventRegistrations(
  eventId,
  filters = {},
  { signal } = {},
) {
  const response = await api.get(`/events/${eventId}/registrations`, {
    params: buildParticipantQueryParams(filters),
    signal,
  })
  return response.data
}

export async function getParticipantDetails(
  eventId,
  registrationId,
  { signal } = {},
) {
  const response = await api.get(
    `/events/${eventId}/registrations/${registrationId}`,
    { signal },
  )
  return response.data
}

export async function exportEventRegistrations(
  eventId,
  filters = {},
  { signal } = {},
) {
  const params = buildParticipantQueryParams({
    ...filters,
    skip: 0,
    limit: EXPORT_LIMIT,
  })
  delete params.skip
  const response = await api.get(`/events/${eventId}/registrations/export`, {
    params,
    responseType: 'blob',
    signal,
  })
  return {
    blob: response.data,
    contentDisposition: response.headers?.['content-disposition'] || '',
  }
}

export async function getEventAnalytics(eventId, { signal } = {}) {
  const response = await api.get(`/events/${eventId}/analytics`, { signal })
  return response.data
}
