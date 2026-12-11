export const RESERVED_PARTICIPANT_KEYS = ['full_name', 'email', 'phone']

export const STANDARD_PARTICIPANT_FIELDS = [
  {
    key: 'full_name',
    label: 'Full Name',
    type: 'short_text',
    required: true,
    placeholder: 'Enter participant full name',
    description: 'Stored directly on the participant record.',
  },
  {
    key: 'email',
    label: 'Email Address',
    type: 'email',
    required: true,
    placeholder: 'participant@example.com',
    description: 'Used for registration lookup and confirmation emails.',
  },
  {
    key: 'phone',
    label: 'Phone Number',
    type: 'phone',
    required: false,
    placeholder: '+91 9876543210',
    description: 'Optional standard contact number saved on the participant record.',
  },
]

export const OPTION_FIELD_TYPES = ['dropdown', 'radio', 'checkbox']

export const FIELD_TYPE_CATALOG = [
  {
    type: 'short_text',
    label: 'Short Text',
    description: 'Single-line response (e.g. College, Company)',
    supportsOptions: false,
    supportsPlaceholder: true,
  },
  {
    type: 'long_text',
    label: 'Long Text',
    description: 'Multi-line paragraph answer (e.g. Bio, Motivation)',
    supportsOptions: false,
    supportsPlaceholder: true,
  },
  {
    type: 'email',
    label: 'Email',
    description: 'Validated email address field',
    supportsOptions: false,
    supportsPlaceholder: true,
  },
  {
    type: 'phone',
    label: 'Phone',
    description: 'Validated telephone number field',
    supportsOptions: false,
    supportsPlaceholder: true,
  },
  {
    type: 'number',
    label: 'Number',
    description: 'Numeric answer (e.g. Experience, Age)',
    supportsOptions: false,
    supportsPlaceholder: true,
  },
  {
    type: 'dropdown',
    label: 'Dropdown',
    description: 'Select one option from a list',
    supportsOptions: true,
    supportsPlaceholder: true,
  },
  {
    type: 'radio',
    label: 'Radio Group',
    description: 'Single choice radio buttons',
    supportsOptions: true,
    supportsPlaceholder: false,
  },
  {
    type: 'checkbox',
    label: 'Checkboxes',
    description: 'Multiple choice checkboxes',
    supportsOptions: true,
    supportsPlaceholder: false,
  },
  {
    type: 'date',
    label: 'Date',
    description: 'Calendar date picker',
    supportsOptions: false,
    supportsPlaceholder: false,
  },
]

const SNAKE_CASE_KEY_REGEX = /^[a-z][a-z0-9_]{0,99}$/

export function getFieldTypeMeta(type) {
  return (
    FIELD_TYPE_CATALOG.find((item) => item.type === type) || {
      type,
      label: type,
      description: '',
      supportsOptions: false,
      supportsPlaceholder: true,
    }
  )
}

export function isOptionFieldType(type) {
  return OPTION_FIELD_TYPES.includes(type)
}

export function generateStableFieldKey(type, existingFields = []) {
  const existingKeys = new Set([
    ...RESERVED_PARTICIPANT_KEYS,
    ...existingFields.map((field) => String(field.key || '').trim()),
  ])
  const prefix = SNAKE_CASE_KEY_REGEX.test(type) ? type : 'custom_field'
  let index = 1
  while (existingKeys.has(`${prefix}_${index}`)) {
    index += 1
  }
  return `${prefix}_${index}`
}

export function createCustomField(type, existingFields = []) {
  const meta = getFieldTypeMeta(type)
  const key = generateStableFieldKey(type, existingFields)
  const suffix = key.split('_').pop()
  const uniqueClientId = `fld-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  const supportsOptions = isOptionFieldType(type)

  return {
    clientId: uniqueClientId,
    isPersisted: false,
    key,
    label: `${meta.label} ${suffix}`,
    type,
    required: false,
    placeholder: '',
    options: supportsOptions ? ['Option 1', 'Option 2'] : null,
    _stashedOptions: supportsOptions ? ['Option 1', 'Option 2'] : ['Option 1', 'Option 2'],
  }
}

export function createInitialStarterField(existingFields = []) {
  const uniqueClientId = `fld-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  const existingKeys = new Set(
    existingFields.map((field) => String(field.key || '').trim()),
  )
  const key = existingKeys.has('organization')
    ? generateStableFieldKey('short_text', existingFields)
    : 'organization'

  return {
    clientId: uniqueClientId,
    isPersisted: false,
    key,
    label: 'College / Organization',
    type: 'short_text',
    required: true,
    placeholder: 'Enter your college or organization',
    options: null,
    _stashedOptions: ['Option 1', 'Option 2'],
  }
}

export function hydrateRegistrationForm(response) {
  const rawFields = Array.isArray(response?.fields_json)
    ? response.fields_json
    : []

  const fields = rawFields.map((field, index) => {
    const type = String(field?.type || 'short_text')
    const supportsOptions = isOptionFieldType(type)
    const normalizedOptions = Array.isArray(field?.options)
      ? field.options.map((opt) => String(opt ?? ''))
      : []

    return {
      clientId: `saved-${field?.key || index}-${index}`,
      isPersisted: true,
      key: String(field?.key || ''),
      label: String(field?.label || ''),
      type,
      required: Boolean(field?.required),
      placeholder: field?.placeholder ?? '',
      options: supportsOptions ? normalizedOptions : null,
      _stashedOptions:
        normalizedOptions.length > 0
          ? normalizedOptions
          : ['Option 1', 'Option 2'],
    }
  })

  return {
    id: response.id,
    event_id: response.event_id,
    title: response.title || '',
    is_active: Boolean(response.is_active),
    fields,
  }
}

export function moveArrayItemByOffset(items, index, offset) {
  const targetIndex = index + offset
  if (
    index < 0 ||
    index >= items.length ||
    targetIndex < 0 ||
    targetIndex >= items.length
  ) {
    return items
  }
  const next = [...items]
  const [moved] = next.splice(index, 1)
  next.splice(targetIndex, 0, moved)
  return next
}

export function switchFieldTypeSafely(field, nextType) {
  if (field.type === nextType) {
    return field
  }
  const wasOptionType = isOptionFieldType(field.type)
  const willBeOptionType = isOptionFieldType(nextType)

  const stashed = wasOptionType && Array.isArray(field.options)
    ? [...field.options]
    : Array.isArray(field._stashedOptions) && field._stashedOptions.length > 0
      ? [...field._stashedOptions]
      : ['Option 1', 'Option 2']

  return {
    ...field,
    type: nextType,
    _stashedOptions: stashed,
    options: willBeOptionType ? stashed : null,
    placeholder: getFieldTypeMeta(nextType).supportsPlaceholder
      ? field.placeholder
      : '',
  }
}

export function serializeFieldDefinition(field) {
  const type = String(field.type || '').trim().toLowerCase()
  const supportsOptions = isOptionFieldType(type)
  const trimmedPlaceholder = String(field.placeholder ?? '').trim()

  return {
    key: String(field.key ?? '').trim(),
    label: String(field.label ?? '').trim(),
    type,
    required: Boolean(field.required),
    placeholder:
      getFieldTypeMeta(type).supportsPlaceholder && trimmedPlaceholder
        ? trimmedPlaceholder
        : null,
    options: supportsOptions
      ? (field.options || []).map((opt) => String(opt ?? '').trim())
      : null,
  }
}

export function buildRegistrationFormPayload(draft) {
  return {
    title: String(draft?.title ?? '').trim(),
    fields_json: (draft?.fields || []).map(serializeFieldDefinition),
  }
}

export function validateRegistrationFormDraft(draft) {
  const titleError = !String(draft?.title ?? '').trim()
    ? 'Form title is required.'
    : String(draft.title).trim().length > 200
      ? 'Form title must be 200 characters or fewer.'
      : ''

  const fields = Array.isArray(draft?.fields) ? draft.fields : []
  const formError =
    fields.length === 0
      ? 'At least one custom field is required in addition to standard participant fields.'
      : ''

  const supportedTypes = new Set(FIELD_TYPE_CATALOG.map((item) => item.type))
  const seenKeys = new Map()
  const fieldErrors = {}

  for (const field of fields) {
    const key = String(field.key ?? '').trim()
    if (!seenKeys.has(key)) {
      seenKeys.set(key, 0)
    }
    seenKeys.set(key, seenKeys.get(key) + 1)
  }

  for (const field of fields) {
    const perField = {}
    const key = String(field.key ?? '').trim()
    const label = String(field.label ?? '').trim()
    const type = String(field.type ?? '').trim().toLowerCase()

    if (!key) {
      perField.key = 'Field key is required.'
    } else if (!SNAKE_CASE_KEY_REGEX.test(key)) {
      perField.key =
        'Field key must be lowercase snake_case starting with a letter (a-z, 0-9, _).'
    } else if (RESERVED_PARTICIPANT_KEYS.includes(key)) {
      perField.key = `Key '${key}' is reserved for standard participant fields (full_name, email, phone).`
    } else if ((seenKeys.get(key) || 0) > 1) {
      perField.key = `Duplicate field key '${key}' is not allowed.`
    }

    if (!label) {
      perField.label = 'Field label is required.'
    } else if (label.length > 200) {
      perField.label = 'Field label must be 200 characters or fewer.'
    }

    if (!supportedTypes.has(type)) {
      perField.type = `Unsupported field type '${field.type}'.`
    }

    if (String(field.placeholder ?? '').trim().length > 200) {
      perField.placeholder = 'Placeholder must be 200 characters or fewer.'
    }

    if (isOptionFieldType(type)) {
      const options = Array.isArray(field.options) ? field.options : []
      if (options.length === 0) {
        perField.options = 'At least one non-empty option is required.'
      } else {
        const optionErrors = []
        const seenOptions = new Set()
        let hasOptionError = false

        options.forEach((rawOpt, optIdx) => {
          const opt = String(rawOpt ?? '').trim()
          if (!opt) {
            optionErrors[optIdx] = 'Option cannot be blank.'
            hasOptionError = true
          } else if (seenOptions.has(opt.toLowerCase())) {
            optionErrors[optIdx] = `Duplicate option '${opt}' is not allowed.`
            hasOptionError = true
          } else {
            seenOptions.add(opt.toLowerCase())
          }
        })

        if (hasOptionError) {
          perField.options = 'Fix blank or duplicate option values below.'
          perField.optionItems = optionErrors
        }
      }
    }

    if (Object.keys(perField).length > 0) {
      fieldErrors[field.clientId] = perField
    }
  }

  const hasErrors = Boolean(
    titleError || formError || Object.keys(fieldErrors).length > 0,
  )

  return {
    hasErrors,
    title: titleError,
    form: formError,
    fields: fieldErrors,
  }
}

export function hasRegistrationFormChanges(saved, draft) {
  if (!saved || !draft) {
    return false
  }
  const savedPayload = buildRegistrationFormPayload(saved)
  const draftPayload = buildRegistrationFormPayload(draft)
  return JSON.stringify(savedPayload) !== JSON.stringify(draftPayload)
}

export function mapRegistrationFormBackendErrors(error, fields = []) {
  const detail = error?.response?.data?.detail
  if (!Array.isArray(detail)) {
    return null
  }

  let title = ''
  let form = ''
  const fieldMap = {}

  for (const issue of detail) {
    const loc = Array.isArray(issue?.loc) ? issue.loc : []
    const msg =
      typeof issue?.msg === 'string'
        ? issue.msg.replace(/^Value error,\s*/i, '').trim()
        : ''
    if (!msg) continue

    if (loc.includes('title')) {
      if (!title) title = msg
      continue
    }

    const fjIndex = loc.indexOf('fields_json')
    if (fjIndex !== -1) {
      const idxSegment = loc[fjIndex + 1]
      if (typeof idxSegment === 'number' && fields[idxSegment]) {
        const clientId = fields[idxSegment].clientId
        const attrSegment = loc[fjIndex + 2]
        const attrKey =
          typeof attrSegment === 'string' &&
          ['key', 'label', 'type', 'placeholder', 'options'].includes(
            attrSegment,
          )
            ? attrSegment
            : 'key'
        fieldMap[clientId] = {
          ...(fieldMap[clientId] || {}),
          [attrKey]: fieldMap[clientId]?.[attrKey] || msg,
        }
      } else if (!form) {
        form = msg
      }
    }
  }

  const hasErrors = Boolean(title || form || Object.keys(fieldMap).length > 0)
  return hasErrors ? { hasErrors, title, form, fields: fieldMap } : null
}
