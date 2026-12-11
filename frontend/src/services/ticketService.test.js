import test from 'node:test'
import assert from 'node:assert/strict'
import api from './api.js'
import {
  createTicketCategory,
  deleteTicketCategory,
  getTicketAvailability,
  getTicketCategories,
  updateRegistrationStatus,
  updateTicketCategory,
  updateTicketStatus,
} from './ticketService.js'

test('ticketService invokes exact ticket and capacity backend routes', async () => {
  const originalGet = api.get
  const originalPost = api.post
  const originalPatch = api.patch
  const originalDelete = api.delete
  const calls = []

  api.get = async (url, config) => {
    calls.push(['GET', url, config])
    return { data: {} }
  }
  api.post = async (url, body) => {
    calls.push(['POST', url, body])
    return { data: {} }
  }
  api.patch = async (url, body) => {
    calls.push(['PATCH', url, body])
    return { data: {} }
  }
  api.delete = async (url) => {
    calls.push(['DELETE', url])
    return { data: {} }
  }

  try {
    await getTicketCategories(20)
    await createTicketCategory(20, { name: 'VIP', quantity: 50, is_active: true })
    await updateTicketCategory(20, 3, { quantity: 75 })
    await updateTicketStatus(20, 3, false)
    await deleteTicketCategory(20, 3)
    await getTicketAvailability(20)
    await updateRegistrationStatus(20, false)

    assert.equal(calls[0][1], '/events/20/tickets')
    assert.deepEqual(calls[1], [
      'POST',
      '/events/20/tickets',
      { name: 'VIP', quantity: 50, is_active: true },
    ])
    assert.deepEqual(calls[2], [
      'PATCH',
      '/events/20/tickets/3',
      { quantity: 75 },
    ])
    assert.deepEqual(calls[3], [
      'PATCH',
      '/events/20/tickets/3/status',
      { is_active: false },
    ])
    assert.deepEqual(calls[4], ['DELETE', '/events/20/tickets/3'])
    assert.equal(calls[5][1], '/events/20/tickets/availability')
    assert.deepEqual(calls[6], [
      'PATCH',
      '/events/20/registration-status',
      { registration_open: false },
    ])
  } finally {
    api.get = originalGet
    api.post = originalPost
    api.patch = originalPatch
    api.delete = originalDelete
  }
})
