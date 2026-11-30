//frontend/src/pages/Stock.jsx
// Figma "20 Menu Part On Hand": pencarian, tombol Filter (badge jumlah kategori filter aktif), "n Results",
// kartu "Recently Added" (part didaftarkan <= 30 hari) dan daftar stok per Gudang · Bin.
// Form "Filter Part" (My Part, Package Size, Product Group) ada di components/StockFilterSheet.jsx.
import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { getInventory } from '../api'
import StockFilterSheet from '../components/StockFilterSheet'
import { Screen } from '../components/ui'
import HomeTopBar from '../components/HomeTopBar'
import { useDebounce } from '../hooks/useDebounce'
import { useUi } from '../context/UiContext'
import { fmtDate, listProducts } from '../lib/format'
import '../styles/stock.css'

const RECENT_DAYS = 30
const EMPTY_FILTER = { my: false, sizes: [], groups: [] }

const nf = (n) => Number(n || 0).toLocaleString('id-ID', { maximumFractionDigits: 2 })

// Umur (hari) sejak tanggal didaftarkan; Infinity bila tanggal tidak ada.
const ageDays = (iso) => {
  const s = String(iso || '').slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return Infinity
  const d = new Date(s + 'T00:00:00')
  return (Date.now() - d.getTime()) / 86400000
}

const loc = (p) => [p.warehouse, p.bin ? 'Bin ' + p.bin : ''].filter(Boolean).join(' · ')

export default function Stock() {
  const nav = useNavigate()
  const here = useLocation()
  const back = here.state || {} // dikirim balik dari halaman Package Size
  const [q, setQ] = useState(back.q || '')
  const debounced = useDebounce(q, 300)
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [flt, setFlt] = useState(back.flt || EMPTY_FILTER)
  const [opts, setOpts] = useState(back.opts || { sizes: [], groups: [] }) // pilihan filter, hanya bertambah (tidak menyusut saat My Part menyaring)
  const [tick, setTick] = useState(0)
  const { showToast, openSheet, closeSheet } = useUi()

  useEffect(() => {
    let alive = true
      ; (async () => {
        setLoading(true)
        try {
          const params = { per_page: 500 }
          if (debounced) params.q = debounced
          if (flt.my) params.my_part = 1
          const list = listProducts(await getInventory(params))
          if (!alive) return
          setItems(list)
          setOpts((o) => ({
            sizes: Array.from(new Set([...o.sizes, ...list.flatMap((p) => (p.product?.packagings || []).map((k) => Number(k.gramasi_gr)))]))
              .filter((n) => n > 0)
              .sort((a, b) => a - b),
            groups: Array.from(new Set([...o.groups, ...list.map((p) => p.product?.product_group).filter(Boolean)])).sort(),
          }))
        } catch (e) {
          if (alive) showToast(e.message, { warn: true })
        } finally {
          if (alive) setLoading(false)
        }
      })()
    return () => {
      alive = false
    }
  }, [debounced, flt.my, showToast, tick])

  const filtered = useMemo(
    () =>
      items.filter((p) => {
        if (flt.sizes.length && !(p.product?.packagings || []).some((k) => flt.sizes.includes(Number(k.gramasi_gr)))) return false
        if (flt.groups.length && !flt.groups.includes(p.product?.product_group)) return false
        return true
      }),
    [items, flt.sizes, flt.groups],
  )

  const created = (p) => p.product?.created_at || p.created_at
  const recent = filtered
    .filter((p) => ageDays(created(p)) <= RECENT_DAYS)
    .sort((a, b) => String(created(b)).localeCompare(String(created(a))))
  const recentIds = new Set(recent.map((p) => p.inventory_id))
  const rest = filtered.filter((p) => !recentIds.has(p.inventory_id))

  const activeFilters = (flt.my ? 1 : 0) + (flt.sizes.length ? 1 : 0) + (flt.groups.length ? 1 : 0)

  const showFilter = (value, o) =>
    openSheet(
      '',
      <StockFilterSheet
        key={Date.now()}
        value={value}
        options={o}
        onApply={(v) => {
          setFlt(v)
          closeSheet()
        }}
        onClose={closeSheet}
        onOpenSize={(draft) => {
          closeSheet()
          nav('/stock/package-size', { state: { flt, q, opts: o, draft } })
        }}
        onOpenGroup={(draft) => {
          closeSheet()
          nav('/stock/product-group', { state: { flt, q, opts: o, draft } })
        }}
      />,
    )
  const openFilter = () => showFilter(flt, opts)

  // Kembali dari halaman Package Size: buka lagi form Filter dengan pilihan terbaru (belum diterapkan).
  useEffect(() => {
    if (!back.draft) return
    showFilter(back.draft, back.opts || opts)
    nav(here.pathname, { replace: true, state: null })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const row = (p, isRecent) => {
    const qty = Number(p.on_hand_qty || 0)
    const sub = isRecent && created(p) ? loc(p) + ' · didaftarkan ' + fmtDate(created(p)) : loc(p)
    return (
      <div key={p.inventory_id} className={'stk-row' + (isRecent ? ' recent' : '')}>
        <span className="stk-m">
          <b>{p.part_num || '-'}</b>
          <small>{p.description || 'Produk'}</small>
          <em>{sub}</em>
        </span>
        <span className={'stk-q' + (qty <= 0 ? ' red' : '')}>
          <b>{nf(qty)}</b>
          <small>{p.uom || ''}</small>
        </span>
      </div>
    )
  }

  return (
    <Screen>
      <HomeTopBar title="Part On Hand" onRefresh={() => setTick((t) => t + 1)} />
      <div className="stk-page">
        <div className="stk-top">
          <label className="stk-search">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#9C9487" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
            <input placeholder="Search by Name" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
          </label>
          <div className="stk-top-r">
            <button type="button" className="stk-filter" onClick={openFilter}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#4B3F2F" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 5h18l-7 8v6l-4-2v-4z" />
              </svg>
              Filter
              {activeFilters > 0 ? <span className="stk-badge">{activeFilters}</span> : null}
            </button>
            <span className="stk-count">{loading ? '' : filtered.length + ' Results'}</span>
          </div>
        </div>

        {loading ? (
          <div className="loading-center">Mencari stok…</div>
        ) : filtered.length === 0 ? (
          <div className="muted">Tidak ada hasil</div>
        ) : (
          <>
            {recent.length > 0 ? (
              <>
                <div className="stk-sec">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#C9560F" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 7v5l3 2" />
                  </svg>
                  Recently Added
                </div>
                <div className="stk-recent">{recent.map((p) => row(p, true))}</div>
              </>
            ) : null}
            {rest.length > 0 ? <div className="stk-list">{rest.map((p) => row(p, false))}</div> : null}
          </>
        )}
      </div>
    </Screen>
  )
}