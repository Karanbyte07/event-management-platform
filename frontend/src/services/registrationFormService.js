import api from './api.js'

export async function getRegistrationForm(eventId, { signal } = {}) {
  const response = await api.get(`/events/${eventId}/registration-form`, {
    signal,
  })
  return response.data
}

export async function createRegistrationForm(eventId, payload) {
  const response = await api.post(
    `/events/${eventId}/registration-form`,
    payload,
  )
  return response.data
}

export async function updateRegistrationForm(eventId, payload) {
  const response = await api.put(
    `/events/${eventId}/registration-form`,
    payload,
  )
  return response.data
}

export async function updateRegistrationFormStatus(eventId, isActive) {
  const response = await api.patch(
    `/events/${eventId}/registration-form/status`,
    { is_active: Boolean(isActive) },
  )
  return response.data
}
