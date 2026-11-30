// frontend/src/pages/SalesOrderLines.jsx
// Figma "09b Quotation Lines 5" (Order Lines): daftar line Sales Order, dibuka dari tombol Lines (n).
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { getCustomer, getEpicorOrder, getOrder, getQuote } from '../api'
import { Screen } from '../components/ui'
import { useUi } from '../context/UiContext'
import '../styles/customerdetail.css'
import '../styles/salesorder.css'

const rp = (n) => `Rp ${Number(n || 0).toLocaleString('id-ID')}`
const num = (n) => Number(n || 0).toLocaleString('id-ID')

export default function SalesOrderLines() {
  const { id, orderNum } = useParams()
  const isEp = Boolean(orderNum)
  const nav = useNavigate()
  const { showToast } = useUi()
  const [order, setOrder] = useState(null)
  const [customer, setCustomer] = useState(null)
  const [quote, setQuote] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    ; (async () => {
      try {
        if (orderNum) {
          const eo = await getEpicorOrder(orderNum)
          if (!alive) return
          setOrder({
            ...eo,
            lines: eo.lines.map((x) => ({ ...x, id: x.line, qty_pcs: x.qty, product: { part_num: x.part_num, product_group: x.product_group } })),
          })
          setCustomer(eo.customer || null)
          return
        }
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
        if (alive) showToast(e.message || 'Gagal memuat Order Lines', { warn: true })
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => { alive = false }
  }, [id, orderNum, showToast])

  const lines = order?.lines || []
  const productOf = (l) =>
    l.product || quote?.lines?.find((x) => String(x.product_id) === String(l.product_id))?.product || null
  const soon = (t) => showToast(`${t} segera hadir`, { warn: true })

  return (
    <Screen noNav className="cd-page so-page">
      <div className="topbar cd-top">
      <button type="button" className="back" aria-label="Kembali" onClick={() => nav(isEp ? '/orders/epicor/' + orderNum : '/orders/' + id, { replace: true })}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>
        <div className="tt" style={{ flex: 1, minWidth: 0 }}>
          <div>Order Lines</div>
          <div className="tt-sub">{order ? [order.order_number, customer?.name].filter(Boolean).join(' · ') : ''}</div>
        </div>
        <button type="button" className="sl-add" onClick={() => (isEp ? nav('/orders/epicor/' + orderNum + '/lines/new') : soon('Tambah line Sales Order'))}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
          Add
        </button>
      </div>

      <div className="so-scroll">
        {loading ? (
          <div className="loading-center">Memuat…</div>
        ) : !order ? (
          <div className="muted">Sales Order tidak ditemukan</div>
        ) : lines.length === 0 ? (
          <div className="muted">Belum ada line</div>
        ) : (
          lines.map((l, i) => {
            const p = productOf(l)
            return (
              <button key={l.id ?? i} type="button" className="sl-row" onClick={() => nav(isEp ? '/orders/epicor/' + orderNum + '/lines/' + l.id : '/orders/' + id + '/lines/' + l.id)}>
                <span className="sl-no">{i + 1}</span>
                <span className="sl-main">
                  <span className="sl-part">{p?.part_num || l.custom_part_name || `Part #${l.product_id}`}</span>
                  <span className="sl-sub">{p?.product_group ? String(p.product_group).toUpperCase() : ''}</span>
                </span>
                <span className="sl-right">
                  <b>{num(l.qty_pcs ?? l.qty)} {l.uom || 'PCS'}</b>
                  <i className="sl-open">{l.open === false ? 'Closed' : 'Open'}</i>
                </span>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#9C9487" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M9 6l6 6-6 6" />
                </svg>
              </button>
            )
          })
        )}
      </div>

      <div className="sl-total">
        <span>Total ({lines.length} line{lines.length === 1 ? '' : 's'})</span>
        <span>{rp(isEp ? lines.reduce((s, x) => s + Number(x.line_total || 0), 0) : order?.total)}</span>
      </div>
    </Screen>
  )
}