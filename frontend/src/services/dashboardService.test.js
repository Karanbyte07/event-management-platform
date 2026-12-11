import test from 'node:test'
import assert from 'node:assert/strict'
import { AxiosError } from 'axios'
import api from './api.js'
import { getDashboardSummary, isRequestCanceled } from './dashboardService.js'

test('getDashboardSummary calls /dashboard/summary with optional params and signal', async () => {
  const originalGet = api.get
  const captured = []
  const samplePayload = {
    stats: { total_events: 2, active_events: 1, total_registrations: 4 },
    upcoming_events: [],
    past_events: [],
    recent_registrations: [],
  }

  api.get = async (url, config) => {
    captured.push({ url, config })
    return { data: samplePayload }
  }

  try {
    const controller = new AbortController()
    const resultDefault = await getDashboardSummary({ signal: controller.signal })
    assert.deepEqual(resultDefault, samplePayload)
    assert.equal(captured[0].url, '/dashboard/summary')
    assert.equal(captured[0].config.params, undefined)
    assert.equal(captured[0].config.signal, controller.signal)

    await getDashboardSummary({
      upcomingLimit: 5,
      pastLimit: 5,
      registrationsLimit: 5,
    })
    assert.deepEqual(captured[1].config.params, {
      upcoming_limit: 5,
      past_limit: 5,
      registrations_limit: 5,
    })
  } finally {
    api.get = originalGet
  }
})

test('isRequestCanceled recognizes Axios cancellation errors', () => {
  const canceled = new AxiosError('canceled', 'ERR_CANCELED')
  assert.equal(isRequestCanceled(canceled), true)
  assert.equal(isRequestCanceled(new Error('network failure')), false)
})
