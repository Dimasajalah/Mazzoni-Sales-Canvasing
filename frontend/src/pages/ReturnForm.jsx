//frontend/src/pages/ReturnForm.jsx
// Form Return (template "35 Form Return"): dibuka dari baris di Return Material, rute /returns/:id/form.
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { getReturn } from '../api'
import { Screen } from '../components/ui'
import { useUi } from '../context/UiContext'
import { useShortScrollThumb } from '../hooks/useShortScrollThumb'
import '../styles/returnform.css'

const CLOSED = ['RMA_ISSUED', 'REJECTED']
const fmtTgl = (iso) => {
  const d = iso ? new Date(iso) : null
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '-'
}
const fmtQty = (n) => Number(n).toLocaleString('id-ID', { maximumFractionDigits: 2 })

// Avatar: awalan badan usaha (PT/CV/UD/TB) dilewati, lalu huruf pertama dua kata pertama ("PT MULYA ADI" -> MA)
const avatarInitials = (name = '') =>
  name
    .replace(/^(PT|CV|UD|TB)\.?\s+/i, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('')

const Chevron = () => (
  <svg className="rtf-chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 6l6 6-6 6" />
  </svg>
)

export default function ReturnForm() {
  const { id } = useParams()
  const nav = useNavigate()
  const { showToast } = useUi()
  const [ret, setRet] = useState(null)
  const [missing, setMissing] = useState(false)
  const { scrollRef, trackRef, thumbRef } = useShortScrollThumb(`${ret?.id}:${ret?.lines?.length}`, true)

  useEffect(() => {
    let alive = true
    getReturn(id)
      .then((d) => alive && setRet(d))
      .catch(() => alive && setMissing(true))
    return () => {
      alive = false
    }
  }, [id])

  // Bagian template yang layar lanjutannya belum diberikan
  const soon = (what) => showToast(`${what} menyusul`, { warn: true })

  if (missing) {
    return (
      <Screen noNav>
        <div className="rtf-page" />
        <div className="rtf-empty">Retur tidak ditemukan.</div>
        <button type="button" className="rtf-save" onClick={() => nav('/returns')}>Kembali</button>
      </Screen>
    )
  }
  if (!ret) {
    return (
      <Screen noNav>
        <div className="rtf-page" />
        <div className="rtf-empty">Memuat…</div>
      </Screen>
    )
  }

  const num = ret.rma_number
  const title = num ? (/^\d+$/.test(String(num)) ? `RMA ${num}` : num) : ret.return_number
  const closed = CLOSED.includes(ret.status)
  const cust = ret.customer || {}
  const custSub = [cust.customer_code, cust.customer_group].filter(Boolean).join(' · ')
  const lines = ret.lines || []

  return (
    <Screen noNav>
      <div className="rtf-page rtf-sb" />
      <div className="rtf-top">
        <button type="button" className="rtf-back" aria-label="Kembali" onClick={() => nav('/returns')}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#16222B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>
        <div className="rtf-tt">
          <div className="rtf-t1">{title}</div>
          <div className="rtf-t2">Return Material Authorization</div>
        </div>
        <span className={`rtf-pill ${closed ? 'closed' : 'open'}`}>{closed ? 'Closed' : 'Open'}</span>
      </div>

      <div className="rtf-body rtf-sb-body" ref={scrollRef}>
        <div className="rtf-card rtf-two">
          <div className="rtf-col">
            <div className="rtf-lbl">
              RMA Number <span className="rtf-auto">AUTO</span>
            </div>
            <div className="rtf-box ro">{num || '-'}</div>
          </div>
          <div className="rtf-col">
            <div className="rtf-lbl">RMA Date</div>
            <button type="button" className="rtf-box rtf-date" onClick={() => soon('Ubah tanggal RMA')}>
              <span>{fmtTgl(ret.created_at)}</span>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#9C9487" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="5" width="18" height="16" rx="3" />
                <path d="M3 10h18M8 3v4M16 3v4" />
              </svg>
            </button>
          </div>
        </div>

        <div className="rtf-card">
          <div className="rtf-lbl">Customer (Sold To) *</div>
          <button type="button" className="rtf-cust" onClick={() => soon('Pilih customer')}>
            <span className="rtf-av">{avatarInitials(cust.name || '')}</span>
            <span className="rtf-cm">
              <span className="rtf-cn">{cust.name || '-'}</span>
              {custSub ? <span className="rtf-cs">{custSub}</span> : null}
            </span>
            <Chevron />
          </button>
        </div>

        <div className="rtf-card">
          <div className="rtf-lhead">
            <span className="rtf-lbl" style={{ margin: 0 }}>Lines ({lines.length})</span>
            <button type="button" className="rtf-add" onClick={() => soon('Tambah line')}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#1E4FD6" strokeWidth="2.4" strokeLinecap="round">
                <path d="M12 5v14M5 12h14" />
              </svg>
              Tambah Line
            </button>
          </div>
          {lines.map((l, i) => (
            <button key={l.id ?? i} type="button" className="rtf-line" onClick={() => nav(`/returns/${ret.id}/lines/${l.id}`)}>
              <span className="rtf-ln">{i + 1}</span>
              <span className="rtf-lm">
                <span className="rtf-lt">{[l.product?.part_num, l.product?.description].filter(Boolean).join(' · ')}</span>
                <span className="rtf-lq">Qty {fmtQty(l.qty)} {l.product?.uom || ''}{ret.so_reference ? ` · ${ret.so_reference}` : ''}</span>
                {ret.reason ? <span className="rtf-lr">Reason: {ret.reason}</span> : null}
              </span>
              <Chevron />
            </button>
          ))}
        </div>

        {!closed ? (
          <button type="button" className="rtf-track" onClick={() => nav(`/returns/${ret.id}/tracker`)}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#4B3F2F" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" />
            </svg>
            Lihat Tracker RMA
          </button>
        ) : null}
      </div>

      <div className="lts-track" ref={trackRef} aria-hidden="true"><i className="lts-thumb" ref={thumbRef} /></div>

      <div className="rtf-bar">
        <button type="button" className="rtf-save" onClick={() => soon('Simpan perubahan retur')}>Save</button>
      </div>
    </Screen>
  )
}