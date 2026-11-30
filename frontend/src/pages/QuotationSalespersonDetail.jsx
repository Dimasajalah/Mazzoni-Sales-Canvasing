// frontend/src/pages/QuotationSalespersonDetail.jsx
// Figma "33 Customer Detail Create Opportunity" (Salesperson Detail di Quotation).
// Isian bisa diubah di layar; belum ada tabel untuk menyimpan role, split, dan kontak per Quote.
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { getAssignableUsers, getCustomer, getLead, getQuote } from '../api'
import { Screen } from '../components/ui'
import { useAuth } from '../context/AuthContext'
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
const ROLES = ['Sales Rep', 'Desk Call']

function In({ label, value, onChange, ro, nm, mode, half }) {
  return (
    <div className={`qsd-f${half ? ' half' : ''}`}>
      <div className="qsd-l">{label}</div>
      {ro || nm ? (
        <div className={`qsd-in ${ro ? 'ro' : 'nm'}`}>{value}</div>
      ) : (
        <input className="qsd-in" value={value} inputMode={mode} placeholder="—" onChange={(e) => onChange(e.target.value)} />
      )}
    </div>
  )
}

export default function QuotationSalespersonDetail() {
  const { id, sid } = useParams()
  const nav = useNavigate()
  const { showToast } = useUi()
  const { user } = useAuth()
  const [quote, setQuote] = useState(null)
  const [cname, setCname] = useState('')
  const [name, setName] = useState('')
  const [loading, setLoading] = useState(true)
  const [role, setRole] = useState('Sales Rep')
  const [split, setSplit] = useState('50')
  const [title, setTitle] = useState('')
  const [reports, setReports] = useState('')
  const [office, setOffice] = useState('')
  const [mobile, setMobile] = useState('')
  const [home, setHome] = useState('')
  const [fax, setFax] = useState('')
  const [email, setEmail] = useState('')
  const [primary, setPrimary] = useState(false)
  const { scrollRef, trackRef, thumbRef } = useShortScrollThumb(`${loading}:${name}`)

  useEffect(() => {
    let alive = true
      ; (async () => {
        try {
          const q = await getQuote(id)
          if (!alive) return
          setQuote(q)

          let cn = q.customer?.name || q.lead?.business_name || q.customer_name || ''
          if (!cn) {
            const r = q.customer_id
              ? await getCustomer(q.customer_id).catch(() => null)
              : q.lead_id ? await getLead(q.lead_id).catch(() => null) : null
            cn = r?.name || r?.business_name || ''
          }

          let u = null
          if (String(user?.id) === String(sid)) u = user
          if (!u && q.salesperson && String(q.salesperson.id) === String(sid)) u = q.salesperson
          if (!u) {
            const us = listOf(await getAssignableUsers().catch(() => []))
            u = us.find((x) => String(x.id) === String(sid)) || null
          }
          if (!alive) return
          setCname(cn)
          setName(u?.name || `Salesperson #${sid}`)
          setEmail(u?.email || '')
          setPrimary(String(q.salesperson_id ?? q.salesperson?.id) === String(sid))
        } catch (e) {
          if (alive) showToast(e.message || 'Gagal memuat salesperson', { warn: true })
        } finally {
          if (alive) setLoading(false)
        }
      })()
    return () => { alive = false }
  }, [id, sid, showToast, user?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const code = quote
  ? String(quoteNo(quote)).replace(/^QUO-/, '')
    : ''
  const [stText, stKey] = STATUS[String(quote?.status || '').toUpperCase()] || ['Open', 'open']
  const commission = Number(String(split).replace(',', '.') || 0)

  const goTab = (k) => {
    if (k === 'details') nav(`/quotes/${id}`)
    else if (k === 'sales') nav(`/quotes/${id}/salesperson`, { replace: true })
    else if (k === 'comp') nav(`/quotes/${id}/competitor`)
    else nav('/quotes/' + id + '/orders')
  }

  const save = () => {
    const s = Number(String(split).replace(',', '.'))
    if (!name) { showToast('Name wajib diisi', { warn: true }); return }
    if (String(split).trim() === '' || Number.isNaN(s) || s < 0 || s > 100) {
      showToast('Split % harus angka 0 sampai 100', { warn: true })
      return
    }
    showToast('Perubahan salesperson belum bisa disimpan', { warn: true })
  }

  return (
    <Screen noNav className="cd-page lts-page so-page">
      <div className="topbar cd-top">
        <button type="button" className="back" aria-label="Kembali" onClick={() => nav(`/quotes/${id}/salesperson`, { replace: true })}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>
        <div className="tt" style={{ flex: 1, minWidth: 0 }}>
          <div>Salesperson Detail</div>
          <div className="tt-sub">{code}{cname ? ` - ${cname}` : ''}</div>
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
            <div className="qsd-card">
              <div className="qsd-g2">
                <In label="Name *" value={name} nm />
                <div className="qsd-f">
                  <div className="qsd-l">Role</div>
                  <div className="so-box so-sel">
                    <select value={role} onChange={(e) => setRole(e.target.value)}>
                      {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                    <svg className="so-chev" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#6B7280" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M6 9l6 6 6-6" />
                    </svg>
                  </div>
                </div>
              </div>

              <div className="qsd-g2">
                <In label="Split %" value={split} onChange={setSplit} mode="decimal" />
                <In label="Commission %" value={commission.toFixed(2)} ro />
              </div>
              <div className="qsd-hint">Commission % auto-generate dari Split % (sesuai formula komisi default).</div>

              <In label="Title" value={title} onChange={setTitle} />
              <In label="Reports To" value={reports} onChange={setReports} />
              <div className="qsd-g2">
                <In label="Office Phone" value={office} onChange={setOffice} mode="tel" />
                <In label="Mobile" value={mobile} onChange={setMobile} mode="tel" />
              </div>
              <div className="qsd-g2">
                <In label="Home Phone" value={home} onChange={setHome} mode="tel" />
                <In label="Fax" value={fax} onChange={setFax} mode="tel" />
              </div>
              <In label="Email" value={email} onChange={setEmail} mode="email" />
            </div>

            <button type="button" className="qsd-pri" role="checkbox" aria-checked={primary} onClick={() => setPrimary((v) => !v)}>
              <span className={`qsd-ck${primary ? ' on' : ''}`}>
                {primary ? (
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M20 6L9 17l-5-5" />
                  </svg>
                ) : null}
              </span>
              Primary Salesperson
            </button>

            <button type="button" className="qsd-save" onClick={save}>Save</button>
            <div className="ol-pad" aria-hidden="true" />
          </>
        )}
      </div>
      <div className="lts-track" ref={trackRef} aria-hidden="true"><i className="lts-thumb" ref={thumbRef} /></div>

      <nav className="so-tabs" aria-label="Quotation">
        {TABS.map(([k, label]) => (
          <button key={k} type="button" className={`so-tab${k === 'sales' ? ' on' : ''}`} onClick={() => goTab(k)}>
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