import api from './api.js'

export async function getPublicEventBySlug(slug, { signal } = {}) {
  const safeSlug = encodeURIComponent(String(slug ?? '').trim())
  const response = await api.get(`/public/events/${safeSlug}`, { signal })
  return response.data
}

export async function registerForPublicEvent(slug, payload) {
  const safeSlug = encodeURIComponent(String(slug ?? '').trim())
  const response = await api.post(`/public/events/${safeSlug}/register`, payload)
  return response.data
}
