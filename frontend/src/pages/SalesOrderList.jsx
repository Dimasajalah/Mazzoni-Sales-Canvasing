// frontend/src/pages/SalesOrderList.jsx
// Figma "20 Menu Customer" (menu Sales Order): daftar order dengan pencarian, Filter Order Line, dan Urutkan Berdasarkan.
// Pencarian, filter, dan pengurutan dikerjakan di layar dari seluruh daftar order.
import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { getCustomer, getOrder, getOrders, getProducts } from '../api'
import { Screen } from '../components/ui'
import HomeTopBar from '../components/HomeTopBar'
import { useAuth } from '../context/AuthContext'
import { useUi } from '../context/UiContext'
import { useShortScrollThumb } from '../hooks/useShortScrollThumb'
import { listOf } from '../lib/format'
import { canOrder } from '../lib/roles'
import '../styles/customerdetail.css'
import '../styles/salesorder.css'

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const dstr = (v) => {
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? '-' : `${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`
}
const ts = (v) => {
  const t = new Date(v).getTime()
  return Number.isNaN(t) ? 0 : t
}
const rp = (n) => `Rp ${Number(n || 0).toLocaleString('id-ID')}`
const CLOSED = ['CLOSED', 'COMPLETED', 'CANCELLED', 'INVOICED']
const isClosed = (o) => CLOSED.includes(String(o.status || '').toUpperCase())

const SIZE_UNIT = { kg: 'kg', g: 'g', gr: 'g', ml: 'ml', l: 'l' }
const sizeOf = (desc) => {
  const m = String(desc || '').match(/(\d+(?:[.,]\d+)?)\s?(kg|gr|g|ml|l)\b/i)
  return m ? `${m[1]}${SIZE_UNIT[m[2].toLowerCase()]}` : ''
}
const UNIT_BASE = { kg: 1000, g: 1, ml: 1, l: 1000 }
const sizeVal = (s) => {
  const m = String(s).match(/^(\d+(?:[.,]\d+)?)(kg|g|ml|l)$/)
  return m ? Number(m[1].replace(',', '.')) * UNIT_BASE[m[2]] : Infinity
}

const nameOf = (o) => o.customer?.name || o.customer_name || o._cname || ''
const dateOf = (o) => ts(o.order_date || o.created_at)
const qtyOf = (o) => (o.lines || []).reduce((s, l) => s + Number(l.qty_pcs ?? l.qty ?? 0), 0)
const RECENT = 7 * 86400000

const SORT_OPTS = [
  ['part', 'Part Number'],
  ['name', 'Customer Name'],
  ['qty', 'Qty (Tertinggi–Terendah)'],
  ['pkg', 'Package Size'],
  ['status', 'Status'],
]

const Chev = ({ c = '#D6CFC0', s = 15 }) => (
  <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M9 6l6 6-6 6" />
  </svg>
)

export default function SalesOrderList() {
  const nav = useNavigate()
  const loc = useLocation()
  const { showToast } = useUi()
  const { user } = useAuth()
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [q, setQ] = useState(loc.state?.q || '')
  const [sort, setSort] = useState('name')
  const [sortOpen, setSortOpen] = useState(false)
  const [sheet, setSheet] = useState(false)
  const [pkg, setPkg] = useState('')
  const [fOpen, setFOpen] = useState(true)
  const [fClosed, setFClosed] = useState(true)
  const [dPkg, setDPkg] = useState('')
  const [dOpen, setDOpen] = useState(true)
  const [dClosed, setDClosed] = useState(true)
  const [prodMap, setProdMap] = useState(new Map())
  const [tick, setTick] = useState(0)
  const { scrollRef, trackRef, thumbRef } = useShortScrollThumb(`${loading}:${orders.length}`)

  useEffect(() => {
    let alive = true
      ; (async () => {
        try {
          const raw = listOf(await getOrders({}))
          const full = await Promise.all(
            raw.map((o) => (o.lines ? Promise.resolve(o) : getOrder(o.id).then((d) => ({ ...o, ...d })).catch(() => o))),
          )
          const cache = new Map()
          const named = await Promise.all(
            full.map(async (o) => {
              if (nameOf(o) || !o.customer_id) return o
              if (!cache.has(o.customer_id)) cache.set(o.customer_id, getCustomer(o.customer_id).catch(() => null))
              const c = await cache.get(o.customer_id)
              return { ...o, _cname: c?.name || '' }
            }),
          )
          if (alive) setOrders(named)
        } catch (e) {
          if (alive) showToast(e.message || 'Gagal memuat Sales Order', { warn: true })
        } finally {
          if (alive) setLoading(false)
        }
      })()
    return () => { alive = false }
  }, [showToast, tick])

  useEffect(() => {
    let alive = true
    getProducts({})
      .then((r) => { if (alive) setProdMap(new Map(listOf(r).map((p) => [p.id, p]))) })
      .catch(() => { })
    return () => { alive = false }
  }, [])

  const lineSize = (l) => sizeOf(l.product?.description || prodMap.get(l.product_id)?.description || l.description)
  const partOf = (o) =>
    (o.lines || [])
      .map((l) => l.product?.part_num || prodMap.get(l.product_id)?.part_num || '')
      .filter(Boolean)
      .sort()[0] || ''
  const pkgOf = (o) => sizeVal((o.lines || []).map(lineSize).find(Boolean) || '')

  const pkgs = Array.from(
    new Set([
      ...Array.from(prodMap.values()).map((p) => sizeOf(p.description)),
      ...orders.flatMap((o) => (o.lines || []).map(lineSize)),
    ].filter(Boolean)),
  ).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))

  const t = q.trim().toLowerCase()
  const shown = orders.filter((o) => {
    if (t && !`${nameOf(o)} ${o.order_number}`.toLowerCase().includes(t)) return false
    if (isClosed(o) ? !fClosed : !fOpen) return false
    if (pkg && !(o.lines || []).some((l) => lineSize(l) === pkg)) return false
    return true
  })

  const byName = (a, b) => nameOf(a).localeCompare(nameOf(b)) || dateOf(b) - dateOf(a)
  const SORTS = {
    part: (a, b) => (partOf(a) || '\uffff').localeCompare(partOf(b) || '\uffff') || byName(a, b),
    qty: (a, b) => qtyOf(b) - qtyOf(a) || byName(a, b),
    pkg: (a, b) => pkgOf(a) - pkgOf(b) || byName(a, b),
    status: (a, b) => Number(isClosed(a)) - Number(isClosed(b)) || byName(a, b),
  }

  const groups = []
  if (sort !== 'name') {
    groups.push({ key: '', rows: [...shown].sort(SORTS[sort]) })
  } else {
    const now = Date.now()
    const isRecent = (o) => now - dateOf(o) <= RECENT
    const recent = shown.filter(isRecent).sort((a, b) => dateOf(b) - dateOf(a))
    if (recent.length) groups.push({ key: 'recent', rows: recent })
    const map = new Map()
    shown.filter((o) => !isRecent(o)).sort(byName).forEach((o) => {
      const L = (nameOf(o).trim()[0] || '#').toUpperCase()
      const k = /[A-Z]/.test(L) ? L : '#'
      if (!map.has(k)) map.set(k, [])
      map.get(k).push(o)
    })
    Array.from(map.keys()).sort().forEach((k) => groups.push({ key: k, rows: map.get(k) }))
  }

  const active = (pkg ? 1 : 0) + (fOpen && fClosed ? 0 : 1)

  const openSheet = () => {
    setDPkg(pkg)
    setDOpen(fOpen)
    setDClosed(fClosed)
    setSortOpen(false)
    setSheet(true)
  }
  const reset = () => { setDPkg(''); setDOpen(true); setDClosed(true) }
  const apply = () => {
    if (!dOpen && !dClosed) { showToast('Pilih minimal satu status', { warn: true }); return }
    setPkg(dPkg)
    setFOpen(dOpen)
    setFClosed(dClosed)
    setSheet(false)
  }

  return (
    <Screen noNav className="cd-page lts-page so-page ol-page">
      <HomeTopBar title="Sales Order" onRefresh={() => { setLoading(true); setTick((t) => t + 1) }} />

      <div className="cd-scroll so-scroll" ref={scrollRef}>
        <div className="ol-search">
          <div className="ol-find">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#9C9487" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="10.5" cy="10.5" r="6.5" />
              <path d="M20 20l-4.9-4.9" />
            </svg>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by Name" />
          </div>
          <div className="ol-bar">
            <button type="button" className="ol-btn" onClick={openSheet}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#4B3F2F" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 5h18l-7 8v6l-4-2v-4z" />
              </svg>
              Filter
              {active > 0 ? <span className="ol-badge">{active}</span> : null}
            </button>
            <button type="button" className="ol-btn" onClick={() => { setSheet(false); setSortOpen(true) }}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#4B3F2F" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3" />
              </svg>
              Sort
            </button>
            <span className="ol-count">{loading ? '' : `${shown.length} Results`}</span>
          </div>
        </div>

        {loading ? (
          <div className="loading-center">Memuat…</div>
        ) : shown.length === 0 ? (
          <div className="muted">Tidak ada order yang cocok</div>
        ) : (
          groups.map((g) => (
            <div key={g.key || 'all'}>
              {g.key === 'recent' ? (
                <div className="ol-g recent">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#C9560F" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 7v5l3 2" />
                  </svg>
                  Recently Added
                </div>
              ) : g.key ? (
                <div className="ol-g">{g.key}</div>
              ) : null}
                            <div className="ol-box">
              {g.rows.map((o) => {
                const closed = isClosed(o)
                return (
                  <button key={o.id} type="button" className="ol-row" onClick={() => nav(`/orders/${o.id}`)}>
                    <span className="ol-l">
                      <b>{nameOf(o) || '-'}</b>
                      <span>{o.order_number}</span>
                      <i>{dstr(o.order_date || o.created_at)}</i>
                    </span>
                    <span className="ol-r">
                      <b>{rp(o.total)}</b>
                      <em className={closed ? 'closed' : 'open'}>{closed ? 'Closed' : 'Open'}</em>
                    </span>
                    <span className="ol-chev"><Chev /></span>
                  </button>
                )
              })}
              </div>
            </div>
          ))
        )}
        <div className="ol-pad" aria-hidden="true" />
      </div>
      <div className="lts-track" ref={trackRef} aria-hidden="true"><i className="lts-thumb" ref={thumbRef} /></div>

      { canOrder(user) && !sheet && !sortOpen ? (
              <button type="button" className="ol-fab" aria-label="Tambah order" onClick={() => nav('/orders/new')}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                  <path d="M12 5v14M5 12h14" />
                </svg>
              </button>
            ) : null}

        {sortOpen ? (
          <div className="ol-ov" role="dialog" aria-label="Urutkan Berdasarkan" onClick={() => setSortOpen(false)}>
            <div className="ol-sheet" onClick={(e) => e.stopPropagation()}>
              <div className="ol-grab" />
              <div className="ol-sh">
                <b>Urutkan Berdasarkan</b>
                <button type="button" className="ol-x" aria-label="Tutup" onClick={() => setSortOpen(false)}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#6B7280" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
              </div>
              {SORT_OPTS.map(([k, label]) => (
                <button key={k} type="button" className="ol-opt" onClick={() => { setSort(k); setSortOpen(false) }}>
                  {label}
                  {sort === k ? (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#D1283F" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M20 6L9 17l-5-5" />
                    </svg>
                  ) : null}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {sheet ? (
          <div className="ol-ov" role="dialog" aria-label="Filter Order Line" onClick={() => setSheet(false)}>
            <div className="ol-sheet" onClick={(e) => e.stopPropagation()}>
              <div className="ol-grab" />
              <div className="ol-sh">
                <b>Filter Order Line</b>
                <button type="button" className="ol-x" aria-label="Tutup" onClick={() => setSheet(false)}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#6B7280" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
              </div>

              <div className="ol-lbl">Package Size</div>
              <div className="so-box so-sel ol-pkg">
                <select value={dPkg} onChange={(e) => setDPkg(e.target.value)}>
                  <option value="">Semua</option>
                  {pkgs.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
                <svg className="so-chev" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#1E4FD6" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </div>

              <div className="ol-hr" />
              <div className="ol-lbl">Status</div>
              <div className="ol-tg">
                Open
                <button type="button" role="switch" aria-checked={dOpen} className={`ol-sw${dOpen ? ' on' : ''}`} onClick={() => setDOpen((v) => !v)}><i /></button>
              </div>
              <div className="ol-tg">
                Closed
                <button type="button" role="switch" aria-checked={dClosed} className={`ol-sw${dClosed ? ' on' : ''}`} onClick={() => setDClosed((v) => !v)}><i /></button>
              </div>

              <div className="ol-act">
                <button type="button" className="ol-reset" onClick={reset}>Reset</button>
                <button type="button" className="ol-apply" onClick={apply}>Terapkan Filter</button>
              </div>
            </div>
          </div>
        ) : null}
    </Screen>
  )
}