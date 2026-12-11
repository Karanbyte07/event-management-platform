import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildEventCreatePayload,
  buildEventUpdatePayload,
  clearEventFieldError,
  getEventActionAvailability,
  mapEventToForm,
  splitIsoToLocalDateAndTime,
  toTimezoneAwareIso,
  validateEventStep,
} from './eventValidation.js'

test('toTimezoneAwareIso preserves local wall time and round-trips through splitIsoToLocalDateAndTime', () => {
  const iso = toTimezoneAwareIso('2027-05-12', '14:45')
  assert.match(iso, /^2027-05-12T14:45:00[+-]\d{2}:\d{2}$/)

  const parsed = splitIsoToLocalDateAndTime(iso)
  assert.deepEqual(parsed, { date: '2027-05-12', time: '14:45' })

  assert.equal(toTimezoneAwareIso('2027-02-30', '10:00'), '')
})

test('validateEventStep validates step 1, step 2 schedule order, and step 3 organizer/media', () => {
  const step1Errors = validateEventStep(1, {
    name: '  ',
    description: '',
    category: '',
  })
  assert.ok(step1Errors.name)
  assert.ok(step1Errors.description)
  assert.ok(step1Errors.category)

  const step2Errors = validateEventStep(2, {
    startDate: '2027-06-10',
    startTime: '15:00',
    endDate: '2027-06-10',
    endTime: '14:00',
    venue: 'Main Auditorium',
    mode: 'offline',
  })
  assert.ok(step2Errors.endDate)

  const step3Errors = validateEventStep(3, {
    organizer_name: 'Tech Club',
    contact_email: 'invalid',
    contact_phone: '123',
    banner_url: 'ftp://invalid.com/banner.png',
    logo_url: 'not-a-url',
  })
  assert.equal(step3Errors.organizer_name, undefined)
  assert.ok(step3Errors.contact_email)
  assert.ok(step3Errors.contact_phone)
  assert.ok(step3Errors.banner_url)
  assert.ok(step3Errors.logo_url)
})

test('buildEventCreatePayload excludes organization_id and status', () => {
  const payload = buildEventCreatePayload({
    name: '  TechFest 2027  ',
    description: '  Annual festival  ',
    category: '  Conference ',
    startDate: '2027-06-10',
    startTime: '09:00',
    endDate: '2027-06-10',
    endTime: '18:00',
    venue: '  Auditorium ',
    mode: 'offline',
    organizer_name: '  Tech Club ',
    contact_email: '  TECH@EXAMPLE.COM ',
    contact_phone: ' 9876543210 ',
    banner_url: '   ',
    logo_url: 'https://example.com/logo.png',
  })

  test('event media validation accepts only server-issued relative media references', () => {
    const errors = validateEventStep(3, {
      organizer_name: 'Tech Club',
      contact_email: 'events@example.com',
      contact_phone: '9876543210',
      banner_url: '/api/media/123e4567-e89b-12d3-a456-426614174000',
      logo_url: '/api/media/not-a-valid-id',
    })

    assert.equal(errors.banner_url, undefined)
    assert.ok(errors.logo_url)
  })

  assert.equal(payload.name, 'TechFest 2027')
  assert.equal(payload.contact_email, 'tech@example.com')
  assert.equal(payload.banner_url, null)
  assert.equal(payload.logo_url, 'https://example.com/logo.png')
  assert.equal('organization_id' in payload, false)
  assert.equal('status' in payload, false)
})

test('buildEventUpdatePayload sends only changed fields and preserves unchanged timestamps/slug', () => {
  const startIso = toTimezoneAwareIso('2027-06-10', '09:00')
  const endIso = toTimezoneAwareIso('2027-06-10', '18:00')

  const initialEvent = {
    id: 11,
    slug: 'techfest-2027',
    status: 'draft',
    name: 'TechFest 2027',
    description: 'Original description',
    category: 'Conference',
    start_at: startIso,
    end_at: endIso,
    venue: 'Hall A',
    mode: 'offline',
    organizer_name: 'Tech Club',
    contact_email: 'tech@example.com',
    contact_phone: '9876543210',
    banner_url: null,
    logo_url: 'https://example.com/logo.png',
  }

  const updates = buildEventUpdatePayload(initialEvent, {
    name: 'TechFest 2027',
    description: 'Updated description text',
    category: 'Conference',
    startDate: '2027-06-10',
    startTime: '09:00',
    endDate: '2027-06-10',
    endTime: '18:00',
    venue: 'Hall A',
    mode: 'offline',
    organizer_name: 'Tech Club',
    contact_email: 'tech@example.com',
    contact_phone: '9876543210',
    banner_url: '',
    logo_url: 'https://example.com/logo.png',
  })

  assert.deepEqual(updates, {
    description: 'Updated description text',
  })
  assert.equal('slug' in updates, false)
  assert.equal('status' in updates, false)
  assert.equal('organization_id' in updates, false)
})

test('getEventActionAvailability restricts actions cleanly by status', () => {
  assert.deepEqual(getEventActionAvailability({ status: 'draft' }), {
    isDraft: true,
    isPublished: false,
    isCancelled: false,
    canEdit: true,
    canPublish: true,
    canUnpublish: false,
    canCancel: true,
    canDelete: true,
  })

  assert.deepEqual(getEventActionAvailability({ status: 'published' }), {
    isDraft: false,
    isPublished: true,
    isCancelled: false,
    canEdit: true,
    canPublish: false,
    canUnpublish: true,
    canCancel: true,
    canDelete: true,
  })

  assert.deepEqual(getEventActionAvailability({ status: 'cancelled' }), {
    isDraft: false,
    isPublished: false,
    isCancelled: true,
    canEdit: false,
    canPublish: false,
    canUnpublish: false,
    canCancel: false,
    canDelete: true,
  })
})

test('mapEventToForm and clearEventFieldError populate and clear errors safely', () => {
  const startIso = toTimezoneAwareIso('2027-10-05', '11:15')
  const endIso = toTimezoneAwareIso('2027-10-05', '16:45')
  const mapped = mapEventToForm({
    name: 'Autumn Summit',
    description: 'Full summit',
    category: 'Conference',
    start_at: startIso,
    end_at: endIso,
    venue: 'Main Hall',
    mode: 'offline',
    organizer_name: 'Host Org',
    contact_email: 'host@example.com',
    contact_phone: '9876543210',
    banner_url: null,
    logo_url: 'https://example.com/logo.png',
  })

  assert.equal(mapped.startDate, '2027-10-05')
  assert.equal(mapped.startTime, '11:15')
  assert.equal(mapped.endTime, '16:45')
  assert.equal(mapped.banner_url, '')
  assert.equal(mapped.logo_url, 'https://example.com/logo.png')

  const clearedDate = clearEventFieldError(
    { startDate: 'err1', endDate: 'err2', venue: 'err3' },
    'endTime',
  )
  assert.deepEqual(clearedDate, { venue: 'err3' })
})
