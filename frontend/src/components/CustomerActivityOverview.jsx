// frontend/src/components/CustomerActivityOverview.jsx
// Figma "28 Customer Activity": kartu kredit, Value Claim / Bank Guarantee, langkah journey
// (Quote, Order, Packing Slip, Invoice, Payment) dan daftar Quote. Komponen terpisah supaya
// isi lama tab Activity di CustomerDetail.jsx tidak diubah.
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getCustomerActivitySummary, getCustomerCases, getCustomerInvoices, getCustomerOrders, getCustomerPayments, getCustomerRma, getCustomerShipments, getEpicorFlow, getQuoteEpicorOrders } from '../api'
import { useUi } from '../context/UiContext'
import { quoteCode } from '../lib/leadCode'
import '../styles/customeractivity.css'

const rp = (n) => 'Rp ' + Number(n || 0).toLocaleString('id-ID', { maximumFractionDigits: 0 })

const dmy = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || '')
  return m ? m[3] + '/' + m[2] + '/' + m[1] : ''
}

const STEPS = [
  ['quote', 'Quote'],
  ['order', 'Order'],
  ['packing', 'Packing Slip'],
  ['invoice', 'Invoice'],
  ['payment', 'Payment'],
  ['rma', 'RMA'],
  ['case', 'Case'],
]

function chipOf(q) {
  if (q.order_number) return { label: 'Won · Ordered', cls: 'won' }
  const st = String(q.status || '').toUpperCase()
  if (st === 'WON' || st === 'ORDERED') return { label: 'Won · Ordered', cls: 'won' }
  if (q.quoted) return { label: 'Quoted', cls: 'quoted' }
  const t = String(q.status || 'Draft').toLowerCase()
  return { label: t.charAt(0).toUpperCase() + t.slice(1), cls: 'draft' }
}

export default function CustomerActivityOverview({ customer }) {
  const nav = useNavigate()
  const { showToast } = useUi()
  const [sum, setSum] = useState({ loaded: false, counts: {}, quotes: [] })
  const [ords, setOrds] = useState({})
  const [step, setStep] = useState('quote')
  const [flows, setFlows] = useState({})
  const [localOrders, setLocalOrders] = useState([])
  const [ships, setShips] = useState({ loaded: false, list: [] })
  const [invs, setInvs] = useState({ loaded: false, list: [] })
  const [pays, setPays] = useState({ loaded: false, list: [] })
  const [rmas, setRmas] = useState({ loaded: false, list: [] })
  const [cases, setCases] = useState({ loaded: false, list: [] })
  const stepsRef = useRef(null)
  const dragRef = useRef({ down: false, x: 0, left: 0, moved: false })

  useEffect(() => {
    let alive = true
    getCustomerActivitySummary(customer.id)
      .then((r) => { if (alive) setSum({ loaded: true, counts: r?.counts || {}, quotes: r?.quotes || [] }) })
      .catch((e) => {
        if (alive) {
          showToast(e.message || 'Gagal memuat ringkasan aktivitas', { warn: true })
          setSum((x) => ({ ...x, loaded: true }))
        }
      })
    return () => { alive = false }
  }, [customer.id, showToast])

  // Order lokal (tabel sales_orders) milik customer ini.
  useEffect(() => {
    let alive = true
    getCustomerOrders(customer.id)
      .then((r) => { if (alive) setLocalOrders(r?.orders || []) })
      .catch(() => { if (alive) setLocalOrders([]) })
    return () => { alive = false }
  }, [customer.id])

  // Packing Slip (tabel shipments) milik customer ini, lewat order lokalnya.
  useEffect(() => {
    let alive = true
    getCustomerShipments(customer.id)
      .then((r) => { if (alive) setShips({ loaded: true, list: r?.shipments || [] }) })
      .catch(() => { if (alive) setShips({ loaded: true, list: [] }) })
    return () => { alive = false }
  }, [customer.id])

  // Invoice (tabel invoices) milik customer ini.
  useEffect(() => {
    let alive = true
    getCustomerInvoices(customer.id)
      .then((r) => { if (alive) setInvs({ loaded: true, list: r?.invoices || [] }) })
      .catch(() => { if (alive) setInvs({ loaded: true, list: [] }) })
    return () => { alive = false }
  }, [customer.id])

  // Payment / Cash Receipt (tabel payments) milik customer ini.
  useEffect(() => {
    let alive = true
    getCustomerPayments(customer.id)
      .then((r) => { if (alive) setPays({ loaded: true, list: r?.payments || [] }) })
      .catch(() => { if (alive) setPays({ loaded: true, list: [] }) })
    return () => { alive = false }
  }, [customer.id])

  // RMA (tabel rma) milik customer ini.
  useEffect(() => {
    let alive = true
    getCustomerRma(customer.id)
      .then((r) => { if (alive) setRmas({ loaded: true, list: r?.rma || [] }) })
      .catch(() => { if (alive) setRmas({ loaded: true, list: [] }) })
    return () => { alive = false }
  }, [customer.id])

  // Case (tabel customer_cases) milik customer ini.
  useEffect(() => {
    let alive = true
    getCustomerCases(customer.id)
      .then((r) => { if (alive) setCases({ loaded: true, list: r?.cases || [] }) })
      .catch(() => { if (alive) setCases({ loaded: true, list: [] }) })
    return () => { alive = false }
  }, [customer.id])

  // Order Epicor per Quote diambil setelah daftar tampil (Epicor kadang lambat), tanpa menahan daftar.
  useEffect(() => {
    let alive = true
    sum.quotes.slice(0, 8).forEach((q) => {
      getQuoteEpicorOrders(q.id)
        .then((r) => { if (alive) setOrds((o) => ({ ...o, [q.id]: r?.orders || [] })) })
        .catch(() => { if (alive) setOrds((o) => ({ ...o, [q.id]: [] })) })
    })
    return () => { alive = false }
  }, [sum.quotes])

  // Daftar Order Epicor milik customer ini (dari Quote-nya), terbaru di atas.
  const orderList = Object.entries(ords)
    .flatMap(([qid, l]) => l.map((o) => ({ ...o, quote_id: qid })))
    .sort((a, b) => Number(b.order_number) - Number(a.order_number))

  // Gabungan order lokal + Epicor untuk daftar langkah Order, terbaru di atas.
  const allOrders = [
    ...localOrders.map((o) => ({ key: 'L' + o.id, ep: false, title: o.order_number || 'Order ' + o.id, total: o.total, open: !!o.open, date: o.order_date || '', go: '/orders/' + o.id })),
    ...orderList.map((o) => ({ key: 'E' + o.order_number, ep: true, num: o.order_number, title: 'Sales Order ' + o.order_number, total: o.total, open: !!o.open, date: String(o.order_date || '').slice(0, 10), go: '/orders/epicor/' + o.order_number })),
  ].sort((a, b) => String(b.date).localeCompare(String(a.date)))

  // Packing Slip / Invoice per order diambil dari Document Flow Epicor hanya saat tab Order dibuka.
  useEffect(() => {
    if (step !== 'order') return undefined
    let alive = true
    orderList.forEach((o) => {
      if (flows[o.order_number]) return
      getEpicorFlow(o.order_number)
        .then((f) => { if (alive) setFlows((x) => ({ ...x, [o.order_number]: f?.docs || [] })) })
        .catch(() => { if (alive) setFlows((x) => ({ ...x, [o.order_number]: [] })) })
    })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, ords])

  const epTotal = Object.values(ords).reduce((a, l) => a + l.length, 0)
  const orderCount = sum.counts.order != null ? sum.counts.order + epTotal : (epTotal > 0 ? epTotal : null)

  const limit = Number(customer.credit_limit) || 0
  const used = Number(customer.credit_total) || 0
  const remain = Math.max(0, limit - used)
  const usedPct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0
  const hold = !!customer.credit_hold
  const hasBg = customer.bank_guarantee != null && customer.bank_guarantee !== ''
  const hasClaim = customer.claim_balance != null && customer.claim_balance !== ''
  const caseInvs = [...new Set(cases.list.filter((c) => String(c.status || '').toUpperCase() === 'OPEN' && c.invoice_number).map((c) => c.invoice_number))]

  // Geser baris langkah dengan mouse (di ponsel sudah bisa digeser dengan jari).
  const onDragDown = (e) => {
    if (e.pointerType !== 'mouse' || !stepsRef.current) return
    dragRef.current = { down: true, x: e.clientX, left: stepsRef.current.scrollLeft, moved: false }
  }
  const onDragMove = (e) => {
    const d = dragRef.current
    if (!d.down || !stepsRef.current) return
    const dx = e.clientX - d.x
    if (Math.abs(dx) > 5) d.moved = true
    if (d.moved) stepsRef.current.scrollLeft = d.left - dx
  }
  const onDragEnd = () => { dragRef.current.down = false }
  const onDragClick = (e) => {
    if (dragRef.current.moved) {
      e.preventDefault()
      e.stopPropagation()
      dragRef.current.moved = false
    }
  }

  const pick = (k) => {
    setStep(k)
  }

  return (
    <div className="cav">
      <div className="cav-credit">
        <div className="cav-credit-top">
          <div>
            <div className="cav-lbl">Sisa Credit Limit</div>
            <div className="cav-big">{rp(remain)}</div>
          </div>
          {hold ? (
            <span className="cav-hold">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="5" y="11" width="14" height="9" rx="2" />
                <path d="M8 11V8a4 4 0 018 0v3" />
              </svg>
              Credit Hold
            </span>
          ) : null}
        </div>
        <div className="cav-bar"><i style={{ width: usedPct + '%' }} /></div>
        <div className="cav-bar-l">
          <span>{'Terpakai ' + usedPct + '%'}</span>
          <span>{'Sisa ' + (100 - usedPct) + '%'}</span>
        </div>
        <div className="cav-two">
          <div>
            <div className="cav-lbl sm">Credit Limit</div>
            <div className="cav-val">{rp(limit)}</div>
          </div>
          <div className="cav-div" />
          <div>
            <div className="cav-lbl sm">Total Kredit (Outstanding)</div>
            <div className="cav-val">{rp(used)}</div>
          </div>
        </div>
      </div>

      {hold ? (
        <div className="cav-hold-h">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#C0272F" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 3l10 18H2z" />
            <path d="M12 10v5M12 18h.01" />
          </svg>
          Customer Credit Hold
        </div>
      ) : null}

      <div className="cav-boxes">
        <div className="cav-box">
          <span className="cav-box-ic claim">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#1F8A4C" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3" y="6" width="18" height="12" rx="2" />
            </svg>
          </span>
          <span className="cav-box-t">Value Claim</span>
          <b className="cav-box-v claim">{hasClaim ? rp(customer.claim_balance) : '—'}</b>
        </div>
        <div className="cav-box">
          <span className="cav-box-ic bg">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#1E4FD6" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
            </svg>
          </span>
          <span className="cav-box-t">Bank Guarantee</span>
          <b className="cav-box-v bg">{hasBg ? rp(customer.bank_guarantee) : '—'}</b>
        </div>
      </div>

      <div className="cav-steps" ref={stepsRef} onPointerDown={onDragDown} onPointerMove={onDragMove} onPointerUp={onDragEnd} onPointerLeave={onDragEnd} onClickCapture={onDragClick}>
        <i className="cav-steps-line" aria-hidden="true" />
        {STEPS.map(([k, label]) => {
          const n = k === 'order' ? orderCount : k === 'packing' ? (ships.loaded ? ships.list.length : null) : k === 'invoice' ? (invs.loaded ? invs.list.length : null) : k === 'payment' ? (pays.loaded ? pays.list.length : null) : k === 'rma' ? (rmas.loaded ? rmas.list.length : null) : k === 'case' ? (cases.loaded ? cases.list.length : null) : (sum.counts ? sum.counts[k] : null)
          return (
            <button key={k} type="button" className={'cav-step' + (k === step ? ' on' : '')} onClick={(e) => { pick(k); if (e.currentTarget.scrollIntoView) e.currentTarget.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }) }}>
              <span className="cav-step-c">{sum.loaded && n != null ? n : '–'}</span>
              <span className="cav-step-l">{label}</span>
            </button>
          )
        })}
      </div>
      <div className="cav-dots" aria-hidden="true">
        <i className="on" />
        <i />
        <i />
      </div>

      {step === 'invoice' && caseInvs.length > 0 ? (
        <div className="cav-casebar">
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="#6D3FD1" strokeWidth="1.34" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="7" cy="7" r="5.25" />
            <path d="M7 4.2v3.2M7 9.6v.01" />
          </svg>
          <span>{caseInvs.length + ' invoice have case · INV ' + caseInvs[0]}</span>
          <button type="button" onClick={() => setStep('case')}>Lihat</button>
        </div>
      ) : null}

      <div className="cav-list">
        {!sum.loaded ? (
          <div className="loading-center">Memuat…</div>
        ) : step === 'rma' ? (
          rmas.list.length === 0 ? (
            <div className="cav-empty">Belum ada RMA untuk customer ini</div>
          ) : (
            rmas.list.map((m) => {
              const q = Number(m.qty || 0).toLocaleString('id-ID', { maximumFractionDigits: 2 })
              const line1 = [[m.part_number, m.part_description].filter(Boolean).join(' '), q + (m.uom ? ' ' + m.uom : '')].filter(Boolean).join(' · ')
              const line2 = [m.so_ref, m.invoice_number ? 'Inv ' + m.invoice_number : '', m.reason, m.disposition ? 'Disposisi: ' + m.disposition : '', m.qc_name ? 'QC ' + m.qc_name : '']
                .filter(Boolean)
                .join(' · ')
              const open = String(m.status || '').toUpperCase() === 'OPEN'
              return (
                <button key={m.id} type="button" className="cav-q" onClick={() => showToast('Detail RMA segera hadir', { warn: true })}>
                  <span className="cav-q-m">
                    <b>{'RMA ' + m.id}</b>
                    {line1 ? <small>{line1}</small> : null}
                    {line2 ? <small>{line2}</small> : null}
                  </span>
                  <span className="cav-q-r">
                    <b>{dmy(m.rma_date)}</b>
                    <em className={'cav-chip ' + (open ? 'won' : 'draft')}>{open ? 'Open' : 'Closed'}</em>
                  </span>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#C9C2B3" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M9 6l6 6-6 6" />
                  </svg>
                </button>
              )
            })
          )
        ) : step === 'case' ? (
          cases.list.length === 0 ? (
            <div className="cav-empty">Belum ada Case untuk customer ini</div>
          ) : (
            cases.list.map((c) => {
              const line2 = [c.invoice_number ? 'Inv ' + c.invoice_number : '', dmy(c.case_date)].filter(Boolean).join(' · ')
              const open = String(c.status || '').toUpperCase() === 'OPEN'
              return (
                <button key={c.id} type="button" className="cav-q" onClick={() => showToast('Detail Case segera hadir', { warn: true })}>
                  <span className="cav-q-m">
                    <b>{'Case ' + c.id}</b>
                    {c.title ? <small>{c.title}</small> : null}
                    {line2 ? <small>{line2}</small> : null}
                  </span>
                  <span className="cav-q-r">
                    <em className={'cav-chip ' + (open ? 'red' : 'draft')}>{open ? 'Open' : 'Closed'}</em>
                  </span>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#C9C2B3" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M9 6l6 6-6 6" />
                  </svg>
                </button>
              )
            })
          )
        ) : step === 'payment' ? (
          pays.list.length === 0 ? (
            <div className="cav-empty">Belum ada Payment untuk customer ini</div>
          ) : (
            pays.list.map((p) => {
              const mth = String(p.method || '')
              const mLabel = mth ? mth.charAt(0).toUpperCase() + mth.slice(1).toLowerCase() : ''
              const line2 = p.notes || [mLabel, p.invoice_number ? 'untuk INV ' + p.invoice_number : ''].filter(Boolean).join(' · ')
              return (
                <button key={p.id} type="button" className="cav-q" onClick={() => showToast('Detail pembayaran segera hadir', { warn: true })}>
                  <span className="cav-q-m">
                    <b>{'Cash Receipt ' + p.id}</b>
                    {line2 ? <small>{line2}</small> : null}
                    <small>{dmy(p.payment_date)}</small>
                  </span>
                  <span className="cav-q-r">
                    <b className="green">{rp(p.amount)}</b>
                    <em className="cav-chip won">Posted</em>
                  </span>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#C9C2B3" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M9 6l6 6-6 6" />
                  </svg>
                </button>
              )
            })
          )
        ) : step === 'invoice' ? (
          invs.list.length === 0 ? (
            <div className="cav-empty">Belum ada Invoice untuk customer ini</div>
          ) : (
            invs.list.map((v) => {
              const line2 = [
                dmy(v.invoice_date),
                v.order_number ? 'Order ' + v.order_number + (v.packing_slip ? ' · PS ' + v.packing_slip : '') : 'Legal No. ' + v.invoice_number,
              ]
                .filter(Boolean)
                .join(' · ')
              return (
                <button
                  key={v.id}
                  type="button"
                  className="cav-q"
                  onClick={() => (v.order_id ? nav('/orders/' + v.order_id) : showToast('Detail invoice segera hadir', { warn: true }))}
                >
                  <span className="cav-q-m">
                    <b>{'INV ' + v.invoice_number}</b>
                    {line2 ? <small>{line2}</small> : null}
                  </span>
                  <span className="cav-q-r">
                    <b className={v.balance > 0 ? 'red' : ''}>{rp(v.invoice_amount)}</b>
                  </span>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#C9C2B3" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M9 6l6 6-6 6" />
                  </svg>
                </button>
              )
            })
          )
        ) : step === 'packing' ? (
          ships.list.length === 0 ? (
            <div className="cav-empty">Belum ada Packing Slip untuk customer ini</div>
          ) : (
            ships.list.map((p) => {
              const st = String(p.status || '').toUpperCase()
              const chip = st === 'DELIVERED'
                ? { label: 'Invoiced', cls: 'won' }
                : st === 'IN_TRANSIT'
                  ? { label: 'Shipped', cls: 'quoted' }
                  : { label: st.charAt(0) + st.slice(1).toLowerCase().replace('_', ' '), cls: 'draft' }
              const line2 = [p.order_number ? 'Order ' + p.order_number : '', p.invoice_number ? 'Invoice ' + p.invoice_number : '']
                .filter(Boolean)
                .join(' · ')
              return (
                <button key={p.id} type="button" className="cav-q" onClick={() => nav('/orders/' + p.order_id)}>
                  <span className="cav-q-m">
                    <b>{'Packing Slip ' + (p.epicor_pack_num || p.shipment_number)}</b>
                    {line2 ? <small>{line2}</small> : null}
                  </span>
                  <span className="cav-q-r">
                    <b>{dmy(p.ship_date)}</b>
                    <em className={'cav-chip ' + chip.cls}>{chip.label}</em>
                  </span>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#C9C2B3" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M9 6l6 6-6 6" />
                  </svg>
                </button>
              )
            })
          )
        ) : step === 'order' ? (
          allOrders.length === 0 ? (
            <div className="cav-empty">Belum ada Order untuk customer ini</div>
          ) : (
            allOrders.map((o) => {
              const docs = o.ep ? flows[o.num] || [] : []
              const nums = (re) => docs.filter((d) => re.test(d.type)).map((d) => d.code).filter(Boolean)
              const ps = o.ep ? nums(/ship|packing/i) : ships.list.filter((p) => String(p.order_id) === o.key.slice(1)).map((p) => String(p.epicor_pack_num || p.shipment_number)).filter(Boolean)
              const iv = o.ep ? nums(/invoice/i) : invs.list.filter((v) => String(v.order_id) === o.key.slice(1)).map((v) => String(v.invoice_number)).filter(Boolean)
              const line2 = [ps.length ? 'Packing Slip ' + ps.join(', ') : '', iv.length ? 'Invoice ' + iv.join(', ') : '']
                .filter(Boolean)
                .join(' · ')
              return (
                <button key={o.key} type="button" className="cav-q" onClick={() => nav(o.go)}>
                  <span className="cav-q-m">
                    <b>{o.title}</b>
                    {line2 ? <small>{line2}</small> : null}
                  </span>
                  <span className="cav-q-r">
                    <b>{rp(o.total)}</b>
                    <em className={'cav-chip ' + (o.open ? 'won' : 'draft')}>{o.open ? 'Open' : 'Closed'}</em>
                  </span>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#C9C2B3" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M9 6l6 6-6 6" />
                  </svg>
                </button>
              )
            })
          )
        ) : sum.quotes.length === 0 ? (
          <div className="cav-empty">Belum ada Quote untuk customer ini</div>
        ) : (
          sum.quotes.map((q) => {
            const eo = ords[q.id] || []
            const chip = eo.length ? { label: 'Won · Ordered', cls: 'won' } : chipOf(q)
            const code = q.lead_id ? quoteCode({ id: q.lead_id }) : q.quote_number
            const line2 = [dmy(q.entry_date), q.expires_at ? 'Exp ' + dmy(q.expires_at) : '', q.lines != null ? q.lines + ' line' : '']
              .filter(Boolean)
              .join(' · ')
            return (
              <button key={q.id} type="button" className="cav-q" onClick={() => nav('/quotes/' + q.id)}>
                <span className="cav-q-m">
                  <b>{'Quote ' + code}</b>
                  {line2 ? <small>{line2}</small> : null}
                  {eo.length ? <small>{'Jadi Sales Order ' + eo.map((o) => o.order_number).join(', ')}</small> : q.notes ? <small>{q.notes}</small> : null}
                </span>
                <span className="cav-q-r">
                  <b>{rp(q.total)}</b>
                  <em className={'cav-chip ' + chip.cls}>{chip.label}</em>
                </span>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#C9C2B3" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M9 6l6 6-6 6" />
                </svg>
              </button>
            )
          })
        )}
      </div>
    </div>
  )
}