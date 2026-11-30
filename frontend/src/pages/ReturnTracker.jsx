//frontend/src/pages/ReturnTracker.jsx
// Tracker RMA (template "35 Return Tracker"): dibuka dari tombol "Lihat Tracker RMA" di Form Return, rute /returns/:id/tracker.
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { getReturn } from '../api'
import { Screen } from '../components/ui'
import { useShortScrollThumb } from '../hooks/useShortScrollThumb'
import '../styles/returnform.css'
import '../styles/returntracker.css'

const CLOSED = ['RMA_ISSUED', 'REJECTED']
const fmtWaktu = (iso) => {
  const d = iso ? new Date(iso) : null
  if (!d || Number.isNaN(d.getTime())) return ''
  const tgl = d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
  const jam = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace(':', '.')
  return `${tgl}, ${jam}`
}

const Check = () => (
  <svg width="13" height="13" viewBox="0 0 13 13" fill="none" stroke="#fff" strokeWidth="1.63" strokeLinecap="round" strokeLinejoin="round">
    <path d="M2.6 6.7l2.6 2.5 5.2-5.6" />
  </svg>
)
const Clock = () => (
  <svg width="13" height="13" viewBox="0 0 13 13" fill="none" stroke="#fff" strokeWidth="1.41" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="6.5" cy="6.5" r="4.9" />
    <path d="M6.5 3.8v2.9l1.9 1.1" />
  </svg>
)

export default function ReturnTracker() {
  const { id } = useParams()
  const nav = useNavigate()
  const [ret, setRet] = useState(null)
  const [missing, setMissing] = useState(false)
  const { scrollRef, trackRef, thumbRef } = useShortScrollThumb(`${ret?.id}:${ret?.tracker_events?.length}`, true)

  useEffect(() => {
    let alive = true
    getReturn(id)
      .then((d) => alive && setRet(d))
      .catch(() => alive && setMissing(true))
    return () => {
      alive = false
    }
  }, [id])

  const back = () => nav(`/returns/${id}/form`)

  if (missing || !ret) {
    return (
      <Screen noNav>
        <div className="rtf-page" />
        <div className="rtf-empty">{missing ? 'Retur tidak ditemukan.' : 'Memuat…'}</div>
        {missing ? <button type="button" className="rtf-save" onClick={() => nav('/returns')}>Kembali</button> : null}
      </Screen>
    )
  }

  const closed = CLOSED.includes(ret.status)
  let events = [...(ret.tracker_events || [])].sort((a, b) => a.sort - b.sort)
  // Retur tanpa data tracker: minimal tampilkan langkah Draft dari data retur sendiri
  if (events.length === 0) {
    events = [{
      id: 'draft', step: 'draft', title: 'Draft', state: 'done',
      description: `Dibuat oleh ${ret.salesperson?.name || 'sales mobile'} · ${fmtWaktu(ret.created_at)}`,
    }]
  }
  const disp = events.find((e) => e.step === 'disposition' && e.detail)?.detail

  return (
    <Screen noNav>
      <div className="rtf-page rtf-sb" />
      <div className="rtf-top">
        <button type="button" className="rtf-back" aria-label="Kembali" onClick={back}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#16222B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>
        <div className="rtf-tt">
          <div className="rtf-t1">Tracker</div>
          <div className="rtf-t2">Return Material Authorization</div>
        </div>
        <span className={`rtf-pill ${closed ? 'closed' : 'open'}`}>{closed ? 'Closed' : 'Open'}</span>
      </div>

      <div className="rtf-body rtf-sb-body" ref={scrollRef}>
        <div className="rtf-card rtt-card">
          {events.map((e) => (
            <div key={e.id} className="rtt-step">
              <span className={`rtt-dot ${e.state === 'active' ? 'active' : ''}`}>{e.state === 'active' ? <Clock /> : <Check />}</span>
              <div className="rtt-tx">
                <div className="rtt-t">{e.title}</div>
                {e.description ? <div className={`rtt-d ${e.state === 'active' ? 'active' : ''}`}>{e.description}</div> : null}
              </div>
            </div>
          ))}
        </div>

        {disp ? (
          <div className="rtf-card rtt-det">
            <div className="rtt-dh">Disposition Detail</div>
            <div className="rtt-grid">
              <div><div className="rtt-l">Dispose To</div><div className="rtt-v">{disp.dispose_to || '-'}</div></div>
              <div><div className="rtt-l">Quantity</div><div className="rtt-v">{disp.quantity || '-'}</div></div>
              <div><div className="rtt-l">Inspected By</div><div className="rtt-v">{disp.inspected_by || '-'}</div></div>
              <div><div className="rtt-l">Warehouse / Bin</div><div className="rtt-v">{disp.warehouse_bin || '-'}</div></div>
            </div>
          </div>
        ) : null}
      </div>
      <div className="lts-track" ref={trackRef} aria-hidden="true"><i className="lts-thumb" ref={thumbRef} /></div>
    </Screen>
  )
}