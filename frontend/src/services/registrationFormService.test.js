import test from 'node:test'
import assert from 'node:assert/strict'
import api from './api.js'
import {
  createRegistrationForm,
  getRegistrationForm,
  updateRegistrationForm,
  updateRegistrationFormStatus,
} from './registrationFormService.js'

test('registrationFormService calls exact backend endpoints and payloads', async () => {
  const originalGet = api.get
  const originalPost = api.post
  const originalPut = api.put
  const originalPatch = api.patch
  const calls = []

  api.get = async (url, config) => {
    calls.push(['GET', url, config])
    return { data: {} }
  }
  api.post = async (url, body) => {
    calls.push(['POST', url, body])
    return { data: {} }
  }
  api.put = async (url, body) => {
    calls.push(['PUT', url, body])
    return { data: {} }
  }
  api.patch = async (url, body) => {
    calls.push(['PATCH', url, body])
    return { data: {} }
  }

  try {
    await getRegistrationForm(12)
    await createRegistrationForm(12, { title: 'Reg', fields_json: [] })
    await updateRegistrationForm(12, { title: 'Reg Updated', fields_json: [] })
    await updateRegistrationFormStatus(12, false)

    assert.equal(calls[0][1], '/events/12/registration-form')
    assert.deepEqual(calls[1], [
      'POST',
      '/events/12/registration-form',
      { title: 'Reg', fields_json: [] },
    ])
    assert.deepEqual(calls[2], [
      'PUT',
      '/events/12/registration-form',
      { title: 'Reg Updated', fields_json: [] },
    ])
    assert.deepEqual(calls[3], [
      'PATCH',
      '/events/12/registration-form/status',
      { is_active: false },
    ])
  } finally {
    api.get = originalGet
    api.post = originalPost
    api.put = originalPut
    api.patch = originalPatch
  }
})
