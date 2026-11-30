// frontend/src/pages/SalesOrderActivity.jsx
// Figma "33 Customer Detail Create Opportunity" (tab Activity): Document Flow satu order.
// Quotation dan Order diisi dari data; Shipment, AR Invoice, dan Cash Receipt tampil "Belum ada"
// (belum tersambung ke data pengiriman, invoice, dan pembayaran).
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { getCustomer, getEpicorFlow, getEpicorTotals, getOrder, getOrderDeposits, getQuote } from '../api'
import { listOf } from '../lib/format'
import { Screen } from '../components/ui'
import { useUi } from '../context/UiContext'
import { useShortScrollThumb } from '../hooks/useShortScrollThumb'
import SoMore from '../components/SoMore'
import { quoteCode } from '../lib/leadCode'
import '../styles/customerdetail.css'
import '../styles/salesorder.css'

const rp = (n) => `Rp ${Number(n || 0).toLocaleString('id-ID')}`
const dmy = (v) => {
  if (!v) return '-'
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return '-'
  return `${d.getUTCDate()}/${d.getUTCMonth() + 1}/${d.getUTCFullYear()}`
}

const TabIc = {
  details: (<><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5M10 13h6M10 17h6" /></>),
  total: (<><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" /></>),
  activity: (<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>),
  more: (<><circle cx="5" cy="12" r="1.4" /><circle cx="12" cy="12" r="1.4" /><circle cx="19" cy="12" r="1.4" /></>),
}
const TABS = [['details', 'Details'], ['total', 'Order Total'], ['activity', 'Activity'], ['more', 'More']]

function Link({ c }) {
  return (
    <div className="ac-lk" aria-hidden="true">
      <i className="t" style={{ background: c }} />
      <b style={{ background: c }} />
      <i className="u" style={{ background: c }} />
    </div>
  )
}

function Doc({ k, title, code, date, amt, foot, tall, mute }) {
  return (
    <div className={`ac-card ${k}${tall ? ' tall' : ''}`}>
      <div className="ac-band">{title}</div>
      <div className="ac-body">
        <div className="ac-code">{code}</div>
        <div className="ac-date">{date}</div>
        <div className={`ac-amt${mute ? ' mute' : ''}`}>{amt}</div>
        {foot ? <div className="ac-foot">{foot}</div> : null}
      </div>
    </div>
  )
}

function LocalActivity() {
  const { id } = useParams()
  const nav = useNavigate()
  const { showToast } = useUi()
  const [order, setOrder] = useState(null)
  const [customer, setCustomer] = useState(null)
  const [quote, setQuote] = useState(null)
  const [loading, setLoading] = useState(true)
  const [more, setMore] = useState(false)
  const [deposits, setDeposits] = useState([])
  const { scrollRef, trackRef, thumbRef } = useShortScrollThumb(`${loading}:${order?.id}`, true)

  useEffect(() => {
    let alive = true
    ; (async () => {
      try {
        const o = await getOrder(id)
        if (!alive) return
        setOrder(o)
        const [c, q] = await Promise.all([
          o.customer ? Promise.resolve(o.customer) : o.customer_id ? getCustomer(o.customer_id).catch(() => null) : Promise.resolve(null),
          o.quote_id ? getQuote(o.quote_id).catch(() => null) : Promise.resolve(null),
        ])
        if (!alive) return
        setCustomer(c)
        setQuote(q)
      } catch (e) {
        if (alive) showToast(e.message || 'Gagal memuat Activity', { warn: true })
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => { alive = false }
  }, [id, showToast])

  useEffect(() => {
    if (!order?.id) return undefined
    let alive = true
    getOrderDeposits(order.id)
      .then((r) => { if (alive) setDeposits(listOf(r)) })
      .catch(() => { })
    return () => { alive = false }
  }, [order?.id])

  const qLines = quote?.lines || []
  const quoteTotal = Number(quote?.total ?? quote?.grand_total ?? qLines.reduce((s, x) => s + Number(x.line_total || 0), 0))
  const qCode = quote ? (quote.lead_id ? quoteCode({ id: quote.lead_id }) : quote.quote_number) : '-'
  const hold = Boolean(customer?.credit_hold)

  const goBack = () => nav('/journey', { state: { chip: 'DISTRIBUTION' }, replace: true })
  const tab = (k) => {
    if (k === 'more') { setMore((v) => !v); return }
    setMore(false)
    if (k === 'details') nav(`/orders/${id}`)
    else if (k === 'total') nav(`/orders/${id}/totals`)
  }

  return (
    <Screen noNav className="cd-page lts-page so-page">
      <div className="topbar cd-top">
        <button type="button" className="back" aria-label="Kembali" onClick={goBack}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>
        <div className="tt" style={{ flex: 1, minWidth: 0 }}>
          <div>{order?.order_number || ''}</div>
          <div className="tt-sub">{customer?.name || ''}</div>
        </div>
        {order ? <span className={`so-chip${hold ? ' hold' : ''}`}>{hold ? 'Hold' : 'Open'}</span> : null}
      </div>

      <div className="cd-scroll so-scroll" ref={scrollRef}>
        {loading ? (
          <div className="loading-center">Memuat…</div>
        ) : !order ? (
          <div className="muted">Sales Order tidak ditemukan</div>
        ) : (
          <>
            <div className="ac-h">Document Flow</div>

            {deposits.map((d) => (
              <div className="ac-dp" key={d.id}>
                <span className="ac-dp-ic">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#0F9B8E" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="2" y="6" width="20" height="12" rx="2" />
                    <circle cx="12" cy="12" r="2.5" />
                  </svg>
                </span>
                <span className="ac-dp-b">
                <span className="ac-dp-c">{d.deposit_number}</span>
                <span className="ac-dp-d">{dmy(d.received_date)}</span>
                <span className="ac-dp-a">{rp(d.balance)}</span>
                </span>
                <span className="ac-dp-chip">Cash Receipt · Unapplied</span>
              </div>
            ))}

            {quote ? (
              <>
                <Doc k="ac-q" title="Quotation" code={qCode} date={dmy(quote.created_at)} amt={rp(quoteTotal)} />
                <Link c="#A9B8EC" />
              </>
            ) : null}

            <Doc
              k="ac-o"
              tall
              title="Order"
              code={order.order_number}
              date={dmy(order.order_date)}
              amt={rp(order.total)}
              foot={(
                <span className="ac-open">
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#1F8A4C" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M8 12.5l3 3 5-6" />
                  </svg>
                  Open
                </span>
              )}
            />
            <Link c="#E3B984" />
            <Doc k="ac-s" tall mute title="Shipment" code="—" date="Belum ada" amt="Rp —" foot="Ready To Invoice · —" />
            <Link c="#D9A6CF" />
            <Doc k="ac-i" tall mute title="AR Invoice" code="—" date="Belum ada" amt="Rp —" foot="Open Invoice · —" />
            <Link c="#8FCFA4" />
            <Doc k="ac-r" tall mute title="Cash Receipt" code="—" date="Belum ada" amt="Rp —" foot="Balance Due · —" />
          </>
        )}
      </div>
      <div className="lts-track" ref={trackRef} aria-hidden="true"><i className="lts-thumb" ref={thumbRef} /></div>

      <nav className="so-tabs" aria-label="Sales Order">
        {TABS.map(([k, label]) => (
          <button key={k} type="button" className={`so-tab${(more ? k === 'more' : k === 'activity') ? ' on' : ''}`} onClick={() => tab(k, label)}>
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {TabIc[k]}
            </svg>
            {label}
          </button>
        ))}
      </nav>
      {more ? <SoMore orderId={id} onClose={() => setMore(false)} /> : null}
    </Screen>
  )
}

// FDD 4.17 B04-B07: Document Flow dari Epicor (Order Explorer). Order Epicor saja.
function EpicorActivity() {
  const { orderNum } = useParams()
  const nav = useNavigate()
  const { showToast } = useUi()
  const [head, setHead] = useState(null)
  const [docs, setDocs] = useState([])
  const [loading, setLoading] = useState(true)
  const [more, setMore] = useState(false)
  const { scrollRef, trackRef, thumbRef } = useShortScrollThumb(`${loading}:${head?.order_number}`, true)

  useEffect(() => {
    let alive = true
    ; (async () => {
      try {
        const [h, f] = await Promise.all([getEpicorTotals(orderNum), getEpicorFlow(orderNum)])
        if (!alive) return
        setHead(h)
        setDocs(f?.docs || [])
      } catch (e) {
        if (alive) showToast(e.message || 'Gagal memuat Activity', { warn: true })
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => { alive = false }
  }, [orderNum, showToast])

  const find = (re) => docs.find((d) => re.test(d.type))
  const quote = find(/quot/i)
  const order = docs.find((d) => /^order$/i.test(d.type))
  const ship = find(/ship/i)
  const inv = find(/invoice/i)
  const rcpt = find(/receipt/i)
  const base = `/orders/epicor/${orderNum}`

  const goBack = () => nav('/journey', { state: { chip: 'DISTRIBUTION' }, replace: true })
  const tab = (k) => {
    if (k === 'more') { setMore((v) => !v); return }
    setMore(false)
    if (k === 'details') nav(base)
    else if (k === 'total') nav(`${base}/totals`)
  }

  return (
    <Screen noNav className="cd-page lts-page so-page">
      <div className="topbar cd-top">
        <button type="button" className="back" aria-label="Kembali" onClick={goBack}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>
        <div className="tt" style={{ flex: 1, minWidth: 0 }}>
          <div>{head?.order_number || ''}</div>
          <div className="tt-sub">{head?.customer_name || ''}</div>
        </div>
        {head ? <span className="so-chip">{head.open ? 'Open' : 'Closed'}</span> : null}
      </div>

      <div className="cd-scroll so-scroll" ref={scrollRef}>
        {loading ? (
          <div className="loading-center">Memuat…</div>
        ) : !head ? (
          <div className="muted">Sales Order tidak ditemukan</div>
        ) : (
          <>
            <div className="ac-h">Document Flow</div>

            {quote ? (
              <>
                <Doc k="ac-q" title="Quotation" code={quote.code} date={dmy(quote.date)} amt={rp(quote.amount)} />
                <Link c="#A9B8EC" />
              </>
            ) : null}

            <Doc
              k="ac-o"
              tall
              title="Order"
              code={order?.code || head.order_number}
              date={dmy(order?.date)}
              amt={rp(order?.amount ?? head.order_total)}
              foot={head.open ? (
                <span className="ac-open">
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#1F8A4C" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M8 12.5l3 3 5-6" />
                  </svg>
                  Open
                </span>
              ) : 'Closed'}
            />
            <Link c="#E3B984" />
            {ship
              ? <Doc k="ac-s" tall title="Shipment" code={ship.code} date={dmy(ship.date)} amt={rp(ship.amount)} />
              : <Doc k="ac-s" tall mute title="Shipment" code="—" date="Belum ada" amt="Rp —" foot="Ready To Invoice · —" />}
            <Link c="#D9A6CF" />
            {inv
              ? <Doc k="ac-i" tall title="AR Invoice" code={inv.code} date={dmy(inv.date)} amt={rp(inv.amount)} />
              : <Doc k="ac-i" tall mute title="AR Invoice" code="—" date="Belum ada" amt="Rp —" foot="Open Invoice · —" />}
            <Link c="#8FCFA4" />
            {rcpt
              ? <Doc k="ac-r" tall title="Cash Receipt" code={rcpt.code} date={dmy(rcpt.date)} amt={rp(rcpt.amount)} />
              : <Doc k="ac-r" tall mute title="Cash Receipt" code="—" date="Belum ada" amt="Rp —" foot="Balance Due · —" />}
          </>
        )}
      </div>
      <div className="lts-track" ref={trackRef} aria-hidden="true"><i className="lts-thumb" ref={thumbRef} /></div>

      <nav className="so-tabs" aria-label="Sales Order">
        {TABS.map(([k, label]) => (
          <button key={k} type="button" className={`so-tab${(more ? k === 'more' : k === 'activity') ? ' on' : ''}`} onClick={() => tab(k)}>
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {TabIc[k]}
            </svg>
            {label}
          </button>
        ))}
      </nav>
      {more ? <SoMore onClose={() => setMore(false)} /> : null}
    </Screen>
  )
}

// Order Epicor memakai komponen Epicor; Order lokal tetap memakai layar lama tanpa perubahan.
export default function SalesOrderActivity() {
  const { orderNum } = useParams()
  return orderNum ? <EpicorActivity /> : <LocalActivity />
}