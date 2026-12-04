// frontend/src/pages/CanvassingCheckout.jsx
// Mode "Canvassing" generik (beda dari VisitMode.jsx yang jalur Continue Sales Journey) --
// timeline Activity Canvassing (check-in/order/pembayaran/retur) + Closed Visit, sesuai mockup Figma.
import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { checkoutVisit, getVisit, getVisitTimeline } from '../api'
import { Screen } from '../components/ui'
import { useGeolocation } from '../hooks/useGeolocation'
import { useUi } from '../context/UiContext'
import '../styles/canvassingcheckout.css'

export default function CanvassingCheckout() {
  const { visitId } = useParams()
  const nav = useNavigate()
  const loc = useLocation()
  const { showToast } = useUi()
  const { coords } = useGeolocation()
  const [visit, setVisit] = useState(null)
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(null)
  const [elapsed, setElapsed] = useState('00:00')

  useEffect(() => {
    let alive = true
      ; (async () => {
        setLoading(true)
        try {
          const [v, t] = await Promise.all([getVisit(visitId), getVisitTimeline(visitId)])
          if (!alive) return
          setVisit(v)
          setItems(t || [])
          setNotes(v?.notes || loc.state?.notes || '')
        } catch (e) {
          if (alive) showToast(e.message || 'Gagal memuat kunjungan', { warn: true })
        } finally {
          if (alive) setLoading(false)
        }
      })()
    return () => { alive = false }
  }, [visitId])

  useEffect(() => {
    if (!visit?.checkin_at || visit.checkout_at) return undefined
    const started = new Date(visit.checkin_at).getTime()
    const t = setInterval(() => {
      const s = Math.max(0, Math.floor((Date.now() - started) / 1000))
      setElapsed(`${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`)
    }, 1000)
    return () => clearInterval(t)
  }, [visit])

  const checkout = async () => {
    setBusy(true)
    try {
      const updated = await checkoutVisit(visitId, { latitude: coords?.lat, longitude: coords?.lng, notes, visit_result: loc.state?.visit_result || undefined })
      setDone(updated)
    } catch (e) {
      showToast(e.message || 'Checkout gagal', { error: true })
    } finally {
      setBusy(false)
    }
  }

  const customerName = visit?.customer?.name || visit?.lead?.business_name || 'Customer'
  const subtitle = [
    visit?.customer?.customer_group || visit?.lead?.business_type,
    visit?.customer?.customer_code || visit?.lead?.customer_code,
  ].filter(Boolean).join(' · ')
  const isOpen = visit && !visit.checkout_at
  const txItems = items.filter((i) => ['order', 'payment', 'return'].includes(i.kind))

  const fmtTime = (iso) => {
    const d = new Date(iso)
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  }

  if (done) {
    const durMs = done.checkin_at
      ? Math.max(0, new Date(done.checkout_at || Date.now()) - new Date(done.checkin_at))
      : null
    const durSec = durMs != null ? Math.floor(durMs / 1000) : null
    const durText = durSec != null
      ? `${String(Math.floor(durSec / 60)).padStart(2, '0')}:${String(durSec % 60).padStart(2, '0')}`
      : (done.duration_minutes != null ? `${done.duration_minutes}:00` : '—')

    return (
      <Screen noNav className="cvck-done-page">
        <div className="cvck-done">
          <span className="cvck-done-halo">
            <span className="cvck-done-ic">
              <svg width="28" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg>
            </span>
          </span>
          <div className="cvck-done-t">Kunjungan Selesai</div>
          <div className="cvck-done-s">{customerName} · Durasi {durText}</div>
          <button type="button" className="cvck-done-btn" onClick={() => nav('/canvassing')}>
            Kembali ke Canvassing
            <svg width="14" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 5l7 7-7 7" /></svg>
          </button>
        </div>
      </Screen>
    )
  }

  return (
    <Screen noNav className="cvck-page">
      <div className="cvck-flex">
        <div className="topbar">
          <button type="button" className="back" aria-label="Kembali" onClick={() => nav(-1)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
          </button>
          <div className="tt" style={{ minWidth: 0, flex: 1 }}>
            <div>{customerName}</div>
            {subtitle && <div className="tt-sub">{subtitle}</div>}
          </div>
          <button type="button" className="cvck-history" onClick={() => nav('/canvassing')}>
            Riwayat<br />Canvassing
          </button>
        </div>

        {loading ? (
          <div className="loading-center">Memuat…</div>
        ) : !visit ? (
          <div className="tp-empty">Kunjungan tidak ditemukan.</div>
        ) : (
          <>
            <div className="cvck-duration">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 3" /></svg>
              <span>Durasi kunjungan</span>
              <strong>{isOpen ? elapsed : `${visit.duration_minutes ?? 0} menit`}</strong>
              {!isOpen && (
                <span className="cvck-locked">
                  <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="11" width="16" height="9" rx="2" /><path d="M8 11V7a4 4 0 018 0v4" /></svg>
                  Terkunci
                </span>
              )}
            </div>

            <div className="cvck-card">
              <div className="cvck-card-title">Activity Canvassing</div>
              {items.map((it, idx) => {
                const isLast = idx === items.length - 1
                const showLine = !isLast || isOpen
                const isDone = it.kind !== 'checkin'
                return (
                  <div key={idx} className="cvck-item">
                    <div className="cvck-item-rail">
                      <span className={`cvck-item-ic${isDone ? ' done' : ''}`}>
                        {isDone && (
                          <svg width="10" height="8" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12l5 5L20 6" /></svg>
                        )}
                      </span>
                      {showLine && <span className="cvck-item-line" />}
                    </div>
                    <div className="cvck-item-body">
                      <div className="cvck-item-t">{it.title}</div>
                      <div className="cvck-item-s">{[fmtTime(it.at), it.subtitle].filter(Boolean).join(' · ')}</div>
                    </div>
                  </div>
                )
              })}
              {isOpen && (
                <div className="cvck-item active">
                  <div className="cvck-item-rail"><span className="cvck-item-ic active" /></div>
                  <div className="cvck-item-body">
                    <div className="cvck-item-t">Kunjungan masih berjalan</div>
                    <div className="cvck-item-s">Durasi {elapsed}</div>
                  </div>
                </div>
              )}
            </div>

            <div className="cvck-card">
              <div className="cvck-card-title">Closed Visit</div>
              <label className="cvck-note-label">Catatan</label>
              <textarea className="cvck-note" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Catatan hasil kunjungan…" readOnly={!isOpen} />
            </div>

            {!isOpen && visit.customer_id && (
              <button type="button" className="cvck-detail-link" onClick={() => nav(`/customers/${visit.customer_id}`)}>
                Lihat Customer Detail
                <svg width="8" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6" /></svg>
              </button>
            )}
          </>
        )}

        {visit && (
          <div className="cvck-bottom">
            <button type="button" className="cvck-submit" disabled={busy || !isOpen} onClick={checkout}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 11l3 3L22 4" /><path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11" /></svg>
              {busy ? 'Menyimpan…' : 'Selesaikan & Check-out'}
            </button>
          </div>
        )}
      </div>
    </Screen>
  )
}