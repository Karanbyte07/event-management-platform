import { expect, test } from '@playwright/test'
import { mkdir, readFile } from 'node:fs/promises'

const API = 'http://127.0.0.1:8012/api'
const ORIGIN = 'http://127.0.0.1:8012'
const PASSWORD = 'TestPass123!'
const VIEWPORTS = [375, 768, 1440]

function dateOffset(days) {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return date.toISOString().slice(0, 10)
}

async function createPngFile(page, color = '#2563EB') {
  const encoded = await page.evaluate((fill) => {
    const canvas = document.createElement('canvas')
    canvas.width = 16
    canvas.height = 16
    const context = canvas.getContext('2d')
    context.fillStyle = fill
    context.fillRect(0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/png').split(',')[1]
  }, color)
  return {
    name: 'qa-upload.png',
    mimeType: 'image/png',
    buffer: Buffer.from(encoded, 'base64'),
  }
}

async function captureResponsive(page, path, name, testInfo, dialog = false) {
  expect(new URL(page.url()).pathname).toBe(path)
  for (const width of VIEWPORTS) {
    await page.setViewportSize({ width, height: 900 })
    await expect(page.locator('body')).toBeVisible()

    const dimensions = await page.evaluate(() => ({
      viewportWidth: window.innerWidth,
      pageWidth: document.documentElement.scrollWidth,
    }))
    expect(
      dimensions.pageWidth,
      `${name} overflows horizontally at ${width}px`,
    ).toBeLessThanOrEqual(dimensions.viewportWidth + 1)

    if (dialog) {
      const bounds = await page.getByRole('dialog').boundingBox()
      expect(bounds, `${name} dialog is not visible at ${width}px`).not.toBeNull()
      expect(bounds.x).toBeGreaterThanOrEqual(0)
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(width + 1)
      expect(bounds.y + bounds.height).toBeLessThanOrEqual(901)
    }

    const output = testInfo.outputPath('responsive', `${name}-${width}.png`)
    await mkdir(testInfo.outputPath('responsive'), { recursive: true })
    await page.screenshot({ path: output, fullPage: true })
  }
  await page.setViewportSize({ width: 1440, height: 900 })
}

async function createDraftEvent(request, token, name) {
  const start = dateOffset(20)
  const end = dateOffset(21)
  const response = await request.post(`${API}/events`, {
    headers: { authorization: `Bearer ${token}` },
    data: {
      name,
      description: 'Private draft event for organization isolation verification.',
      category: 'Technology',
      start_at: `${start}T10:00:00Z`,
      end_at: `${end}T17:00:00Z`,
      venue: 'QA Test Hall',
      mode: 'offline',
      organizer_name: 'QA Organizer',
      contact_email: 'organizer@example.com',
      contact_phone: '5551234567',
    },
  })
  expect(response.status()).toBe(201)
  return response.json()
}

test('submission-readiness flows and responsive organizer/public pages', async ({
  browser,
  page,
  request,
}, testInfo) => {
  test.setTimeout(240_000)

  const guest = await browser.newPage()
  await guest.goto('/events')
  await expect(guest).toHaveURL(/\/login$/)
  await guest.close()

  await page.goto('/login')
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
  await captureResponsive(page, '/login', 'login', testInfo)

  await page.goto('/signup')
  await expect(
    page.getByRole('heading', { name: 'Create Organization Account' }),
  ).toBeVisible()
  await captureResponsive(page, '/signup', 'signup', testInfo)
  const logoFile = await createPngFile(page, '#123456')

  const suffix = `${Date.now()}`
  const organizationEmail = `qa-org-${suffix}@example.com`
  const organizationName = `QA Organization ${suffix}`
  await page.getByLabel('Organization Name').fill(organizationName)
  await page.getByLabel('Work Email').fill(organizationEmail)
  await page.getByLabel('Phone Number').fill('5551234567')
  await page.locator('#signup-password').fill(PASSWORD)
  await page.locator('#signup-confirm-password').fill(PASSWORD)
  await page.locator('#signup-logo-file').setInputFiles(logoFile)
  await page.getByRole('button', { name: 'Create Organization Account' }).click()
  await expect(page).toHaveURL(/\/login$/)

  await page.getByLabel('Organization Email').fill(organizationEmail)
  await page.locator('#login-password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign In' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(page.getByRole('heading', { name: /Welcome back/i })).toBeVisible()
  await captureResponsive(page, '/dashboard', 'dashboard', testInfo)
  const organizationToken = await page.evaluate(() =>
    sessionStorage.getItem('event_platform_access_token'),
  )
  expect(organizationToken).toBeTruthy()
  const organizationProfile = await request.get(`${API}/auth/me`, {
    headers: { authorization: `Bearer ${organizationToken}` },
  })
  expect(organizationProfile.ok()).toBeTruthy()
  const savedOrganization = await organizationProfile.json()
  expect(savedOrganization.logo_url).toMatch(/^\/api\/media\//)
  expect(
    (
      await request.get(`${ORIGIN}${savedOrganization.logo_url}`, {
        headers: { authorization: `Bearer ${organizationToken}` },
      })
    ).status(),
  ).toBe(200)
  expect((await request.get(`${ORIGIN}${savedOrganization.logo_url}`)).status()).toBe(404)

  await page.goto('/settings')
  await expect(page.getByRole('heading', { name: 'Workspace Settings' })).toBeVisible()
  await expect(
    page.getByRole('img', { name: 'Organization logo preview' }),
  ).toBeVisible()
  await page.locator('input[accept="image/png,image/jpeg,image/webp"]').setInputFiles(
    await createPngFile(page, '#654321'),
  )
  await expect(
    page.getByText('Image uploaded. Save your changes to keep it.'),
  ).toBeVisible()
  await captureResponsive(page, '/settings', 'settings', testInfo)

  await page.goto('/events')
  await expect(page.getByRole('heading', { name: 'My Events' })).toBeVisible()
  await captureResponsive(page, '/events', 'events-list', testInfo)

  await page.goto('/events/new')
  await expect(page.getByRole('heading', { name: 'Create Event' })).toBeVisible()
  await captureResponsive(page, '/events/new', 'event-create', testInfo)

  const eventName = `QA Submission Event ${suffix}`
  const eventStart = dateOffset(14)
  const eventEnd = dateOffset(15)
  await page.getByLabel('Event Name').fill(eventName)
  await page.getByLabel('Event Description').fill(
    'A browser-driven event for final QA and registration verification.',
  )
  await page.getByLabel('Event Category').fill('Technology')
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByLabel('Event Start Date').fill(eventStart)
  await page.getByLabel('Event Start Time').fill('10:00')
  await page.getByLabel('Event End Date').fill(eventEnd)
  await page.getByLabel('Event End Time').fill('17:00')
  await page.getByLabel('Venue / Location').fill('QA Test Hall')
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByLabel('Organizer Name').fill(organizationName)
  await page.getByLabel('Contact Email').fill(organizationEmail)
  await page.getByLabel('Contact Phone').fill('5551234567')
  const eventImage = await createPngFile(page, '#abcdef')
  await page.getByLabel('Upload event banner file').setInputFiles(eventImage)
  await page.getByLabel('Upload event logo file').setInputFiles(eventImage)
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(
    page.getByRole('heading', { name: /Review & Save/i }),
  ).toBeVisible()
  const createEventResponse = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/events') &&
      response.request().method() === 'POST',
  )
  await page.getByRole('button', { name: 'Save as Draft' }).click()
  const createdEvent = await (await createEventResponse).json()
  const eventId = createdEvent.id
  const publicSlug = createdEvent.slug
  await expect(page).toHaveURL(new RegExp(`/events/${eventId}$`))
  await expect(page.getByText('draft', { exact: true })).toBeVisible()
  const storedEvent = await request.get(`${API}/events/${eventId}`, {
    headers: { authorization: `Bearer ${organizationToken}` },
  })
  const storedEventData = await storedEvent.json()
  expect(storedEventData.banner_url).toMatch(/^\/api\/media\//)
  expect(storedEventData.logo_url).toMatch(/^\/api\/media\//)
  expect(
    (
      await request.get(`${ORIGIN}${storedEventData.banner_url}`, {
        headers: { authorization: `Bearer ${organizationToken}` },
      })
    ).status(),
  ).toBe(200)

  await page.goto(`/events/${eventId}/edit`)
  await expect(page.getByRole('heading', { name: 'Edit Event' })).toBeVisible()
  await captureResponsive(page, `/events/${eventId}/edit`, 'event-edit', testInfo)
  await page.getByLabel('Event Name').fill(`${eventName} Updated`)
  await page.getByRole('button', { name: 'Update Event' }).click()
  await expect(page.getByText(`${eventName} Updated`)).toBeVisible()
  const updatedEventResponse = await request.get(`${API}/events/${eventId}`, {
    headers: { authorization: `Bearer ${organizationToken}` },
  })
  expect((await updatedEventResponse.json()).name).toBe(`${eventName} Updated`)

  await page.goto(`/events/${eventId}/landing-page`)
  await expect(
    page.getByRole('heading', { name: /Landing Page Builder/i }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Initialize Landing Page' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Initialize Landing Page' }).click()
  await expect(page.getByText('Sections (7)')).toBeVisible()
  await expect(page.getByRole('button', { name: /About the Event/ })).toBeVisible()
  await page.getByLabel('Page Title').fill('QA Launch Page')
  await page.locator('#lp-primary-color').fill('#123456')
  await page.getByRole('button', { name: /About the Event/ }).click()
  await page.getByLabel('Description').fill(
    'Edited starter content persisted from the landing-page builder.',
  )
  await page.getByLabel('Add Section', { exact: true }).selectOption('faqs')
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await page.getByLabel('Heading').fill('Additional QA FAQs')
  await page.getByRole('button', { name: 'Move FAQs section up' }).last().click()
  await page.getByLabel('Add Section', { exact: true }).selectOption('faqs')
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await page.getByLabel('Heading').fill('Temporary FAQ To Remove')
  await page.getByRole('button', { name: 'Remove', exact: true }).click()
  await page.getByLabel('Add Section', { exact: true }).selectOption('image')
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await page.getByLabel('Custom image or banner file').setInputFiles(
    await createPngFile(page, '#fedcba'),
  )
  await expect(
    page.getByText('Image uploaded. Save your changes to keep it.'),
  ).toBeVisible()
  await page.getByLabel('Caption').fill('QA event image caption')
  await page.getByRole('button', { name: 'Save Changes' }).click()
  await expect(
    page.getByText('Landing page changes saved successfully.'),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Preview Mode' }).click()
  await expect(page.getByRole('heading', { name: 'Additional QA FAQs' })).toBeVisible()
  await page.getByRole('button', { name: 'Exit Preview' }).click()
  await captureResponsive(
    page,
    `/events/${eventId}/landing-page`,
    'landing-page-builder',
    testInfo,
  )
  const savedLandingResponse = await request.get(
    `${API}/events/${eventId}/landing-page`,
    { headers: { authorization: `Bearer ${organizationToken}` } },
  )
  expect(savedLandingResponse.ok()).toBeTruthy()
  const savedLanding = await savedLandingResponse.json()
  expect(savedLanding.sections).toHaveLength(9)
  expect(savedLanding.theme_json.primary_color).toBe('#123456')
  expect(
    savedLanding.sections.find((section) => section.section_type === 'about')
      .content_json.summary,
  ).toContain('Edited starter content')
  expect(
    savedLanding.sections.find((section) => section.section_type === 'image')
      .content_json.image_url,
  ).toMatch(/^\/api\/media\//)

  await page.goto(`/events/${eventId}/registration-form`)
  await expect(
    page.getByRole('heading', { name: /Registration Form —/ }),
  ).toBeVisible()
  await page.getByLabel('Form Title').fill('QA Registration Form')
  await page.getByRole('button', { name: 'Create Form' }).click()
  await expect(page.getByRole('button', { name: 'Save Form' })).toBeVisible()

  await page.getByLabel('Field Label').fill('College / Organization')
  await page.getByRole('button', { name: /Dropdown Select one option/ }).click()
  await page.getByLabel('Field Label').fill('Attendance Mode')
  await page.getByLabel('Required Field').check()
  await page.locator('input[aria-label="Option 1"]').fill('In person')
  await page.locator('input[aria-label="Option 2"]').fill('Remote')

  await page.getByRole('button', { name: /Radio Group Single choice/ }).click()
  await page.getByLabel('Field Label').fill('Attendance Preference')
  await page.getByLabel('Required Field').check()
  await page.locator('input[aria-label="Option 1"]').fill('Morning')
  await page.locator('input[aria-label="Option 2"]').fill('Afternoon')

  await page.getByRole('button', { name: /Checkboxes Multiple choice/ }).click()
  await page.getByLabel('Field Label').fill('Activity Interests')
  await page.locator('input[aria-label="Option 1"]').fill('Workshop')
  await page.locator('input[aria-label="Option 2"]').fill('Networking')
  await page.getByRole('button', { name: 'Save Form' }).click()
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
  await captureResponsive(
    page,
    `/events/${eventId}/registration-form`,
    'registration-form-builder',
    testInfo,
  )

  const savedFormResponse = await request.get(
    `${API}/events/${eventId}/registration-form`,
    { headers: { authorization: `Bearer ${organizationToken}` } },
  )
  expect(savedFormResponse.ok()).toBeTruthy()
  const savedForm = await savedFormResponse.json()
  expect(savedForm.fields_json.map((field) => field.type)).toEqual([
    'short_text',
    'dropdown',
    'radio',
    'checkbox',
  ])
  expect(savedForm.fields_json.find((field) => field.label === 'Attendance Mode').required)
    .toBeTruthy()

  await page.goto(`/events/${eventId}/tickets`)
  await expect(
    page.getByRole('heading', { name: /Ticket Management/i }),
  ).toBeVisible()
  await expect(page.getByText('No ticket categories yet')).toBeVisible()
  await captureResponsive(page, `/events/${eventId}/tickets`, 'ticket-management', testInfo)

  await page.getByRole('button', { name: 'Add Ticket Category' }).first().click()
  await expect(page.getByRole('dialog', { name: 'Add Ticket Category' })).toBeVisible()
  await captureResponsive(
    page,
    `/events/${eventId}/tickets`,
    'ticket-category-modal',
    testInfo,
    true,
  )
  await page.getByLabel('Category Name').fill('General QA')
  await page.getByLabel('Seat Quantity').fill('1')
  await page.getByRole('button', { name: 'Create Category' }).click()
  await expect(page.getByText('General QA', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Add Ticket Category' }).first().click()
  await page.getByLabel('Category Name').fill('Overflow QA')
  await page.getByLabel('Seat Quantity').fill('1')
  await page.getByRole('button', { name: 'Create Category' }).click()
  await expect(page.getByText('Overflow QA', { exact: true })).toBeVisible()

  await page.getByLabel('Maximum Event Registrations (Leave blank for Unlimited)').fill('1')
  await page.getByRole('button', { name: 'Save Registration Settings' }).click()
  await expect(
    page.getByText('Event registration settings saved successfully.'),
  ).toBeVisible()

  const secondOrgEmail = `qa-isolation-${suffix}@example.com`
  const secondSignup = await request.post(`${API}/auth/signup`, {
    data: {
      name: `Isolated QA Org ${suffix}`,
      email: secondOrgEmail,
      phone: '5551234568',
      password: PASSWORD,
    },
  })
  expect(secondSignup.status()).toBe(201)
  const secondLogin = await request.post(`${API}/auth/login`, {
    data: { email: secondOrgEmail, password: PASSWORD },
  })
  expect(secondLogin.ok()).toBeTruthy()
  const secondToken = (await secondLogin.json()).access_token
  const privateEvent = await createDraftEvent(
    request,
    secondToken,
    `Private QA Event ${suffix}`,
  )
  const isolatedRead = await request.get(`${API}/events/${privateEvent.id}`, {
    headers: { authorization: `Bearer ${organizationToken}` },
  })
  expect(isolatedRead.status()).toBe(404)
  const unpublishedPublicRead = await request.get(
    `${API}/public/events/${privateEvent.slug}`,
  )
  expect(unpublishedPublicRead.status()).toBe(404)

  await page.goto(`/events/${eventId}`)
  await expect(page.getByRole('button', { name: 'Publish Event' })).toBeVisible()
  await page.getByRole('button', { name: 'Publish Event' }).click()
  await expect(page.getByText('published', { exact: true })).toBeVisible()
  const publicDetailResponse = await request.get(
    `${API}/public/events/${publicSlug}`,
  )
  expect(publicDetailResponse.status()).toBe(200)
  const publicDetail = await publicDetailResponse.json()
  const ticketId = publicDetail.tickets.find(
    (ticket) => ticket.name === 'General QA',
  ).id
  expect(publicDetail.registration_status.can_register).toBeTruthy()
  expect(
    publicDetail.landing_page.sections.map((section) => section.section_type),
  ).toEqual([
    'about',
    'schedule',
    'speakers',
    'sponsors',
    'venue',
    'faqs',
    'faqs',
    'contact',
    'image',
  ])
  expect(
    (
      await request.get(`${ORIGIN}${publicDetail.event.banner_url}`)
    ).status(),
  ).toBe(200)
  const publicLandingImage = publicDetail.landing_page.sections.find(
    (section) => section.section_type === 'image',
  ).content_json.image_url
  expect((await request.get(`${ORIGIN}${publicLandingImage}`)).status()).toBe(200)

  const publicPage = await browser.newPage()
  await publicPage.goto(`/event/${publicSlug}`)
  await expect(
    publicPage.getByRole('heading', { name: 'QA Launch Page' }),
  ).toBeVisible()
  await expect(
    publicPage.getByRole('heading', { name: 'Additional QA FAQs' }),
  ).toBeVisible()
  await expect(
    publicPage.getByText('Edited starter content persisted from the landing-page builder.'),
  ).toBeVisible()
  await expect(
    publicPage.getByRole('img', { name: 'QA event image caption' }),
  ).toBeVisible()
  expect(
    await publicPage.evaluate(() =>
      sessionStorage.getItem('event_platform_access_token'),
    ),
  ).toBeNull()
  await captureResponsive(
    publicPage,
    `/event/${publicSlug}`,
    'public-event-registration',
    testInfo,
  )
  await publicPage.getByRole('radio', { name: /General QA/ }).check()
  await publicPage.getByLabel('Full Name').fill('QA Browser Participant')
  const participantEmail = `qa-participant-${suffix}@example.com`
  await publicPage.getByLabel('Email Address').fill(participantEmail)
  await publicPage.getByLabel('Phone Number').fill('5559876543')
  await publicPage.getByLabel('College / Organization').fill('QA Engineering College')
  await publicPage.getByLabel('Attendance Mode').selectOption({ label: 'Remote' })
  await publicPage.getByLabel('Morning').check()
  await publicPage.getByLabel('Workshop').check()
  const registrationResponsePromise = publicPage.waitForResponse(
    (response) =>
      response.url().endsWith(`/api/public/events/${publicSlug}/register`) &&
      response.request().method() === 'POST',
  )
  await publicPage.getByRole('button', { name: 'Complete Free Registration' }).click()
  const registrationResponse = await registrationResponsePromise
  expect(registrationResponse.status()).toBe(201)
  const confirmation = await registrationResponse.json()
  await expect(publicPage.getByText(confirmation.registration_code)).toBeVisible()
  await publicPage.close()

  const refreshedPublic = await request.get(`${API}/public/events/${publicSlug}`)
  const refreshedDetail = await refreshedPublic.json()
  expect(
    refreshedDetail.tickets.find((ticket) => ticket.id === ticketId).is_available,
  ).toBeFalsy()
  const savedAnswers = Object.fromEntries(
    savedForm.fields_json.map((field) => [
      field.key,
      field.type === 'dropdown'
        ? 'Remote'
        : field.type === 'radio'
          ? 'Morning'
          : field.type === 'checkbox'
            ? ['Workshop']
            : 'QA Engineering College',
    ]),
  )
  const overCapacityResponse = await request.post(
    `${API}/public/events/${publicSlug}/register`,
    {
      data: {
        ticket_category_id: ticketId,
        answers: {
          ...savedAnswers,
          full_name: 'Over Capacity Participant',
          email: `qa-over-capacity-${suffix}@example.com`,
          phone: '5550000000',
        },
      },
    },
  )
  expect(overCapacityResponse.status()).toBe(409)

  await page.goto(`/events/${eventId}/participants`)
  await expect(
    page.getByRole('heading', { name: /Participants/i }),
  ).toBeVisible()
  await expect(page.getByText(participantEmail)).toBeVisible()
  await captureResponsive(
    page,
    `/events/${eventId}/participants`,
    'participant-management',
    testInfo,
  )

  await page.getByLabel('Search participants').fill(participantEmail)
  await expect(page.getByText(participantEmail)).toBeVisible()
  const participantListResponse = await request.get(
    `${API}/events/${eventId}/registrations?search=${encodeURIComponent(participantEmail)}`,
    { headers: { authorization: `Bearer ${organizationToken}` } },
  )
  expect(participantListResponse.ok()).toBeTruthy()
  const participantList = await participantListResponse.json()
  expect(participantList.total).toBe(1)
  const participantId = participantList.items[0].id
  expect(participantList.items[0].registration_code).toBe(
    confirmation.registration_code,
  )

  await page.getByRole('button', { name: new RegExp(participantEmail) }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.getByText(`(ID ${participantId})`)).toBeVisible()
  await expect(page.getByText('QA Engineering College')).toBeVisible()
  await captureResponsive(
    page,
    `/events/${eventId}/participants`,
    'participant-details-modal',
    testInfo,
    true,
  )
  await page.getByRole('button', { name: 'Close participant details' }).click()

  const csvPath = testInfo.outputPath('participant-export.csv')
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export CSV' }).click()
  const download = await downloadPromise
  await download.saveAs(csvPath)
  const csv = await readFile(csvPath, 'utf8')
  expect(csv).toContain(participantEmail)
  expect(csv).toContain('QA Engineering College')

  await page.goto(`/events/${eventId}/analytics`)
  await expect(page.getByText('Total registrations')).toBeVisible()
  await expect(
    page.getByText('Total registrations').locator('..').getByText('1', { exact: true }),
  ).toBeVisible()
  await expect(page.getByText('1 registrations of 1 allocated seats')).toBeVisible()
  await expect(page.getByText('0 remaining')).toHaveCount(2)

  const publicAfterUnpublish = await request.get(
    `${API}/public/events/${publicSlug}`,
  )
  expect(publicAfterUnpublish.status()).toBe(200)
  await page.goto(`/events/${eventId}`)
  await page.getByRole('button', { name: 'Unpublish' }).click()
  await expect(page.getByText('draft', { exact: true })).toBeVisible()
  const hiddenEventResponse = await request.get(
    `${API}/public/events/${publicSlug}`,
  )
  expect(hiddenEventResponse.status()).toBe(404)

  await page.locator('button[aria-haspopup="menu"]').click()
  await page.getByRole('menuitem', { name: 'Sign Out' }).click()
  await expect(page).toHaveURL(/\/login$/)
  await page.goto('/dashboard')
  await expect(page).toHaveURL(/\/login$/)
})
