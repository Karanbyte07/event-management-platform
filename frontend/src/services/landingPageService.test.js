import test from 'node:test'
import assert from 'node:assert/strict'
import api from './api.js'
import {
  addSection,
  deleteSection,
  getLandingPage,
  getLandingPagePreview,
  initializeLandingPage,
  reorderSections,
  updateLandingPage,
  updateSection,
} from './landingPageService.js'

test('landingPageService calls exact backend landing-page endpoints', async () => {
  const originalGet = api.get
  const originalPost = api.post
  const originalPatch = api.patch
  const originalPut = api.put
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
  api.put = async (url, body) => {
    calls.push(['PUT', url, body])
    return { data: [] }
  }
  api.delete = async (url) => {
    calls.push(['DELETE', url])
    return { data: {} }
  }

  try {
    await getLandingPage(7)
    await initializeLandingPage(7, { page_title: 'Summit' })
    await updateLandingPage(7, { tagline: 'New tagline' })
    await addSection(7, { section_type: 'about', title: 'About', content_json: {} })
    await updateSection(7, 99, { is_visible: false })
    await reorderSections(7, [99, 100])
    await deleteSection(7, 99)
    await getLandingPagePreview(7)

    assert.equal(calls[0][1], '/events/7/landing-page')
    assert.deepEqual(calls[1], ['POST', '/events/7/landing-page', { page_title: 'Summit' }])
    assert.deepEqual(calls[2], ['PATCH', '/events/7/landing-page', { tagline: 'New tagline' }])
    assert.equal(calls[3][1], '/events/7/landing-page/sections')
    assert.deepEqual(calls[4], [
      'PATCH',
      '/events/7/landing-page/sections/99',
      { is_visible: false },
    ])
    assert.deepEqual(calls[5], [
      'PUT',
      '/events/7/landing-page/sections/reorder',
      { section_ids: [99, 100] },
    ])
    assert.deepEqual(calls[6], ['DELETE', '/events/7/landing-page/sections/99'])
    assert.equal(calls[7][1], '/events/7/landing-page/preview')
  } finally {
    api.get = originalGet
    api.post = originalPost
    api.patch = originalPatch
    api.put = originalPut
    api.delete = originalDelete
  }
})
