// frontend/src/pages/QuotationCompetitor.jsx
// Figma "33 Customer Detail Create Opportunity" (tab Competitor di detail Quotation).
// Daftar competitor Quote; halaman Competitor Master belum ada.
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { getCompetitors, getCustomer, getLead, getQuote } from '../api'
import { Screen } from '../components/ui'
import { useUi } from '../context/UiContext'
import { useShortScrollThumb } from '../hooks/useShortScrollThumb'
import { initials, listOf } from '../lib/format'
import { quoteNo } from '../lib/leadCode'
import '../styles/customerdetail.css'
import '../styles/salesorder.css'

const TabIc = {
  details: (<><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5M10 13h6M10 17h6" /></>),
  sales: (<><circle cx="12" cy="8" r="3.5" /><path d="M5 20c0-3.5 3-6 7-6s7 2.5 7 6" /></>),
  comp: (
    <>
      <polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5" />
      <line x1="13" y1="19" x2="19" y2="13" />
      <line x1="16" y1="16" x2="20" y2="20" />
      <line x1="19" y1="21" x2="21" y2="19" />
      <polyline points="14.5 6.5 18 3 21 3 21 6 17.5 9.5" />
      <line x1="5" y1="14" x2="9" y2="18" />
      <line x1="7" y1="17" x2="4" y2="20" />
      <line x1="3" y1="19" x2="5" y2="21" />
    </>
  ),
  orders: (<><path d="M3 4h2l2.4 11h10.2l2-8H6.2" /><circle cx="9" cy="19.5" r="1.3" /><circle cx="18" cy="19.5" r="1.3" /></>),
}
const TABS = [['details', 'Details'], ['sales', 'Salesperson'], ['comp', 'Competitor'], ['orders', 'Orders']]
const STATUS = { DRAFT: ['Draft', 'draft'], WON: ['Win', 'win'], LOST: ['Lose', 'lose'] }

export default function QuotationCompetitor() {
  const { id } = useParams()
  const nav = useNavigate()
  const { showToast } = useUi()
  const [quote, setQuote] = useState(null)
  const [cname, setCname] = useState('')
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const { scrollRef, trackRef, thumbRef } = useShortScrollThumb(`${loading}:${items.length}`)

  useEffect(() => {
    let alive = true
    ; (async () => {
      try {
        const q = await getQuote(id)
        if (!alive) return
        setQuote(q)

        let name = q.customer?.name || q.lead?.business_name || q.customer_name || ''
        if (!name) {
          const r = q.customer_id
            ? await getCustomer(q.customer_id).catch(() => null)
            : q.lead_id ? await getLead(q.lead_id).catch(() => null) : null
          name = r?.name || r?.business_name || ''
        }

        const rows = listOf(q.competitors ?? q.quote_competitors ?? [])
        const master = new Map(listOf(await getCompetitors().catch(() => [])).map((m) => [String(m.id), m]))
        const list = rows.map((r) => {
          const cid = r.competitor_id ?? r.competitor?.id ?? r.id
          const x = { ...(master.get(String(cid)) || {}), ...(r.competitor || {}), ...r }
          return {
            id: cid,
            name: x.name || x.company_name || `Competitor #${cid}`,
            email: x.email || x.contact_email || '',
            prime: Boolean(x.is_prime ?? x.prime ?? x.pivot?.is_prime),
          }
        })
        if (!alive) return
        setCname(name)
        setItems(list)
      } catch (e) {
        if (alive) showToast(e.message || 'Gagal memuat Competitor', { warn: true })
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => { alive = false }
  }, [id, showToast])

  const code = quote
  ? String(quoteNo(quote)).replace(/^QUO-/, '')
    : ''
  const [stText, stKey] = STATUS[String(quote?.status || '').toUpperCase()] || ['Open', 'open']

  const goTab = (k) => {
    if (k === 'details') nav(`/quotes/${id}`)
    else if (k === 'sales') nav(`/quotes/${id}/salesperson`)
      else if (k === 'orders') nav('/quotes/' + id + '/orders')
  }
  const master = () => nav(`/quotes/${id}/competitor-master`)

  return (
    <Screen noNav className="cd-page lts-page so-page">
      <div className="topbar cd-top">
        <button type="button" className="back" aria-label="Kembali" onClick={() => nav('/quotes', { replace: true })}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>
        <div className="tt" style={{ flex: 1, minWidth: 0 }}>
          <div>{code}</div>
          <div className="tt-sub">{cname}</div>
        </div>
        {quote ? <span className={`qsp-chip ${stKey}`}>{stText}</span> : null}
      </div>

      <div className="cd-scroll so-scroll" ref={scrollRef}>
        {loading ? (
          <div className="loading-center">Memuat…</div>
        ) : !quote ? (
          <div className="muted">Quotation tidak ditemukan</div>
        ) : (
          <>
            <div className="qsp-h">Competitor ({items.length})</div>
            {items.length === 0 ? (
              <div className="muted">Belum ada competitor</div>
            ) : (
              <div className="qsp-card">
                {items.map((c) => (
                                    <button key={c.id} type="button" className="qsp-row" onClick={() => nav(`/quotes/${id}/competitor-master/${c.id}`, { state: { back: `/quotes/${id}/competitor` } })}>
                    <span className="qsp-av r">{initials(c.name)}</span>
                    <span className="qsp-m">
                      <b>{c.name}</b>
                      <span>{c.prime ? 'Prime Competitor' : 'Competitor'}{c.email ? ` · ${c.email}` : ''}</span>
                    </span>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#D6CFC0" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M9 6l6 6-6 6" />
                    </svg>
                  </button>
                ))}
              </div>
            )}
            <div className="ol-pad" aria-hidden="true" />
          </>
        )}
      </div>
      <div className="lts-track" ref={trackRef} aria-hidden="true"><i className="lts-thumb" ref={thumbRef} /></div>

      <button type="button" className="ol-fab qcp-fab" aria-label="Tambah competitor" onClick={master}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>

      <nav className="so-tabs" aria-label="Quotation">
        {TABS.map(([k, label]) => (
          <button key={k} type="button" className={`so-tab${k === 'comp' ? ' on' : ''}`} onClick={() => goTab(k)}>
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {TabIc[k]}
            </svg>
            {label}
          </button>
        ))}
      </nav>
    </Screen>
  )
}