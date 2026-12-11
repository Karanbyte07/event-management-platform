import test from 'node:test'
import assert from 'node:assert/strict'
import api from './api.js'
import {
  buildParticipantQueryParams,
  exportEventRegistrations,
  getEventRegistrations,
  getParticipantDetails,
  getEventAnalytics,
} from './participantService.js'

test('buildParticipantQueryParams uses supported API filters and UTC date bounds', () => {
  assert.deepEqual(
    buildParticipantQueryParams({
      search: '  ada@example.com ',
      ticketCategoryId: '4',
      registeredFrom: '2026-03-01',
      registeredTo: '2026-03-05',
      skip: 20,
      limit: 20,
    }),
    {
      skip: 20,
      limit: 20,
      search: 'ada@example.com',
      ticket_category_id: 4,
      registered_from: '2026-03-01T00:00:00.000Z',
      registered_to: '2026-03-05T23:59:59.999Z',
    },
  )
})

test('participant service calls authenticated event-scoped endpoints', async () => {
  const originalGet = api.get
  const calls = []
  api.get = async (url, config) => {
    calls.push([url, config])
    return {
      data: { items: [] },
      headers: { 'content-disposition': 'attachment; filename="event.csv"' },
    }
  }

  try {
    await getEventRegistrations(7, { search: 'ada', skip: 20, limit: 20 })
    await getParticipantDetails(7, 31)
    await getEventAnalytics(7)
    const exported = await exportEventRegistrations(7, {
      ticketCategoryId: 2,
    })

    assert.equal(calls[0][0], '/events/7/registrations')
    assert.deepEqual(calls[0][1].params, {
      skip: 20,
      limit: 20,
      search: 'ada',
    })
    assert.equal(calls[1][0], '/events/7/registrations/31')
    assert.equal(calls[2][0], '/events/7/analytics')
    assert.equal(calls[3][0], '/events/7/registrations/export')
    assert.deepEqual(calls[3][1].params, {
      limit: 10000,
      ticket_category_id: 2,
    })
    assert.equal(calls[3][1].responseType, 'blob')
    assert.equal(exported.contentDisposition, 'attachment; filename="event.csv"')
  } finally {
    api.get = originalGet
  }
})

test('buildParticipantQueryParams rejects invalid calendar dates', () => {
  assert.throws(
    () => buildParticipantQueryParams({ registeredFrom: '2026-02-30' }),
    /valid calendar dates/,
  )
})
