// frontend/src/pages/Notifications.jsx
// Feed notifikasi umum di Home: Cash Advance, Sales Order, Quotation, Pembayaran, Invoice satu list
// (FDD Cash Advance 3.2: "memakai mekanisme yang sama dengan notifikasi Sales Order dan Quotation yang sudah ada").
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getNotifications, markAllNotificationsRead, markNotificationRead } from '../api'
import { Screen } from '../components/ui'
import { useUi } from '../context/UiContext'
import '../styles/notifications.css'

const TYPE_STYLE = {
  cash_advance: { bg: '#E2672A', icon: 'doc' },
  sales_order: { bg: '#8A6D1A', icon: 'cart' },
  quotation: { bg: '#7C3AED', icon: 'print' },
  payment: { bg: '#1F8A4C', icon: 'check' },
  invoice: { bg: '#D1283F', icon: 'alert' },
  part: { bg: '#0B7A70', icon: 'box' },
  TIPE_PART: { bg: '#0B7A70', icon: 'box' },
}

const ICONS = {
  wallet: (<><path d="M3 7a2 2 0 012-2h12a2 2 0 012 2v2H3z" /><path d="M3 9h16a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2z" /><circle cx="16.5" cy="14" r="1.2" /></>),
  cart: (<><path d="M3 4h2l2.4 11h10.2l2-8H6.2" /><circle cx="9" cy="19.5" r="1.3" /><circle cx="18" cy="19.5" r="1.3" /></>),
  doc: (<><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5M10 13h6M10 17h6" /></>),
  check: <path d="M4 12l5 5L20 6" />,
  alert: (<><path d="M12 2L2 20h20L12 2z" /><path d="M12 9v5M12 17h.01" /></>),
  print: (<><path d="M6 9V2h12v7" /><path d="M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2" /><path d="M6 14h12v8H6z" /></>),
  box: (<><path d="M21 8l-9-5-9 5 9 5z" /><path d="M3 8v8l9 5 9-5V8M12 13v8" /></>),
}

function timeAgo(iso) {
  if (!iso) return ''
  const date = new Date(iso)
  const now = new Date()
  const minutes = Math.floor((now - date) / 60000)
  if (minutes < 1) return 'Baru saja'
  if (minutes < 60) return `${minutes} menit lalu`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) {
    const y = new Date(now); y.setDate(y.getDate() - 1)
    if (date.toDateString() === y.toDateString()) {
      const hh = String(date.getHours()).padStart(2, '0')
      const mm = String(date.getMinutes()).padStart(2, '0')
      return `Kemarin, ${hh}.${mm}`
    }
    return `${hours} jam lalu`
  }
  const days = Math.floor(hours / 24)
  if (days === 1) return 'Kemarin'
  if (days < 7) return `${days} hari lalu`
  return `${Math.floor(days / 7)} minggu lalu`
}

export default function Notifications() {
  const nav = useNavigate()
  const { showToast } = useUi()
  const [state, setState] = useState('loading') // loading | ready | error
  const [items, setItems] = useState([])

  useEffect(() => {
    let alive = true
      ; (async () => {
        try {
          const res = await getNotifications()
          if (!alive) return
          setItems(res?.items || [])
          setState('ready')
        } catch {
          if (alive) setState('error')
        }
      })()
    return () => { alive = false }
  }, [])

  const unread = items.filter((n) => !n.read_at).length

  const open = (n) => {
    if (!n.read_at) {
      const stamp = new Date().toISOString()
      setItems((list) => list.map((x) => (x.id === n.id ? { ...x, read_at: stamp } : x)))
      markNotificationRead(n.id).catch(() => {
        setItems((list) => list.map((x) => (x.id === n.id ? { ...x, read_at: null } : x)))
      })
    }
    nav(n.type === 'part' ? '/stock' : (n.data?.route || '/home'))
  }

  const readAll = async () => {
    const before = items
    const stamp = new Date().toISOString()
    setItems((list) => list.map((x) => ({ ...x, read_at: x.read_at || stamp })))
    try {
      await markAllNotificationsRead()
    } catch (e) {
      setItems(before)
      showToast(e?.message || 'Gagal menandai semua dibaca', { error: true })
    }
  }

  return (
    <Screen>
      <div className="nt-page">
        <div className="topbar nt-topbar">
          <button type="button" className="back" aria-label="Kembali" onClick={() => nav(-1)}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 6l-6 6 6 6" />
            </svg>
          </button>
          <div className="tt">Notifikasi</div>
          <button type="button" className="nt-settings" aria-label="Pengaturan notifikasi" onClick={() => showToast('Filter notifikasi segera hadir', { warn: true })}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M8.7 3A6 6 0 0118 8a21.3 21.3 0 00.6 5" /><path d="M17 17H3s3-2 3-9a4.67 4.67 0 01.3-1.7" /><path d="M10.3 21a1.94 1.94 0 003.4 0" /><path d="M2 2l20 20" />
            </svg>
          </button>
        </div>

        {state === 'loading' ? (
          <div className="loading-center">Memuat…</div>
        ) : state === 'error' ? (
          <div className="tp-empty">Gagal memuat notifikasi. Periksa koneksi, lalu buka lagi.</div>
        ) : !items.length ? (
          <div className="tp-empty">Belum ada notifikasi.</div>
        ) : (
          <div className="nt-list">
            {items.map((n) => {
              const style = TYPE_STYLE[n.type] || TYPE_STYLE.cash_advance
              return (
                <button key={n.id} type="button" className="nt-row" onClick={() => open(n)}>
                  <span className="nt-ic" style={{ background: style.bg }}>
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                      {ICONS[style.icon]}
                    </svg>
                  </span>
                  <span className="nt-body">
                    <span className={`nt-title${n.type === 'invoice' ? ' danger' : ''}`}>{n.title}</span>
                    <span className="nt-sub">{n.body}</span>
                    <span className="nt-time">{timeAgo(n.created_at)}</span>
                  </span>
                  <svg className="nt-chev" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M9 18l6-6-6-6" />
                  </svg>
                </button>
              )
            })}
          </div>
        )}

      </div>
    </Screen>
  )
}