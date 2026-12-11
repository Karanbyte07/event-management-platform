export const ALLOWED_FONTS = [
  'Inter',
  'Roboto',
  'Poppins',
  'Open Sans',
  'Lato',
  'Montserrat',
  'Plus Jakarta Sans',
  'System',
]

export const FONT_STACKS = {
  Inter: "'Inter', ui-sans-serif, system-ui, -apple-system, sans-serif",
  Roboto: "'Roboto', ui-sans-serif, system-ui, -apple-system, sans-serif",
  Poppins: "'Poppins', ui-sans-serif, system-ui, -apple-system, sans-serif",
  'Open Sans': "'Open Sans', ui-sans-serif, system-ui, -apple-system, sans-serif",
  Lato: "'Lato', ui-sans-serif, system-ui, -apple-system, sans-serif",
  Montserrat: "'Montserrat', ui-sans-serif, system-ui, -apple-system, sans-serif",
  'Plus Jakarta Sans':
    "'Plus Jakarta Sans', ui-sans-serif, system-ui, -apple-system, sans-serif",
  System: 'ui-sans-serif, system-ui, -apple-system, sans-serif',
}

export const DEFAULT_THEME = {
  primary_color: '#2563EB',
  background_color: '#FFFFFF',
  text_color: '#111827',
  font_family: 'Inter',
}

export const SECTION_TYPE_CATALOG = [
  {
    type: 'about',
    label: 'About',
    defaultTitle: 'About the Event',
    description: 'Overview heading, description, and key highlights.',
  },
  {
    type: 'schedule',
    label: 'Schedule',
    defaultTitle: 'Event Schedule',
    description: 'Timed sessions with titles and descriptions.',
  },
  {
    type: 'speakers',
    label: 'Speakers',
    defaultTitle: 'Speakers & Guests',
    description: 'Featured speakers with roles, bios, and photos.',
  },
  {
    type: 'sponsors',
    label: 'Sponsors',
    defaultTitle: 'Sponsors & Partners',
    description: 'Partner names, logos, and website links.',
  },
  {
    type: 'venue',
    label: 'Venue',
    defaultTitle: 'Venue Details',
    description: 'Location name, address, map link, and notes.',
  },
  {
    type: 'faqs',
    label: 'FAQs',
    defaultTitle: 'Frequently Asked Questions',
    description: 'Common participant questions and answers.',
  },
  {
    type: 'contact',
    label: 'Contact',
    defaultTitle: 'Contact Information',
    description: 'Organizer email, phone, and additional info.',
  },
  {
    type: 'image',
    label: 'Image / Banner',
    defaultTitle: 'Event Image',
    description: 'Add a custom event image or banner with a caption.',
  },
]

const HEX_COLOR_REGEX = /^#([0-9A-Fa-f]{6}|[0-9A-Fa-f]{3})$/

export function normalizeHexColor(value) {
  if (typeof value !== 'string') {
    return null
  }
  const trimmed = value.trim()
  if (!HEX_COLOR_REGEX.test(trimmed)) {
    return null
  }
  if (trimmed.length === 4) {
    return (
      '#' +
      trimmed
        .slice(1)
        .split('')
        .map((ch) => ch + ch)
        .join('')
        .toUpperCase()
    )
  }
  return trimmed.toUpperCase()
}

export function getColorPickerValue(value, fallback = '#2563EB') {
  return normalizeHexColor(value) || fallback
}

export function normalizeTheme(rawTheme) {
  const merged = {
    ...DEFAULT_THEME,
    ...(rawTheme && typeof rawTheme === 'object' ? rawTheme : {}),
  }
  return {
    primary_color:
      normalizeHexColor(merged.primary_color) || DEFAULT_THEME.primary_color,
    background_color:
      normalizeHexColor(merged.background_color) ||
      DEFAULT_THEME.background_color,
    text_color: normalizeHexColor(merged.text_color) || DEFAULT_THEME.text_color,
    font_family: ALLOWED_FONTS.includes(merged.font_family)
      ? merged.font_family
      : DEFAULT_THEME.font_family,
  }
}

export function createDefaultSectionContent(sectionType) {
  switch (sectionType) {
    case 'about':
      return { summary: '', highlights: [''] }
    case 'schedule':
      return { items: [{ time: '', title: '', description: '' }] }
    case 'speakers':
      return { items: [{ name: '', role: '', bio: '', photo_url: '' }] }
    case 'sponsors':
      return { items: [{ name: '', logo_url: '', website_url: '' }] }
    case 'venue':
      return { venue_name: '', address: '', map_url: '', details: '' }
    case 'faqs':
      return { items: [{ question: '', answer: '' }] }
    case 'contact':
      return {
        heading: 'Contact Information',
        email: '',
        phone: '',
        additional_info: '',
      }
    case 'image':
      return { image_url: '', caption: '' }
    default:
      return {}
  }
}

export function normalizeSectionContent(sectionType, contentJson) {
  const raw = contentJson && typeof contentJson === 'object' ? contentJson : {}

  switch (sectionType) {
    case 'about':
      return {
        ...raw,
        summary: String(raw.summary ?? raw.description ?? ''),
        highlights: Array.isArray(raw.highlights)
          ? raw.highlights.map((item) => String(item ?? ''))
          : [],
      }
    case 'schedule':
      return {
        ...raw,
        items: Array.isArray(raw.items)
          ? raw.items.map((item) => ({
              time: String(item?.time ?? ''),
              title: String(item?.title ?? ''),
              description: String(item?.description ?? ''),
            }))
          : [],
      }
    case 'speakers':
      return {
        ...raw,
        items: Array.isArray(raw.items)
          ? raw.items.map((item) => ({
              name: String(item?.name ?? ''),
              role: String(item?.role ?? item?.designation ?? ''),
              bio: String(item?.bio ?? item?.biography ?? ''),
              photo_url: String(item?.photo_url ?? item?.image_url ?? ''),
            }))
          : [],
      }
    case 'sponsors':
      return {
        ...raw,
        items: Array.isArray(raw.items)
          ? raw.items.map((item) => ({
              ...item,
              name: String(item?.name ?? ''),
              logo_url: String(item?.logo_url ?? ''),
              website_url: String(item?.website_url ?? ''),
            }))
          : [],
      }
    case 'venue':
      return {
        ...raw,
        venue_name: String(raw.venue_name ?? ''),
        address: String(raw.address ?? ''),
        map_url: String(raw.map_url ?? ''),
        details: String(raw.details ?? ''),
      }
    case 'faqs':
      return {
        ...raw,
        items: Array.isArray(raw.items)
          ? raw.items.map((item) => ({
              question: String(item?.question ?? ''),
              answer: String(item?.answer ?? ''),
            }))
          : [],
      }
    case 'contact':
      return {
        ...raw,
        heading: String(raw.heading ?? ''),
        email: String(raw.email ?? ''),
        phone: String(raw.phone ?? ''),
        additional_info: String(raw.additional_info ?? ''),
      }
    case 'image':
      return {
        ...raw,
        image_url: String(raw.image_url ?? ''),
        caption: String(raw.caption ?? ''),
      }
    default:
      return { ...raw }
  }
}

export function getSectionTypeMeta(sectionType) {
  return (
    SECTION_TYPE_CATALOG.find((item) => item.type === sectionType) || {
      type: sectionType,
      label: sectionType,
      defaultTitle: sectionType,
      description: '',
    }
  )
}

export function createDraftSection(sectionType, existingCount = 0) {
  const meta = getSectionTypeMeta(sectionType)
  const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  return {
    clientKey: `temp-${uniqueSuffix}`,
    id: null,
    section_type: sectionType,
    title: meta.defaultTitle,
    content_json: createDefaultSectionContent(sectionType),
    sort_order: existingCount,
    is_visible: true,
  }
}

export function hydratePageToState(pageResponse) {
  const sections = [...(pageResponse?.sections || [])]
    .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
    .map((section) => ({
      clientKey: `sec-${section.id}`,
      id: section.id,
      page_id: section.page_id,
      section_type: section.section_type,
      title: section.title ?? '',
      content_json: normalizeSectionContent(
        section.section_type,
        section.content_json,
      ),
      sort_order: section.sort_order,
      is_visible: Boolean(section.is_visible),
    }))

  return {
    id: pageResponse.id,
    event_id: pageResponse.event_id,
    template_name: pageResponse.template_name || 'default',
    page_title: pageResponse.page_title || '',
    tagline: pageResponse.tagline ?? '',
    theme_json: normalizeTheme(pageResponse.theme_json),
    sections,
  }
}

export function moveSectionByOffset(sections, index, offset) {
  const targetIndex = index + offset
  if (
    index < 0 ||
    index >= sections.length ||
    targetIndex < 0 ||
    targetIndex >= sections.length
  ) {
    return sections
  }

  const next = [...sections]
  const [moved] = next.splice(index, 1)
  next.splice(targetIndex, 0, moved)
  return next.map((item, idx) => ({
    ...item,
    sort_order: idx,
  }))
}

export function validateLandingPageDraft(draft) {
  const errors = {}
  const pageTitle = String(draft?.page_title ?? '').trim()
  if (!pageTitle) {
    errors.page_title = 'Page title is required.'
  } else if (pageTitle.length > 200) {
    errors.page_title = 'Page title must be 200 characters or fewer.'
  }

  const tagline = String(draft?.tagline ?? '').trim()
  if (tagline.length > 300) {
    errors.tagline = 'Tagline must be 300 characters or fewer.'
  }

  const theme = draft?.theme_json || {}
  if (!normalizeHexColor(theme.primary_color)) {
    errors.primary_color = 'Enter a valid hex color (e.g. #2563EB).'
  }
  if (!normalizeHexColor(theme.background_color)) {
    errors.background_color = 'Enter a valid hex color (e.g. #FFFFFF).'
  }
  if (!normalizeHexColor(theme.text_color)) {
    errors.text_color = 'Enter a valid hex color (e.g. #111827).'
  }
  if (!ALLOWED_FONTS.includes(theme.font_family)) {
    errors.font_family = 'Select a supported font family.'
  }

  const sectionErrors = {}
  for (const section of draft?.sections || []) {
    const title = String(section.title ?? '')
    if (title.trim().length > 200) {
      sectionErrors[section.clientKey] =
        'Section title must be 200 characters or fewer.'
    }
  }
  if (Object.keys(sectionErrors).length > 0) {
    errors.sections = sectionErrors
  }

  return errors
}

function serializeSectionForSave(section) {
  const trimmedTitle = String(section.title ?? '').trim()
  return {
    title: trimmedTitle || null,
    content_json: normalizeSectionContent(
      section.section_type,
      section.content_json,
    ),
    is_visible: Boolean(section.is_visible),
  }
}

export function buildSectionCreatePayload(section) {
  return {
    section_type: section.section_type,
    ...serializeSectionForSave(section),
  }
}

export function computeLandingPageDiff(saved, draft) {
  if (!saved || !draft) {
    return {
      metadataUpdates: null,
      deletedIds: [],
      updatedSections: [],
      addedSections: [],
      needsReorder: false,
      hasChanges: false,
    }
  }

  const metadataUpdates = {}
  const nextTitle = String(draft.page_title ?? '').trim()
  const savedTitle = String(saved.page_title ?? '').trim()
  if (nextTitle !== savedTitle) {
    metadataUpdates.page_title = nextTitle
  }

  const nextTagline = String(draft.tagline ?? '').trim() || null
  const savedTagline = String(saved.tagline ?? '').trim() || null
  if (nextTagline !== savedTagline) {
    metadataUpdates.tagline = nextTagline
  }

  const nextTheme = {
    primary_color:
      normalizeHexColor(draft.theme_json?.primary_color) ||
      draft.theme_json?.primary_color,
    background_color:
      normalizeHexColor(draft.theme_json?.background_color) ||
      draft.theme_json?.background_color,
    text_color:
      normalizeHexColor(draft.theme_json?.text_color) ||
      draft.theme_json?.text_color,
    font_family: draft.theme_json?.font_family,
  }
  const themeDiff = {}
  for (const key of [
    'primary_color',
    'background_color',
    'text_color',
    'font_family',
  ]) {
    if (nextTheme[key] !== saved.theme_json?.[key]) {
      themeDiff[key] = nextTheme[key]
    }
  }
  if (Object.keys(themeDiff).length > 0) {
    metadataUpdates.theme_json = themeDiff
  }

  const savedById = new Map((saved.sections || []).map((s) => [s.id, s]))
  const draftExistingIds = new Set(
    (draft.sections || []).filter((s) => s.id != null).map((s) => s.id),
  )

  const deletedIds = (saved.sections || [])
    .filter((s) => !draftExistingIds.has(s.id))
    .map((s) => s.id)

  const updatedSections = []
  const addedSections = []

  for (const section of draft.sections || []) {
    if (section.id == null) {
      addedSections.push(section)
      continue
    }
    const orig = savedById.get(section.id)
    if (!orig) continue

    const origSerialized = serializeSectionForSave(orig)
    const nextSerialized = serializeSectionForSave(section)
    const diff = {}
    if (origSerialized.title !== nextSerialized.title) {
      diff.title = nextSerialized.title
    }
    if (origSerialized.is_visible !== nextSerialized.is_visible) {
      diff.is_visible = nextSerialized.is_visible
    }
    if (
      JSON.stringify(origSerialized.content_json) !==
      JSON.stringify(nextSerialized.content_json)
    ) {
      diff.content_json = nextSerialized.content_json
    }
    if (Object.keys(diff).length > 0) {
      updatedSections.push({ section, payload: diff })
    }
  }

  // Check if remaining saved sections changed relative order OR if a newly added
  // section sits anywhere other than appended at the tail
  const remainingSavedOrder = (saved.sections || [])
    .filter((s) => draftExistingIds.has(s.id))
    .map((s) => s.id)
  const draftExistingOrder = (draft.sections || [])
    .filter((s) => s.id != null)
    .map((s) => s.id)

  const existingOrderChanged =
    remainingSavedOrder.length !== draftExistingOrder.length ||
    remainingSavedOrder.some((id, idx) => id !== draftExistingOrder[idx])

  let newSectionBeforeExisting = false
  let seenNew = false
  for (const s of draft.sections || []) {
    if (s.id == null) {
      seenNew = true
    } else if (seenNew) {
      newSectionBeforeExisting = true
      break
    }
  }

  const needsReorder =
    (draft.sections || []).length > 1 &&
    (existingOrderChanged || newSectionBeforeExisting)

  const hasMetadata = Object.keys(metadataUpdates).length > 0
  const hasChanges =
    hasMetadata ||
    deletedIds.length > 0 ||
    updatedSections.length > 0 ||
    addedSections.length > 0 ||
    needsReorder

  return {
    metadataUpdates: hasMetadata ? metadataUpdates : null,
    deletedIds,
    updatedSections,
    addedSections,
    needsReorder,
    hasChanges,
  }
}
