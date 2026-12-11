import test from 'node:test'
import assert from 'node:assert/strict'
import {
  computeLandingPageDiff,
  createDraftSection,
  hydratePageToState,
  moveSectionByOffset,
  normalizeHexColor,
  normalizeSectionContent,
  validateLandingPageDraft,
} from './landingPageHelpers.js'

test('normalizeHexColor validates and normalizes 3-char and 6-char hex colors', () => {
  assert.equal(normalizeHexColor('#2563eb'), '#2563EB')
  assert.equal(normalizeHexColor('#fff'), '#FFFFFF')
  assert.equal(normalizeHexColor('blue'), null)
  assert.equal(normalizeHexColor('#12345'), null)
})

test('image sections retain uploaded references and captions through normalization', () => {
  assert.deepEqual(
    normalizeSectionContent('image', {
      image_url: '/api/media/123e4567-e89b-12d3-a456-426614174000',
      caption: 'Welcome banner',
    }),
    {
      image_url: '/api/media/123e4567-e89b-12d3-a456-426614174000',
      caption: 'Welcome banner',
    },
  )
})

test('hydratePageToState sorts sections by sort_order and normalizes all types', () => {
  const page = hydratePageToState({
    id: 1,
    event_id: 10,
    template_name: 'default',
    page_title: 'Summit',
    tagline: null,
    theme_json: { primary_color: '#0ea5e9', font_family: 'Poppins' },
    sections: [
      {
        id: 22,
        page_id: 1,
        section_type: 'faqs',
        title: 'FAQs',
        content_json: { items: [{ question: 'Free?', answer: 'Yes' }] },
        sort_order: 1,
        is_visible: false,
      },
      {
        id: 11,
        page_id: 1,
        section_type: 'about',
        title: 'About',
        content_json: { summary: 'Intro' },
        sort_order: 0,
        is_visible: true,
      },
    ],
  })

  assert.equal(page.sections[0].id, 11)
  assert.equal(page.sections[1].id, 22)
  assert.equal(page.sections[1].is_visible, false)
  assert.equal(page.theme_json.primary_color, '#0EA5E9')
  assert.equal(page.theme_json.font_family, 'Poppins')
  assert.equal(page.theme_json.background_color, '#FFFFFF')
  assert.deepEqual(normalizeSectionContent('speakers', {}), { items: [] })
})

test('computeLandingPageDiff detects metadata changes, adds, updates, deletes, and reordering', () => {
  const saved = hydratePageToState({
    id: 1,
    event_id: 10,
    template_name: 'default',
    page_title: 'Summit',
    tagline: 'Original tagline',
    theme_json: {
      primary_color: '#2563EB',
      background_color: '#FFFFFF',
      text_color: '#111827',
      font_family: 'Inter',
    },
    sections: [
      {
        id: 1,
        page_id: 1,
        section_type: 'about',
        title: 'About',
        content_json: { summary: 'Hello', highlights: ['A'] },
        sort_order: 0,
        is_visible: true,
      },
      {
        id: 2,
        page_id: 1,
        section_type: 'faqs',
        title: 'FAQs',
        content_json: { items: [{ question: 'Q?', answer: 'A' }] },
        sort_order: 1,
        is_visible: true,
      },
    ],
  })

  assert.equal(computeLandingPageDiff(saved, saved).hasChanges, false)

  const newSec = createDraftSection('sponsors', 2)
  let reordered = moveSectionByOffset(saved.sections, 1, -1) // [id:2, id:1]
  reordered = [newSec, ...reordered] // new section inserted at top -> [temp, id:2, id:1]
  reordered = reordered.filter((s) => s.id !== 1) // delete id:1 -> [temp, id:2]
  reordered[1] = { ...reordered[1], is_visible: false }

  const draft = {
    ...saved,
    page_title: 'Updated Summit',
    theme_json: { ...saved.theme_json, primary_color: '#0ea5e9' },
    sections: reordered,
  }

  const diff = computeLandingPageDiff(saved, draft)
  assert.equal(diff.hasChanges, true)
  assert.deepEqual(diff.metadataUpdates, {
    page_title: 'Updated Summit',
    theme_json: { primary_color: '#0EA5E9' },
  })
  assert.deepEqual(diff.deletedIds, [1])
  assert.equal(diff.updatedSections.length, 1)
  assert.equal(diff.updatedSections[0].payload.is_visible, false)
  assert.equal(diff.addedSections.length, 1)
  assert.equal(diff.needsReorder, true)
})

test('validateLandingPageDraft rejects blank page_title, bad hex, and unsupported fonts', () => {
  const errors = validateLandingPageDraft({
    page_title: '   ',
    tagline: 'ok',
    theme_json: {
      primary_color: 'red',
      background_color: '#FFFFFF',
      text_color: '#111827',
      font_family: 'Comic Sans MS',
    },
    sections: [],
  })

  assert.ok(errors.page_title)
  assert.ok(errors.primary_color)
  assert.ok(errors.font_family)
})
