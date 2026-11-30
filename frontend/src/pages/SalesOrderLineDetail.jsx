// frontend/src/pages/SalesOrderLineDetail.jsx
// Figma "54 Task Pemberian Sample 2 p2" (Line 1): detail satu line Sales Order, dibuka dari Order Lines.
// Save menyimpan Part, UOM, Sales Category, dan Comment Order lewat PATCH /orders/{id}/lines/{lineId}.
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  getCustomer,
  getCustomers,
  getEpicorLine,
  getEpicorLineOptions,
  getEpicorPartUoms,
  getOrder,
  getProductInventory,
  getProducts,
  getQuote,
  saveEpicorLine,
  searchQuoteProducts,
  updateOrderLine,
} from '../api'
import { listOf } from '../lib/format'
import { Screen } from '../components/ui'
import { useUi } from '../context/UiContext'
import { quoteCode } from '../lib/leadCode'
import '../styles/customerdetail.css'
import '../styles/salesorder.css'

const num = (n) => Number(n || 0).toLocaleString('id-ID')
const dec = (n) => Number(n || 0).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const rp = (n) => `Rp ${num(n)}`
const pct = (n) => String(Number(n || 0)).replace('.', ',')
const catLabel = (g) => (g === 'Horeka' ? 'Food Service—HORECA' : g || '')
const UOMS = ['PCS', 'DUS', 'KG']
const PKG_UOMS = ['Gr', 'Kg']

function Chev({ s = 13 }) {
  return (
    <svg className="so-chev" width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="#6B7280" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 9l6 6 6-6" />
    </svg>
  )
}

function Box({ sel, reg, end, children }) {
  return (
    <div className={`so-box${reg ? ' reg' : ''}`}>
      <span className="so-bv">{children}</span>
      {end || null}
      {sel ? <Chev /> : null}
    </div>
  )
}

function Mag({ onClick }) {
  return (
    <button type="button" className="sd-mag" aria-label="Cari Part" onClick={onClick}>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#1E4FD6" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="M20 20l-4.9-4.9" />
      </svg>
    </button>
  )
}

function Sel({ value, onChange, options }) {
  const seen = new Set()
  const list = []
  ;[value, ...options].forEach((o) => {
    const k = String(o || '').toLowerCase()
    if (o && !seen.has(k)) { seen.add(k); list.push(o) }
  })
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

function Fld({ label, children }) {
  return (
    <div className="so-f">
      <div className="so-l">{label}</div>
      {children}
    </div>
  )
}

function Q({ label, value, tone, unit = 'PCS' }) {
  return (
    <div className={`sd-q${tone ? ` ${tone}` : ''}`}>
      <div className="sd-q-l"><i>?</i>{label}</div>
      <div className="sd-q-r">
        <b>{value}</b>
        <span className="sd-unit">{unit}<Chev s={9} /></span>
      </div>
    </div>
  )
}

function LocalLineDetail() {
  const { id, lineId } = useParams()
  const nav = useNavigate()
  const loc = useLocation()
  const { showToast } = useUi()
  const [order, setOrder] = useState(null)
  const [customer, setCustomer] = useState(null)
  const [quote, setQuote] = useState(null)
  const [loading, setLoading] = useState(true)
  const [rev, setRev] = useState(0)
  const [saving, setSaving] = useState(false)
  const [groups, setGroups] = useState([])
  const [cats, setCats] = useState([])
  const [grp, setGrp] = useState('')
  const [cat, setCat] = useState('')
  const [uom, setUom] = useState('PCS')
  const [pkg, setPkg] = useState('Gr')
  const [cmt, setCmt] = useState('')
  const [pick, setPick] = useState(null)
  const [stock, setStock] = useState(null)
  const [prodMap, setProdMap] = useState(null)

  useEffect(() => {
    let alive = true
    ; (async () => {
      try {
        if (!id) return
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
        if (alive) showToast(e.message || 'Gagal memuat line', { warn: true })
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => { alive = false }
  }, [id, rev, showToast])

  const lines = order?.lines || []
  const idx = lines.findIndex((x) => String(x.id) === String(lineId))
  const l = idx >= 0 ? lines[idx] : null
  const ql = l ? quote?.lines?.find((x) => String(x.product_id) === String(l.product_id)) : null
  const qlNo = ql ? quote.lines.indexOf(ql) + 1 : idx + 1
  const needProd = !loading && Boolean(l) && !l.product && !ql?.product
  const p = l ? l.product || ql?.product || prodMap?.get(l.product_id) || null : null
  const qty = Number(l?.qty_pcs ?? l?.qty ?? 0)
  const price = Number(l?.unit_price || 0)
  const gross = qty * price
  const disc = Number(l?.discount || 0)
  const d1 = ql ? Number(ql.disc1_percent || 0) : gross > 0 ? Math.round((disc / gross) * 10000) / 100 : 0
  const d2 = ql ? Number(ql.disc2_percent || 0) : 0
  const d3 = ql ? Number(ql.disc3_percent || 0) : 0
  const d4 = ql ? Number(ql.disc4_percent || 0) : 0
  const code = quote ? (quote.lead_id ? quoteCode({ id: quote.lead_id }) : quote.quote_number) : '-'
  const group = catLabel(customer?.customer_group)
  const shown = pick || p
  const savedCat = l?.sales_category || group
  const savedCmt = l?.comment || ''
  const savedUom = l?.uom || 'PCS'
  const partChanged = Boolean(pick) && pick.id !== l?.product_id
  const dirty = Boolean(l) && (partChanged || uom !== savedUom || cat !== savedCat || cmt !== savedCmt)

  useEffect(() => {
    if (!needProd || prodMap) return undefined
    let alive = true
    getProducts({})
      .then((r) => { if (alive) setProdMap(new Map(listOf(r).map((x) => [x.id, x]))) })
      .catch(() => { })
    return () => { alive = false }
  }, [needProd, prodMap])

  useEffect(() => {
    if (!order) return undefined
    let alive = true
    if (order.quote_id) {
      searchQuoteProducts(order.quote_id, {})
        .then((r) => {
          if (!alive) return
          setGroups((r?.groups || []).map((x) => (typeof x === 'string' ? x : x?.name || x?.product_group || x?.label)).filter(Boolean))
        })
        .catch(() => { })
    }
    getCustomers({})
      .then((r) => {
        if (!alive) return
        setCats(Array.from(new Set(listOf(r).map((c) => c.customer_group).filter(Boolean))).map(catLabel))
      })
      .catch(() => { })
    return () => { alive = false }
  }, [order?.quote_id]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!l) return
    setGrp(p?.product_group || '')
    setCat(l.sales_category || group)
    setUom(l.uom || 'PCS')
    setCmt(l.comment || '')
  }, [l?.id, l?.sales_category, l?.comment, l?.uom, p?.product_group, group]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!l?.product_id) return undefined
    let alive = true
    setStock(null)
    getProductInventory(l.product_id)
      .then((r) => {
        if (!alive) return
        const rows = r && !Array.isArray(r) && 'on_hand_qty' in r ? [r] : listOf(r)
        if (!rows.length) { setStock({ onHand: null, available: null }); return }
        const sum = (f) => rows.reduce((s, x) => s + Number(f(x) || 0), 0)
        setStock({
          onHand: sum((x) => x.on_hand_qty),
          available: sum((x) => x.available_qty ?? Number(x.on_hand_qty || 0) - Number(x.allocated_qty || 0)),
        })
      })
      .catch(() => { if (alive) setStock({ onHand: null, available: null }) })
    return () => { alive = false }
  }, [l?.product_id]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { setPick(loc.state?.pickedPart || null) }, [lineId, loc.state]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (pick?.product_group) setGrp(pick.product_group) }, [pick])

  const save = async () => {
    if (!l || saving) return
    if (!dirty) { nav(`/orders/${order.id}/totals`); return }
    if (!cat) { showToast('Sales Category wajib diisi', { warn: true }); return }
    const body = {}
    if (partChanged) body.product_id = pick.id
    if (uom !== savedUom) body.uom = uom
    if (cat !== savedCat) body.sales_category = cat
    if (cmt !== savedCmt) body.comment = cmt
    setSaving(true)
    try {
      await updateOrderLine(order.id, l.id, body)
      showToast('Line tersimpan')
      setRev((n) => n + 1)
      nav(`/orders/${order.id}/totals`)
    } catch (e) {
      showToast(e?.message || 'Gagal menyimpan line', { error: true })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Screen noNav className="cd-page so-page">
      <div className="topbar cd-top">
        <button type="button" className="back" aria-label="Kembali" onClick={() => nav(`/orders/${id}/lines`, { replace: true })}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>
        <div className="tt" style={{ flex: 1, minWidth: 0 }}>
          <div>{l ? `Line ${idx + 1}` : 'Line'}</div>
        </div>
      </div>

      <div className="so-scroll">
        {loading ? (
          <div className="loading-center">Memuat…</div>
        ) : !l ? (
          <div className="muted">Line tidak ditemukan</div>
        ) : (
          <>
            <div className="so-card">
              <div className="so-h sd-h14">Line Detail</div>
              <Fld label="Product Group *"><Sel value={grp} onChange={setGrp} options={groups} /></Fld>
              <div className="sd-g2a">
                <Fld label="Part *">
                  <Box reg end={<Mag onClick={() => nav(`/orders/${id}/lines/${lineId}/search-part`, { state: { currentId: shown?.id ?? l.product_id ?? null } })} />}>
                    {shown?.part_num || l.custom_part_name || `Part #${l.product_id}`}
                  </Box>
                </Fld>
                <Fld label="Sales Category *"><Sel value={cat} onChange={setCat} options={cats} /></Fld>
              </div>
              <div className="so-g2">
                <Fld label="Rev"><Box reg>{shown?.revision ?? '-'}</Box></Fld>
                <Fld label="Description"><Box reg>{shown?.description || ql?.description || '-'}</Box></Fld>
              </div>
              <div className="so-g2">
                <Fld label="Quote Number"><Box reg>{code}</Box></Fld>
                <Fld label="Quote Line"><Box reg>{qlNo || '-'}</Box></Fld>
              </div>
            </div>

            <div className="so-card">
              <div className="sd-head">
                <div className="so-h">Status</div>
                <i className="sd-openline">Open Line</i>
              </div>
              <div className="so-h">Quantities</div>
              <div className="sd-qg">
                <Q label="On Hand" value={stock?.onHand == null ? '-' : dec(stock.onHand)} />
                <Q label="Available" value={stock?.available == null ? '-' : dec(stock.available)} />
                <Q label="This Line" value={dec(qty)} tone="cur" />
                <Q label="Shipped" value="0,00" tone="off" />
              </div>
            </div>

            <div className="so-card">
              <div className="so-h">Order Qty &amp; Price</div>
              <div className="so-g2">
                <Fld label="Order Qty *"><Box reg>{num(qty)}</Box></Fld>
                <Fld label="UOM *"><Sel value={uom} onChange={setUom} options={UOMS} /></Fld>
              </div>
              <div className="so-g2">
                <Fld label="Package Size"><Box reg>{num(l.gramasi_gr)}</Box></Fld>
                <Fld label="UOM"><Sel value={pkg} onChange={setPkg} options={PKG_UOMS} /></Fld>
              </div>
              <Fld label="Unit Price (Rp) *"><Box reg>{num(price)}</Box></Fld>
            </div>

            <div className="so-card">
              <div className="so-h">Line Discount</div>
              <div className="sd-d4">
                {[d1, d2, d3, d4].map((v, i) => (
                  <Fld key={i} label={`Disc ${i + 1} (%)`}><Box reg>{pct(v)}</Box></Fld>
                ))}
              </div>
              <div className="sd-note">Discount is applied per Line in Epicor, not at the Order Header.</div>
            </div>

            <div className="so-l so-lc">Comment Order</div>
            <textarea
              className="sd-cmt"
              rows={3}
              value={cmt}
              onChange={(e) => setCmt(e.target.value)}
              placeholder="What was introduced, prospect's initial reaction, etc."
            />

            <div className="so-sum">
              <div className="so-sum-r"><span>Ext Price</span><span>{rp(gross)}</span></div>
              <div className="so-sum-r"><span>Disc 1 ({pct(d1)}%)</span><span>− {rp(disc)}</span></div>
              <div className="so-sum-line" />
              <div className="so-sum-t"><span>Line Total</span><span>{rp(l.line_total)}</span></div>
            </div>

            <button
              type="button"
              className="so-lines sd-rel"
              onClick={() => nav(`/orders/${id}/lines/${lineId}/releases`, { state: { pickedPart: pick, partNum: shown?.part_num || null } })}
            >
              Releases (1)
            </button>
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


// ───────── FDD 4.14: Line Detail untuk Order Epicor (rute /orders/epicor/:orderNum/lines/:lineId, lineId = nomor baris atau "new") ─────────
const toNum = (s) => Number(String(s ?? '').replace(',', '.')) || 0
const sv = (n) => (Number(n) ? String(n) : '')
const formOf = (r) => ({
  part_num: r?.part_num || '',
  product_group: r?.product_group || '',
  sales_category: r?.sales_category || '',
  uom: r?.uom || '',
  qty: sv(r?.qty),
  unit_price: sv(r?.unit_price),
  disc1: sv(r?.disc1),
  disc2: sv(r?.disc2),
  disc3: sv(r?.disc3),
  disc4: sv(r?.disc4),
  comment: r?.comment || '',
})
const EMPTY = formOf(null)

// Epicor menghitung Disc 1-4 bertingkat (terbukti): tiap Disc dihitung dari sisa setelah Disc sebelumnya.
function cascade(ext, discs) {
  let rem = ext
  const parts = discs.map((p) => {
    const a = Math.round(rem * (p / 100) * 100) / 100
    rem -= a
    return a
  })
  return { parts, total: Math.round(rem * 100) / 100 }
}

function CodeSel({ value, onChange, options }) {
  const list = !value || options.some((o) => o.code === value) ? options : [{ code: value, description: '' }, ...options]
  return (
    <div className="so-box so-sel">
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {!value ? <option value="">-</option> : null}
        {list.map((o) => (
          <option key={o.code} value={o.code}>
            {o.description && o.description !== o.code ? `${o.code} · ${o.description}` : o.code}
          </option>
        ))}
      </select>
      <Chev />
    </div>
  )
}

function NumInp({ value, onChange }) {
  return (
    <div className="so-box">
      <input
        className="so-bv"
        inputMode="decimal"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/[^0-9.,]/g, ''))}
        style={{ border: 0, background: 'transparent', outline: 'none', width: '100%', padding: 0, font: 'inherit', color: 'inherit' }}
      />
    </div>
  )
}

function EpicorLineDetail() {
  const { orderNum, lineId } = useParams()
  const isNew = lineId === 'new'
  const nav = useNavigate()
  const loc = useLocation()
  const { showToast } = useUi()
  const [loading, setLoading] = useState(!isNew)
  const [line, setLine] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const [base, setBase] = useState(EMPTY)
  const [opts, setOpts] = useState({ product_groups: [], sales_categories: [] })
  const [uoms, setUoms] = useState([])
  const [busy, setBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const handled = useRef('')
  const backTo = `/orders/epicor/${orderNum}/lines`
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }))

  useEffect(() => {
    let alive = true
    getEpicorLineOptions()
      .then((o) => { if (alive) setOpts({ product_groups: o?.product_groups || [], sales_categories: o?.sales_categories || [] }) })
      .catch(() => { })
    return () => { alive = false }
  }, [])

  useEffect(() => {
    if (isNew) { setLoading(false); return undefined }
    let alive = true
    setLoading(true)
    getEpicorLine(orderNum, lineId)
      .then((r) => { if (!alive) return; setLine(r); setForm(formOf(r)); setBase(formOf(r)) })
      .catch((e) => { if (alive) showToast(e?.message || 'Gagal memuat line', { warn: true }) })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [orderNum, lineId, isNew, showToast])

  useEffect(() => {
    if (!form.part_num) { setUoms([]); return undefined }
    let alive = true
    getEpicorPartUoms(form.part_num)
      .then((r) => { if (alive) setUoms(Array.isArray(r) ? r : []) })
      .catch(() => { if (alive) setUoms([]) })
    return () => { alive = false }
  }, [form.part_num])

  // Hitung ulang di Epicor tanpa menyimpan; hanya kolom di "take" yang diambil dari hasilnya
  const preview = async (body, take) => {
    setBusy(true)
    try {
      const r = await saveEpicorLine(orderNum, isNew ? 'new' : lineId, { ...body, preview: true })
      const row = r?.line || r
      const next = formOf(row)
      setLine(row)
      setForm((f) => {
        const n = { ...f }
        take.forEach((k) => { n[k] = next[k] })
        return n
      })
    } catch (e) {
      showToast(e?.message || 'Gagal menghitung ulang di Epicor', { warn: true })
    } finally {
      setBusy(false)
    }
  }

  const onUom = (u) => {
    if (u === form.uom) return
    setForm((f) => ({ ...f, uom: u }))
    if (!form.part_num) return
    preview({ part_num: form.part_num, uom: u, ...(toNum(form.qty) > 0 ? { qty: toNum(form.qty) } : {}) }, ['uom', 'qty', 'unit_price'])
  }

  // Part terpilih dari Search Part (Gambar 4.15) kembali lewat location.state.pickedPart = { part_num }
  useEffect(() => {
    const pp = loc.state?.pickedPart
    const key = `${loc.key}:${pp?.part_num || ''}`
    if (loading || !pp?.part_num || handled.current === key) return
    handled.current = key
    if (pp.part_num === form.part_num) return
    preview(
      { part_num: pp.part_num, ...(toNum(form.qty) > 0 ? { qty: toNum(form.qty) } : {}) },
      ['part_num', 'product_group', 'uom', 'qty', 'unit_price', ...(form.sales_category ? [] : ['sales_category'])],
    )
  }, [loc.state, loc.key, loading]) // eslint-disable-line react-hooks/exhaustive-deps

  const dirty = JSON.stringify(form) !== JSON.stringify(base)
  const q = toNum(form.qty)
  const pr = toNum(form.unit_price)
  const discs = [1, 2, 3, 4].map((i) => toNum(form[`disc${i}`]))
  const ext = q * pr
  const cas = cascade(ext, discs)
  const total = dirty || !line ? cas.total : Number(line.line_total ?? cas.total)

  const save = async () => {
    if (saving || busy) return
    if (!dirty) { nav(backTo, { replace: true }); return }
    const warn = (m) => showToast(m, { warn: true })
    if (!form.part_num) return warn('Part wajib diisi')
    if (!form.product_group) return warn('Product Group wajib diisi')
    if (!form.sales_category) return warn('Sales Category wajib diisi')
    if (q <= 0) return warn('Order Qty harus lebih dari 0')
    if (pr <= 0) return warn('Unit Price harus lebih dari 0')
    const u = uoms.find((x) => x.code === form.uom)
    if (u && !u.allow_decimals && !Number.isInteger(q)) return warn(`UOM ${u.code} tidak boleh desimal`)
    setSaving(true)
    try {
      await saveEpicorLine(orderNum, isNew ? 'new' : lineId, {
        part_num: form.part_num,
        product_group: form.product_group,
        sales_category: form.sales_category,
        uom: form.uom,
        qty: q,
        unit_price: pr,
        disc1: discs[0],
        disc2: discs[1],
        disc3: discs[2],
        disc4: discs[3],
        comment: form.comment,
      })
      showToast('Line tersimpan')
      nav(backTo, { replace: true })
    } catch (e) {
      showToast(e?.message || 'Gagal menyimpan line', { error: true })
    } finally {
      setSaving(false)
    }
  }

  const unit = line?.uom || form.uom || 'PCS'
  const stockVal = (k) => (line ? dec(line[k]) : '-')

  return (
    <Screen noNav className="cd-page so-page">
      <div className="topbar cd-top">
        <button type="button" className="back" aria-label="Kembali" onClick={() => nav(backTo, { replace: true })}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>
        <div className="tt" style={{ flex: 1, minWidth: 0 }}>
          <div>{isNew ? 'New Line' : `Line ${line?.line ?? lineId}`}</div>
        </div>
      </div>

      <div className="so-scroll">
        {loading ? (
          <div className="loading-center">Memuat…</div>
        ) : !isNew && !line ? (
          <div className="muted">Line tidak ditemukan</div>
        ) : (
          <>
            <div className="so-card">
              <div className="so-h sd-h14">Line Detail</div>
              <Fld label="Product Group *"><CodeSel value={form.product_group} onChange={set('product_group')} options={opts.product_groups} /></Fld>
              <div className="sd-g2a">
                <Fld label="Part *">
                  <Box reg end={<Mag onClick={() => nav(`/orders/epicor/${orderNum}/lines/${lineId}/search-part`, { state: { currentPart: form.part_num || null } })} />}>
                    {form.part_num || '-'}
                  </Box>
                </Fld>
                <Fld label="Sales Category *"><CodeSel value={form.sales_category} onChange={set('sales_category')} options={opts.sales_categories} /></Fld>
              </div>
              <div className="so-g2">
                <Fld label="Rev"><Box reg>{line?.revision || '-'}</Box></Fld>
                <Fld label="Description"><Box reg>{line?.description || '-'}</Box></Fld>
              </div>
              <div className="so-g2">
                <Fld label="Quote Number"><Box reg>{line?.quote_num ?? '-'}</Box></Fld>
                <Fld label="Quote Line"><Box reg>{line?.quote_line ?? '-'}</Box></Fld>
              </div>
            </div>

            <div className="so-card">
              <div className="sd-head">
                <div className="so-h">Status</div>
                <i className="sd-openline">{line && !line.open ? 'Closed' : 'Open Line'}</i>
              </div>
              <div className="so-h">Quantities</div>
              <div className="sd-qg">
                <Q label="On Hand" value={stockVal('on_hand')} unit={unit} />
                <Q label="Available" value={stockVal('available')} unit={unit} />
                <Q label="This Line" value={stockVal('this_line')} unit={unit} tone="cur" />
                <Q label="Shipped" value={stockVal('shipped')} unit={unit} tone="off" />
              </div>
            </div>

            <div className="so-card">
              <div className="so-h">Order Qty &amp; Price</div>
              <div className="so-g2">
                <Fld label="Order Qty *"><NumInp value={form.qty} onChange={set('qty')} /></Fld>
                <Fld label="UOM *"><CodeSel value={form.uom} onChange={onUom} options={uoms} /></Fld>
              </div>
              <Fld label="Unit Price (Rp) *"><NumInp value={form.unit_price} onChange={set('unit_price')} /></Fld>
            </div>

            <div className="so-card">
              <div className="so-h">Line Discount</div>
              <div className="sd-d4">
                {[1, 2, 3, 4].map((i) => (
                  <Fld key={i} label={`Disc ${i} (%)`}><NumInp value={form[`disc${i}`]} onChange={set(`disc${i}`)} /></Fld>
                ))}
              </div>
              <div className="sd-note">Discount is applied per Line in Epicor, not at the Order Header.</div>
            </div>

            <div className="so-l so-lc">Comment Order</div>
            <textarea
              className="sd-cmt"
              rows={3}
              value={form.comment}
              onChange={(e) => set('comment')(e.target.value)}
              placeholder="What was introduced, prospect's initial reaction, etc."
            />

            <div className="so-sum">
              <div className="so-sum-r"><span>Ext Price</span><span>{rp(ext)}</span></div>
              <div className="so-sum-r"><span>Disc 1 ({pct(discs[0])}%)</span><span>− {rp(cas.parts[0])}</span></div>
              {[1, 2, 3].map((i) => (discs[i] > 0 ? (
                <div className="so-sum-r" key={i}><span>Disc {i + 1} ({pct(discs[i])}%)</span><span>− {rp(cas.parts[i])}</span></div>
              ) : null))}
              <div className="so-sum-line" />
              <div className="so-sum-t"><span>Line Total</span><span>{rp(total)}</span></div>
            </div>

            <button
              type="button"
              className="so-lines sd-rel"
              disabled={isNew}
              onClick={() => nav(`/orders/epicor/${orderNum}/lines/${lineId}/releases`)}
            >
              Releases ({line?.releases ?? 0})
            </button>
          </>
        )}
      </div>

      <div className="sd-foot">
        <button type="button" className="sd-save on" onClick={save} disabled={saving || busy}>
          {saving ? 'Menyimpan…' : busy ? 'Menghitung…' : 'Save'}
        </button>
      </div>
    </Screen>
  )
}

/** Order Epicor memakai layar Epicor; Order lokal tetap memakai layar lama tanpa perubahan. */
export default function SalesOrderLineDetail() {
  const { orderNum } = useParams()
  return orderNum ? <EpicorLineDetail /> : <LocalLineDetail />
}