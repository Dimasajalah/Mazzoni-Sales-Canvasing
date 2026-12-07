// frontend/src/pages/CustomerDetail.jsx
// Dokumen "04 Customer Detail" (Figma) — single-scroll per tab, bottom bar 5 ikon (Info/Contact/
// Activities/Ship To/More). Ship To & More belum ada backend -> placeholder toast.
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { getCustomer, getCustomerActivity, getCustomerArSummary, getCustomerContacts, getCustomerShipTos, updateCustomer } from '../api'
import ActivityTimeline, { fmtStamp } from '../components/ActivityTimeline'
import CustomerActivityOverview from '../components/CustomerActivityOverview'
import { Screen } from '../components/ui'
import DelegatePicSheet from '../components/DelegatePicSheet'
import { useAuth } from '../context/AuthContext'
import { useUi } from '../context/UiContext'
import { initials, listOf, statusCustomerMeta } from '../lib/format'
import '../styles/customerdetail.css'

const VISIT_RESULT_LABEL = {
  ORDER: 'Order', NO_ORDER: 'Tidak ada order', FOLLOW_UP: 'Follow-up', NOT_VISITED: 'Belum dikunjungi',
}

const visitStatusLabel = (v) =>
  v.visit_result
    ? VISIT_RESULT_LABEL[v.visit_result] || v.visit_result
    : v.checkout_at ? 'Tanpa hasil' : 'Sedang berkunjung'

// 7 tahap sesuai template Figma "04 Customer Detail" (beda dari 5 tahap versi lama).
const PIPE = [
  ['PROSPEK', 'Prospect'],
  ['BRAND_AWARENESS', 'Brand Aw.'],
  ['SAMPLING', 'Sampling'],
  ['QUOTATION', 'Quotation'],
  ['WIN', 'Win'],
  ['LOSE', 'Lose'],
  ['DISTRIBUTION', 'Distribution'],
]
const LOSE_REACHED = { LEAD: 0, OPPORTUNITY: 2, QUOTE: 3 }

// Warna label tetap per identitas tahap (bukan ikut status), sesuai template.
const PIPE_LABEL_COLOR = {
  WIN: '#1F8A4C', LOSE: '#D1283F', DISTRIBUTION: '#0D9488',
}

// FDD 4.2 B02: chip Tipe = Customer.CustomerType Epicor. Arti PRO dan SUS adalah dugaan (kode standar Epicor).
const CUSTOMER_TYPE_LABEL = { CUS: 'Customer', PRO: 'Prospect', SUS: 'Suspect' }

function stageIndex(lead) {
  if (!lead) return 6 // customer tanpa lead -> langsung Distribution
  const s = lead.status_customer
  if (s === 'LOSE') return LOSE_REACHED[lead.stage] ?? 0
  if (s === 'DISTRIBUTION') return 6
  const i = PIPE.findIndex(([k]) => k === (s === 'LEAD' ? 'PROSPEK' : s))
  return i < 0 ? 0 : i
}

// NIK disamarkan sebagian, sesuai template ("3374••••••••1182").
function maskNik(nik) {
  if (!nik || nik.length < 8) return nik || '—'
  return nik.slice(0, 4) + '•'.repeat(Math.max(0, nik.length - 8)) + nik.slice(-4)
}

const CC_TONES = [['#FFF7E0', '#8A6D1A'], ['#EEF2FF', '#1E4FD6'], ['#EAF3E6', '#1F8A4C'], ['#FEECEE', '#D1283F'], ['#F1ECDF', '#6B5E4C']]
function contactGroups(items) {
  const sorted = [...items].sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')))
  const map = new Map()
  sorted.forEach((p, i) => {
    const L = (String(p.name || '').trim()[0] || '#').toUpperCase()
    const k = /[A-Z]/.test(L) ? L : '#'
    if (!map.has(k)) map.set(k, [])
    map.get(k).push({ ...p, tone: CC_TONES[i % CC_TONES.length] })
  })
  return Array.from(map.keys()).sort().map((k) => ({ letter: k, rows: map.get(k) }))
}

const compactRp = (n) => {
  const v = Number(n)
  if (!Number.isFinite(v) || v <= 0) return ''
  if (v >= 1e9) return `Rp ${Number((v / 1e9).toFixed(1))}M`
  if (v >= 1e6) return `Rp ${Math.round(v / 1e6)}jt`
  return `Rp ${Math.round(v / 1e3)}rb`
}

const ICONS = {
  flow: (<><rect x="3" y="5" width="15" height="14" rx="2" /><path d="M3 9h18" /></>),
  home: (<><path d="M4 11l8-7 8 7v9H4z" /><path d="M10 20v-5h4v5" /></>),
  pin: (<><path d="M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11z" /><circle cx="12" cy="10" r="2.5" /></>),
  star: <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" />,
  doc: (<><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5M10 13h6M10 17h6" /></>),
  edit: <path d="M12 20h9M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z" />,
  cal: (<><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>),
  users: (<><circle cx="9" cy="8" r="3.2" /><path d="M3 20a6 6 0 0112 0M16 5.2a3.2 3.2 0 010 5.6M18 14.5a6 6 0 013 5.5" /></>),
  person: (<><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0116 0" /></>),
  phone: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0116 0" /></>,
  mail: (<><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></>),
  id: (<><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="11" r="2" /><path d="M14 10h4M14 14h4M6 16c.5-1.5 1.5-2 3-2s2.5.5 3 2" /></>),
  info: (<><circle cx="12" cy="12" r="9" /><path d="M12 8h.01M11 12h1v4h1" /></>),
  activity: (<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" /></>),
  truck: (<><path d="M3 6h11v10H3zM14 9h4l3 3v4h-7" /><circle cx="7" cy="18" r="1.8" /><circle cx="17" cy="18" r="1.8" /></>),
  more: (<><circle cx="5" cy="12" r="1.3" /><circle cx="12" cy="12" r="1.3" /><circle cx="19" cy="12" r="1.3" /></>),
  camera: (<><path d="M4 8h3l2-2h6l2 2h3v11H4z" /><circle cx="12" cy="13" r="3.2" /></>),
  mixer: (<><path d="M4 21V10M4 6V3M10 21v-4M10 13V3M16 21v-8M16 9V3" /><circle cx="4" cy="8" r="2" /><circle cx="10" cy="15" r="2" /><circle cx="16" cy="11" r="2" /></>),
  card: (<><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20" /></>),
  plus: <path d="M12 5v14M5 12h14" />,
  truck2: <path d="M2 7h11v9H2zM13 10h4l3 3v3h-7" />,
}

function Ic({ n, size = 16, color }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color || 'currentColor'} strokeWidth={n === 'flow' ? '2.6' : '2'} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[n]}
    </svg>
  )
}

function Kv({ icon, label, children, good }) {
  return (
    <div className="cd-kv">
      <Ic n={icon} size={18} />
      <div style={{ minWidth: 0 }}>
        <small>{label}</small>
        <b className={good ? 'good' : ''}>{children || '—'}</b>
      </div>
    </div>
  )
}

export default function CustomerDetail() {
  const { id } = useParams()
  const [c, setC] = useState(null)
  const initialSalespersonId = useRef(null)
  const [loading, setLoading] = useState(true)
  const loc = useLocation()
  const [tab, setTab] = useState(loc.state?.tab || 'info') // 'info' | 'contact' | 'activity'
  const [notes, setNotes] = useState('')
  const [notesDirty, setNotesDirty] = useState(false)
  const [savingNotes, setSavingNotes] = useState(false)
  const notesRef = useRef(null)
  const [activity, setActivity] = useState({ items: [], total: 0, loaded: false })
  const [contacts, setContacts] = useState({ items: [], loaded: false })
  const [shipTos, setShipTos] = useState({ items: [], loaded: false })
  const [moreOpen, setMoreOpen] = useState(false)
  const [ar, setAr] = useState({ outstanding: 0, days: 0, loaded: false })
  const nav = useNavigate()
  const { showToast, openSheet, closeSheet } = useUi()
  const { user } = useAuth()

  useEffect(() => {
    let alive = true
      ; (async () => {
        try {
          const data = await getCustomer(id)
          if (alive) {
            setC(data)
            setNotes(data.sales_notes || '')
            if (initialSalespersonId.current === null) initialSalespersonId.current = data.salesperson_id
          }
        } catch (e) {
          if (alive) showToast(e.message, { error: true })
        } finally {
          if (alive) setLoading(false)
        }
      })()
    return () => { alive = false }
  }, [id, showToast])

  useEffect(() => {
    if (tab !== 'activity' || !c || activity.loaded) return undefined
    let alive = true
    getCustomerActivity(c.id, { limit: 10 })
      .then((r) => { if (alive) setActivity({ items: r?.items || [], total: r?.total ?? 0, loaded: true }) })
      .catch((e) => {
        if (alive) {
          showToast(e.message || 'Gagal memuat aktivitas', { warn: true })
          setActivity((a) => ({ ...a, loaded: true }))
        }
      })
    return () => { alive = false }
  }, [tab, c, activity.loaded, showToast])

  useEffect(() => {
    if (tab !== 'contact' || !c || contacts.loaded) return undefined
    let alive = true
    getCustomerContacts(c.id)
      .then((r) => { if (alive) setContacts({ items: listOf(r), loaded: true }) })
      .catch((e) => {
        if (alive) {
          showToast(e.message || 'Gagal memuat kontak', { warn: true })
          setContacts((x) => ({ ...x, loaded: true }))
        }
      })
    return () => { alive = false }
  }, [tab, c, contacts.loaded, showToast])

  useEffect(() => {
    if (tab !== 'shipto' || !c || shipTos.loaded) return undefined
    let alive = true
    getCustomerShipTos(c.id)
      .then((r) => { if (alive) setShipTos({ items: listOf(r), loaded: true }) })
      .catch((e) => {
        if (alive) {
          showToast(e.message || 'Gagal memuat Ship To', { warn: true })
          setShipTos((x) => ({ ...x, loaded: true }))
        }
      })
    return () => { alive = false }
  }, [tab, c, shipTos.loaded, showToast])

  useEffect(() => {
    if (!moreOpen || !c || ar.loaded) return undefined
    let alive = true
    getCustomerArSummary(c.id)
      .then((r) => { if (alive) setAr({ outstanding: Number(r?.outstanding) || 0, days: Number(r?.overdue_days) || 0, loaded: true }) })
      .catch(() => { if (alive) setAr((x) => ({ ...x, loaded: true })) })
    return () => { alive = false }
  }, [moreOpen, c, ar.loaded])

  const saveNotes = async () => {
    setSavingNotes(true)
    try {
      const updated = await updateCustomer(c.id, { sales_notes: notes })
      setC((prev) => ({ ...prev, sales_notes: updated.sales_notes }))
      setNotesDirty(false)
      showToast('Catatan tersimpan')
    } catch (e) {
      showToast(e.message || 'Gagal menyimpan catatan', { error: true })
    } finally {
      setSavingNotes(false)
    }
  }

  if (loading) {
    return (
      <Screen noNav className="cd-page">
        <div className="topbar cd-top">
          <button type="button" className="back" aria-label="Kembali" onClick={() => nav('/customers')}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
          </button>
          <div className="tt">Customer</div>
        </div>
        <div className="loading-center">Memuat…</div>
      </Screen>
    )
  }

  if (!c) {
    return (
      <Screen noNav className="cd-page">
        <div className="topbar cd-top">
          <button type="button" className="back" aria-label="Kembali" onClick={() => nav('/customers')}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
          </button>
          <div className="tt">Customer</div>
        </div>
        <div className="muted">Customer tidak ditemukan</div>
      </Screen>
    )
  }

  const lead = c.lead || null
  const pickTab = (k) => { setMoreOpen(false); setTab(k) }
  const goMore = (path, state) => { setMoreOpen(false); nav(path, state ? { state } : undefined) }
  const arDays = ar.days >= 90 ? '90+ hari' : ar.days >= 60 ? '60+ hari' : ar.days >= 30 ? '30+ hari' : ar.days > 0 ? `${ar.days} hari` : ''
  const arSub = ar.outstanding > 0 ? [compactRp(ar.outstanding), arDays].filter(Boolean).join(' · ') : ''
  const moreRows = [
    { k: 'qu', label: 'Quotation', sub: '', bg: '#EEF2FF', fg: '#1E4FD6', icon: (<><path d="M7 3h7l4 4v14H7z" /><path d="M14 3v4h4M10 12h5M10 16h5" /></>), go: () => goMore('/quotes', { q: c.name }) },
    { k: 'or', label: 'Order', sub: '', bg: '#EAF3E6', fg: '#1F8A4C', icon: (<><path d="M3 4h2l2.4 11h10.2l2-8H6.2" /><circle cx="9" cy="19.5" r="1.3" /><circle cx="18" cy="19.5" r="1.3" /></>), go: () => goMore('/orders', { q: c.name }) },
    { k: 'ar', label: 'AR Invoice', sub: arSub, bg: '#FEECEE', fg: '#D1283F', icon: (<><rect x="3" y="6" width="18" height="12" rx="2" /><path d="M3 10h18" /></>), go: () => goMore('/ar') },
    { k: 'pr', label: 'Promo', sub: '', bg: '#FFF3E0', fg: '#C9560F', icon: (<><path d="M3 12V4h8l9 9-8 8z" /><circle cx="7.5" cy="7.5" r="1.2" /></>), go: () => goMore('/promo') },
  ]
  const openDelegate = () =>
    openSheet(
      '',
      <DelegatePicSheet
        customer={c}
        showToast={showToast}
        onClose={closeSheet}
        onDone={(u) => setC((prev) => ({
          ...prev,
          salesperson_id: u?.salesperson_id ?? prev.salesperson_id,
          salesperson_name: u?.salesperson_name ?? prev.salesperson_name,
        }))}
      />,
    )
  const visits = listOf(c.visits)
  const lastVisit = visits[0] || null

  const st = statusCustomerMeta(lead?.status_customer || 'DISTRIBUTION')
  const idx = stageIndex(lead)
  const lost = lead?.status_customer === 'LOSE'
  const storeType = lead?.business_type || c.customer_group || c.grade || ''
  const place = [c.city || lead?.city, lead?.province].filter(Boolean).join(', ')
  const sub = [storeType, place].filter(Boolean).join(' · ')
  const potential = lead?.estimated_value ? `Rp ${Number(lead.estimated_value).toLocaleString('id-ID')} / order` : ''

  // Dugaan: "Tipe: Customer" kalau sudah tanpa lead aktif atau sudah WIN/DISTRIBUTION, selain itu "Tipe: Lead".
  const isCustomerType = !lead || ['WIN', 'DISTRIBUTION'].includes(lead.status_customer)

  const chip =
    lead?.status_customer === 'WIN' ? { label: 'Win', bg: '#BFE3CC', fg: '#1F8A4C' }
      : isCustomerType ? { label: 'Distribution', bg: '#0D9488', fg: '#FFFFFF' }
        : { label: 'Lead', bg: st.color, fg: '#FFFFFF' }

  const barColor = (i) => {
    if (i === 5) return lost ? 'var(--primary)' : '#E9E2D3' // Lose: beige kecuali benar-benar kalah
    if (i === 6) return idx === 6 ? '#0D9488' : '#E9E2D3' // Distribution: teal hanya saat tercapai
    if (i < idx) return '#1F8A4C'
    if (i === idx) return lost ? 'var(--primary)' : '#1F8A4C'
    return '#E9E2D3'
  }

  return (
    <Screen noNav className="cd-page">
      <div className="topbar cd-top">
        <button type="button" className="back" aria-label="Kembali" onClick={() => nav('/customers')}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
        </button>
        <div className="tt" style={{ flex: 1, minWidth: 0 }}>{c.name}</div>
        <div className="cd-type-block">
          <span className="cd-type-code">{c.customer_code}</span>
          <span className="cd-type-badge" style={{ background: chip.bg, color: chip.fg }}>
            {chip.label}
          </span>
        </div>
      </div>

      <div className="cd-scroll">
        {tab === 'activity' ? (
          <><CustomerActivityOverview customer={c} /><>
          </></>
        ) : tab === 'contact' ? (
          <>
            <div className="cc-h">Kontak ({contacts.items.length})</div>
            {!contacts.loaded ? (
              <div className="loading-center">Memuat…</div>
            ) : contacts.items.length === 0 ? (
              <div className="muted">Belum ada kontak</div>
            ) : (
              <div className="cc-card">
                {contactGroups(contacts.items).map((g) => (
                  <div key={g.letter} className="cc-g">
                    <div className="cc-l">{g.letter}</div>
                    {g.rows.map((p) => (
                      <button key={p.id} type="button" className="cc-row" onClick={() => nav(`/customers/${c.id}/contacts/${p.id}/detail`)}>
                        <span className="cc-av" style={{ background: p.tone[0], color: p.tone[1] }}>{initials(p.name)}</span>
                        <span className="cc-m">
                          <b>{p.name}</b>
                          <span>{p.title || ''}</span>
                        </span>
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#D6CFC0" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M9 6l6 6-6 6" />
                        </svg>
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            )}
            <div className="cc-pad" aria-hidden="true" />
          </>
        ) : tab === 'shipto' ? (
          <>
            <div className="cc-h">Ship To ({shipTos.items.length})</div>
            {!shipTos.loaded ? (
              <div className="loading-center">Memuat…</div>
            ) : shipTos.items.length === 0 ? (
              <div className="muted">Belum ada Ship To</div>
            ) : (
              <div className="cs-card">
                {shipTos.items.map((s, i) => (
                  <button key={s.id} type="button" className="cs-row" onClick={() => nav(`/customers/${c.id}/ship-tos/${s.id}/detail`)}>
                    <span className="cs-no">{i + 1}</span>
                    <span className="cs-m">
                      <b>{s.name}</b>
                      <span>{[s.city, s.province].filter(Boolean).join(' - ')}</span>
                    </span>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#D6CFC0" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M9 6l6 6-6 6" />
                    </svg>
                  </button>
                ))}
              </div>
            )}
            <div className="cc-pad" aria-hidden="true" />
          </>
        ) : (
          <>
            <div className="cd-card">
              <h3 className="cd-h"><span><Ic n="flow" />Sales Journey</span></h3>
              <div className="cd-pipe">
                {PIPE.map(([k], i) => <i key={k} style={{ background: barColor(i) }} />)}
              </div>
              <div className="cd-pipe-l">
                {PIPE.map(([k, label]) => <span key={k} style={{ color: PIPE_LABEL_COLOR[k] }}>{label}</span>)}
              </div>
              <div className="cd-pill-row">
                <div className="cd-typepill">
                  <Ic n="person" size={13} />
                  Tipe: {c.customer_type ? (CUSTOMER_TYPE_LABEL[c.customer_type] || c.customer_type) : (isCustomerType ? 'Customer' : 'Lead')}
                </div>
                {c.reason_code && (
                  <div className="cd-reasonpill">
                    <Ic n="truck2" size={13} />
                    Reason Code: {c.reason_code}
                  </div>
                )}
              </div>
            </div>

            <h3 className="cd-h cd-h-outside"><span><Ic n="person" />Customer Information</span></h3>
            <div className="cd-card">
              <div className="cd-rows">
                <div><small>Customer Name</small><b>{c.name}</b></div>
                <div><small>Customer Code</small><b>{c.customer_code}</b></div>
                <div><small>Customer Group</small><b>{c.customer_group || storeType || '—'}</b></div>
                <div><small>NIK (PIC)</small><b>{maskNik(c.nik_pic)}</b></div>
                <div><small>NPWP</small><b>{c.npwp || '—'}</b></div>
                <div><small>NITKU</small><b>{c.nitku || '—'}</b></div>
                <div><small>Rating</small><b style={{ color: '#9C9487' }}>{c.rating != null ? Number(c.rating).toFixed(1) : '—'}</b></div>
                <div><small>Register Date</small><b>{c.register_date ? fmtStamp(c.register_date).split(',')[0] : '—'}</b></div>
              </div>
            </div>

            <h3 className="cd-h cd-h-outside"><span><Ic n="pin" />Customer Address</span></h3>
            <div className="cd-card">
              <div className="cd-rows">
                <div><small>Address 1</small><b>{c.address || '—'}</b></div>
                <div><small>Kecamatan</small><b>{c.kecamatan || '—'}</b></div>
                <div><small>Kelurahan</small><b>{c.kelurahan || '—'}</b></div>
                <div><small>City / Regency</small><b>{c.city || '—'}</b></div>
                <div><small>Province</small><b>{c.province || '—'}</b></div>
                <div><small>Postal Code</small><b>{c.postal_code || '—'}</b></div>
                <div><small>Country</small><b>{c.country || '—'}</b></div>
              </div>
            </div>

            <h3 className="cd-h cd-h-outside"><span><Ic n="mixer" />Customer Option</span></h3>
            <div className="cd-card">
              <div className="cd-rows">
                <div><small>Salesperson</small><b>{c.salesperson_name || '—'}</b></div>
                <div><small>Territory</small><b>{c.territory_desc || c.territory || '—'}</b></div>
                <div><small>Min. Shelf Life (Days)</small><b>{c.min_shelf_life_days ? `${c.min_shelf_life_days} hari` : '—'}</b></div>
              </div>
            </div>

            <h3 className="cd-h cd-h-outside"><span><Ic n="card" />Billing</span></h3>
            <div className="cd-card">
              <div className="cd-rows">
                <div><small>Credit Hold</small><b className="bad">{c.credit_hold ? 'TRUE' : 'FALSE'}</b></div>
                <div><small>Terms</small><b>{c.terms_desc || c.payment_terms || '—'}</b></div>
                <div><small>Currency</small><b>{c.currency || '—'}</b></div>
                <div><small>Credit Limit</small><b className="bad">{c.credit_limit != null ? `Rp ${Number(c.credit_limit).toLocaleString('id-ID')}` : '—'}</b></div>
                <div><small>Credit Total</small><b className="bad">{c.credit_total != null ? `Rp ${Number(c.credit_total).toLocaleString('id-ID', { maximumFractionDigits: 0 })}` : '—'}</b></div>
                <div><small>Saldo Claim</small><b className="good">{c.claim_balance != null ? `Rp ${Number(c.claim_balance).toLocaleString('id-ID')}` : '—'}</b></div>
              </div>
            </div>

            <h3 className="cd-h cd-h-outside"><span><Ic n="star" />Additional Information</span></h3>
            <div className="cd-card">
              <div className="cd-rows">
                <div><small>Estimated Potential Value</small><b>{c.estimated_potential_value != null ? `Rp ${Number(c.estimated_potential_value).toLocaleString('id-ID')}` : '—'}</b></div>
              </div>
              <div className="cd-photo-label">Store Photo</div>
              {c.store_photo_path ? (
                <>
                  <div className="cd-photo-chip">
                    <span className="cd-photo-icon"><Ic n="camera" size={16} color="#1E4FD6" /></span>
                    <div>
                      <b>Foto toko tersimpan</b>
                      <span>{c.store_photo_taken_at ? `diambil ${fmtStamp(c.store_photo_taken_at).split(',')[0]}` : ''}</span>
                    </div>
                  </div>
                  {c.store_photo_url && (
                    <a href={c.store_photo_url} target="_blank" rel="noreferrer">
                      <img src={c.store_photo_url} alt="Foto toko" style={{ width: '100%', borderRadius: 12, marginTop: 8, display: 'block' }} />
                    </a>
                  )}
                </>
              ) : (
                <div className="cd-photo-chip cd-photo-chip-empty">
                  <span>Belum ada foto toko</span>
                </div>
              )}
              <div className="cd-rows">
                <div>
                  <small>Journey Task Set</small>
                  <b>{(c.journey_task_set || (c.is_b2b ? 'B2B' : '')) ? <span className="cd-b2b-badge">{c.journey_task_set || 'B2B'}</span> : '—'}</b>
                </div>
              </div>
            </div>

            <h3 className="cd-h cd-h-outside"><span>Notes for Sales</span></h3>
            <div className="cd-card cd-note">
              <div className="cd-note-top">
                <span className="cd-note-label">Catatan</span>
                <span className="cd-note-icon" role="button" tabIndex={0} aria-label="Ubah catatan" onClick={() => notesRef.current?.focus()}><Ic n="edit" size={14} /></span>
              </div>
              <div className="cd-note-box">
                <textarea
                  ref={notesRef}
                  rows={3}
                  value={notes}
                  onChange={(e) => { setNotes(e.target.value); setNotesDirty(true) }}
                  onBlur={() => { if (notesDirty && !savingNotes) saveNotes() }}
                />
              </div>
            </div>

            <div className="cd-action-row">
              <button type="button" className="cd-deleg cd-deleg-split" onClick={openDelegate}>
                <Ic n="users" size={18} />
                Delegate PIC
              </button>
              <button
                type="button"
                className="cd-opportunity"
                onClick={() => nav('/journey', { state: { openCreateOpportunity: true, customer: c } })}
              >
                <Ic n="plus" size={16} />
                Create Opportunity
              </button>
            </div>

          </>
        )}
      </div>

      {tab === 'contact' ? (
        <>
          <button type="button" className="cc-pill" onClick={() => showToast('Contact Master segera hadir', { warn: true })}>→ Contact Master</button>
          <button type="button" className="cc-fab" aria-label="Tambah kontak" onClick={() => nav(`/customers/${c.id}/contacts/new`)}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
        </>
      ) : null}

      {tab === 'shipto' ? (
        <>
          <button type="button" className="cc-pill" onClick={() => showToast('Ship To Master segera hadir', { warn: true })}>→ Ship To Master</button>
          <button type="button" className="cc-fab" aria-label="Tambah Ship To" onClick={() => nav(`/customers/${c.id}/ship-tos/new`)}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
        </>
      ) : null}
      <div className="cd-bottombar">
        <button type="button" className={`cd-bb-item${!moreOpen && tab === 'info' ? ' on' : ''}`} onClick={() => pickTab('info')}>
          <Ic n="info" size={19} />
          <span>Info</span>
        </button>
        <button type="button" className={`cd-bb-item${!moreOpen && tab === 'contact' ? ' on' : ''}`} onClick={() => pickTab('contact')}>
          <Ic n="phone" size={19} />
          <span>Contact</span>
        </button>
        <button type="button" className={`cd-bb-item${!moreOpen && tab === 'shipto' ? ' on' : ''}`} onClick={() => pickTab('shipto')}>
          <Ic n="truck" size={19} />
          <span>Ship To</span>
        </button>
        <button type="button" className={`cd-bb-item${!moreOpen && tab === 'activity' ? ' on' : ''}`} onClick={() => pickTab('activity')}>
          <Ic n="activity" size={19} />
          <span>Activity</span>
        </button>
        <button type="button" className={`cd-bb-item${moreOpen ? ' on' : ''}`} onClick={() => setMoreOpen((v) => !v)}>
          <Ic n="more" size={19} />
          <span>More</span>
        </button>
      </div>

      {moreOpen ? (
        <div className="cm-ov" onClick={() => setMoreOpen(false)}>
          <div className="cm-card" role="menu" aria-label="More" onClick={(e) => e.stopPropagation()}>
            <div className="cm-h">More</div>
            {moreRows.map((r) => (
              <button key={r.k} type="button" className="cm-row" onClick={r.go}>
                <span className="cm-ic" style={{ background: r.bg }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={r.fg} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    {r.icon}
                  </svg>
                </span>
                <span className="cm-t">
                  <b>{r.label}</b>
                  {r.sub ? <i>{r.sub}</i> : null}
                </span>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#D6CFC0" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M9 6l6 6-6 6" />
                </svg>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </Screen>
  )
}