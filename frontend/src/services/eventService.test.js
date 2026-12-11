import test from 'node:test'
import assert from 'node:assert/strict'
import api from './api.js'
import {
  cancelEvent,
  createEvent,
  deleteEvent,
  getEventById,
  getEvents,
  publishEvent,
  unpublishEvent,
  updateEvent,
} from './eventService.js'

test('eventService routes map to expected HTTP methods and URLs', async () => {
  const originalGet = api.get
  const originalPost = api.post
  const originalPatch = api.patch
  const originalDelete = api.delete
  const calls = []

  api.get = async (url, config) => {
    calls.push(['GET', url, config])
    return { data: { items: [], total: 0, skip: 0, limit: 10 } }
  }
  api.post = async (url, body) => {
    calls.push(['POST', url, body])
    return { data: { id: 1 } }
  }
  api.patch = async (url, body) => {
    calls.push(['PATCH', url, body])
    return { data: { id: 1 } }
  }
  api.delete = async (url) => {
    calls.push(['DELETE', url])
    return { data: { deleted_event_id: 1 } }
  }

  try {
    await getEvents({ skip: 10, limit: 10, status: 'draft', category: '  Workshop  ' })
    assert.deepEqual(calls[0], [
      'GET',
      '/events',
      {
        params: { skip: 10, limit: 10, status: 'draft', category: 'Workshop' },
        signal: undefined,
      },
    ])

    await getEvents()
    assert.deepEqual(calls[1], [
      'GET',
      '/events',
      { params: { skip: 0, limit: 10 }, signal: undefined },
    ])

    await getEventById(42)
    await createEvent({ name: 'Summit' })
    await updateEvent(42, { description: 'Updated' })
    await publishEvent(42)
    await unpublishEvent(42)
    await cancelEvent(42)
    await deleteEvent(42)

    assert.equal(calls[2][1], '/events/42')
    assert.deepEqual(calls[3], ['POST', '/events', { name: 'Summit' }])
    assert.deepEqual(calls[4], ['PATCH', '/events/42', { description: 'Updated' }])
    assert.equal(calls[5][1], '/events/42/publish')
    assert.equal(calls[6][1], '/events/42/unpublish')
    assert.equal(calls[7][1], '/events/42/cancel')
    assert.deepEqual(calls[8], ['DELETE', '/events/42'])
  } finally {
    api.get = originalGet
    api.post = originalPost
    api.patch = originalPatch
    api.delete = originalDelete
  }
})
