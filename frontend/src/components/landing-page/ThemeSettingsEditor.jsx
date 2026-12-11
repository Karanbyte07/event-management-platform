import { Badge } from '../ui/Badge'
import { Input } from '../ui/Input'
import {
  ALLOWED_FONTS,
  DEFAULT_THEME,
  getColorPickerValue,
} from '../../utils/landingPageHelpers'

function ColorPickerField({ id, label, value, fallback, error, onChange }) {
  const pickerValue = getColorPickerValue(value, fallback)

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-slate-700">
        {label}
      </label>
      <div className="flex items-center gap-2.5">
        <input
          type="color"
          aria-label={`${label} picker`}
          value={pickerValue}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          className="h-9 w-11 shrink-0 cursor-pointer rounded-lg border border-slate-300 bg-white p-0.5"
        />
        <input
          id={id}
          type="text"
          value={value}
          placeholder={fallback}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={error ? 'true' : undefined}
          className={`block w-full rounded-lg border bg-white px-3 py-2 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none ${
            error ? 'border-rose-300' : 'border-slate-300'
          }`}
        />
      </div>
      {error && (
        <p role="alert" className="text-xs text-rose-600">
          {error}
        </p>
      )}
    </div>
  )
}

export function ThemeSettingsEditor({ draft, errors, onChangeDraft }) {
  const theme = draft?.theme_json || DEFAULT_THEME

  const updateThemeField = (field, value) => {
    onChangeDraft({
      ...draft,
      theme_json: {
        ...theme,
        [field]: value,
      },
    })
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between border-b border-slate-100 pb-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Page Metadata &amp; Theme
          </h3>
          <p className="text-xs text-slate-500">
            Configure page heading, tagline, brand colors, and typography.
          </p>
        </div>
        <Badge variant="default">Template: {draft?.template_name || 'default'}</Badge>
      </div>

      <Input
        id="lp-page-title"
        label="Page Title"
        required
        maxLength={200}
        value={draft?.page_title || ''}
        error={errors?.page_title}
        placeholder="e.g. TechFest 2027"
        onChange={(e) =>
          onChangeDraft({ ...draft, page_title: e.target.value })
        }
      />

      <Input
        id="lp-tagline"
        label="Tagline (Optional)"
        maxLength={300}
        value={draft?.tagline || ''}
        error={errors?.tagline}
        placeholder="e.g. Where builders, designers, and researchers connect"
        onChange={(e) => onChangeDraft({ ...draft, tagline: e.target.value })}
      />

      <div className="space-y-4 border-t border-slate-100 pt-4">
        <ColorPickerField
          id="lp-primary-color"
          label="Primary Accent Color"
          value={theme.primary_color}
          fallback={DEFAULT_THEME.primary_color}
          error={errors?.primary_color}
          onChange={(val) => updateThemeField('primary_color', val)}
        />

        <ColorPickerField
          id="lp-background-color"
          label="Background Color"
          value={theme.background_color}
          fallback={DEFAULT_THEME.background_color}
          error={errors?.background_color}
          onChange={(val) => updateThemeField('background_color', val)}
        />

        <ColorPickerField
          id="lp-text-color"
          label="Text Color"
          value={theme.text_color}
          fallback={DEFAULT_THEME.text_color}
          error={errors?.text_color}
          onChange={(val) => updateThemeField('text_color', val)}
        />

        <div className="space-y-1.5">
          <label
            htmlFor="lp-font-family"
            className="block text-sm font-medium text-slate-700"
          >
            Font Family
          </label>
          <select
            id="lp-font-family"
            value={theme.font_family}
            onChange={(e) => updateThemeField('font_family', e.target.value)}
            className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
          >
            {ALLOWED_FONTS.map((font) => (
              <option key={font} value={font}>
                {font}
              </option>
            ))}
          </select>
          {errors?.font_family && (
            <p role="alert" className="text-xs text-rose-600">
              {errors.font_family}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
