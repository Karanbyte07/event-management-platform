import { Eye, EyeOff, Plus, Trash2 } from 'lucide-react'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { Badge } from '../ui/Badge'
import { getSectionTypeMeta } from '../../utils/landingPageHelpers'
import { ImageUploadField } from '../common/ImageUploadField'

function TextareaField({ id, label, value, placeholder, rows = 3, onChange }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-slate-700">
        {label}
      </label>
      <textarea
        id={id}
        rows={rows}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
      />
    </div>
  )
}

function AboutEditor({ content, onChangeContent }) {
  const highlights = Array.isArray(content.highlights) ? content.highlights : []

  const handleHighlightChange = (index, value) => {
    const next = [...highlights]
    next[index] = value
    onChangeContent({ ...content, highlights: next })
  }

  const handleAddHighlight = () => {
    onChangeContent({ ...content, highlights: [...highlights, ''] })
  }

  const handleRemoveHighlight = (index) => {
    onChangeContent({
      ...content,
      highlights: highlights.filter((_, idx) => idx !== index),
    })
  }

  return (
    <div className="space-y-4">
      <TextareaField
        id="about-summary"
        label="Description"
        rows={4}
        value={content.summary || ''}
        placeholder="Tell prospective attendees what makes this event special..."
        onChange={(val) => onChangeContent({ ...content, summary: val })}
      />

      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-slate-700">
            Event Highlights
          </span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleAddHighlight}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add Highlight
          </Button>
        </div>

        {highlights.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-200 p-3 text-xs text-slate-500">
            No highlights yet. Add key takeaways for your visitors.
          </p>
        ) : (
          <div className="space-y-2">
            {highlights.map((item, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  aria-label={`Highlight ${idx + 1}`}
                  value={item}
                  placeholder="e.g. Hands-on AI workshops with industry mentors"
                  onChange={(e) => handleHighlightChange(idx, e.target.value)}
                  className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={`Remove highlight ${idx + 1}`}
                  onClick={() => handleRemoveHighlight(idx)}
                  className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function ArrayCardListEditor({
  items,
  itemLabel,
  emptyMessage,
  onAdd,
  onRemove,
  renderItem,
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-slate-700">
          {itemLabel}s ({items.length})
        </span>
        <Button type="button" variant="secondary" size="sm" onClick={onAdd}>
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Add {itemLabel}
        </Button>
      </div>

      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
          {emptyMessage}
        </p>
      ) : (
        <div className="space-y-3">
          {items.map((item, idx) => (
            <div
              key={idx}
              className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3.5"
            >
              <div className="flex items-center justify-between border-b border-slate-200/70 pb-2">
                <span className="text-xs font-semibold text-slate-700">
                  {itemLabel} #{idx + 1}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={`Remove ${itemLabel} ${idx + 1}`}
                  onClick={() => onRemove(idx)}
                  className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Remove
                </Button>
              </div>
              {renderItem(item, idx)}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export function SectionEditor({
  section,
  sectionError,
  eventId,
  onChangeSection,
  onDeleteSection,
}) {
  if (!section) {
    return null
  }

  const meta = getSectionTypeMeta(section.section_type)
  const content = section.content_json || {}

  const updateContent = (nextContent) => {
    onChangeSection({
      ...section,
      content_json: nextContent,
    })
  }

  const updateArrayItem = (index, field, value) => {
    const list = Array.isArray(content.items) ? [...content.items] : []
    list[index] = { ...(list[index] || {}), [field]: value }
    updateContent({ ...content, items: list })
  }

  const addArrayItem = (template) => {
    const list = Array.isArray(content.items) ? [...content.items] : []
    updateContent({ ...content, items: [...list, template] })
  }

  const removeArrayItem = (index) => {
    const list = Array.isArray(content.items) ? content.items : []
    updateContent({
      ...content,
      items: list.filter((_, idx) => idx !== index),
    })
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2">
          <Badge variant="info">{meta.label}</Badge>
          <Badge variant={section.is_visible ? 'success' : 'default'}>
            {section.is_visible ? 'Visible' : 'Hidden'}
          </Badge>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() =>
              onChangeSection({ ...section, is_visible: !section.is_visible })
            }
          >
            {section.is_visible ? (
              <>
                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                Hide Section
              </>
            ) : (
              <>
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                Show Section
              </>
            )}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onDeleteSection(section.clientKey)}
            className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Remove
          </Button>
        </div>
      </div>

      <Input
        id={`section-title-${section.clientKey}`}
        label="Heading"
        maxLength={200}
        value={section.title}
        error={sectionError}
        placeholder={meta.defaultTitle}
        onChange={(e) =>
          onChangeSection({ ...section, title: e.target.value })
        }
      />

      {section.section_type === 'about' && (
        <AboutEditor content={content} onChangeContent={updateContent} />
      )}

      {section.section_type === 'schedule' && (
        <ArrayCardListEditor
          items={Array.isArray(content.items) ? content.items : []}
          itemLabel="Session"
          emptyMessage="No schedule items yet. Add your first agenda session."
          onAdd={() => addArrayItem({ time: '', title: '', description: '' })}
          onRemove={removeArrayItem}
          renderItem={(item, idx) => (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  id={`schedule-time-${idx}`}
                  label="Session Time"
                  value={item.time || ''}
                  placeholder="e.g. 10:00 AM - 11:00 AM"
                  onChange={(e) => updateArrayItem(idx, 'time', e.target.value)}
                />
                <Input
                  id={`schedule-title-${idx}`}
                  label="Session Title"
                  value={item.title || ''}
                  placeholder="e.g. Opening Keynote"
                  onChange={(e) => updateArrayItem(idx, 'title', e.target.value)}
                />
              </div>
              <TextareaField
                id={`schedule-desc-${idx}`}
                label="Session Description"
                rows={2}
                value={item.description || ''}
                placeholder="Key topics covered in this session..."
                onChange={(val) => updateArrayItem(idx, 'description', val)}
              />
            </div>
          )}
        />
      )}

      {section.section_type === 'speakers' && (
        <ArrayCardListEditor
          items={Array.isArray(content.items) ? content.items : []}
          itemLabel="Speaker"
          emptyMessage="No speakers added yet. Showcase your keynote speakers and guests."
          onAdd={() =>
            addArrayItem({ name: '', role: '', bio: '', photo_url: '' })
          }
          onRemove={removeArrayItem}
          renderItem={(item, idx) => (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  id={`speaker-name-${idx}`}
                  label="Speaker Name"
                  value={item.name || ''}
                  placeholder="e.g. Dr. Ada Lovelace"
                  onChange={(e) => updateArrayItem(idx, 'name', e.target.value)}
                />
                <Input
                  id={`speaker-role-${idx}`}
                  label="Designation"
                  value={item.role || ''}
                  placeholder="e.g. Principal AI Architect"
                  onChange={(e) => updateArrayItem(idx, 'role', e.target.value)}
                />
              </div>
              <ImageUploadField
                label="Speaker image"
                value={item.photo_url || ''}
                purpose="landing_image"
                eventId={eventId}
                onChange={(value) => updateArrayItem(idx, 'photo_url', value)}
              />
              <Input
                id={`speaker-photo-url-${idx}`}
                label="Or use an image URL"
                type="text"
                value={item.photo_url || ''}
                placeholder="https://example.com/speaker.jpg"
                onChange={(e) =>
                  updateArrayItem(idx, 'photo_url', e.target.value)
                }
              />
              <TextareaField
                id={`speaker-bio-${idx}`}
                label="Biography"
                rows={2}
                value={item.bio || ''}
                placeholder="Short speaker bio..."
                onChange={(val) => updateArrayItem(idx, 'bio', val)}
              />
            </div>
          )}
        />
      )}

      {section.section_type === 'sponsors' && (
        <ArrayCardListEditor
          items={Array.isArray(content.items) ? content.items : []}
          itemLabel="Sponsor"
          emptyMessage="No sponsors added yet. Add partners supporting your event."
          onAdd={() =>
            addArrayItem({ name: '', logo_url: '', website_url: '' })
          }
          onRemove={removeArrayItem}
          renderItem={(item, idx) => (
            <div className="space-y-3">
              <Input
                id={`sponsor-name-${idx}`}
                label="Sponsor Name"
                value={item.name || ''}
                placeholder="e.g. Acme Cloud"
                onChange={(e) => updateArrayItem(idx, 'name', e.target.value)}
              />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <ImageUploadField
                  label="Sponsor logo"
                  value={item.logo_url || ''}
                  purpose="landing_image"
                  eventId={eventId}
                  onChange={(value) => updateArrayItem(idx, 'logo_url', value)}
                />
                <Input
                  id={`sponsor-logo-url-${idx}`}
                  label="Or use a logo URL"
                  type="text"
                  value={item.logo_url || ''}
                  placeholder="https://example.com/logo.png"
                  onChange={(e) =>
                    updateArrayItem(idx, 'logo_url', e.target.value)
                  }
                />
                <Input
                  id={`sponsor-website-${idx}`}
                  label="Website URL"
                  type="url"
                  value={item.website_url || ''}
                  placeholder="https://acme.example.com"
                  onChange={(e) =>
                    updateArrayItem(idx, 'website_url', e.target.value)
                  }
                />
              </div>
            </div>
          )}
        />
      )}

      {section.section_type === 'venue' && (
        <div className="space-y-4">
          <Input
            id="venue-name"
            label="Venue Name"
            value={content.venue_name || ''}
            placeholder="e.g. Main Convention Hall"
            onChange={(e) =>
              updateContent({ ...content, venue_name: e.target.value })
            }
          />
          <TextareaField
            id="venue-address"
            label="Address"
            rows={2}
            value={content.address || ''}
            placeholder="123 Innovation Way, Tech Campus, Bangalore"
            onChange={(val) => updateContent({ ...content, address: val })}
          />
          <Input
            id="venue-map-url"
            label="Directions or Map URL"
            type="url"
            value={content.map_url || ''}
            placeholder="https://maps.google.com/?q=..."
            onChange={(e) =>
              updateContent({ ...content, map_url: e.target.value })
            }
          />
          <TextareaField
            id="venue-details"
            label="Additional Details"
            rows={2}
            value={content.details || ''}
            placeholder="Parking availability, gate entry notes, or virtual join instructions..."
            onChange={(val) => updateContent({ ...content, details: val })}
          />
        </div>
      )}

      {section.section_type === 'faqs' && (
        <ArrayCardListEditor
          items={Array.isArray(content.items) ? content.items : []}
          itemLabel="FAQ"
          emptyMessage="No FAQs yet. Add common questions to help participants."
          onAdd={() => addArrayItem({ question: '', answer: '' })}
          onRemove={removeArrayItem}
          renderItem={(item, idx) => (
            <div className="space-y-3">
              <Input
                id={`faq-question-${idx}`}
                label="Question"
                value={item.question || ''}
                placeholder="e.g. Is registration free?"
                onChange={(e) =>
                  updateArrayItem(idx, 'question', e.target.value)
                }
              />
              <TextareaField
                id={`faq-answer-${idx}`}
                label="Answer"
                rows={2}
                value={item.answer || ''}
                placeholder="Yes, general tickets are completely free..."
                onChange={(val) => updateArrayItem(idx, 'answer', val)}
              />
            </div>
          )}
        />
      )}

      {section.section_type === 'contact' && (
        <div className="space-y-4">
          <Input
            id="contact-heading"
            label="Contact Heading"
            value={content.heading || ''}
            placeholder="e.g. Reach the Organizing Team"
            onChange={(e) =>
              updateContent({ ...content, heading: e.target.value })
            }
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              id="contact-email"
              label="Email"
              type="email"
              value={content.email || ''}
              placeholder="contact@organization.org"
              onChange={(e) =>
                updateContent({ ...content, email: e.target.value })
              }
            />
            <Input
              id="contact-phone"
              label="Phone"
              type="tel"
              value={content.phone || ''}
              placeholder="+91 9876543210"
              onChange={(e) =>
                updateContent({ ...content, phone: e.target.value })
              }
            />
          </div>
          <TextareaField
            id="contact-additional"
            label="Additional Information"
            rows={2}
            value={content.additional_info || ''}
            placeholder="Office hours, volunteer desk details, or social handle..."
            onChange={(val) =>
              updateContent({ ...content, additional_info: val })
            }
          />
        </div>
      )}

      {section.section_type === 'image' && (
        <div className="space-y-4">
          <ImageUploadField
            label="Custom image or banner"
            value={content.image_url || ''}
            purpose="landing_image"
            eventId={eventId}
            onChange={(value) => updateContent({ ...content, image_url: value })}
          />
          <Input
            id="image-url"
            label="Or use an image URL"
            type="text"
            value={content.image_url || ''}
            placeholder="https://example.com/event-image.jpg"
            onChange={(e) =>
              updateContent({ ...content, image_url: e.target.value })
            }
          />
          <TextareaField
            id="image-caption"
            label="Caption"
            rows={2}
            value={content.caption || ''}
            placeholder="Add a short caption for this image..."
            onChange={(value) => updateContent({ ...content, caption: value })}
          />
        </div>
      )}
    </div>
  )
}
