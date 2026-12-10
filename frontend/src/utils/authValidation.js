const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_ALLOWED_CHARS_REGEX = /^[+\d\s().-]+$/

export const PASSWORD_MIN_LENGTH = 8
export const PASSWORD_MAX_LENGTH = 128

export function validateEmail(email) {
  const trimmed = String(email ?? '').trim()
  if (!trimmed) {
    return 'Email address is required.'
  }
  if (trimmed.length > 255) {
    return 'Email address must be 255 characters or fewer.'
  }
  if (!EMAIL_REGEX.test(trimmed)) {
    return 'Enter a valid email address.'
  }
  return ''
}

export function validatePhone(phone) {
  const trimmed = String(phone ?? '').trim()
  if (!trimmed) {
    return 'Phone number is required.'
  }
  if (trimmed.length > 30) {
    return 'Phone number must be 30 characters or fewer.'
  }
  if (!PHONE_ALLOWED_CHARS_REGEX.test(trimmed)) {
    return 'Phone number can only include digits, spaces, +, -, and parentheses.'
  }
  const digitCount = trimmed.replace(/\D/g, '').length
  if (digitCount < 7 || digitCount > 15) {
    return 'Enter a valid phone number containing 7 to 15 digits.'
  }
  return ''
}

export function validateLoginForm(values) {
  const errors = {}
  const emailError = validateEmail(values?.email)
  if (emailError) {
    errors.email = emailError
  }

  const password = String(values?.password ?? '')
  if (!password) {
    errors.password = 'Password is required.'
  } else if (password.length > PASSWORD_MAX_LENGTH) {
    errors.password = `Password must be ${PASSWORD_MAX_LENGTH} characters or fewer.`
  }

  return errors
}

export function validateSignupForm(values) {
  const errors = {}

  const name = String(values?.name ?? '').trim()
  if (!name) {
    errors.name = 'Organization name is required.'
  } else if (name.length > 150) {
    errors.name = 'Organization name must be 150 characters or fewer.'
  }

  const emailError = validateEmail(values?.email)
  if (emailError) {
    errors.email = emailError
  }

  const phoneError = validatePhone(values?.phone)
  if (phoneError) {
    errors.phone = phoneError
  }

  const password = String(values?.password ?? '')
  if (!password) {
    errors.password = 'Password is required.'
  } else if (password.length < PASSWORD_MIN_LENGTH) {
    errors.password = `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`
  } else if (password.length > PASSWORD_MAX_LENGTH) {
    errors.password = `Password must be ${PASSWORD_MAX_LENGTH} characters or fewer.`
  }

  const confirmPassword = String(values?.confirmPassword ?? '')
  if (!confirmPassword) {
    errors.confirmPassword = 'Please confirm your password.'
  } else if (password !== confirmPassword) {
    errors.confirmPassword = 'Passwords do not match.'
  }

  const logoUrl = String(values?.logo_url ?? '').trim()
  if (logoUrl) {
    if (logoUrl.length > 500) {
      errors.logo_url = 'Logo URL must be 500 characters or fewer.'
    } else {
      try {
        const parsed = new URL(logoUrl)
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          errors.logo_url = 'Logo URL must start with http:// or https://.'
        }
      } catch {
        errors.logo_url = 'Enter a valid URL starting with http:// or https://.'
      }
    }
  }

  return errors
}

export function buildSignupPayload(values) {
  const trimmedLogoUrl = String(values?.logo_url ?? '').trim()
  const trimmedDescription = String(values?.description ?? '').trim()

  return {
    name: String(values?.name ?? '').trim(),
    email: String(values?.email ?? '').trim().toLowerCase(),
    phone: String(values?.phone ?? '').trim(),
    password: String(values?.password ?? ''),
    logo_url: trimmedLogoUrl || null,
    description: trimmedDescription || null,
  }
}
