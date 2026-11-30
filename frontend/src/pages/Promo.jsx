//frontend/src/pages/Promo.jsx
import { useEffect, useState } from 'react'
import { getCustomers, getCustomerPromoHistory, getPromos, offerPromo } from '../api'
import { Card, Chips, Screen, TopBar } from '../components/ui'
import { useUi } from '../context/UiContext'
import { fmtDate, listOf } from '../lib/format'

const FILTERS = [
  { value: 'ALL', label: 'Semua' },
  { value: 'discount', label: 'Diskon' },
  { value: 'bundle', label: 'Bundle' },
  { value: 'cashback', label: 'Cashback' },
]

export default function Promo() {
  const [filter, setFilter] = useState('ALL')
  const [items, setItems] = useState([])
  const [customers, setCustomers] = useState([])
  const { showToast, openSheet, closeSheet } = useUi()

  useEffect(() => {
    const params = filter === 'ALL' ? {} : { type: filter }
    getPromos(params)
      .then((d) => setItems(listOf(d)))
      .catch((e) => showToast(e.message, { warn: true }))
    getCustomers({})
      .then((d) => setCustomers(listOf(d)))
      .catch(() => { })
  }, [filter, showToast])

  const offer = (promo) => {
    openSheet('Tawarkan Promo', (
      <OfferForm
        customers={customers}
        onSubmit={async (customerId) => {
          try {
            await offerPromo(promo.id, { customer_id: customerId, promo_id: promo.id })
            closeSheet()
            showToast(`Promo ${promo.promo_code || promo.code} ditawarkan`)
          } catch (e) {
            showToast(e.message, { error: true })
          }
        }}
      />
    ))
  }

  return (
    <Screen>
      <TopBar title="Promo Berlaku" />
      <p className="sub">Penawaran aktif untuk canvassing</p>
      <Chips options={FILTERS} value={filter} onChange={setFilter} />
      {items.map((p) => (
        <Card key={p.id || p.promo_code} style={{ marginBottom: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
            <div>
              <span className="badge" style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}>
                {p.promo_code || p.code}
              </span>
              <div style={{ fontWeight: 800, marginTop: 8 }}>{p.name || p.n}</div>
              <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>
                {p.description || p.m}
              </div>
              <div className="muted" style={{ fontSize: 10, marginTop: 6 }}>
                s/d {p.end_date ? fmtDate(p.end_date) : p.v} · {p.customer_group || p.e || 'Semua'}
              </div>
            </div>
          </div>
          <button type="button" className="btn sm" style={{ marginTop: 12, width: '100%' }} onClick={() => offer(p)}>
            Tawarkan ke Customer
          </button>
        </Card>
      ))}
    </Screen>
  )
}

function OfferForm({ customers, onSubmit }) {
  const [id, setId] = useState(customers[0]?.id || '')
  const [history, setHistory] = useState([])

  useEffect(() => {
    if (!id) return
    getCustomerPromoHistory(id)
      .then((res) => setHistory(Array.isArray(res) ? res : res?.data || []))
      .catch(() => setHistory([]))
  }, [id])

  return (
    <div>
      <div className="field">
        <label>Customer</label>
        <select value={id} onChange={(e) => setId(e.target.value)}>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {history.length > 0 && (
        <div className="muted" style={{ fontSize: 12, marginBottom: 12 }}>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>Riwayat promo ke customer ini:</div>
          {history.map((h) => (
            <div key={h.id}>
              • {h.promo?.name || h.promo?.promo_code} — {new Date(h.offered_at).toLocaleDateString('id-ID')}
            </div>
          ))}
        </div>
      )}

      <button type="button" className="btn" disabled={!id} onClick={() => onSubmit(id)}>
        Kirim Offer
      </button>
    </div>
  )
}
