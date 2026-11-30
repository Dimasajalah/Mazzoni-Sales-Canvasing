// frontend/src/pages/QuotationCompetitorMaster.jsx
// Figma "20 Menu Competitor": Competitor Master. Dibuka dari tombol + di tab Competitor Quotation.
// Mengetuk kartu menautkan competitor ke Quote (POST /quotes/{id}/competitors).
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { attachQuoteCompetitor, getCompetitors, getQuote } from '../api'
import { Screen } from '../components/ui'
import { Sidebar } from '../components/Sidebar'
import { useAuth } from '../context/AuthContext'
import { useUi } from '../context/UiContext'
import { useShortScrollThumb } from '../hooks/useShortScrollThumb'
import { useUnreadNotifications } from '../hooks/useUnreadNotifications'
import { initials, listOf } from '../lib/format'
import { canOrder } from '../lib/roles'
import '../styles/customerdetail.css'
import '../styles/salesorder.css'

const TONES = ['p', 'r', '']

export default function QuotationCompetitorMaster() {
  const { id } = useParams()
  const nav = useNavigate()
  const { showToast } = useUi()
  const { user, logout } = useAuth()
  const { unread } = useUnreadNotifications(true)
  const [items, setItems] = useState([])
  const [linked, setLinked] = useState(new Set())
  const [loading, setLoading] = useState(true)
  const [rev, setRev] = useState(0)
  const [busy, setBusy] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [q, setQ] = useState('')
  const { scrollRef, trackRef, thumbRef } = useShortScrollThumb(`${loading}:${items.length}`)

  useEffect(() => {
    let alive = true
    ; (async () => {
      try {
        const [list, quote] = await Promise.all([getCompetitors(), getQuote(id).catch(() => null)])
        const rows = listOf(quote?.competitors ?? quote?.quote_competitors ?? [])
        if (!alive) return
        setItems(listOf(list))
        setLinked(new Set(rows.map((r) => String(r.competitor_id ?? r.competitor?.id ?? r.id))))
      } catch (e) {
        if (alive) showToast(e.message || 'Gagal memuat Competitor Master', { warn: true })
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => { alive = false }
  }, [id, rev, showToast])

  const byName = (a, b) => String(a.name || '').localeCompare(String(b.name || ''))
  const sorted = [...items].sort(byName)
  const toneOf = new Map(sorted.map((c, i) => [c.id, TONES[i % TONES.length]]))
  const t = q.trim().toLowerCase()
  const shown = sorted.filter((c) => !t || `${c.name || ''} ${c.email || ''}`.toLowerCase().includes(t))

  const map = new Map()
  shown.forEach((c) => {
    const L = (String(c.name || '').trim()[0] || '#').toUpperCase()
    const k = /[A-Z]/.test(L) ? L : '#'
    if (!map.has(k)) map.set(k, [])
    map.get(k).push(c)
  })
  const groups = Array.from(map.keys()).sort().map((k) => ({ key: k, rows: map.get(k) }))

  const refresh = () => { setLoading(true); setRev((n) => n + 1) }

  const pick = async (c) => {
    if (busy) return
    if (linked.has(String(c.id))) {
      showToast('Competitor sudah ada di Quotation ini', { warn: true })
      return
    }
    setBusy(true)
    try {
      await attachQuoteCompetitor(id, { competitor_id: c.id })
      showToast('Competitor ditambahkan')
      nav(`/quotes/${id}/competitor`, { replace: true })
    } catch (e) {
      showToast(e.message || 'Gagal menambahkan competitor', { warn: true })
      setBusy(false)
    }
  }

  return (
    <Screen noNav className="cd-page lts-page so-page qls-page">
      <div className="qls-top">
        <div className="qls-bar">
          <button type="button" className="qls-back" aria-label="Menu" onClick={() => setSidebarOpen((v) => !v)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#16222B" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>
          <div className="qls-title">Competitor</div>
          <div className="qls-acts">
            <button type="button" className="qls-ic acc" aria-label="Notifications" onClick={() => nav('/notifications')}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M6 8a6 6 0 1112 0c0 7 3 8 3 8H3s3-1 3-8M10 21h4" />
              </svg>
              {unread > 0 ? <span className="qls-dot" /> : null}
            </button>
            <button type="button" className="qls-ic" aria-label="Bantuan" onClick={() => showToast('Bantuan segera hadir', { warn: true })}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="10" />
                <path d="M9.5 9a2.5 2.5 0 014.8 1c0 1.6-2.3 2-2.3 3.5M12 17h.01" />
              </svg>
            </button>
            <button type="button" className="qls-ic" aria-label="Muat ulang" onClick={refresh}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 12a9 9 0 0115-6.7M21 12a9 9 0 01-15 6.7" />
                <path d="M18 3v4h-4M6 21v-4h4" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      <div className="cd-scroll so-scroll" ref={scrollRef}>
        <div className="ol-search">
          <div className="ol-find">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#9C9487" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="10.5" cy="10.5" r="6.5" />
              <path d="M20 20l-4.9-4.9" />
            </svg>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by Name" />
          </div>
          <div className="cm-count">{loading ? '' : `${shown.length} Results`}</div>
        </div>

        {loading ? (
          <div className="loading-center">Memuat…</div>
        ) : shown.length === 0 ? (
          <div className="muted">{items.length === 0 ? 'Belum ada competitor di master' : 'Tidak ada competitor yang cocok'}</div>
        ) : (
          groups.map((g) => (
            <div key={g.key}>
              <div className="ol-g">{g.key}</div>
              {g.rows.map((c) => (
                <div key={c.id} className="qsp-card cm">
                  <button type="button" className="qsp-row" onClick={() => nav(`/quotes/${id}/competitor-master/${c.id}`)}>
                    <span className={`qsp-av ${toneOf.get(c.id)}`.trim()}>{initials(c.name || '')}</span>
                    <span className="qsp-m">
                      <b>{c.name || `Competitor #${c.id}`}</b>
                      <span>{c.email || '—'}</span>
                    </span>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#D6CFC0" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M9 6l6 6-6 6" />
                    </svg>
                  </button>
                </div>
              ))}
            </div>
          ))
        )}
        <div className="ol-pad" aria-hidden="true" />
      </div>
      <div className="lts-track" ref={trackRef} aria-hidden="true"><i className="lts-thumb" ref={thumbRef} /></div>

      <button type="button" className="ol-fab qls-fab" aria-label="Daftarkan competitor baru" onClick={() => showToast('Daftar competitor baru segera hadir', { warn: true })}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>

      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        badges={{}}
        canOrder={canOrder(user)}
        onLogout={async () => {
          if (!confirm('Keluar dari aplikasi?')) return
          await logout()
          nav('/login', { replace: true })
        }}
      />
    </Screen>
  )
}