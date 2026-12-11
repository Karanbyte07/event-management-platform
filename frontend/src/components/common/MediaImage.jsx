import { useEffect, useRef, useState } from 'react'
import {
  fetchMediaBlob,
  getMediaApiPath,
  resolveImageUrl,
} from '../../services/mediaService'

export function MediaImage({ src, alt, onError, ...props }) {
  const [privateImage, setPrivateImage] = useState(null)
  const onErrorRef = useRef(onError)

  useEffect(() => {
    onErrorRef.current = onError
  }, [onError])

  useEffect(() => {
    let active = true
    let objectUrl
    if (!getMediaApiPath(src)) return undefined
    fetchMediaBlob(src)
      .then((blob) => {
        if (!active || !blob) return
        objectUrl = URL.createObjectURL(blob)
        setPrivateImage({ src, url: objectUrl })
      })
      .catch(() => {
        if (active) onErrorRef.current?.()
      })

    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [src])

  const imageSource = getMediaApiPath(src)
    ? privateImage?.src === src
      ? privateImage.url
      : null
    : resolveImageUrl(src)
  if (!imageSource) return null
  return <img src={imageSource} alt={alt} onError={onError} {...props} />
}
