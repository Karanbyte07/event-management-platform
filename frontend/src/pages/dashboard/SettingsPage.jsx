import { Settings } from 'lucide-react'
import { PageHeader } from '../../components/common/PageHeader'
import { Card, CardContent } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'
import { useAuth } from '../../hooks/useAuth'

export function SettingsPage() {
  const { organization } = useAuth()

  return (
    <div className="space-y-6">
      <PageHeader
        title="Workspace Settings"
        description="Review your organization profile and workspace preferences."
      />

      <Card>
        <CardContent>
          <EmptyState
            icon={Settings}
            title={organization?.name || 'Organization Settings'}
            description="Organization profile preferences and account settings will be expanded in upcoming lessons."
          />
        </CardContent>
      </Card>
    </div>
  )
}
