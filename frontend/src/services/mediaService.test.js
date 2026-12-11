import test from 'node:test'
import assert from 'node:assert/strict'
import api from './api.js'
import {
  getMediaApiPath,
  resolveImageUrl,
  uploadMedia,
} from './mediaService.js'

const MEDIA_REFERENCE = '/api/media/123e4567-e89b-12d3-a456-426614174000'

test('media references resolve only the server media route and safe web URLs', () => {
  assert.equal(
    getMediaApiPath(MEDIA_REFERENCE),
    '/media/123e4567-e89b-12d3-a456-426614174000',
  )
  assert.equal(getMediaApiPath('/api/media/invalid'), null)
  assert.equal(resolveImageUrl('javascript:alert(1)'), null)
  assert.equal(
    resolveImageUrl(MEDIA_REFERENCE),
    'http://localhost:8000/api/media/123e4567-e89b-12d3-a456-426614174000',
  )
  assert.equal(resolveImageUrl('https://images.example.test/banner.jpg'), 'https://images.example.test/banner.jpg')
})

test('media service posts new files and replaces only recognized stored references', async () => {
  const originalPost = api.post
  const originalPut = api.put
  const calls = []
  api.post = async (url, body, config) => {
    calls.push({ method: 'post', url, body, config })
    return { data: { url: MEDIA_REFERENCE } }
  }
  api.put = async (url, body, config) => {
    calls.push({ method: 'put', url, body, config })
    return { data: { url: MEDIA_REFERENCE } }
  }

  try {
    const file = new Blob(['image bytes'], { type: 'image/png' })
    await uploadMedia({
      file,
      purpose: 'event_banner',
      eventId: 7,
      onProgress: () => {},
    })
    await uploadMedia({
      file,
      purpose: 'event_banner',
      eventId: 7,
      currentUrl: MEDIA_REFERENCE,
    })
    assert.equal(calls[0].method, 'post')
    assert.equal(calls[0].url, '/media')
    assert.equal(calls[0].body.get('purpose'), 'event_banner')
    assert.equal(calls[0].body.get('event_id'), '7')
    assert.equal(calls[1].method, 'put')
    assert.equal(calls[1].url, '/media/123e4567-e89b-12d3-a456-426614174000')
    assert.equal(calls[1].body.get('purpose'), null)
  } finally {
    api.post = originalPost
    api.put = originalPut
  }
})
