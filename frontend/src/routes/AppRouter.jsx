import { Navigate, Route, Routes } from 'react-router-dom'
import { DashboardLayout } from '../components/layout/DashboardLayout'
import { LoginPage } from '../pages/auth/LoginPage'
import { SignupPage } from '../pages/auth/SignupPage'
import { AnalyticsPage } from '../pages/dashboard/AnalyticsPage'
import { DashboardPage } from '../pages/dashboard/DashboardPage'
import { SettingsPage } from '../pages/dashboard/SettingsPage'
import { EventCreatePage } from '../pages/events/EventCreatePage'
import { EventDetailPage } from '../pages/events/EventDetailPage'
import { EventEditPage } from '../pages/events/EventEditPage'
import { EventAnalyticsPage } from '../pages/events/EventAnalyticsPage'
import { EventsListPage } from '../pages/events/EventsListPage'
import { LandingPageBuilderPage } from '../pages/landing-page/LandingPageBuilderPage'
import { ParticipantsPage } from '../pages/participants/ParticipantsPage'
import { NotFoundPage } from '../pages/public/NotFoundPage'
import { PublicEventPage } from '../pages/public/PublicEventPage'
import { RegistrationFormBuilderPage } from '../pages/registration-form/RegistrationFormBuilderPage'
import { TicketsManagementPage } from '../pages/tickets/TicketsManagementPage'
import { ProtectedRoute } from './ProtectedRoute'
import { PublicOnlyRoute } from './PublicOnlyRoute'

export function AppRouter() {
  return (
    <Routes>
      {/* Root & Public Visitor Routes */}
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="/event/:slug" element={<PublicEventPage />} />

      {/* Public Auth Routes (redirect to dashboard if already authenticated) */}
      <Route element={<PublicOnlyRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
      </Route>

      {/* Protected Organizer Workspace Routes */}
      <Route element={<ProtectedRoute />}>
        <Route element={<DashboardLayout />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/events" element={<EventsListPage />} />
          <Route path="/events/new" element={<EventCreatePage />} />
          <Route path="/events/:eventId" element={<EventDetailPage />} />
          <Route
            path="/events/:eventId/analytics"
            element={<EventAnalyticsPage />}
          />
          <Route path="/events/:eventId/edit" element={<EventEditPage />} />
          <Route
            path="/events/:eventId/landing-page"
            element={<LandingPageBuilderPage />}
          />
          <Route
            path="/events/:eventId/registration-form"
            element={<RegistrationFormBuilderPage />}
          />
          <Route
            path="/events/:eventId/tickets"
            element={<TicketsManagementPage />}
          />
          <Route
            path="/events/:eventId/participants"
            element={<ParticipantsPage />}
          />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
