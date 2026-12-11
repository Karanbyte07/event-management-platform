import { useState } from 'react'
import { Download, Loader2 } from 'lucide-react'
import { extractApiErrorMessage } from '../../services/api'
import { exportEventRegistrations } from '../../services/participantService'
import { Button } from '../ui/Button'

function filenameFromHeader(contentDisposition, eventName) {
  const match = contentDisposition.match(/filename="?([^";]+)"?/i)
  if (match?.[1]) {
    return match[1]
  }
  const safeName =
    String(eventName || 'event')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'event'
  return `${safeName}-registrations.csv`
}

export function ParticipantExportButton({
  eventId,
  eventName,
  filters,
  hasMatchingParticipants,
  disabled = false,
  onError,
  onEmptyExport,
}) {
  const [isExporting, setIsExporting] = useState(false)

  const handleExport = async () => {
    if (isExporting) return
    if (!hasMatchingParticipants) {
      onEmptyExport()
      return
    }

    setIsExporting(true)
    try {
      const { blob, contentDisposition } = await exportEventRegistrations(
        eventId,
        filters,
      )
      if (!blob?.size) {
        onEmptyExport()
        return
      }

      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filenameFromHeader(contentDisposition, eventName)
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => window.URL.revokeObjectURL(url), 1000)
    } catch (error) {
      onError(extractApiErrorMessage(error))
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <Button
      type="button"
      variant="secondary"
      disabled={isExporting || disabled}
      onClick={handleExport}
    >
      {isExporting ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : (
        <Download className="h-4 w-4" aria-hidden="true" />
      )}
      {isExporting ? 'Exporting…' : 'Export CSV'}
    </Button>
  )
}
