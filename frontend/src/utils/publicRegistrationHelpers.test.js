import test from 'node:test'
import assert from 'node:assert/strict'
import { AxiosError, AxiosHeaders } from 'axios'
import {
  buildInitialRegistrationAnswers,
  buildPublicRegistrationPayload,
  extractPublicRegistrationFieldErrors,
  formatPublicRegistrationError,
  getPublicUnavailableInfo,
  validatePublicRegistrationForm,
} from './publicRegistrationHelpers.js'

const SAMPLE_FIELDS = [
  { key: 'college', label: 'College', type: 'short_text', required: true },
  { key: 'bio', label: 'Bio', type: 'long_text', required: false },
  { key: 'alt_email', label: 'Alt Email', type: 'email', required: false },
  { key: 'guardian_phone', label: 'Guardian Phone', type: 'phone', required: false },
  { key: 'experience', label: 'Years Experience', type: 'number', required: true },
  { key: 'size', label: 'Size', type: 'dropdown', required: true, options: ['S', 'M', 'L'] },
  { key: 'meal', label: 'Meal', type: 'radio', required: true, options: ['Veg', 'Non-Veg'] },
  { key: 'tracks', label: 'Tracks', type: 'checkbox', required: true, options: ['AI', 'Cloud'] },
  { key: 'arrival_date', label: 'Arrival Date', type: 'date', required: false },
]

const SAMPLE_TICKETS = [
  { id: 1, name: 'Early Bird', quantity: 10, registered_count: 10, remaining_seats: 0, is_available: false },
  { id: 2, name: 'General', quantity: 50, registered_count: 10, remaining_seats: 40, is_available: true },
]

test('buildInitialRegistrationAnswers initializes standard keys and checkbox arrays', () => {
  const initial = buildInitialRegistrationAnswers(SAMPLE_FIELDS)
  assert.equal(initial.full_name, '')
  assert.equal(initial.email, '')
  assert.equal(initial.phone, '')
  assert.deepEqual(initial.tracks, [])
})

test('validatePublicRegistrationForm checks ticket availability, standard fields, and all 9 custom types', () => {
  const soldOutResult = validatePublicRegistrationForm({
    ticketCategoryId: 1,
    tickets: SAMPLE_TICKETS,
    formFields: SAMPLE_FIELDS,
    answers: {
      full_name: '',
      email: 'not-email',
      phone: '123',
      college: '',
      alt_email: 'bad',
      guardian_phone: 'bad',
      experience: 'abc',
      size: 'XXL',
      meal: '',
      tracks: [],
      arrival_date: '2027-02-30',
    },
  })

  assert.equal(soldOutResult.hasErrors, true)
  assert.ok(soldOutResult.ticketError)
  assert.ok(soldOutResult.fieldErrors.full_name)
  assert.ok(soldOutResult.fieldErrors.email)
  assert.ok(soldOutResult.fieldErrors.phone)
  assert.ok(soldOutResult.fieldErrors.college)
  assert.ok(soldOutResult.fieldErrors.alt_email)
  assert.ok(soldOutResult.fieldErrors.guardian_phone)
  assert.ok(soldOutResult.fieldErrors.experience)
  assert.ok(soldOutResult.fieldErrors.size)
  assert.ok(soldOutResult.fieldErrors.meal)
  assert.ok(soldOutResult.fieldErrors.tracks)
  assert.ok(soldOutResult.fieldErrors.arrival_date)
})

test('buildPublicRegistrationPayload preserves exact numeric/array types and excludes server-controlled fields', () => {
  const answers = {
    full_name: '  Aarav Sharma ',
    email: '  AARAV@Example.com ',
    phone: '  ',
    college: '  NIT Delhi ',
    bio: '  ',
    alt_email: '',
    guardian_phone: '',
    experience: '3',
    size: 'M',
    meal: 'Veg',
    tracks: ['AI', 'Cloud'],
    arrival_date: '2027-04-12',
  }

  const check = validatePublicRegistrationForm({
    ticketCategoryId: 2,
    tickets: SAMPLE_TICKETS,
    formFields: SAMPLE_FIELDS,
    answers,
  })
  assert.equal(check.hasErrors, false)

  const payload = buildPublicRegistrationPayload({
    ticketCategoryId: 2,
    formFields: SAMPLE_FIELDS,
    answers,
  })

  assert.deepEqual(payload, {
    ticket_category_id: 2,
    answers: {
      full_name: 'Aarav Sharma',
      email: 'aarav@example.com',
      college: 'NIT Delhi',
      experience: 3,
      size: 'M',
      meal: 'Veg',
      tracks: ['AI', 'Cloud'],
      arrival_date: '2027-04-12',
    },
  })
  assert.equal(typeof payload.answers.experience, 'number')
  assert.equal('phone' in payload.answers, false)
  assert.equal('event_id' in payload, false)
})

test('formatPublicRegistrationError translates enum detail strings gracefully', () => {
  const err409 = new AxiosError('Conflict', 'ERR_BAD_REQUEST', {}, {}, {
    status: 409,
    headers: new AxiosHeaders(),
    data: { detail: 'ticket_category_sold_out' },
  })
  assert.equal(
    formatPublicRegistrationError(err409),
    getPublicUnavailableInfo('ticket_category_sold_out').message,
  )
})

test('ticket eligibility follows the backend availability flag', () => {
  const result = validatePublicRegistrationForm({
    ticketCategoryId: 3,
    tickets: [
      {
        id: 3,
        is_available: true,
        remaining_seats: 0,
      },
    ],
    answers: {
      full_name: 'Aarav Sharma',
      email: 'aarav@example.com',
    },
  })

  assert.equal(result.ticketError, '')
  assert.equal(result.hasErrors, false)
})

test('extractPublicRegistrationFieldErrors associates backend errors with configured fields', () => {
  const error = new AxiosError('Bad Request', 'ERR_BAD_REQUEST', {}, {}, {
    status: 400,
    headers: new AxiosHeaders(),
    data: { detail: "Field 'arrival_date' must be a valid ISO date (YYYY-MM-DD)." },
  })

  assert.deepEqual(
    extractPublicRegistrationFieldErrors(error, [
      { key: 'arrival_date' },
      { key: 'other_field' },
    ]),
    {
      arrival_date: "Field 'arrival_date' must be a valid ISO date (YYYY-MM-DD).",
    },
  )
})
