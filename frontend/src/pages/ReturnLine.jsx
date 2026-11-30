//frontend/src/pages/ReturnLine.jsx
// Line retur (template "35 Return Line"): dibuka dari baris Lines di Form Return, rute /returns/:id/lines/:lineId.
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { getReturn } from '../api'
import { Screen } from '../components/ui'
import { useUi } from '../context/UiContext'
import { storageUrl } from '../lib/storageUrl'
import '../styles/returnform.css'

const CLOSED = ['RMA_ISSUED', 'REJECTED']
const fmtQty = (n) => Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const ChevDown = () => (
  <svg className="rtf-cd" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 9l6 6 6-6" />
  </svg>
)

export default function ReturnLine() {
  const { id, lineId } = useParams()
  const nav = useNavigate()
  const { showToast } = useUi()
  const [ret, setRet] = useState(null)
  const [missing, setMissing] = useState(false)

  useEffect(() => {
    let alive = true
    getReturn(id)
      .then((d) => alive && setRet(d))
      .catch(() => alive && setMissing(true))
    return () => {
      alive = false
    }
  }, [id])

  const soon = (what) => showToast(`${what} menyusul`, { warn: true })
  const back = () => nav(`/returns/${id}/form`)

  const lines = ret?.lines || []
  const idx = lines.findIndex((l) => String(l.id) === String(lineId))
  const line = idx >= 0 ? lines[idx] : null

  if (missing || (ret && !line)) {
    return (
      <Screen noNav>
        <div className="rtf-page" />
        <div className="rtf-empty">Line tidak ditemukan.</div>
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
  const sub = num ? (/^\d+$/.test(String(num)) ? `RMA ${num}` : num) : ret.return_number
  const closed = CLOSED.includes(ret.status)
  const p = line.product || {}
  const photos = ret.attachments || []
  const first = photos[0]
  const firstSrc = first ? first.url || storageUrl(first.path) : ''
  const isImg = first && (/^image\//.test(first.mime || '') || /\.(jpe?g|png|webp|gif)$/i.test(first.filename || first.path || ''))

  return (
    <Screen noNav>
      <div className="rtf-page" />
      <div className="rtf-top">
        <button type="button" className="rtf-back" aria-label="Kembali" onClick={back}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#16222B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>
        <div className="rtf-tt">
          <div className="rtf-t1">Line {idx + 1}</div>
          <div className="rtf-t2">{sub}</div>
        </div>
        <span className={`rtf-pill ${closed ? 'closed' : 'open'}`}>{closed ? 'Closed' : 'Open'}</span>
      </div>

      <div className="rtf-body">
        <div className="rtf-card">
          <div className="rtf-two" style={{ marginBottom: 12 }}>
            <div className="rtf-col">
              <div className="rtf-lbl">
                Line <span className="rtf-auto">AUTO</span>
              </div>
              <div className="rtf-box ro">{idx + 1}</div>
            </div>
            <div className="rtf-col">
              <div className="rtf-lbl">Reason Code *</div>
              <button type="button" className="rtf-box rtf-sel focus" onClick={() => soon('Pilih reason code')}>
                <span className="rtf-selt">{ret.reason || 'Pilih reason'}</span>
                <ChevDown />
              </button>
            </div>
          </div>

          <div className="rtf-lbl">Part Dikembalikan *</div>
          <button type="button" className="rtf-box rtf-part ro" onClick={() => soon('Pilih part')}>
            <span className="rtf-pic">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#C0272F" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" />
                <path d="M4 7.5l8 4.5 8-4.5M12 12v9" />
              </svg>
            </span>
            <span className="rtf-pm">
              <span className="rtf-pn">{p.part_num || '-'}</span>
              <span className="rtf-pd">{p.description || ''}</span>
            </span>
            <ChevDown />
          </button>

          <div className="rtf-two" style={{ margin: '12px 0' }}>
            <div className="rtf-col">
              <div className="rtf-lbl">Quantity *</div>
              <button type="button" className="rtf-box rtf-qty" onClick={() => soon('Ubah quantity')}>{fmtQty(line.qty)}</button>
            </div>
            <div className="rtf-col">
              <div className="rtf-lbl">UOM</div>
              <div className="rtf-box rtf-sel ro">
                <span className="rtf-uom">{p.uom || '-'}</span>
                <ChevDown />
              </div>
            </div>
          </div>

          <div className="rtf-lbl">Ship To Contact</div>
          <button type="button" className="rtf-box rtf-sel" onClick={() => soon('Pilih ship to contact')}>
            <span className="rtf-who">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#6B7280" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="8" r="3.5" />
                <path d="M5 20a7 7 0 0114 0" />
              </svg>
              {ret.customer?.name || '-'}
            </span>
            <ChevDown />
          </button>
        </div>

        <div className="rtf-card">
          <div className="rtf-lbl">RMA Comment</div>
          <div className="rtf-area">{ret.condition_notes || ' '}</div>
        </div>

        <div className="rtf-card">
          <div className="rtf-lhead">
            <span className="rtf-lbl" style={{ margin: 0 }}>Foto Bukti Retur *</span>
            <span className="rtf-cnt">{photos.length} foto</span>
          </div>
          <div className="rtf-photo">
            <div className="rtf-thumb">
              {first && isImg ? <img src={firstSrc} alt={first.filename || 'Foto retur'} /> : null}
              {first ? (
                <>
                  <span className="rtf-zoom">
                    <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round">
                      <path d="M4 10V4h6M20 14v6h-6" />
                    </svg>
                  </span>
                  <span className="rtf-fname">{first.filename}</span>
                </>
              ) : null}
            </div>
            <div className="rtf-pbtns">
              <button type="button" className="rtf-pbtn blue" onClick={() => soon('Ambil foto')}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#1E4FD6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 8h4l2-3h6l2 3h4v11H3z" />
                  <circle cx="12" cy="13" r="3.5" />
                </svg>
                Ambil Foto Lagi
              </button>
              <button type="button" className="rtf-pbtn" onClick={() => soon('Pilih dari galeri')}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#6B7280" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="3" width="18" height="18" rx="3" />
                  <circle cx="9" cy="9" r="1.6" />
                  <path d="M4 18l5-5 4 4 3-3 4 4" />
                </svg>
                Pilih dari Galeri
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="rtf-bar">
        <button type="button" className="rtf-save" onClick={() => soon('Simpan line')}>Save</button>
      </div>
    </Screen>
  )
}