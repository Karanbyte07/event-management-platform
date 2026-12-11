import { Globe, MapPin } from 'lucide-react'
import { Input } from '../ui/Input'
import {
  EVENT_CATEGORY_SUGGESTIONS,
  EVENT_MODES,
} from '../../utils/eventValidation'
import { ImageUploadField } from '../common/ImageUploadField'

export function BasicInfoFields({
  form,
  fieldErrors,
  disabled = false,
  onFieldChange,
}) {
  return (
    <div className="space-y-4">
      <Input
        id="event-name"
        name="name"
        label="Event Name"
        required
        maxLength={200}
        value={form.name}
        error={fieldErrors.name}
        disabled={disabled}
        placeholder="e.g. TechFest 2027"
        onChange={(e) => onFieldChange('name', e.target.value)}
      />

      <div className="space-y-1.5">
        <label
          htmlFor="event-description"
          className="block text-sm font-medium text-slate-700"
        >
          Event Description
          <span className="ml-0.5 text-rose-500" aria-hidden="true">
            *
          </span>
        </label>
        <textarea
          id="event-description"
          name="description"
          rows={5}
          required
          value={form.description}
          disabled={disabled}
          aria-invalid={fieldErrors.description ? 'true' : undefined}
          aria-describedby={
            fieldErrors.description ? 'event-description-feedback' : undefined
          }
          placeholder="Describe your event schedule, key highlights, and audience"
          onChange={(e) => onFieldChange('description', e.target.value)}
          className={`block w-full rounded-lg border bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-50 ${
            fieldErrors.description
              ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20'
              : 'border-slate-300'
          }`}
        />
        {fieldErrors.description && (
          <p
            id="event-description-feedback"
            role="alert"
            className="text-xs text-rose-600"
          >
            {fieldErrors.description}
          </p>
        )}
      </div>

      <div>
        <Input
          id="event-category"
          name="category"
          label="Event Category"
          required
          maxLength={100}
          list="event-category-list"
          value={form.category}
          error={fieldErrors.category}
          helperText="Choose a preset or enter a custom category name."
          disabled={disabled}
          placeholder="e.g. Conference"
          onChange={(e) => onFieldChange('category', e.target.value)}
        />
        <datalist id="event-category-list">
          {EVENT_CATEGORY_SUGGESTIONS.map((cat) => (
            <option key={cat} value={cat} />
          ))}
        </datalist>
      </div>
    </div>
  )
}

export function DateTimeFields({
  form,
  fieldErrors,
  disabled = false,
  onFieldChange,
}) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Input
        id="event-start-date"
        name="startDate"
        label="Event Start Date"
        type="date"
        required
        value={form.startDate}
        error={fieldErrors.startDate}
        disabled={disabled}
        onChange={(e) => onFieldChange('startDate', e.target.value)}
      />
      <Input
        id="event-start-time"
        name="startTime"
        label="Event Start Time"
        type="time"
        required
        value={form.startTime}
        error={fieldErrors.startTime}
        disabled={disabled}
        onChange={(e) => onFieldChange('startTime', e.target.value)}
      />
      <Input
        id="event-end-date"
        name="endDate"
        label="Event End Date"
        type="date"
        required
        value={form.endDate}
        error={fieldErrors.endDate}
        disabled={disabled}
        onChange={(e) => onFieldChange('endDate', e.target.value)}
      />
      <Input
        id="event-end-time"
        name="endTime"
        label="Event End Time"
        type="time"
        required
        value={form.endTime}
        error={fieldErrors.endTime}
        disabled={disabled}
        onChange={(e) => onFieldChange('endTime', e.target.value)}
      />
    </div>
  )
}

export function LocationFields({
  form,
  fieldErrors,
  disabled = false,
  onFieldChange,
}) {
  return (
    <div className="space-y-5">
      <Input
        id="event-venue"
        name="venue"
        label="Venue / Location"
        required
        maxLength={300}
        value={form.venue}
        error={fieldErrors.venue}
        helperText={
          form.mode === 'online'
            ? 'Provide the meeting platform name or virtual room location.'
            : 'Provide the physical hall, campus, or city address.'
        }
        disabled={disabled}
        placeholder={
          form.mode === 'online'
            ? 'Zoom Webinar / YouTube Live'
            : 'Main Auditorium, Bangalore'
        }
        onChange={(e) => onFieldChange('venue', e.target.value)}
      />

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-slate-700">
          Event Mode
          <span className="ml-0.5 text-rose-500" aria-hidden="true">
            *
          </span>
        </legend>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {EVENT_MODES.map((option) => {
            const selected = form.mode === option.value
            const IconComponent = option.value === 'online' ? Globe : MapPin
            return (
              <label
                key={option.value}
                className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 transition-colors ${
                  selected
                    ? 'border-indigo-500 bg-indigo-50/70 text-indigo-950 ring-1 ring-indigo-500/20'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <input
                  type="radio"
                  name="mode"
                  value={option.value}
                  checked={selected}
                  disabled={disabled}
                  onChange={(e) => onFieldChange('mode', e.target.value)}
                  className="h-4 w-4 text-indigo-600 focus:ring-indigo-500"
                />
                <IconComponent
                  className={`h-4 w-4 shrink-0 ${
                    selected ? 'text-indigo-600' : 'text-slate-400'
                  }`}
                  aria-hidden="true"
                />
                <span className="text-sm font-medium">{option.label}</span>
              </label>
            )
          })}
        </div>
        {fieldErrors.mode && (
          <p role="alert" className="text-xs text-rose-600">
            {fieldErrors.mode}
          </p>
        )}
      </fieldset>
    </div>
  )
}

export function OrganizerInfoFields({
  form,
  fieldErrors,
  disabled = false,
  onFieldChange,
}) {
  return (
    <div className="space-y-4">
      <Input
        id="event-organizer-name"
        name="organizer_name"
        label="Organizer Name"
        required
        maxLength={150}
        value={form.organizer_name}
        error={fieldErrors.organizer_name}
        disabled={disabled}
        placeholder="e.g. Tech Club Organizing Committee"
        onChange={(e) => onFieldChange('organizer_name', e.target.value)}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input
          id="event-contact-email"
          name="contact_email"
          label="Contact Email"
          type="email"
          required
          maxLength={255}
          value={form.contact_email}
          error={fieldErrors.contact_email}
          disabled={disabled}
          placeholder="events@example.com"
          onChange={(e) => onFieldChange('contact_email', e.target.value)}
        />
        <Input
          id="event-contact-phone"
          name="contact_phone"
          label="Contact Phone"
          type="tel"
          required
          maxLength={30}
          value={form.contact_phone}
          error={fieldErrors.contact_phone}
          disabled={disabled}
          placeholder="9876543210"
          onChange={(e) => onFieldChange('contact_phone', e.target.value)}
        />
      </div>
    </div>
  )
}

export function EventMediaFields({
  form,
  fieldErrors,
  eventId,
  bannerFile,
  logoFile,
  bannerPreviewUrl,
  logoPreviewUrl,
  onMediaFileChange,
  disabled = false,
  onFieldChange,
}) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Input
        id="event-banner-url"
        name="banner_url"
        label="Event Banner URL (Optional)"
        type="text"
        maxLength={500}
        value={form.banner_url}
        error={fieldErrors.banner_url}
        helperText="Keep an existing image URL or upload a PNG, JPEG, or WebP image."
        disabled={disabled}
        placeholder="https://example.com/banner.jpg"
        onChange={(e) => onFieldChange('banner_url', e.target.value)}
      />
      <ImageUploadField
        label="Upload event banner"
        value={form.banner_url}
        purpose="event_banner"
        eventId={eventId}
        disabled={disabled}
        deferredFile={bannerFile}
        deferredPreviewUrl={bannerPreviewUrl}
        onFileChange={(file) => onMediaFileChange?.('banner', file)}
        onChange={(value) => onFieldChange('banner_url', value)}
      />
      <Input
        id="event-logo-url"
        name="logo_url"
        label="Event Logo URL (Optional)"
        type="text"
        maxLength={500}
        value={form.logo_url}
        error={fieldErrors.logo_url}
        helperText="Keep an existing image URL or upload a PNG, JPEG, or WebP image."
        disabled={disabled}
        placeholder="https://example.com/logo.png"
        onChange={(e) => onFieldChange('logo_url', e.target.value)}
      />
      <ImageUploadField
        label="Upload event logo"
        value={form.logo_url}
        purpose="event_logo"
        eventId={eventId}
        disabled={disabled}
        deferredFile={logoFile}
        deferredPreviewUrl={logoPreviewUrl}
        onFileChange={(file) => onMediaFileChange?.('logo', file)}
        onChange={(value) => onFieldChange('logo_url', value)}
      />
    </div>
  )
}
