// frontend/src/pages/SalesOrderReleaseDetail.jsx
// Figma "54 Task Pemberian Sample 2 p2" (Release 1): detail satu release Sales Order, dibuka dari Order Releases.
// Release diturunkan dari line; Save menyimpan Ship By dan Contact di line yang sama.
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { getCustomer, getEpicorRelease, getLead, getOrder, getQuote, saveEpicorRelease, updateOrderLine } from '../api'
import { Screen } from '../components/ui'
import { useUi } from '../context/UiContext'
import '../styles/customerdetail.css'
import '../styles/salesorder.css'

const num = (n) => Number(n || 0).toLocaleString('id-ID')
const dmy = (v) => {
  if (!v) return '-'
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return '-'
  return `${d.getUTCDate()}/${d.getUTCMonth() + 1}/${d.getUTCFullYear()}`
}
const toIso = (v) => {
  if (!v) return ''
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10)
}
const plusDay = (iso, n) => {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

function Chev() {
  return (
    <svg className="so-chev" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#6B7280" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 9l6 6 6-6" />
    </svg>
  )
}

function Box({ ro, reg, end, children }) {
  return (
    <div className={`so-box${ro ? ' ro' : ''}${reg ? ' reg' : ''}`}>
      <span className="so-bv">{children}</span>
      {end || null}
    </div>
  )
}

function Fld({ label, children }) {
  return (
    <div className="so-f">
      <div className="so-l">{label}</div>
      {children}
    </div>
  )
}

function Sel({ value, onChange, options }) {
  const list = Array.from(new Set([value, ...options].filter(Boolean)))
  return (
    <div className="so-box so-sel">
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {!value ? <option value="">-</option> : null}
        {list.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
      <Chev />
    </div>
  )
}

function LocalReleaseDetail() {
  const { id, lineId, relNo } = useParams()
  const nav = useNavigate()
  const loc = useLocation()
  const { showToast } = useUi()
  const [order, setOrder] = useState(null)
  const [customer, setCustomer] = useState(null)
  const [quote, setQuote] = useState(null)
  const [lead, setLead] = useState(null)
  const [loading, setLoading] = useState(true)
  const [rev, setRev] = useState(0)
  const [saving, setSaving] = useState(false)
  const [ship, setShip] = useState(null)
  const [contact, setContact] = useState(null)
  const dateRef = useRef(null)

  useEffect(() => {
    let alive = true
    ; (async () => {
      try {
        const o = await getOrder(id)
        if (!alive) return
        setOrder(o)
        const [c, q, ld] = await Promise.all([
          o.customer ? Promise.resolve(o.customer) : o.customer_id ? getCustomer(o.customer_id).catch(() => null) : Promise.resolve(null),
          o.quote_id ? getQuote(o.quote_id).catch(() => null) : Promise.resolve(null),
          o.lead_id ? getLead(o.lead_id).catch(() => null) : Promise.resolve(null),
        ])
        if (!alive) return
        setCustomer(c)
        setQuote(q)
        setLead(ld)
      } catch (e) {
        if (alive) showToast(e.message || 'Gagal memuat release', { warn: true })
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => { alive = false }
  }, [id, rev, showToast])

  const lines = order?.lines || []
  const l = lines.find((x) => String(x.id) === String(lineId)) || null
  const found = Boolean(l) && Number(relNo) === 1
  const qty = Number(l?.qty_pcs ?? l?.qty ?? 0)
  const uom = l?.uom || 'PCS'
  const needIso = toIso(quote?.due_date || order?.order_date)
  const defShip = toIso(l?.ship_by) || (needIso ? plusDay(needIso, 1) : '')
  const shipVal = ship ?? defShip
  const contacts = Array.from(new Set([l?.ship_contact, lead?.owner_name].filter(Boolean)))
  const defContact = l?.ship_contact || contacts[0] || ''
  const contactVal = contact ?? defContact
  const dirty = shipVal !== defShip || contactVal !== defContact
  const address = [customer?.address, customer?.city, customer?.province].filter(Boolean).join(', ')

  const back = () =>
    nav(`/orders/${id}/lines/${lineId}/releases`, {
      replace: true,
      state: { pickedPart: loc.state?.pickedPart || null, partNum: loc.state?.partNum || null },
    })

  const save = async () => {
    if (!found || saving) return
    if (!dirty) { nav(`/orders/${order.id}/totals`); return }
    if (!shipVal) { showToast('Ship By wajib diisi', { warn: true }); return }
    if (needIso && shipVal < needIso) { showToast('Ship By tidak boleh lebih awal dari Need By', { warn: true }); return }
    const body = {}
    if (shipVal !== defShip) body.ship_by = shipVal
    if (contactVal !== defContact) body.ship_contact = contactVal
    setSaving(true)
    try {
      await updateOrderLine(order.id, l.id, body)
      showToast('Release tersimpan')
      setRev((n) => n + 1)
      nav(`/orders/${order.id}/totals`)
    } catch (e) {
      showToast(e?.message || 'Gagal menyimpan release', { error: true })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Screen noNav className="cd-page so-page">
      <div className="topbar cd-top">
        <button type="button" className="back" aria-label="Kembali" onClick={back}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>
        <div className="tt" style={{ flex: 1, minWidth: 0 }}>
          <div>{found ? `Release ${relNo}` : 'Release'}</div>
        </div>
      </div>

      <div className="so-scroll">
        {loading ? (
          <div className="loading-center">Memuat…</div>
        ) : !found ? (
          <div className="muted">Release tidak ditemukan</div>
        ) : (
          <>
            <div className="so-card">
              <div className="so-h sd-h14">Order Qty &amp; Dates</div>
              <Fld label="Order Qty"><Box>{num(qty)} {uom}</Box></Fld>
              <div className="sd-g2a">
                <Fld label="Need By"><Box reg>{dmy(needIso)}</Box></Fld>
                <Fld label="Ship By">
                  <div className="so-box rl-ship" onClick={() => dateRef.current?.showPicker?.()}>
                    <span className="so-bv">{shipVal ? dmy(shipVal) : '-'}</span>
                    <Chev />
                    <input
                      ref={dateRef}
                      type="date"
                      className="rl-date"
                      min={needIso || undefined}
                      value={shipVal}
                      onChange={(e) => setShip(e.target.value)}
                    />
                  </div>
                </Fld>
              </div>
            </div>

            <div className="so-card">
              <div className="so-h">Ship To</div>
              <Fld label="Customer"><Box ro>{customer?.name || '-'}</Box></Fld>
              <Fld label="Contact"><Sel value={contactVal} onChange={setContact} options={contacts} /></Fld>
              <Fld label="Ship To"><Box ro end={<b className="so-auto">AUTO</b>}>{customer?.name || '-'}</Box></Fld>
              <div className="so-addr" style={{ margin: 0 }}>{address || '-'}</div>
            </div>
          </>
        )}
      </div>

      <div className="sd-foot">
      <button type="button" className="sd-save on" onClick={save}>
          {saving ? 'Menyimpan…' : 'Save'}
        </button>
      </div>
    </Screen>
  )
}



// ───────── FDD 4.16: Release untuk Order Epicor (rute .../releases/:relNo, relNo = nomor Release atau "new") ─────────
function EpicorReleaseDetail() {
  const { orderNum, lineId, relNo } = useParams()
  const isNew = relNo === 'new'
  const nav = useNavigate()
  const { showToast } = useUi()
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState(null)
  const [form, setForm] = useState({ qty: '', need: '', ship: '' })
  const [base, setBase] = useState({ qty: '', need: '', ship: '' })
  const [saving, setSaving] = useState(false)
  const needRef = useRef(null)
  const shipRef = useRef(null)
  const backTo = `/orders/epicor/${orderNum}/lines/${lineId}/releases`

  useEffect(() => {
    let alive = true
    setLoading(true)
    getEpicorRelease(orderNum, lineId, relNo)
      .then((r) => {
        if (!alive) return
        const x = r?.release || {}
        const f = { qty: x.qty ? String(x.qty) : '', need: x.need_by || '', ship: x.ship_by || '' }
        setData(r)
        setForm(f)
        setBase(f)
      })
      .catch((e) => { if (alive) showToast(e?.message || 'Gagal memuat release', { warn: true }) })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [orderNum, lineId, relNo, showToast])

  const r = data?.release || null
  const uom = r?.uom || data?.uom || 'PCS'
  const dirty = JSON.stringify(form) !== JSON.stringify(base)
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }))

  const save = async () => {
    if (saving || !r) return
    if (!isNew && !dirty) { nav(backTo, { replace: true }); return }
    const q = Number(String(form.qty).replace(',', '.')) || 0
    if (q <= 0) { showToast('Order Qty harus lebih dari 0', { warn: true }); return }
    if (!form.need) { showToast('Need By wajib diisi', { warn: true }); return }
    setSaving(true)
    try {
      await saveEpicorRelease(orderNum, lineId, isNew ? 'new' : relNo, { qty: q, need_by: form.need, ship_by: form.ship || null })
      showToast('Release tersimpan')
      nav(backTo, { replace: true })
    } catch (e) {
      showToast(e?.message || 'Gagal menyimpan release', { error: true })
    } finally {
      setSaving(false)
    }
  }

  const dateBox = (ref, key) => (
    <div className="so-box rl-ship" onClick={() => ref.current?.showPicker?.()}>
      <span className="so-bv">{form[key] ? dmy(form[key]) : '-'}</span>
      <Chev />
      <input ref={ref} type="date" className="rl-date" value={form[key]} onChange={(e) => set(key)(e.target.value)} />
    </div>
  )

  return (
    <Screen noNav className="cd-page so-page">
      <div className="topbar cd-top">
        <button type="button" className="back" aria-label="Kembali" onClick={() => nav(backTo, { replace: true })}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>
        <div className="tt" style={{ flex: 1, minWidth: 0 }}>
          <div>{isNew ? 'New Release' : `Release ${relNo}`}</div>
        </div>
      </div>

      <div className="so-scroll">
        {loading ? (
          <div className="loading-center">Memuat…</div>
        ) : !r ? (
          <div className="muted">Release tidak ditemukan</div>
        ) : (
          <>
            <div className="so-card">
              <div className="so-h sd-h14">Order Qty &amp; Dates</div>
              <Fld label="Order Qty *">
                <div className="so-box">
                  <input
                    className="so-bv"
                    inputMode="decimal"
                    value={form.qty}
                    onChange={(e) => set('qty')(e.target.value.replace(/[^0-9.,]/g, ''))}
                    style={{ border: 0, background: 'transparent', outline: 'none', width: '100%', padding: 0, font: 'inherit', color: 'inherit' }}
                  />
                  <span className="so-bv" style={{ flex: 'none', marginLeft: 6 }}>{uom}</span>
                </div>
              </Fld>
              <div className="sd-g2a">
                <Fld label="Need By *">{dateBox(needRef, 'need')}</Fld>
                <Fld label="Ship By">{dateBox(shipRef, 'ship')}</Fld>
              </div>
            </div>

            <div className="so-card">
              <div className="so-h">Ship To</div>
              <Fld label="Customer"><Box ro>{r.customer || '-'}</Box></Fld>
              <Fld label="Contact"><Box ro>{r.contact || '-'}</Box></Fld>
              <Fld label="Ship To"><Box ro end={r.auto ? <b className="so-auto">AUTO</b> : null}>{r.auto ? r.customer || '-' : r.ship_to}</Box></Fld>
              <div className="so-addr" style={{ margin: 0 }}>{r.address || '-'}</div>
            </div>
          </>
        )}
      </div>

      <div className="sd-foot">
        <button type="button" className="sd-save on" onClick={save} disabled={saving || loading || !r}>
          {saving ? 'Menyimpan…' : 'Save'}
        </button>
      </div>
    </Screen>
  )
}

/** Order Epicor memakai layar Epicor; Order lokal tetap memakai layar lama tanpa perubahan. */
export default function SalesOrderReleaseDetail() {
  const { orderNum } = useParams()
  return orderNum ? <EpicorReleaseDetail /> : <LocalReleaseDetail />
}