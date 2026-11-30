// frontend/src/components/SoMore.jsx
// Figma "33 Customer Detail Create Opportunity" (tab More): menu kecil di atas tab bar Sales Order.
// Mengambil order, customer, dan quote sendiri saat dibuka.
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { getCustomer, getEpicorOrderLinks, getOrder, getQuote } from '../api'
import { useUi } from '../context/UiContext'
import { quoteCode } from '../lib/leadCode'

export default function SoMore({ orderId, onClose }) {
  const nav = useNavigate()
  const { orderNum } = useParams()
  const { showToast } = useUi()
  const [customer, setCustomer] = useState(null)
  const [quote, setQuote] = useState(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let alive = true
      ; (async () => {
        try {
          if (orderNum && !orderId) {
            const l = await getEpicorOrderLinks(orderNum)
            if (!alive) return
            setCustomer(l.customer || null)
            setQuote(l.quote || null)
            return
          }
          const o = await getOrder(orderId)
          const [c, q] = await Promise.all([
            o.customer ? Promise.resolve(o.customer) : o.customer_id ? getCustomer(o.customer_id).catch(() => null) : Promise.resolve(null),
            o.quote_id ? getQuote(o.quote_id).catch(() => null) : Promise.resolve(null),
          ])
          if (!alive) return
          setCustomer(c)
          setQuote(q)
        } catch (e) {
          // menu tetap tampil; baris yang diketuk memberi tahu data belum siap
        } finally {
          if (alive) setReady(true)
        }
      })()
    return () => { alive = false }
  }, [orderId, orderNum])

  const qCode = quote ? (quote.lead_id ? quoteCode({ id: quote.lead_id }) : quote.quote_number) : ''

  const go = (target, path) => {
    if (!target) {
      showToast(ready ? 'Data belum tersedia' : 'Data belum siap', { warn: true })
      return
    }
    onClose()
    nav(path)
  }

  return (
    <div className="mo-ov" onClick={onClose}>
      <div className="mo-card" role="menu" aria-label="More" onClick={(e) => e.stopPropagation()}>
        <div className="mo-h">More</div>

        <button type="button" className="mo-row" onClick={() => go(customer, `/customers/${customer?.id}`)}>
          <span className="mo-ic cu">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#D1283F" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="8" r="3.5" />
              <path d="M5 20c0-3.5 3-6 7-6s7 2.5 7 6" />
            </svg>
          </span>
          <span className="mo-t">
            <b>Customer</b>
            <i>{customer?.name || '-'}</i>
          </span>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#D6CFC0" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 6l6 6-6 6" />
          </svg>
        </button>

        <button type="button" className="mo-row" onClick={() => go(true, orderNum && !orderId && quote ? '/quotes/' + quote.id : '/quotes')}>
          <span className="mo-ic qu">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#1E4FD6" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M7 3h7l4 4v14H7z" />
              <path d="M14 3v4h4M10 12h5M10 16h5" />
            </svg>
          </span>
          <span className="mo-t">
            <b>Quotation</b>
            <i>{qCode || '-'}</i>
          </span>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#D6CFC0" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 6l6 6-6 6" />
          </svg>
        </button>
      </div>
    </div>
  )
}