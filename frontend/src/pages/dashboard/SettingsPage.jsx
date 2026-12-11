import { useState } from 'react'
import { Building2, CalendarDays, Mail, Phone } from 'lucide-react'
import { PageHeader } from '../../components/common/PageHeader'
import { ImageUploadField } from '../../components/common/ImageUploadField'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../components/ui/Card'
import { useAuth } from '../../hooks/useAuth'

function ProfileField({ icon: Icon, label, value }) {
  return (
    <div className="flex items-start gap-3">
      <Icon
        className="mt-0.5 h-4 w-4 shrink-0 text-slate-400"
        aria-hidden="true"
      />
      <div className="min-w-0">
        <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
          {label}
        </dt>
        <dd className="mt-1 break-words text-sm text-slate-900">
          {value || 'Not provided'}
        </dd>
      </div>
    </div>
  )
}

export function SettingsPage() {
  const { organization, refreshOrganization } = useAuth()
  const [uploadedLogoUrl, setUploadedLogoUrl] = useState(null)
  const logoUrl = uploadedLogoUrl ?? organization?.logo_url ?? ''

  return (
    <div className="space-y-6">
      <PageHeader
        title="Workspace Settings"
        description="Review the organization profile associated with your account."
      />

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2.5">
            <Building2
              className="h-5 w-5 text-indigo-600"
              aria-hidden="true"
            />
            <div>
              <CardTitle>Organization profile</CardTitle>
              <CardDescription>
                Profile details returned by your authenticated account.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {organization ? (
            <dl className="grid gap-6 sm:grid-cols-2">
              <ProfileField
                icon={Building2}
                label="Organization name"
                value={organization.name}
              />
              <ProfileField
                icon={Mail}
                label="Email"
                value={organization.email}
              />
              <ProfileField
                icon={Phone}
                label="Phone"
                value={organization.phone}
              />
              <ProfileField
                icon={CalendarDays}
                label="Account created"
                value={
                  organization.created_at
                    ? new Date(organization.created_at).toLocaleDateString()
                    : null
                }
              />
              {organization.description && (
                <div className="sm:col-span-2">
                  <ProfileField
                    icon={Building2}
                    label="Description"
                    value={organization.description}
                  />
                </div>
              )}
              <div className="sm:col-span-2">
                <ImageUploadField
                  label="Organization logo"
                  value={logoUrl}
                  purpose="organization_logo"
                  onChange={(value) => {
                    setUploadedLogoUrl(value)
                    refreshOrganization()
                  }}
                />
              </div>
            </dl>
          ) : (
            <p role="status" className="text-sm text-slate-600">
              Organization profile details are currently unavailable.
            </p>
          )}
          <p className="mt-6 border-t border-slate-100 pt-4 text-sm text-slate-500">
            Uploading a logo updates your organization profile immediately.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
