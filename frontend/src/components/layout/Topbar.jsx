import { useState } from 'react'
import {
  Bell,
  ChevronDown,
  ChevronRight,
  LogOut,
  Menu,
  Settings,
  UserCircle2,
} from 'lucide-react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'

function resolveHeaderMeta(pathname, eventId) {
  if (pathname === '/dashboard') {
    return {
      title: 'Dashboard',
      breadcrumbs: [{ label: 'Workspace', to: '/dashboard' }, { label: 'Dashboard' }],
    }
  }
  if (pathname === '/events') {
    return {
      title: 'Events',
      breadcrumbs: [{ label: 'Workspace', to: '/dashboard' }, { label: 'Events' }],
    }
  }
  if (pathname === '/events/new') {
    return {
      title: 'Create Event',
      breadcrumbs: [
        { label: 'Workspace', to: '/dashboard' },
        { label: 'Events', to: '/events' },
        { label: 'New Event' },
      ],
    }
  }
  if (pathname.endsWith('/landing-page')) {
    return {
      title: 'Landing Page Builder',
      breadcrumbs: [
        { label: 'Events', to: '/events' },
        { label: `Event #${eventId}`, to: `/events/${eventId}` },
        { label: 'Landing Page' },
      ],
    }
  }
  if (pathname.endsWith('/registration-form')) {
    return {
      title: 'Registration Form Builder',
      breadcrumbs: [
        { label: 'Events', to: '/events' },
        { label: `Event #${eventId}`, to: `/events/${eventId}` },
        { label: 'Registration Form' },
      ],
    }
  }
  if (pathname.endsWith('/tickets')) {
    return {
      title: 'Ticket Management',
      breadcrumbs: [
        { label: 'Events', to: '/events' },
        { label: `Event #${eventId}`, to: `/events/${eventId}` },
        { label: 'Tickets' },
      ],
    }
  }
  if (pathname.endsWith('/participants')) {
    return {
      title: 'Participants',
      breadcrumbs: [
        { label: 'Events', to: '/events' },
        { label: `Event #${eventId}`, to: `/events/${eventId}` },
        { label: 'Participants' },
      ],
    }
  }
  if (eventId && pathname.endsWith('/edit')) {
    return {
      title: 'Edit Event',
      breadcrumbs: [
        { label: 'Events', to: '/events' },
        { label: `Event #${eventId}`, to: `/events/${eventId}` },
        { label: 'Edit Event' },
      ],
    }
  }
  if (eventId) {
    return {
      title: `Event #${eventId}`,
      breadcrumbs: [
        { label: 'Events', to: '/events' },
        { label: `Event #${eventId}` },
      ],
    }
  }
  if (pathname === '/analytics') {
    return {
      title: 'Analytics',
      breadcrumbs: [{ label: 'Workspace', to: '/dashboard' }, { label: 'Analytics' }],
    }
  }
  if (pathname === '/settings') {
    return {
      title: 'Settings',
      breadcrumbs: [{ label: 'Workspace', to: '/dashboard' }, { label: 'Settings' }],
    }
  }
  return {
    title: 'EventFlow',
    breadcrumbs: [{ label: 'Workspace', to: '/dashboard' }],
  }
}

export function Topbar({ organization, onOpenMobile, onLogout }) {
  const location = useLocation()
  const navigate = useNavigate()
  const { eventId } = useParams()
  const [menuOpen, setMenuOpen] = useState(false)

  const { title, breadcrumbs } = resolveHeaderMeta(location.pathname, eventId)

  const handleLogout = () => {
    setMenuOpen(false)
    onLogout()
    navigate('/login')
  }

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobile}
          aria-label="Open navigation menu"
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="min-w-0">
          <nav
            aria-label="Breadcrumb"
            className="hidden items-center gap-1 text-xs text-slate-500 sm:flex"
          >
            {breadcrumbs.map((crumb, index) => (
              <span key={crumb.label} className="inline-flex items-center gap-1">
                {index > 0 && (
                  <ChevronRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                )}
                {crumb.to ? (
                  <Link
                    to={crumb.to}
                    className="hover:text-indigo-600"
                  >
                    {crumb.label}
                  </Link>
                ) : (
                  <span className="font-medium text-slate-700">{crumb.label}</span>
                )}
              </span>
            ))}
          </nav>
          <p className="truncate text-sm font-semibold text-slate-900 sm:text-base">
            {title}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        <button
          type="button"
          aria-label="Notifications"
          title="Notifications"
          className="relative rounded-lg border border-slate-200 bg-white p-2 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
        >
          <Bell className="h-4 w-4" />
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            <UserCircle2 className="h-5 w-5 text-indigo-600" aria-hidden="true" />
            <span className="hidden max-w-36 truncate sm:inline">
              {organization?.name || 'Organization'}
            </span>
            <ChevronDown className="h-4 w-4 text-slate-400" aria-hidden="true" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 mt-2 w-52 rounded-xl border border-slate-200 bg-white py-1.5 shadow-[var(--shadow-elevated)]"
            >
              <div className="border-b border-slate-100 px-3.5 py-2">
                <p className="truncate text-xs font-semibold text-slate-900">
                  {organization?.name || 'Organization'}
                </p>
                <p className="truncate text-xs text-slate-500">
                  {organization?.email || ''}
                </p>
              </div>
              <Link
                to="/settings"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2 px-3.5 py-2 text-sm text-slate-700 hover:bg-slate-50"
              >
                <Settings className="h-4 w-4 text-slate-400" />
                Workspace Settings
              </Link>
              <button
                type="button"
                role="menuitem"
                onClick={handleLogout}
                className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-sm text-rose-600 hover:bg-rose-50"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
