// frontend/src/pages/SalesOrderDetail.jsx
// Figma "33-CustomerDetailCreateOpportunity" (frame detail Sales Order), tab Details.
// Versi dengan tombol Lines (nama line + nilai) dan kartu Total Gross / Line Disc / Total Deal.
// Semua isian tampil saja: routes order hanya index/store/show/tracker, belum ada endpoint ubah.
import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { getCustomer, getEpicorOrder, getEpicorTerms, getOrder, getQuote, saveEpicorOrder } from '../api'
import { Screen } from '../components/ui'
import SoMore from '../components/SoMore'
import { useAuth } from '../context/AuthContext'
import { useUi } from '../context/UiContext'
import '../styles/customerdetail.css'
import '../styles/salesorder.css'

const TERMS = { '15D': '15 Days', '30D': '30 Days', '45D': '45 Days', COD: 'COD' }
const rp = (n) => `Rp ${Number(n || 0).toLocaleString('id-ID')}`
const dmy = (v) => {
  if (!v) return '-'
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return '-'
  return `${d.getUTCDate()}/${d.getUTCMonth() + 1}/${d.getUTCFullYear()}`
}

function Chev() {
  return (
    <svg className="so-chev" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#6B7280" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 9l6 6 6-6" />
    </svg>
  )
}

function Box({ ro, sel, tag, children }) {
  return (
    <div className={`so-box${ro ? ' ro' : ''}`}>
      <span className="so-bv">{children}</span>
      {tag}
      {sel ? <Chev /> : null}
    </div>
  )
}

function SelBox({ value, label, options, onChange }) {
  return (
    <div className="so-box so-selw">
      <span className="so-bv">{label}</span>
      <Chev />
      <select className="so-selov" value={value} onChange={(e) => onChange(e.target.value)} aria-label="Terms">
        {options.map((o) => (
          <option key={o.code} value={o.code}>{o.description}</option>
        ))}
      </select>
    </div>
  )
}

function Fld({ label, auto, children }) {
  return (
    <div className="so-f">
      <div className="so-l">
        {label}
        {auto ? <i>({auto})</i> : null}
      </div>
      {children}
    </div>
  )
}

const TabIc = {
  details: (<><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5M10 13h6M10 17h6" /></>),
  total: (<><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" /></>),
  activity: (<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>),
  more: (<><circle cx="5" cy="12" r="1.4" /><circle cx="12" cy="12" r="1.4" /><circle cx="19" cy="12" r="1.4" /></>),
}
const TABS = [['details', 'Details'], ['total', 'Order Total'], ['activity', 'Activity'], ['more', 'More']]

export default function SalesOrderDetail() {
  const { id, orderNum } = useParams()
  const nav = useNavigate()
  const loc = useLocation()
  const { user } = useAuth()
  const { showToast } = useUi()
  const [order, setOrder] = useState(null)
  const [customer, setCustomer] = useState(null)
  const [quote, setQuote] = useState(null)
  const [loading, setLoading] = useState(true)
  const [more, setMore] = useState(false)
  const [saving, setSaving] = useState(false)
  const [termList, setTermList] = useState([])
  const [dTerms, setDTerms] = useState('')
  const [dComment, setDComment] = useState('')

  useEffect(() => {
    let alive = true
      ; (async () => {
        try {
          if (orderNum) {
            const eo = await getEpicorOrder(orderNum)
            if (!alive) return
            setOrder(eo)
            setCustomer(eo.customer || null)
            setQuote(null)
            setDTerms(eo.epicor?.terms || '')
            setDComment(eo.epicor?.comment || '')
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
          if (alive) showToast(e.message || 'Gagal memuat Sales Order', { warn: true })
        } finally {
          if (alive) setLoading(false)
        }
      })()
    return () => { alive = false }
  }, [id, orderNum, showToast])

  
  useEffect(() => {
    if (!orderNum) return
    let alive = true
    getEpicorTerms().then((t) => { if (alive) setTermList(t || []) }).catch(() => {})
    return () => { alive = false }
  }, [orderNum])

  const lines = order?.lines || []
  const discount = lines.reduce((s, l) => s + Number(l.discount || 0), 0) || Number(order?.discount || 0)
  const total = Number(order?.total || 0)
  const gross = total + discount
  const pct = gross > 0 ? Number(((discount / gross) * 100).toFixed(2)) : 0
  const first = lines[0]
  const quoteLine = first ? quote?.lines?.find((x) => String(x.product_id) === String(first.product_id)) : null
  const firstProduct = first ? first.product || quoteLine?.product || null : null
  const firstName = first ? first.custom_part_name || first.description || quoteLine?.description || firstProduct?.description || firstProduct?.part_num || '' : ''
  const ep = order?.epicor || null
  const isEp = Boolean(orderNum)
  const shipBy = isEp ? ep?.ship_by : lines.map((l) => l.ship_by).filter(Boolean).sort()[0]
  const shipContact = isEp ? ep?.ship_to_contact || '' : lines.map((l) => l.ship_contact).find(Boolean) || ''
  const hold = isEp ? Boolean(ep?.held) : Boolean(customer?.credit_hold)
  const chip = hold ? 'Hold' : isEp && ep && !ep.open ? 'Closed' : 'Open'
  const spName = isEp
    ? ep?.entered_by || ''
    : order?.salesperson?.name ||
    (order && String(order.salesperson_id) === String(user?.id) ? user?.name : null) ||
    (order ? `User ${order.salesperson_id}` : '')
  const reps = isEp ? ep?.salespersons || [] : [{ name: spName, percent: 100 }]
  const address = isEp ? customer?.address || '' : [customer?.address, customer?.city, customer?.province].filter(Boolean).join(', ')
  const terms = isEp ? ep?.terms_desc || ep?.terms || '-' : TERMS[quote?.payment_term] || customer?.payment_terms || '-'
  const shelf = isEp ? ep?.min_shelf_life ?? '-' : customer?.min_shelf_life_days ?? 90

  const goBack = () => {
    if (loc.state?.back) nav(loc.state.back, { replace: true })
    else nav('/journey', { state: { chip: 'DISTRIBUTION' }, replace: true })
  }
  const base = isEp ? `/orders/epicor/${orderNum}` : `/orders/${id}`

  const onSave = async () => {
    if (saving) return
    setSaving(true)
    try {
      const saved = await saveEpicorOrder(orderNum, { terms_code: dTerms, comment: dComment })
      setOrder(saved)
      setDTerms(saved.epicor?.terms || '')
      setDComment(saved.epicor?.comment || '')
      showToast('Sales Order tersimpan')
    } catch (e) {
      showToast(e.message || 'Gagal menyimpan Sales Order', { warn: true })
    } finally {
      setSaving(false)
    }
  }
  const tabGo = (k) => {
    if (k === 'more') { setMore((v) => !v); return }
    setMore(false)
    if (k === 'total') nav(`${base}/totals`)
    else if (k === 'activity') nav(`${base}/activity`)
  }

  return (
    <Screen noNav className="cd-page so-page">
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
        {order ? <span className={`so-chip${hold ? ' hold' : ''}`}>{chip}</span> : null}
      </div>

      <div className="so-scroll">
        {loading ? (
          <div className="loading-center">Memuat…</div>
        ) : !order ? (
          <div className="muted">Sales Order tidak ditemukan</div>
        ) : (
          <>
            <div className="so-card">
              <div className="so-h">Order Header</div>
              <div className="so-g2">
                <Fld label="Sales Order"><Box ro>{order.order_number}</Box></Fld>
                <Fld label="PO"><Box>{order.customer_po || '-'}</Box></Fld>
              </div>
              <div className="so-g3">
                <Fld label="Order Date"><Box ro>{dmy(order.order_date)}</Box></Fld>
                <Fld label="Need By"><Box>{dmy(isEp ? ep?.need_by : quote?.due_date)}</Box></Fld>
                <Fld label="Ship By"><Box ro>{dmy(shipBy)}</Box></Fld>
              </div>
            </div>

            <div className="so-card">
              <div className="so-h">Customer Info</div>
              <Fld label="Sold To"><Box sel>{customer?.name || '-'}</Box></Fld>
              <div className="so-addr">{address || '-'}</div>
              <div className="so-g2">
                <Fld label="Sold To Contact"><Box sel>{isEp ? ep?.sold_to_contact || '-' : ''}</Box></Fld>
                <Fld label="Bill To Contact"><Box sel>{isEp ? ep?.bill_to_contact || '-' : ''}</Box></Fld>
              </div>
              <Fld label="Ship To">
              <Box ro tag={<b className="so-auto al sa">Select &amp; Auto</b>}>{isEp ? ep?.ship_to || '-' : '-'}</Box>
              </Fld>
              <Fld label="Ship To Contact"><Box sel>{shipContact || '-'}</Box></Fld>
            </div>

            <div className="so-card">
              <div className="so-h">Additional</div>
              <div className="so-g2">
                <Fld label="Terms *">
                  {isEp ? (
                    <SelBox value={dTerms} label={(termList.find((t) => t.code === dTerms) || {}).description || terms} options={termList} onChange={setDTerms} />
                  ) : (
                    <Box sel>{terms}</Box>
                  )}
                </Fld>
                <Fld label="Min. Shelf Life (Days) *"><Box sel>{shelf}</Box></Fld>
              </div>
              <Fld label="Entered By" auto="auto"><Box ro>{spName || '-'}</Box></Fld>
            </div>

            <div className="so-card">
              <div className="so-h">Salesperson</div>
              <Fld label="Entered By" auto="auto"><Box ro>{spName || '-'}</Box></Fld>
              {[0, 1, 2].map((i) => {
                const r = reps[i]
                return (
                  <div className="so-g2s" key={i}>
                    <Fld label={i === 0 ? 'Salesperson 1 (Primary) *' : `Salesperson ${i + 1}`}>
                      <Box sel>{r?.name || <em>Not assigned</em>}</Box>
                    </Fld>
                    <Fld label="%"><Box>{r && r.percent != null ? r.percent : <em>—</em>}</Box></Fld>
                  </div>
                )
              })}
            </div>

            {isEp ? (
              <>
                <div className="so-l so-lc">Sales Order Comment</div>
                <textarea className="sd-cmt" rows={3} value={dComment} onChange={(e) => setDComment(e.target.value)} />
              </>
            ) : null}
            <button type="button" className="so-lines big" onClick={() => nav(isEp ? '/orders/epicor/' + orderNum + '/lines' : '/orders/' + order.id + '/lines')}>
              <span>
                Lines ({lines.length})
              </span>
              <svg className="so-lines-ch" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M9 6l6 6-6 6" />
              </svg>
            </button>

            <div className="so-sum tl">
              <div className="so-sum-r"><span><b>Summary</b></span></div>
              <div className="so-sum-r"><span>Charges</span><span>{rp(isEp ? order.charges : gross)}</span></div>
              <div className="so-sum-r"><span>Discount</span><span>{'\u2212 ' + rp(isEp ? order.discount : discount)}</span></div>
              <div className="so-sum-line" />
              <div className="so-sum-t"><span>Order Total</span><span>{rp(total)}</span></div>
            </div>
            {isEp ? (
              <button type="button" className="so-save" disabled={saving} onClick={onSave}>
                {saving ? 'Menyimpan…' : 'Save'}
              </button>
            ) : null}
          </>
        )}
      </div>

      <nav className="so-tabs" aria-label="Sales Order">
        {TABS.map(([k, label]) => (
          <button
            key={k}
            type="button"
            className={`so-tab${(more ? k === 'more' : k === 'details') ? ' on' : ''}`}
            onClick={() => tabGo(k)}
          >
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