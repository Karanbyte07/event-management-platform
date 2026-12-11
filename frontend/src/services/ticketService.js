import api from './api.js'

export async function getTicketCategories(eventId, { signal } = {}) {
  const response = await api.get(`/events/${eventId}/tickets`, { signal })
  return response.data
}

export async function createTicketCategory(eventId, payload) {
  const response = await api.post(`/events/${eventId}/tickets`, payload)
  return response.data
}

export async function updateTicketCategory(eventId, ticketId, payload) {
  const response = await api.patch(
    `/events/${eventId}/tickets/${ticketId}`,
    payload,
  )
  return response.data
}

export async function deleteTicketCategory(eventId, ticketId) {
  const response = await api.delete(`/events/${eventId}/tickets/${ticketId}`)
  return response.data
}

export async function updateTicketStatus(eventId, ticketId, isActive) {
  const response = await api.patch(
    `/events/${eventId}/tickets/${ticketId}/status`,
    { is_active: Boolean(isActive) },
  )
  return response.data
}

export async function getTicketAvailability(eventId, { signal } = {}) {
  const response = await api.get(`/events/${eventId}/tickets/availability`, {
    signal,
  })
  return response.data
}

export async function updateRegistrationStatus(eventId, isOpen) {
  const response = await api.patch(
    `/events/${eventId}/registration-status`,
    { registration_open: Boolean(isOpen) },
  )
  return response.data
}
