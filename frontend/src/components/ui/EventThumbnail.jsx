import { useState } from 'react'
import { CalendarDays } from 'lucide-react'
import { MediaImage } from '../common/MediaImage'

export function EventThumbnail({
  src,
  alt,
  className = 'h-16 w-24',
  iconSizeClass = 'h-5 w-5',
}) {
  const [failedSrc, setFailedSrc] = useState('')
  const showImage = Boolean(src) && failedSrc !== src

  if (!showImage) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-indigo-50/70 text-indigo-600 ${className}`}
      >
        <CalendarDays className={iconSizeClass} aria-hidden="true" />
      </div>
    )
  }

  return (
    <MediaImage
      src={src}
      alt={alt}
      onError={() => setFailedSrc(src)}
      className={`shrink-0 rounded-lg border border-slate-200 bg-slate-100 object-cover ${className}`}
    />
  )
}
