import test from 'node:test'
import assert from 'node:assert/strict'
import {
  formatCurrentDate,
  formatDateTime,
  formatShortDate,
} from './dateFormat.js'

test('date formatting utilities handle valid and invalid inputs cleanly', () => {
  const sampleIso = '2027-03-15T14:30:00Z'

  assert.ok(formatCurrentDate(new Date(sampleIso)).includes('2027'))
  assert.ok(formatShortDate(sampleIso).includes('2027'))
  assert.ok(formatDateTime(sampleIso).includes('2027'))

  assert.equal(formatCurrentDate(new Date('invalid')), '')
  assert.equal(formatShortDate(null), '')
  assert.equal(formatShortDate('not-a-date'), '')
  assert.equal(formatDateTime(undefined), '')
})
