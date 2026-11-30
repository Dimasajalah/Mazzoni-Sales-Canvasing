// frontend/src/pages/SalesOrderPartSearch.jsx
// Figma "09o Part Resolve List 5" (Search Part): pilih Part pengganti untuk satu line Sales Order.
// Pilihan hanya dibawa balik ke halaman Line (belum ada endpoint ubah order).
import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { getOrder, getProducts, searchEpicorParts, searchQuoteProducts } from '../api'
import { Screen } from '../components/ui'
import { useUi } from '../context/UiContext'
import { listOf } from '../lib/format'
import '../styles/customerdetail.css'
import '../styles/salesorder.css'

const UNIT = { kg: 'Kg', g: 'g', gr: 'g', ml: 'ml', l: 'L' }
const sizeOf = (x) => {
  const m = String(x?.description || '').match(/(\d+(?:[.,]\d+)?)\s?(kg|gr|g|ml|l)\b/i)
  return m ? `${m[1]}${UNIT[m[2].toLowerCase()]}` : ''
}

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const expOf = (v) => {
  if (!v) return null
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return null
  return {
    label: `${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`,
    at: Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()),
  }
}

function LocalPartSearch() {
  const { id, lineId } = useParams()
  const nav = useNavigate()
  const loc = useLocation()
  const { showToast } = useUi()
  const [order, setOrder] = useState(null)
  const [catalog, setCatalog] = useState(null)
  const [q, setQ] = useState('')
  const [size, setSize] = useState('')
  const [chosen, setChosen] = useState(loc.state?.currentId ?? null)

  useEffect(() => {
    let alive = true
    ; (async () => {
      try {
        const o = await getOrder(id)
        if (!alive) return
        setOrder(o)
        const rows = o.quote_id
          ? await searchQuoteProducts(o.quote_id, {}).then((r) => r?.products || listOf(r))
          : await getProducts({}).then(listOf)
        const need = rows.length > 0 && rows.every((x) => !('expiry_date' in x))
        const extra = need ? await getProducts({}).then(listOf).catch(() => []) : []
        const byId = new Map(extra.map((x) => [x.id, x]))
        if (alive) {
          setCatalog(
            rows
              .filter((x) => x.epicor_part_num)
              .map((x) => ({
                ...x,
                batch_no: x.batch_no ?? byId.get(x.id)?.batch_no ?? null,
                expiry_date: x.expiry_date ?? byId.get(x.id)?.expiry_date ?? null,
              })),
          )
        }
      } catch (e) {
        if (alive) {
          setCatalog([])
          showToast(e.message || 'Gagal memuat daftar Part', { warn: true })
        }
      }
    })()
    return () => { alive = false }
  }, [id, showToast])

  const rows = catalog || []
  const sizes = Array.from(new Set(rows.map(sizeOf).filter(Boolean)))
  const t = q.trim().toLowerCase()
  const shown = rows.filter(
    (x) => (!t || `${x.part_num} ${x.description}`.toLowerCase().includes(t)) && (!size || sizeOf(x) === size),
  )
  const minShelf = Number(order?.customer?.min_shelf_life_days ?? 90)
  const now = new Date()
  const today0 = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())

  const back = () => nav(`/orders/${id}/lines/${lineId}`, { replace: true })
  const apply = () => {
    const x = rows.find((r) => r.id === chosen)
    if (!x) {
      showToast('Pilih Part terlebih dahulu', { warn: true })
      return
    }
    showToast('Part diganti di layar saja, belum tersimpan ke order', { warn: true })
    nav(`/orders/${id}/lines/${lineId}/releases`, { replace: true, state: { pickedPart: x, partNum: x.part_num } })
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
          <div>Search Part</div>
          <div className="tt-sub">{order?.order_number || ''}</div>
        </div>
      </div>

      <div className="so-scroll pt-scroll">
        <div className="so-card">
          <div className="so-l">Package Size</div>
          <div className="so-box so-sel pt-size">
            <select value={size} onChange={(e) => setSize(e.target.value)}>
              <option value="">Semua</option>
              {sizes.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <svg className="so-chev" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#1E4FD6" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 9l6 6 6-6" />
            </svg>
          </div>
          <div className="pt-find">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#9C9487" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="10.5" cy="10.5" r="6.5" />
              <path d="M20 20l-4.9-4.9" />
            </svg>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by Name" />
          </div>
        </div>

        {catalog === null ? (
          <div className="loading-center">Memuat…</div>
        ) : shown.length === 0 ? (
          <div className="muted">Tidak ada Part yang cocok</div>
        ) : (
          shown.map((x) => {
            const on = chosen === x.id
            const sz = sizeOf(x)
            const e = expOf(x.expiry_date)
            const days = e ? Math.round((e.at - today0) / 86400000) : null
            return (
              <button key={x.id} type="button" className={`pt-row${on ? ' on' : ''}${e ? ' has-exp' : ''}`} onClick={() => setChosen(x.id)}>
                <span className="pt-ck">
                  {on ? (
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M20 6L9 17l-5-5" />
                    </svg>
                  ) : null}
                </span>
                <span className="pt-main">
                  <b>{x.part_num}{sz ? ` ${sz}` : ''}</b>
                  <i>{x.description}{x.batch_no ? ` · Batch ${x.batch_no}` : ''}</i>
                </span>
                {e ? <span className={`pt-exp${days < minShelf ? ' warn' : ''}`}>Exp: {e.label}</span> : null}
                {on ? (
                  <svg className="pt-tick" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#1E4FD6" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M20 6L9 17l-5-5" />
                  </svg>
                ) : null}
              </button>
            )
          })
        )}

        <div className="pt-actions">
          <button type="button" className="pt-go" onClick={apply}>Select Part</button>
          <button type="button" className="pt-cancel" onClick={back}>Batal</button>
        </div>
      </div>
    </Screen>
  )
}



// ───────── FDD 4.15: Search Part untuk Order Epicor (rute /orders/epicor/:orderNum/lines/:lineId/search-part) ─────────
function EpicorPartSearch() {
  const { orderNum, lineId } = useParams()
  const nav = useNavigate()
  const loc = useLocation()
  const { showToast } = useUi()
  const [q, setQ] = useState('')
  const [size, setSize] = useState('')
  const [rows, setRows] = useState(null)
  const [chosen, setChosen] = useState(loc.state?.currentPart ?? null)

  useEffect(() => {
    let alive = true
    setRows(null)
    const h = setTimeout(() => {
      searchEpicorParts({ q: q.trim() })
        .then((r) => { if (alive) setRows(Array.isArray(r?.parts) ? r.parts : []) })
        .catch((e) => {
          if (alive) {
            setRows([])
            showToast(e?.message || 'Gagal mencari Part', { warn: true })
          }
        })
    }, q.trim() ? 400 : 0)
    return () => { alive = false; clearTimeout(h) }
  }, [q]) // eslint-disable-line react-hooks/exhaustive-deps

  const list = rows || []
  const sizes = Array.from(new Set(list.map(sizeOf).filter(Boolean)))
  const shown = list.filter((x) => !size || sizeOf(x) === size)

  const back = () => nav(`/orders/epicor/${orderNum}/lines/${lineId}`, { replace: true })
  const apply = () => {
    if (!chosen) {
      showToast('Pilih Part terlebih dahulu', { warn: true })
      return
    }
    nav(`/orders/epicor/${orderNum}/lines/${lineId}`, { replace: true, state: { pickedPart: { part_num: chosen } } })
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
          <div>Search Part</div>
          <div className="tt-sub">{orderNum}</div>
        </div>
      </div>

      <div className="so-scroll pt-scroll">
        <div className="so-card">
          <div className="so-l">Package Size</div>
          <div className="so-box so-sel pt-size">
            <select value={size} onChange={(e) => setSize(e.target.value)}>
              <option value="">Semua</option>
              {sizes.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <svg className="so-chev" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#1E4FD6" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 9l6 6 6-6" />
            </svg>
          </div>
          <div className="pt-find">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#9C9487" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="10.5" cy="10.5" r="6.5" />
              <path d="M20 20l-4.9-4.9" />
            </svg>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by Name" />
          </div>
        </div>

        {rows === null ? (
          <div className="loading-center">Memuat…</div>
        ) : shown.length === 0 ? (
          <div className="muted">Tidak ada Part yang cocok</div>
        ) : (
          shown.map((x) => {
            const on = chosen === x.part_num
            const sz = sizeOf(x)
            return (
              <button key={x.part_num} type="button" className={`pt-row${on ? ' on' : ''}`} onClick={() => setChosen(x.part_num)}>
                <span className="pt-ck">
                  {on ? (
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M20 6L9 17l-5-5" />
                    </svg>
                  ) : null}
                </span>
                <span className="pt-main">
                  <b>{x.part_num}{sz ? ` ${sz}` : ''}</b>
                  <i>{x.description}</i>
                </span>
                {on ? (
                  <svg className="pt-tick" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#1E4FD6" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M20 6L9 17l-5-5" />
                  </svg>
                ) : null}
              </button>
            )
          })
        )}

        <div className="pt-actions">
          <button type="button" className="pt-go" onClick={apply}>Select Part</button>
          <button type="button" className="pt-cancel" onClick={back}>Batal</button>
        </div>
      </div>
    </Screen>
  )
}

/** Order Epicor memakai layar Epicor; Order lokal tetap memakai layar lama tanpa perubahan. */
export default function SalesOrderPartSearch() {
  const { orderNum } = useParams()
  return orderNum ? <EpicorPartSearch /> : <LocalPartSearch />
}