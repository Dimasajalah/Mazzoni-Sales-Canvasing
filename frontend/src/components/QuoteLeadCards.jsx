// frontend/src/components/QuoteLeadCards.jsx
// Figma hal. 33: kartu Sales Journey Pipeline (dengan chip Tipe dan Reason Code), Customer Information, Customer Address,
// dan Customer Option. Sumber data: customer bila ada, selain itu data lead.
// LeadCustomerCards memuat customer milik lead lebih dulu (dipakai di halaman task, di bawah Task Completion).
import { useEffect, useState } from 'react'
import { getCustomers } from '../api'
import { listOf } from '../lib/format'
import '../styles/quotedetail.css'

const GREEN = '#1F8A4C'
const GRAY = '#E9E2D3'
const TEAL = '#0D9488'
const RED = '#D1283F'

const STEPS = [
  { key: 'PROSPECT', label: 'Prospect' },
  { key: 'BRAND', label: 'Brand Aw.' },
  { key: 'SAMPL', label: 'Sampling' },
  { key: 'QUOT', label: 'Quotation' },
  { key: 'WIN', label: 'Win', color: GREEN },
  { key: 'LOSE', label: 'Lose', color: '#D6CFC0' },
  { key: 'DISTRIB', label: 'Distribution', color: TEAL },
]

const stepOf = (s) => STEPS.findIndex((x) => String(s || '').toUpperCase().includes(x.key))

function segColors(i) {
  const c = Array(7).fill(GRAY)
  if (i < 0) return c
  if (i <= 4) for (let k = 0; k <= i; k += 1) c[k] = GREEN
  else if (i === 5) {
    for (let k = 0; k < 4; k += 1) c[k] = GREEN
    c[5] = RED
  } else {
    for (let k = 0; k < 5; k += 1) c[k] = GREEN
    c[6] = TEAL
  }
  return c
}

const dash = (v) => (v === null || v === undefined || String(v).trim() === '' ? '—' : String(v))
const maskNik = (v) => {
  const s = String(v ?? '')
  return /^\d{16}$/.test(s) ? `${s.slice(0, 4)}••••••••${s.slice(-4)}` : s
}
const fmtRating = (v) => {
  const n = Number(v)
  return v === null || v === undefined || v === '' || Number.isNaN(n) ? v : n.toFixed(1)
}

const Row = ({ k, v, mut }) => (
  <div className="qd-kvr">
    <span>{k}</span>
    <b className={mut ? 'mut' : ''}>{dash(v)}</b>
  </div>
)

const ico = { width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }
const PipeIcon = () => <svg {...ico}><path d="M3 12h4l3-8 4 16 3-8h4" /></svg>
const UserIcon = () => <svg {...ico}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0116 0" /></svg>
const PinIcon = () => <svg {...ico}><path d="M12 21s-7-6.2-7-11a7 7 0 0114 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></svg>
const OptIcon = () => <svg {...ico}><path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" /></svg>
const TagIcon = () => <svg {...ico} width="11" height="11"><path d="M20 12l-8 8-9-9V3h8z" /><circle cx="7.5" cy="7.5" r="1.2" /></svg>

export default function QuoteLeadCards({ lead, customer }) {
  const c = customer || {}
  const l = lead || {}
  const idx = stepOf(l.status_customer)
  const colors = segColors(idx)
  const reason = c.reason_code || l.current_task?.reason_code || l.currentTask?.reason_code

  return (
    <>
      <div className="qd-card">
        <div className="qd-ct"><span className="qd-ci"><PipeIcon /></span>Sales Journey Pipeline</div>
        <div className="qd-seg">
          {colors.map((col, i) => <i key={STEPS[i].key} style={{ background: col }} />)}
        </div>
        <div className="qd-seglb">
          {STEPS.map((s, i) => (
            <span key={s.key} style={{ color: i === 5 && idx === 5 ? RED : s.color || '#9C9487' }}>{s.label}</span>
          ))}
        </div>
        <div className="qd-chips">
          <span className="qd-chip g"><UserIcon />Tipe: {c.id || l.customer_id ? 'Customer' : 'Lead'}</span>
          {reason ? <span className="qd-chip t"><TagIcon />Reason Code: {reason}</span> : null}
        </div>
      </div>

      <div className="qd-sec"><span className="qd-ci"><UserIcon /></span>Customer Information</div>
      <div className="qd-card">
        <Row k="Customer Name" v={c.name || l.business_name} />
        <Row k="Customer Code" v={c.customer_code || l.customer_code} />
        <Row k="Customer Group" v={c.customer_group} />
        <Row k="NIK (PIC)" v={maskNik(c.nik_pic)} />
        <Row k="NPWP" v={c.npwp} />
        <Row k="NITKU" v={c.nitku} />
        <Row k="Rating" v={fmtRating(c.rating)} mut />
      </div>

      <div className="qd-sec"><span className="qd-ci"><PinIcon /></span>Customer Address</div>
      <div className="qd-card">
        <Row k="Address 1" v={c.address || l.address} />
        <Row k="Kecamatan" v={c.kecamatan} />
        <Row k="Kelurahan" v={c.kelurahan} />
        <Row k="City / Regency" v={c.city || l.city} />
        <Row k="Province" v={c.province || l.province} />
        <Row k="Postal Code" v={c.postal_code || l.postal_code} />
        <Row k="Country" v={c.country || l.country} />
      </div>

      <div className="qd-sec"><span className="qd-ci"><OptIcon /></span>Customer Option</div>
      <div className="qd-card">
        <div className="qd-kvr">
          <span>Credit Hold</span>
          <i className={`qd-sw${c.credit_hold ? ' on' : ''}`} role="img" aria-label={c.credit_hold ? 'Credit Hold aktif' : 'Credit Hold tidak aktif'} />
        </div>
      </div>
    </>
  )
}

export function LeadCustomerCards({ lead, customerId = null }) {
    const [customer, setCustomer] = useState(null)
    const cid = customerId ?? lead?.customer_id
  
    useEffect(() => {
      if (!cid) {
        setCustomer(null)
        return undefined
      }
      let alive = true
      getCustomers({})
        .then((r) => { if (alive) setCustomer(listOf(r).find((c) => String(c.id) === String(cid)) || null) })
        .catch(() => { if (alive) setCustomer(null) })
      return () => { alive = false }
    }, [cid])
  
    return <QuoteLeadCards lead={lead} customer={customer} />
  }