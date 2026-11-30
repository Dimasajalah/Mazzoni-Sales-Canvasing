// frontend/src/pages/QuotationList.jsx
// Figma "20 Menu Quotation": daftar Quotation dengan pencarian dan Filter Quotation Line (status Open/Closed).
// Dibuka dari menu More (Sales Order). Pencarian dan filter dikerjakan di layar.
import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { createQuote, getQuotes } from '../api'
import { Screen } from '../components/ui'
import { Sidebar } from '../components/Sidebar'
import { useAuth } from '../context/AuthContext'
import { useUi } from '../context/UiContext'
import { useShortScrollThumb } from '../hooks/useShortScrollThumb'
import { useUnreadNotifications } from '../hooks/useUnreadNotifications'
import { listOf } from '../lib/format'
import { quoteNo } from '../lib/leadCode'
import { canOrder } from '../lib/roles'
import '../styles/customerdetail.css'
import '../styles/salesorder.css'

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const dstr = (v) => {
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? '-' : `${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`
}
const ts = (v) => {
  const t = new Date(v).getTime()
  return Number.isNaN(t) ? 0 : t
}
const rp = (n) => `Rp ${Number(n || 0).toLocaleString('id-ID')}`
const nameOf = (q) => q.customer?.name || q.lead?.business_name || q.customer_name || q.business_name || q._name || ''
const totalOf = (q) =>
  Number(q.total ?? q.grand_total ?? (q.lines || []).reduce((s, l) => s + Number(l.line_total || 0), 0))
const codeOf = (q) => String(quoteNo(q)).replace(/^QUO-/, '')
const statusOf = (q) => {
  const s = String(q.status || '').toUpperCase()
  if (s === 'WON') return { k: 'win', t: 'Win' }
  if (s === 'LOST') return { k: 'lose', t: 'Lose' }
  if (s === 'DRAFT') return { k: 'draft', t: 'Open' }
  return { k: 'open', t: 'Open' }
}
const groupOf = (k) => (k === 'win' || k === 'lose' ? 'closed' : 'open')

const Chev = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#D6CFC0" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M9 6l6 6-6 6" />
  </svg>
)

function Tg({ label, on, set }) {
  return (
    <div className="ol-tg">
      {label}
      <button type="button" role="switch" aria-checked={on} className={`ol-sw${on ? ' on' : ''}`} onClick={() => set((v) => !v)}><i /></button>
    </div>
  )
}

export default function QuotationList() {
  const nav = useNavigate()
  const loc = useLocation()
  const { showToast } = useUi()
  const { user, logout } = useAuth()
  const { unread } = useUnreadNotifications(true)
  const [quotes, setQuotes] = useState([])
  const [loading, setLoading] = useState(true)
  const [rev, setRev] = useState(0)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [q, setQ] = useState(loc.state?.q || '')
  const [sheet, setSheet] = useState(false)
  const [fOpen, setFOpen] = useState(true)
  const [fClosed, setFClosed] = useState(true)
  const [dOpen, setDOpen] = useState(true)
  const [dClosed, setDClosed] = useState(true)
  const { scrollRef, trackRef, thumbRef } = useShortScrollThumb(`${loading}:${quotes.length}`)
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    let alive = true
      ; (async () => {
        try {
          // Daftar sudah membawa total, nama customer/lead, dan lines_count, jadi tidak perlu getQuote per baris.
          const named = listOf(await getQuotes({}))
          if (alive) setQuotes(named)
        } catch (e) {
          if (alive) showToast(e.message || 'Gagal memuat Quotation', { warn: true })
        } finally {
          if (alive) setLoading(false)
        }
      })()
    return () => { alive = false }
  }, [showToast, rev])

  const t = q.trim().toLowerCase()
  const allow = { open: fOpen, closed: fClosed }
  const shown = quotes.filter((x) => {
    if (t && !`${nameOf(x)} ${codeOf(x)} ${x.quote_number || ''}`.toLowerCase().includes(t)) return false
    return allow[groupOf(statusOf(x).k)]
  })

  const byDate = (a, b) => ts(b.created_at) - ts(a.created_at)
  const byName = (a, b) => nameOf(a).localeCompare(nameOf(b)) || byDate(a, b)
  const newest = [...shown].sort(byDate)[0]
  const groups = []
  if (newest) groups.push({ key: 'recent', rows: [newest] })
  const map = new Map()
  shown.filter((x) => x !== newest).sort(byName).forEach((x) => {
    const L = (nameOf(x).trim()[0] || '#').toUpperCase()
    const k = /[A-Z]/.test(L) ? L : '#'
    if (!map.has(k)) map.set(k, [])
    map.get(k).push(x)
  })
  Array.from(map.keys()).sort().forEach((k) => groups.push({ key: k, rows: map.get(k) }))

  const active = fOpen && fClosed ? 0 : 1

  const openSheet = () => {
    setDOpen(fOpen)
    setDClosed(fClosed)
    setSheet(true)
  }
  const reset = () => { setDOpen(true); setDClosed(true) }
  const apply = () => {
    if (!dOpen && !dClosed) { showToast('Pilih minimal satu status', { warn: true }); return }
    setFOpen(dOpen)
    setFClosed(dClosed)
    setSheet(false)
  }
  const refresh = () => { setLoading(true); setRev((n) => n + 1) }

  const addQuote = async () => {
    if (creating) return
    setCreating(true)
    try {
      const created = await createQuote({})
      nav(`/quotes/${created.id}`)
    } catch (e) {
      showToast(e?.message || 'Gagal membuat Quotation', { error: true })
    } finally {
      setCreating(false)
    }
  }

  return (
    <Screen noNav className="cd-page lts-page so-page qls-page ol-page">
      <div className="qls-top">
        <div className="qls-bar">
          <button type="button" className="qls-back" aria-label="Menu" onClick={() => setSidebarOpen((v) => !v)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#16222B" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>
          <div className="qls-title">Quotation</div>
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
          <div className="ol-bar">
            <button type="button" className="ol-btn" onClick={openSheet}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#4B3F2F" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 5h18l-7 8v6l-4-2v-4z" />
              </svg>
              Filter
              {active > 0 ? <span className="ol-badge">{active}</span> : null}
            </button>
            <span className="ol-count">{loading ? '' : `${shown.length} Results`}</span>
          </div>
        </div>

        {loading ? (
          <div className="loading-center">Memuat…</div>
        ) : shown.length === 0 ? (
          <div className="muted">Tidak ada Quotation yang cocok</div>
        ) : (
          groups.map((g) => (
            <div key={g.key}>
              {g.key === 'recent' ? (
                <div className="ol-g recent">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#C9560F" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 7v5l3 2" />
                  </svg>
                  Recently Added
                </div>
              ) : (
                <div className="ol-g">{g.key}</div>
              )}
              <div className="ol-box">
                {g.rows.map((x) => {
                  const st = statusOf(x)
                  return (
                    <button key={x.id} type="button" className="ol-row qls" onClick={() => nav(`/quotes/${x.id}/salesperson`)}>
                      <span className="ol-l">
                        <b>{codeOf(x)}</b>
                        <span>{nameOf(x) || '-'} · {rp(totalOf(x))}</span>
                      </span>
                      <span className="qls-r">
                        <i>{dstr(x.created_at)}</i>
                        <em className={st.k}>{st.t}</em>
                      </span>
                      <span className="ol-chev"><Chev /></span>
                    </button>
                  )
                })}
              </div>
            </div>
          ))
        )}
        <div className="ol-pad" aria-hidden="true" />
      </div>
      <div className="lts-track" ref={trackRef} aria-hidden="true"><i className="lts-thumb" ref={thumbRef} /></div>

      {!sheet ? (
        <button type="button" className="ol-fab qls-fab" aria-label="Tambah Quotation" onClick={addQuote} disabled={creating}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
      ) : null}

      {sheet ? (
        <div className="ol-ov" role="dialog" aria-label="Filter Quotation Line" onClick={() => setSheet(false)}>
          <div className="ol-sheet qf" onClick={(e) => e.stopPropagation()}>
            <div className="ol-grab" />
            <div className="ol-sh">
              <b>Filter Quotation Line</b>
              <button type="button" className="ol-x" aria-label="Tutup" onClick={() => setSheet(false)}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#6B7280" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
            <div className="ol-hr" />
            <div className="ol-lbl">Status</div>
            <Tg label="Open" on={dOpen} set={setDOpen} />
            <Tg label="Closed" on={dClosed} set={setDClosed} />
            <div className="ol-act">
              <button type="button" className="ol-reset" onClick={reset}>Reset</button>
              <button type="button" className="ol-apply" onClick={apply}>Terapkan Filter</button>
            </div>
          </div>
        </div>
      ) : null}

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