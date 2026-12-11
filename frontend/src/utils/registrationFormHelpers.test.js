import test from 'node:test'
import assert from 'node:assert/strict'
import {
  FIELD_TYPE_CATALOG,
  buildRegistrationFormPayload,
  createCustomField,
  generateStableFieldKey,
  hasRegistrationFormChanges,
  hydrateRegistrationForm,
  moveArrayItemByOffset,
  switchFieldTypeSafely,
  validateRegistrationFormDraft,
} from './registrationFormHelpers.js'

test('FIELD_TYPE_CATALOG includes all 9 backend field types', () => {
  const types = FIELD_TYPE_CATALOG.map((item) => item.type)
  assert.deepEqual(types, [
    'short_text',
    'long_text',
    'email',
    'phone',
    'number',
    'dropdown',
    'radio',
    'checkbox',
    'date',
  ])
})

test('generateStableFieldKey produces unique snake_case keys and skips reserved keys', () => {
  const existing = [
    { key: 'short_text_1' },
    { key: 'short_text_2' },
  ]
  assert.equal(generateStableFieldKey('short_text', existing), 'short_text_3')
  assert.equal(generateStableFieldKey('email', existing), 'email_1')
  assert.equal(generateStableFieldKey('phone', existing), 'phone_1')
})

test('switchFieldTypeSafely clears serialized options when leaving option type and restores stash when returning', () => {
  const dropdown = createCustomField('dropdown', [])
  dropdown.options = ['Small', 'Large']

  const asText = switchFieldTypeSafely(dropdown, 'short_text')
  assert.equal(asText.options, null)

  const backToRadio = switchFieldTypeSafely(asText, 'radio')
  assert.deepEqual(backToRadio.options, ['Small', 'Large'])
})

test('validateRegistrationFormDraft catches empty title, empty labels, reserved/duplicate keys, and invalid options', () => {
  const result = validateRegistrationFormDraft({
    title: '  ',
    fields: [
      {
        clientId: '1',
        key: 'full_name',
        label: '  ',
        type: 'short_text',
        required: true,
        placeholder: '',
        options: null,
      },
      {
        clientId: '2',
        key: 'track',
        label: 'Track',
        type: 'dropdown',
        required: false,
        placeholder: '',
        options: ['AI', '  ', 'ai'],
      },
      {
        clientId: '3',
        key: 'track',
        label: 'Track Duplicate',
        type: 'short_text',
        required: false,
        placeholder: '',
        options: null,
      },
    ],
  })

  assert.equal(result.hasErrors, true)
  assert.ok(result.title)
  assert.ok(result.fields['1'].key)
  assert.ok(result.fields['1'].label)
  assert.ok(result.fields['2'].key)
  assert.ok(result.fields['2'].options)
  assert.equal(result.fields['2'].optionItems[1], 'Option cannot be blank.')
  assert.ok(result.fields['2'].optionItems[2])
  assert.ok(result.fields['3'].key)
})

test('hydrateRegistrationForm, moveArrayItemByOffset, and hasRegistrationFormChanges track changes accurately', () => {
  const saved = hydrateRegistrationForm({
    id: 5,
    event_id: 9,
    title: 'Attendee Registration',
    is_active: true,
    fields_json: [
      {
        key: 'college',
        label: 'College',
        type: 'short_text',
        required: true,
        placeholder: 'Enter college',
        options: null,
      },
      {
        key: 'tshirt_size',
        label: 'T-Shirt Size',
        type: 'dropdown',
        required: false,
        placeholder: null,
        options: ['S', 'M', 'L'],
      },
    ],
  })

  assert.equal(hasRegistrationFormChanges(saved, saved), false)

  const reordered = {
    ...saved,
    fields: moveArrayItemByOffset(saved.fields, 0, 1),
  }
  assert.equal(hasRegistrationFormChanges(saved, reordered), true)

  const payload = buildRegistrationFormPayload(reordered)
  assert.deepEqual(
    payload.fields_json.map((f) => f.key),
    ['tshirt_size', 'college'],
  )
  assert.equal(payload.fields_json[1].options, null)
})
