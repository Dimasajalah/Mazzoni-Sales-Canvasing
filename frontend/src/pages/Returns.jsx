//frontend/src/pages/Returns.jsx
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getReturns } from '../api'
import ReturnDateSheet, { toYmd } from '../components/ReturnDateSheet'
import HomeTopBar from '../components/HomeTopBar'
import { Screen } from '../components/ui'
import { useUi } from '../context/UiContext'
import { listOf } from '../lib/format'
import '../styles/returns.css'

// Template "20 Menu Return" hanya punya dua status. Dugaan pemetaan: yang masih berjalan = Open,
// yang sudah selesai (RMA terbit) atau berhenti (ditolak) = Closed.
const CLOSED = ['RMA_ISSUED', 'REJECTED']
const isClosed = (s) => CLOSED.includes(s)

const fmtDibuat = (iso) => {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
}

export default function Returns() {
  const nav = useNavigate()
  const { showToast, openSheet, closeSheet } = useUi()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [status, setStatus] = useState('all')
  const [date, setDate] = useState('')
  const [tick, setTick] = useState(0)

  useEffect(() => {
    ;(async () => {
      try {
        const d = await getReturns()
        setRows(listOf(d?.data || d))
      } catch (e) {
        showToast(e.message || 'Gagal muat retur', { warn: true })
      } finally {
        setLoading(false)
      }
    })()
  }, [showToast, tick])

  const activeFilters = (status !== 'all' ? 1 : 0) + (date ? 1 : 0)

  // Form "Pilih Tanggal" (template): sheet tetap terpasang, jadi key baru supaya pilihan awalnya selalu mengikuti filter aktif
  const openDate = () =>
    openSheet(
      '',
      <ReturnDateSheet
        key={Date.now()}
        value={date}
        onApply={(v) => {
          setDate(v)
          closeSheet()
        }}
        onClose={closeSheet}
      />,
    )

  const shown = rows.filter((r) => {
    if (date && (!r.created_at || toYmd(new Date(r.created_at)) !== date)) return false
    if (status === 'open') return !isClosed(r.status)
    if (status === 'closed') return isClosed(r.status)
    return true
  })

  return (
    <Screen>
      <div className="rt-page" />
      <HomeTopBar title="Return Material" onRefresh={() => { setLoading(true); setTick((t) => t + 1) }} />

      <div className="rt-filters">
        <button
          type="button"
          className="rt-ic"
          aria-label="Filter"
          onClick={openDate}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 5h18l-7 8v6l-4 2v-8z" />
          </svg>
          {activeFilters ? <span className="rt-badge">{activeFilters}</span> : null}
        </button>

        <label className="rt-sel">
          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
            <option value="all">All</option>
            <option value="open">Open</option>
            <option value="closed">Closed</option>
          </select>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </label>

        <button
          type="button"
          className="rt-ic"
          aria-label="Form retur"
          onClick={() => nav('/returns/form')}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="7" />
            <path d="M21 21l-4.3-4.3" />
          </svg>
        </button>
      </div>
      <div className="rt-line" />

      {loading ? <div className="muted">Memuat…</div> : null}

      {shown.length ? (
        <div className="rt-card">
          {shown.map((r, i) => {
            const line = r.lines?.[0]
            const p = line?.product
            const closed = isClosed(r.status)
            const info = [p?.part_num, p?.description, p?.product_group].filter(Boolean).join(' · ')
            return (
              <div
                key={r.id}
                className="rt-row"
                role="button"
                tabIndex={0}
                onClick={() => nav(`/returns/${r.id}/form`)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') nav(`/returns/${r.id}/form`)
                }}
              >
                <span className="rt-no">{i + 1}</span>
                <div className="rt-main">
                  <div className="rt-cust">{r.customer?.name || '—'}</div>
                  <div className="rt-info">{info || r.return_number}</div>
                  <div className="rt-date">Dibuat {fmtDibuat(r.created_at)}</div>
                </div>
                <div className="rt-side">
                  <span className={`rt-pill ${closed ? 'closed' : 'open'}`}>{closed ? 'Closed' : 'Open'}</span>
                  <svg className="rt-chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M9 6l6 6-6 6" />
                  </svg>
                </div>
              </div>
            )
          })}
        </div>
      ) : null}

      {!loading && !shown.length ? <div className="rt-empty">Belum ada retur.</div> : null}

      <div className="rt-fabwrap">
        <button type="button" className="rt-fab" aria-label="Ajukan retur baru" onClick={() => nav('/returns/new')}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
      </div>
    </Screen>
  )
}