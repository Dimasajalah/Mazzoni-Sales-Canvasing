import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { useAuth } from '../context/AuthContext'
import { useUi } from '../context/UiContext'
import { canOrder } from '../lib/roles'
import { useUnreadNotifications } from '../hooks/useUnreadNotifications'

// Header yang sama dengan Home: hamburger (Sidebar), judul, bel, bantuan, muat ulang.
export default function HomeTopBar({ title, onRefresh }) {
  const nav = useNavigate()
  const { user, logout } = useAuth()
  const { showToast } = useUi()
  const { unread } = useUnreadNotifications(true)
  const [open, setOpen] = useState(false)

  const ic = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' }

  return (
    <>
      <div className="home-topbar">
        <button type="button" className="dots" aria-label="Menu" onClick={() => setOpen((v) => !v)}>
          <svg {...ic} width="20" height="20" aria-hidden="true">
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
        <div className="ab-spacer" aria-hidden="true" />
        <div className="ab-title">{title}</div>
        <div className="ab-actions">
          <button type="button" className="ab-icon ab-icon-accent" aria-label="Notifications" onClick={() => nav('/notifications')}>
            <svg {...ic}>
              <path d="M6 8a6 6 0 1112 0c0 7 3 8 3 8H3s3-1 3-8M10 21h4" />
            </svg>
            {unread > 0 ? <span className="bdot" /> : null}
          </button>
          <button type="button" className="ab-icon" aria-label="Bantuan" onClick={() => showToast('Bantuan segera hadir', { warn: true })}>
            <svg {...ic}>
              <circle cx="12" cy="12" r="10" />
              <path d="M9.5 9a2.5 2.5 0 014.8 1c0 1.6-2.3 2-2.3 3.5M12 17h.01" />
            </svg>
          </button>
          <button type="button" className="ab-icon" aria-label="Muat ulang" onClick={onRefresh}>
            <svg {...ic}>
              <path d="M3 12a9 9 0 0115-6.7M21 12a9 9 0 01-15 6.7" />
              <path d="M18 3v4h-4M6 21v-4h4" />
            </svg>
          </button>
        </div>
      </div>
      <Sidebar
        open={open}
        onClose={() => setOpen(false)}
        canOrder={canOrder(user)}
        onLogout={async () => {
          if (!confirm('Keluar dari aplikasi?')) return
          await logout()
          nav('/login', { replace: true })
        }}
      />
    </>
  )
}