import api from './api.js'

export async function getEvents({
  skip = 0,
  limit = 10,
  status,
  category,
  signal,
} = {}) {
  const params = { skip, limit }
  if (status) {
    params.status = status
  }
  if (typeof category === 'string' && category.trim()) {
    params.category = category.trim()
  }

  const response = await api.get('/events', { params, signal })
  return response.data
}

export async function getEventById(eventId, { signal } = {}) {
  const response = await api.get(`/events/${eventId}`, { signal })
  return response.data
}

export async function createEvent(payload) {
  const response = await api.post('/events', payload)
  return response.data
}

export async function updateEvent(eventId, payload) {
  const response = await api.patch(`/events/${eventId}`, payload)
  return response.data
}

export async function deleteEvent(eventId) {
  const response = await api.delete(`/events/${eventId}`)
  return response.data
}

export async function cancelEvent(eventId) {
  const response = await api.post(`/events/${eventId}/cancel`)
  return response.data
}

export async function publishEvent(eventId) {
  const response = await api.post(`/events/${eventId}/publish`)
  return response.data
}

export async function unpublishEvent(eventId) {
  const response = await api.post(`/events/${eventId}/unpublish`)
  return response.data
}
