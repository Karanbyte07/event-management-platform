import api from './api.js'

const MEDIA_REFERENCE_PATTERN = /^\/api\/media\/([0-9a-f-]{36})$/i

export function getMediaApiPath(reference) {
  const match = MEDIA_REFERENCE_PATTERN.exec(String(reference || ''))
  return match ? `/media/${match[1]}` : null
}

export function resolveImageUrl(reference) {
  const value = String(reference || '').trim()
  if (!value) return null

  const mediaPath = getMediaApiPath(value)
  if (mediaPath) {
    try {
      return new URL(value, `${api.defaults.baseURL}/`).href
    } catch {
      return null
    }
  }

  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
      ? url.href
      : null
  } catch {
    return null
  }
}

export async function uploadMedia({
  file,
  purpose,
  eventId,
  currentUrl,
  onProgress,
}) {
  const formData = new FormData()
  formData.append('file', file)

  const mediaPath = getMediaApiPath(currentUrl)
  const config = {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress: (event) => {
      if (event.total) {
        onProgress?.(Math.round((event.loaded / event.total) * 100))
      }
    },
  }

  let response
  if (mediaPath) {
    response = await api.put(mediaPath, formData, config)
  } else {
    formData.append('purpose', purpose)
    if (eventId != null) formData.append('event_id', String(eventId))
    response = await api.post('/media', formData, config)
  }
  return response.data
}

export async function fetchMediaBlob(reference) {
  const mediaPath = getMediaApiPath(reference)
  if (!mediaPath) return null
  const response = await api.get(mediaPath, { responseType: 'blob' })
  return response.data
}
