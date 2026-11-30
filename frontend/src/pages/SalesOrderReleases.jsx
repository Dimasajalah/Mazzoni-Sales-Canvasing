// frontend/src/pages/SalesOrderReleases.jsx
// Figma "09b Quotation Lines 6" (Order Releases): daftar release satu line Sales Order,
// dibuka dari tombol Releases (n) di halaman Line. Release diturunkan dari line (belum ada tabel release).
import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { getEpicorReleases, getOrder, getQuote } from '../api'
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

function LocalReleases() {
  const { id, lineId } = useParams()
  const nav = useNavigate()
  const loc = useLocation()
  const { showToast } = useUi()
  const [order, setOrder] = useState(null)
  const [quote, setQuote] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    ; (async () => {
      try {
        const o = await getOrder(id)
        if (!alive) return
        setOrder(o)
        const q = o.quote_id ? await getQuote(o.quote_id).catch(() => null) : null
        if (alive) setQuote(q)
      } catch (e) {
        if (alive) showToast(e.message || 'Gagal memuat release', { warn: true })
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => { alive = false }
  }, [id, showToast])

  const lines = order?.lines || []
  const idx = lines.findIndex((x) => String(x.id) === String(lineId))
  const l = idx >= 0 ? lines[idx] : null
  const ql = l ? quote?.lines?.find((x) => String(x.product_id) === String(l.product_id)) : null
  const partNum =
    loc.state?.partNum ||
    l?.product?.part_num ||
    ql?.product?.part_num ||
    l?.custom_part_name ||
    (l ? `Part #${l.product_id}` : '')
  const uom = l?.uom || 'PCS'
  const needBy = dmy(quote?.due_date || order?.order_date)
  const releases = l ? [{ no: 1, qty: Number(l.qty_pcs ?? l.qty ?? 0), needBy }] : []
  const total = releases.reduce((s, r) => s + r.qty, 0)

  const soon = (t) => showToast(`${t} segera hadir`, { warn: true })
  const back = () =>
    nav(`/orders/${id}/lines/${lineId}`, { replace: true, state: { pickedPart: loc.state?.pickedPart || null } })
  const open = (no) =>
    nav(`/orders/${id}/lines/${lineId}/releases/${no}`, {
      state: { pickedPart: loc.state?.pickedPart || null, partNum },
    })

  return (
    <Screen noNav className="cd-page so-page">
      <div className="topbar cd-top">
        <button type="button" className="back" aria-label="Kembali" onClick={back}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>
        <div className="tt" style={{ flex: 1, minWidth: 0 }}>
          <div>Order Releases</div>
          <div className="tt-sub">{l ? `Line ${idx + 1} · ${partNum}` : ''}</div>
        </div>
        <button type="button" className="sl-add" onClick={() => soon('Tambah release')}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
          Add
        </button>
      </div>

      <div className="so-scroll">
        {loading ? (
          <div className="loading-center">Memuat…</div>
        ) : !l ? (
          <div className="muted">Line tidak ditemukan</div>
        ) : (
          releases.map((r) => (
            <button key={r.no} type="button" className="sl-row rls-row" onClick={() => open(r.no)}>
              <span className="sl-no">{r.no}</span>
              <span className="sl-main">
                <span className="sl-part">{order.order_number} / {idx + 1} / {r.no}</span>
                <span className="sl-sub">Need By {r.needBy}</span>
              </span>
              <span className="sl-right">
                <b>{num(r.qty)} {uom}</b>
                <i className="sl-open">Open</i>
              </span>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#9C9487" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M9 6l6 6-6 6" />
              </svg>
            </button>
          ))
        )}
      </div>

      <div className="sl-total">
        <span>Total ({releases.length} Releases)</span>
        <span>{num(total)} {uom}</span>
      </div>
    </Screen>
  )
}



// ───────── FDD 4.16: Order Releases untuk Order Epicor (rute /orders/epicor/:orderNum/lines/:lineId/releases) ─────────
function EpicorReleases() {
  const { orderNum, lineId } = useParams()
  const nav = useNavigate()
  const { showToast } = useUi()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    setLoading(true)
    getEpicorReleases(orderNum, lineId)
      .then((r) => { if (alive) setData(r) })
      .catch((e) => { if (alive) showToast(e?.message || 'Gagal memuat release', { warn: true }) })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [orderNum, lineId, showToast])

  const rels = data?.releases || []
  const uom = data?.uom || 'PCS'
  const base = `/orders/epicor/${orderNum}/lines/${lineId}`

  return (
    <Screen noNav className="cd-page so-page">
      <div className="topbar cd-top">
        <button type="button" className="back" aria-label="Kembali" onClick={() => nav(base, { replace: true })}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>
        <div className="tt" style={{ flex: 1, minWidth: 0 }}>
          <div>Order Releases</div>
          <div className="tt-sub">{data ? `Line ${data.line} · ${data.part_num}` : ''}</div>
        </div>
        <button type="button" className="sl-add" disabled={!data} onClick={() => nav(`${base}/releases/new`)}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
          Add
        </button>
      </div>

      <div className="so-scroll">
        {loading ? (
          <div className="loading-center">Memuat…</div>
        ) : !data ? (
          <div className="muted">Line tidak ditemukan</div>
        ) : !rels.length ? (
          <div className="muted">Belum ada release</div>
        ) : (
          rels.map((r) => (
            <button key={r.rel} type="button" className="sl-row rls-row" onClick={() => nav(`${base}/releases/${r.rel}`)}>
              <span className="sl-no">{r.rel}</span>
              <span className="sl-main">
                <span className="sl-part">{data.order_number} / {data.line} / {r.rel}</span>
                <span className="sl-sub">Need By {dmy(r.need_by)}</span>
              </span>
              <span className="sl-right">
                <b>{num(r.qty)} {r.uom || uom}</b>
                <i className="sl-open">{r.open ? 'Open' : 'Closed'}</i>
              </span>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#9C9487" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M9 6l6 6-6 6" />
              </svg>
            </button>
          ))
        )}
      </div>

      <div className="sl-total">
        <span>Total ({rels.length} Releases)</span>
        <span>{num(data?.total_qty)} {uom}</span>
      </div>
    </Screen>
  )
}

/** Order Epicor memakai layar Epicor; Order lokal tetap memakai layar lama tanpa perubahan. */
export default function SalesOrderReleases() {
  const { orderNum } = useParams()
  return orderNum ? <EpicorReleases /> : <LocalReleases />
}