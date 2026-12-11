import test from 'node:test'
import assert from 'node:assert/strict'
import api from './api.js'
import {
  getPublicEventBySlug,
  registerForPublicEvent,
} from './publicEventService.js'

test('publicEventService calls public GET and POST endpoints with encoded slug', async () => {
  const originalGet = api.get
  const originalPost = api.post
  const calls = []

  api.get = async (url, config) => {
    calls.push(['GET', url, config])
    return { data: {} }
  }
  api.post = async (url, body) => {
    calls.push(['POST', url, body])
    return { data: {} }
  }

  try {
    await getPublicEventBySlug('techfest 2027')
    await registerForPublicEvent('techfest-2027', {
      ticket_category_id: 2,
      answers: { full_name: 'Aarav', email: 'aarav@example.com' },
    })

    assert.equal(calls[0][1], '/public/events/techfest%202027')
    assert.deepEqual(calls[1], [
      'POST',
      '/public/events/techfest-2027/register',
      {
        ticket_category_id: 2,
        answers: { full_name: 'Aarav', email: 'aarav@example.com' },
      },
    ])
  } finally {
    api.get = originalGet
    api.post = originalPost
  }
})
