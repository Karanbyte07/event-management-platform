import test from 'node:test'
import assert from 'node:assert/strict'
import { toTimezoneAwareIso } from './eventValidation.js'
import {
  buildRegistrationSettingsPayload,
  buildTicketCategoryCreatePayload,
  buildTicketCategoryUpdatePayload,
  getUnavailableReasonInfo,
  mapEventToRegistrationSettingsForm,
  validateRegistrationSettingsForm,
  validateTicketCategoryForm,
} from './ticketValidation.js'

test('validateTicketCategoryForm validates name, positive integer quantity, and registered floor', () => {
  assert.deepEqual(
    validateTicketCategoryForm({ name: '', quantity: '0' }),
    {
      name: 'Category name is required.',
      quantity: 'Quantity must be greater than zero.',
    },
  )

  assert.deepEqual(
    validateTicketCategoryForm({ name: 'VIP', quantity: '-5' }),
    {
      quantity: 'Quantity must be a positive whole number.',
    },
  )

  assert.deepEqual(
    validateTicketCategoryForm(
      { name: 'VIP', quantity: '3' },
      { id: 1, registered_count: 5 },
    ),
    {
      quantity: 'Quantity cannot be lower than existing registrations (5).',
    },
  )

  assert.deepEqual(
    validateTicketCategoryForm({ name: 'General Pass', quantity: '100' }),
    {},
  )
})

test('ticket category payload builders preserve unmodified fields cleanly', () => {
  const created = buildTicketCategoryCreatePayload({
    name: '  Student Pass  ',
    description: '   ',
    quantity: '50',
  })
  assert.deepEqual(created, {
    name: 'Student Pass',
    description: null,
    quantity: 50,
    is_active: true,
  })

  const patch = buildTicketCategoryUpdatePayload(
    { id: 2, name: 'VIP', description: null, quantity: 30 },
    { name: 'VIP', description: 'Front row seating', quantity: '30' },
  )
  assert.deepEqual(patch, { description: 'Front row seating' })
})

test('registration settings validation and diff builders enforce bounds and allow clearing to unlimited/null', () => {
  const eventStart = toTimezoneAwareIso('2027-12-10', '10:00')
  const eventEnd = toTimezoneAwareIso('2027-12-10', '18:00')

  const invalid = validateRegistrationSettingsForm(
    {
      max_registrations: '4',
      startDate: '2027-12-09',
      startTime: '12:00',
      endDate: '2027-12-09',
      endTime: '11:00',
    },
    { totalRegistered: 6, eventStartAt: eventStart, eventEndAt: eventEnd },
  )
  assert.ok(invalid.max_registrations)
  assert.ok(invalid.endDate)

  const initialEvent = {
    max_registrations: 100,
    registration_start_at: toTimezoneAwareIso('2027-12-01', '09:00'),
    registration_end_at: toTimezoneAwareIso('2027-12-09', '23:00'),
  }
  const mapped = mapEventToRegistrationSettingsForm(initialEvent)
  assert.equal(mapped.max_registrations, '100')
  assert.equal(mapped.startDate, '2027-12-01')

  // Clear capacity back to unlimited (null) while preserving unchanged dates
  const clearCapDiff = buildRegistrationSettingsPayload(initialEvent, {
    ...mapped,
    max_registrations: '',
  })
  assert.deepEqual(clearCapDiff, { max_registrations: null })
})

test('getUnavailableReasonInfo returns structured descriptions for backend reasons', () => {
  assert.equal(getUnavailableReasonInfo(null).label, 'Registration Open')
  assert.equal(
    getUnavailableReasonInfo('ticket_category_sold_out').label,
    'Category Sold Out',
  )
  assert.equal(
    getUnavailableReasonInfo('event_capacity_reached').variant,
    'danger',
  )
})
