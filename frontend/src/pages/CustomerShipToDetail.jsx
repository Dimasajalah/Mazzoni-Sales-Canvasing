// frontend/src/pages/CustomerShipToDetail.jsx
// Figma "28 Ship To Detail": detail satu Ship To customer, dibuka setelah Save Ship To.
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { getCustomer, getCustomerShipTos, setCustomerShipToPrimary } from '../api'
import { Screen } from '../components/ui'
import { useUi } from '../context/UiContext'
import { listOf } from '../lib/format'
import '../styles/customerdetail.css'

export default function CustomerShipToDetail() {
  const { id, sid } = useParams()
  const nav = useNavigate()
  const { showToast } = useUi()
  const [cname, setCname] = useState('')
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    ; (async () => {
      try {
        const [c, rows] = await Promise.all([getCustomer(id).catch(() => null), getCustomerShipTos(id)])
        if (!alive) return
        setCname(c?.name || '')
        setItems(listOf(rows))
      } catch (e) {
        if (alive) showToast(e.message || 'Gagal memuat Ship To', { warn: true })
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => { alive = false }
  }, [id, showToast])

  const idx = items.findIndex((x) => String(x.id) === String(sid))
  const s = idx >= 0 ? items[idx] : null
  const isPrimary = Boolean(Number(s?.is_primary))
  const back = () => nav(`/customers/${id}`, { state: { tab: 'shipto' }, replace: true })

  const makePrimary = async () => {
    if (busy) return
    if (isPrimary) { showToast('Sudah menjadi Primary Ship To', { warn: true }); return }
    setBusy(true)
    try {
      await setCustomerShipToPrimary(id, sid)
      setItems(listOf(await getCustomerShipTos(id)))
      showToast('Primary Ship To diubah')
    } catch (e) {
      showToast(e.message || 'Gagal mengubah Primary Ship To', { warn: true })
    } finally {
      setBusy(false)
    }
  }

  const v = (x) => (x ? x : '—')
  const info = s
    ? [
        ['Ship To ID', String(idx + 1)],
        ['Name', v(s.name)],
        ['Primary Ship To', <span key="p" className={`sd-chip${isPrimary ? ' on' : ''}`}>{isPrimary ? 'TRUE' : 'FALSE'}</span>],
      ]
    : []
  const addr = s
    ? [
        ['Address 1', v(s.address)],
        ['Kecamatan', v(s.kecamatan)],
        ['Kelurahan', v(s.kelurahan)],
        ['City / Regency', v(s.city)],
        ['Province', v(s.province)],
        ['Postal Code', v(s.postal_code)],
        ['Country', v(s.country)],
      ]
    : []

  return (
    <Screen noNav className="cd-page cf-page">
      <div className="topbar cd-top">
        <button type="button" className="back" aria-label="Kembali" onClick={back}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
        </button>
        <div className="tt" style={{ flex: 1, minWidth: 0 }}>
          <div>{s?.name || 'Ship To'}</div>
          <div className="cf-sub">{cname}</div>
        </div>
      </div>

      <div className="cd-scroll cf-scroll">
        {loading ? (
          <div className="loading-center">Memuat…</div>
        ) : !s ? (
          <div className="muted">Ship To tidak ditemukan</div>
        ) : (
          <>
            <div className="cdt-h">Detail Ship To</div>
            <div className="sd-card">
              {info.map(([k, val]) => (
                <div key={k} className="cdt-row">
                  <span className="cdt-k">{k}</span>
                  <span className="cdt-v">{val}</span>
                </div>
              ))}
            </div>

            <div className="cdt-h m">Ship To Address</div>
            <div className="sd-card">
              {addr.map(([k, val]) => (
                <div key={k} className="cdt-row">
                  <span className="cdt-k">{k}</span>
                  <span className="cdt-v">{val}</span>
                </div>
              ))}
            </div>

            <button type="button" className="sd-btn" onClick={makePrimary}>Set as Primary Ship To</button>
          </>
        )}
      </div>
    </Screen>
  )
}