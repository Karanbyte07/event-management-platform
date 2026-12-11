import api from './api.js'

export async function getLandingPage(eventId, { signal } = {}) {
  const response = await api.get(`/events/${eventId}/landing-page`, { signal })
  return response.data
}

export async function initializeLandingPage(eventId, payload = {}) {
  const response = await api.post(`/events/${eventId}/landing-page`, payload)
  return response.data
}

export async function updateLandingPage(eventId, payload) {
  const response = await api.patch(`/events/${eventId}/landing-page`, payload)
  return response.data
}

export async function addSection(eventId, payload) {
  const response = await api.post(
    `/events/${eventId}/landing-page/sections`,
    payload,
  )
  return response.data
}

export async function updateSection(eventId, sectionId, payload) {
  const response = await api.patch(
    `/events/${eventId}/landing-page/sections/${sectionId}`,
    payload,
  )
  return response.data
}

export async function deleteSection(eventId, sectionId) {
  const response = await api.delete(
    `/events/${eventId}/landing-page/sections/${sectionId}`,
  )
  return response.data
}

export async function reorderSections(eventId, sectionIds) {
  const response = await api.put(
    `/events/${eventId}/landing-page/sections/reorder`,
    { section_ids: sectionIds },
  )
  return response.data
}

export async function getLandingPagePreview(eventId, { signal } = {}) {
  const response = await api.get(
    `/events/${eventId}/landing-page/preview`,
    { signal },
  )
  return response.data
}
