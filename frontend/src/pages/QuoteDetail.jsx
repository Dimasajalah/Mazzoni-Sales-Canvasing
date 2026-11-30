// frontend/src/pages/QuoteDetail.jsx
// Figma hal. 33 (Quotation): header QUO, kartu customer, lalu kartu Quote (QuoteCards), dan tab bawah.
// Tab Competitor dan Orders sementara membuka halaman Quotation lama (/quotes/:id/old) sampai template tab itu ada.
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { getLead, getQuote } from '../api'
import QuoteCards from '../components/QuoteCards'
import { Screen } from '../components/ui'
import { useUi } from '../context/UiContext'
import { useShortScrollThumb } from '../hooks/useShortScrollThumb'
import { quoteNo } from '../lib/leadCode'
import '../styles/customerdetail.css'
import '../styles/taskpage.css'
import '../styles/journeytaskinfo.css'
import '../styles/quotedetail.css'

const PILL = {
  DRAFT: ['Draft', '#0D9488'],
  QUOTED: ['Quoted', '#1E4FD6'],
  WON: ['Win', '#0D9488'],
  LOST: ['Lost', '#D1283F'],
}

const TabIcon = ({ k }) => {
  const p = { width: 19, height: 19, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }
  if (k === 'details') return <svg {...p}><path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z" /><path d="M14 3v5h5M9 13h6M9 17h6" /></svg>
  if (k === 'sales') return <svg {...p}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0116 0" /></svg>
  if (k === 'comp') return <svg {...p}><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="4" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3" /></svg>
  return <svg {...p}><circle cx="9" cy="20" r="1.5" /><circle cx="18" cy="20" r="1.5" /><path d="M2 3h3l2.5 12.5h11L21 7H6" /></svg>
}

export default function QuoteDetail() {
  const { id } = useParams()
  const nav = useNavigate()
  const { showToast } = useUi()
  const [quote, setQuote] = useState(null)
  const [lead, setLead] = useState(null)
  const [state, setState] = useState('loading') // loading | ready | missing
  const { scrollRef, trackRef, thumbRef } = useShortScrollThumb(`${state}:${quote?.id}`)

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const q = await getQuote(id)
        if (!alive) return
        if (!q) { setState('missing'); return }
        setQuote(q)
        setState('ready')
        if (q.lead_id) getLead(q.lead_id).then((l) => { if (alive) setLead(l) }).catch(() => {})
      } catch (e) {
        if (alive) { showToast(e.message || 'Gagal memuat Quotation', { warn: true }); setState('missing') }
      }
    })()
    return () => { alive = false }
  }, [id, showToast])

  const code = quote ? quoteNo(quote) : ''
  const who = quote?.customer?.name || lead?.business_name || quote?.lead?.business_name || ''
  const pill = PILL[quote?.status] || PILL.DRAFT

  const goBack = () => {
    if (window.history.state?.idx > 0) nav(-1)
    else nav(quote?.lead_id ? `/leads/${quote.lead_id}/task` : '/quotes', { replace: true })
  }

  const tabs = [
    { k: 'details', label: 'Details', on: true },
    { k: 'sales', label: 'Salesperson', go: () => nav(`/quotes/${id}/salesperson`) },
    { k: 'comp', label: 'Competitor', go: () => nav(`/quotes/${id}/competitor`) },
    { k: 'orders', label: 'Orders', go: () => nav(`/quotes/${id}/orders`) },
  ]

  return (
    <Screen noNav className="cd-page lts-page qd-page">
      <div className="topbar cd-top qd-top">
        <button type="button" className="back" aria-label="Kembali" onClick={goBack}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
        </button>
        <div className="tt" style={{ flex: 1, minWidth: 0 }}>
          <div>{code}</div>
          <div className="tt-sub">{who}</div>
        </div>
        {quote && <span className="qd-pill" style={{ background: pill[1] }}>{pill[0]}</span>}
      </div>

      <div className="cd-scroll" ref={scrollRef}>
        {state === 'loading' ? (
          <div className="loading-center">Memuat…</div>
        ) : state === 'missing' || !quote ? (
          <div className="muted">Quotation tidak ditemukan</div>
        ) : (
          <>
            <QuoteCards quote={quote} lead={lead} onSaved={setQuote} />
          </>
        )}
      </div>

      <div className="lts-track" ref={trackRef} aria-hidden="true"><i className="lts-thumb" ref={thumbRef} /></div>
      <div className="qd-tabs">
        {tabs.map((t) => (
          <button key={t.k} type="button" className={`qd-tab${t.on ? ' on' : ''}`} disabled={t.off} onClick={t.go}>
            <TabIcon k={t.k} />
            {t.label}
          </button>
        ))}
      </div>
    </Screen>
  )
}