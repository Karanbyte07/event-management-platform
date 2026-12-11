import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildSignupPayload,
  validateLoginForm,
  validateSignupForm,
} from './authValidation.js'

test('validateSignupForm accepts valid organization data with optional fields empty', () => {
  const errors = validateSignupForm({
    name: '  Tech Club  ',
    email: 'TechClub@Example.com',
    phone: '+91 9876543210',
    password: 'StrongPassword@123',
    confirmPassword: 'StrongPassword@123',
    logo_url: '',
    description: '',
  })

  assert.deepEqual(errors, {})
})

test('validateSignupForm rejects missing name, invalid email, invalid phone, short password, mismatch, and invalid URL', () => {
  const errors = validateSignupForm({
    name: '   ',
    email: 'not-an-email',
    phone: 'abc-123',
    password: 'short',
    confirmPassword: 'different-password',
    logo_url: 'ftp://example.com/logo.png',
    description: '',
  })

  assert.equal(errors.name, 'Organization name is required.')
  assert.equal(errors.email, 'Enter a valid email address.')
  assert.ok(errors.phone)
  assert.equal(errors.password, 'Password must be at least 8 characters.')
  assert.equal(errors.confirmPassword, 'Passwords do not match.')
  assert.equal(errors.logo_url, 'Logo URL must start with http:// or https://.')
})

test('buildSignupPayload normalizes fields and omits confirmPassword', () => {
  const payload = buildSignupPayload({
    name: '  Tech Club  ',
    email: '  TechClub@Example.COM ',
    phone: '  9876543210 ',
    password: 'StrongPassword@123',
    confirmPassword: 'StrongPassword@123',
    logo_url: '   ',
    description: '  Student community  ',
  })

  assert.deepEqual(payload, {
    name: 'Tech Club',
    email: 'techclub@example.com',
    phone: '9876543210',
    password: 'StrongPassword@123',
    logo_url: null,
    description: 'Student community',
  })
  assert.equal('confirmPassword' in payload, false)
})

test('validateLoginForm requires valid email and non-empty password', () => {
  assert.deepEqual(validateLoginForm({ email: '', password: '' }), {
    email: 'Email address is required.',
    password: 'Password is required.',
  })

  assert.deepEqual(
    validateLoginForm({ email: 'bad-email', password: 'StrongPassword@123' }),
    {
      email: 'Enter a valid email address.',
    },
  )

  assert.deepEqual(
    validateLoginForm({
      email: 'org@example.com',
      password: 'StrongPassword@123',
    }),
    {},
  )
})
