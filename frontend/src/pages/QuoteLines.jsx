// frontend/src/pages/QuoteLines.jsx
// Figma 09b (Quotation Lines): daftar Line, tombol Add, dan bar total. Ketukan pada kartu membuka Line Detail (09c);
// Add membuka Add Line.
import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { getQuote } from '../api'
import { Screen } from '../components/ui'
import { useUi } from '../context/UiContext'
import { fmtIdr } from '../lib/money'
import { useHideBottomNav } from '../lib/useHideBottomNav'
import '../styles/customerdetail.css'
import '../styles/taskpage.css'
import '../styles/quotedetail.css'
import '../styles/quotelines.css'

const nf = (v) => Number(v || 0).toLocaleString('id-ID')
const subOf = (l) => {
  const p = l.product || {}
  return [p.revision ? `Rev ${p.revision}` : null, p.product_group ? String(p.product_group).toUpperCase() : null]
    .filter(Boolean)
    .join(' · ')
}

export default function QuoteLines() {
  useHideBottomNav()
  const { id } = useParams()
  const loc = useLocation()
  const nav = useNavigate()
  const { showToast } = useUi()
  const [quote, setQuote] = useState(null)
  const [loadState, setLoadState] = useState('loading') // loading | ready | missing

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const q = await getQuote(id)
        if (alive) {
          setQuote(q)
          setLoadState(q ? 'ready' : 'missing')
        }
      } catch (e) {
        if (alive) {
          showToast(e.message || 'Gagal memuat Quotation', { warn: true })
          setLoadState('missing')
        }
      }
    })()
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const lines = quote?.lines || []
  const n = lines.length
  const closed = Boolean(quote) && ['WON', 'LOST'].includes(quote.status)
  const leadId = quote?.lead_id ?? quote?.lead?.id
  const number = quote?.epicor_quote_num ?? (leadId ? 10000 + Number(leadId) : quote?.quote_number)
  const who = quote?.customer?.name || quote?.lead?.business_name

  const openEditor = () => nav(`/quotes/${id}/lines/new`, { state: loc.state })
  const openLine = (l) => nav(`/quotes/${id}/lines/${l.id}`, { state: loc.state })

  return (
    <Screen noNav className="cd-page lts-page qd-page qlx-page">
      <div className="topbar cd-top qd-top">
        <button type="button" className="back" aria-label="Kembali" onClick={() => nav(-1)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>
        <div className="tt" style={{ flex: 1, minWidth: 0 }}>
          <div>Quotation Lines</div>
          <div className="tt-sub">{quote ? [number ? `Quote ${number}` : null, who].filter(Boolean).join(' · ') : ''}</div>
        </div>
        {quote ? (
          <button type="button" className="qlx-add" onClick={openEditor} disabled={closed}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
            Add
          </button>
        ) : null}
      </div>

      <div className="cd-scroll">
        {loadState === 'loading' ? (
          <div className="loading-center">Memuat…</div>
        ) : loadState === 'missing' ? (
          <div className="qlx-empty">Quotation tidak ditemukan.</div>
        ) : n === 0 ? (
          <div className="qlx-empty">Belum ada line. Ketuk Add untuk memilih sample yang disetujui.</div>
        ) : (
          lines.map((l, i) => (
            <button key={l.id ?? i} type="button" className="qlx-line" onClick={() => openLine(l)}>
              <span className="qlx-no">{i + 1}</span>
              <span className="qlx-main">
                <span className="qlx-part">{l.product?.part_num || l.description}</span>
                <span className="qlx-sub">{subOf(l)}</span>
              </span>
              <span className="qlx-qty">
                {nf(l.qty_pcs)}
                <br />
                PCS
              </span>
              <span className="qlx-chev" aria-hidden="true">
                <svg width="8" height="12" viewBox="0 0 8 12" fill="none" stroke="#9C9487" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M2 1l5 5-5 5" />
                </svg>
              </span>
            </button>
          ))
        )}
      </div>

      {loadState === 'ready' && quote ? (
        <div className="qlx-total">
          <span>Total ({n} line{n === 1 ? '' : 's'})</span>
          <span>{fmtIdr(quote.total)}</span>
        </div>
      ) : null}
    </Screen>
  )
}