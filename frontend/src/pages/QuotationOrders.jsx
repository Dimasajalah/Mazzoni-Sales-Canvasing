// frontend/src/pages/QuotationOrders.jsx
// Figma "33 Customer Detail Create Opportunity" (tab Orders di detail Quotation).
// Daftar order yang dibuat dari Quote ini; ketuk kartu membuka Sales Order.
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { getCustomer, getLead, getOrder, getQuote, getQuoteEpicorOrders } from '../api'
import { Screen } from '../components/ui'
import { useUi } from '../context/UiContext'
import { useShortScrollThumb } from '../hooks/useShortScrollThumb'
import { listOf } from '../lib/format'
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

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const dstr = (v) => {
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? '-' : `${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`
}
const rp = (n) => `Rp ${Number(n || 0).toLocaleString('id-ID')}`
const CLOSED = ['CLOSED', 'COMPLETED', 'CANCELLED', 'INVOICED']
const isClosed = (o) => CLOSED.includes(String(o.status || '').toUpperCase())

export default function QuotationOrders() {
  const { id } = useParams()
  const nav = useNavigate()
  const { showToast } = useUi()
  const [quote, setQuote] = useState(null)
  const [cname, setCname] = useState('')
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [epOrders, setEpOrders] = useState([])
  const { scrollRef, trackRef, thumbRef } = useShortScrollThumb(`${loading}:${orders.length + epOrders.length}`)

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

        const raw = listOf(q.orders ?? (q.order ? [q.order] : []))
        const full = await Promise.all(
          raw.map((o) => getOrder(o.id).then((d) => ({ ...o, ...d })).catch(() => o)),
        )
        let ep = []
        if (q.epicor_quote_num) {
          ep = (await getQuoteEpicorOrders(id).catch(() => null))?.orders || []
        }
        if (!alive) return
        setCname(name)
        setOrders(full)
        setEpOrders(ep)
      } catch (e) {
        if (alive) showToast(e.message || 'Gagal memuat Orders', { warn: true })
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
    else if (k === 'comp') nav(`/quotes/${id}/competitor`)
  }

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
                        <div className="qsp-h">Orders ({orders.length + epOrders.length})</div>
            {orders.length + epOrders.length === 0 ? (
              <div className="muted">Belum ada order</div>
            ) : (
              <div className="qsp-card">
                {orders.map((o) => {
                  const closed = isClosed(o)
                  return (
                    <button key={o.id} type="button" className="qsp-row" onClick={() => nav(`/orders/${o.id}`, { state: { back: `/quotes/${id}/orders` } })}>
                      <span className="qor-ic">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1F8A4C" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          {TabIc.orders}
                        </svg>
                      </span>
                      <span className="qsp-m">
                        <b>{o.order_number || `Order #${o.id}`}</b>
                        <span>{dstr(o.order_date || o.created_at)} · {rp(o.total)}</span>
                      </span>
                      <em className={`qor-chip ${closed ? 'closed' : 'open'}`}>{closed ? 'Closed' : 'Open'}</em>
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#D6CFC0" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M9 6l6 6-6 6" />
                      </svg>
                    </button>
                  )
                })}
                                {epOrders.map((o) => (
                  <button key={'ep-' + o.order_number} type="button" className="qsp-row" onClick={() => nav('/orders/epicor/' + o.order_number, { state: { back: '/quotes/' + id + '/orders' } })}>
                    <span className="qor-ic">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1F8A4C" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        {TabIc.orders}
                      </svg>
                    </span>
                    <span className="qsp-m">
                      <b>{o.order_number}</b>
                      <span>{dstr(o.order_date)} · {rp(o.total)}</span>
                    </span>
                    <em className={'qor-chip ' + (o.open ? 'open' : 'closed')}>{o.open ? 'Open' : 'Closed'}</em>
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

      <nav className="so-tabs" aria-label="Quotation">
        {TABS.map(([k, label]) => (
          <button key={k} type="button" className={`so-tab${k === 'orders' ? ' on' : ''}`} onClick={() => goTab(k)}>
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