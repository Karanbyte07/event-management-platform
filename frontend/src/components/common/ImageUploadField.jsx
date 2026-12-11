import { useEffect, useId, useState } from 'react'
import { Loader2, Upload } from 'lucide-react'
import { MediaImage } from './MediaImage'
import { extractApiErrorMessage } from '../../services/api'
import { uploadMedia } from '../../services/mediaService'

const ACCEPTED_IMAGE_TYPES = 'image/png,image/jpeg,image/webp'

export function ImageUploadField({
  label,
  value,
  purpose,
  eventId,
  disabled = false,
  deferredFile,
  deferredPreviewUrl,
  onFileChange,
  onChange,
}) {
  const inputId = useId()
  const [previewUrl, setPreviewUrl] = useState('')
  const [isUploading, setIsUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    },
    [previewUrl],
  )

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setError('')
    setMessage('')

    if (onFileChange) {
      onFileChange(file)
      return
    }

    const localUrl = URL.createObjectURL(file)
    setPreviewUrl(localUrl)
    setIsUploading(true)
    setUploadProgress(0)
    try {
      const result = await uploadMedia({
        file,
        purpose,
        eventId,
        currentUrl: value,
        onProgress: setUploadProgress,
      })
      onChange(result.url)
      setMessage('Image uploaded. Save your changes to keep it.')
    } catch (uploadError) {
      setError(extractApiErrorMessage(uploadError))
    } finally {
      URL.revokeObjectURL(localUrl)
      setPreviewUrl('')
      setIsUploading(false)
    }
  }

  const selectedPreview = deferredPreviewUrl || previewUrl
  const imageSource = selectedPreview || value

  return (
    <div className="space-y-2">
      <label
        htmlFor={inputId}
        className="block text-sm font-medium text-slate-700"
      >
        {label}
      </label>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="flex h-24 w-full max-w-48 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
          {imageSource ? (
            selectedPreview ? (
              <img
                src={selectedPreview}
                alt={`${label} preview`}
                className="h-full w-full object-contain"
              />
            ) : (
              <MediaImage
                src={imageSource}
                alt={`${label} preview`}
                className="h-full w-full object-contain"
              />
            )
          ) : (
            <span className="px-3 text-center text-xs text-slate-500">
              No image selected
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <label
            htmlFor={inputId}
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60"
          >
            {isUploading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Upload className="h-4 w-4" aria-hidden="true" />
            )}
            {deferredFile ? 'Choose replacement' : 'Choose image'}
            <input
              id={inputId}
              type="file"
              aria-label={`${label} file`}
              accept={ACCEPTED_IMAGE_TYPES}
              disabled={disabled || isUploading}
              onChange={handleFileChange}
              className="sr-only"
            />
          </label>
          <p className="text-xs text-slate-500">
            PNG, JPEG, or WebP. Maximum 5 MB.
          </p>
          {deferredFile && (
            <p className="text-xs text-indigo-700">
              The image will upload after this event is saved.
            </p>
          )}
          {isUploading && (
            <div className="space-y-1" role="status" aria-live="polite">
              <p className="text-xs text-indigo-700">
                Uploading image: {uploadProgress}%
              </p>
              <progress
                value={uploadProgress}
                max="100"
                className="h-1.5 w-full accent-indigo-600"
              />
            </div>
          )}
          {message && (
            <p role="status" className="text-xs text-emerald-700">
              {message}
            </p>
          )}
          {error && (
            <p role="alert" className="text-xs text-rose-700">
              {error}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
