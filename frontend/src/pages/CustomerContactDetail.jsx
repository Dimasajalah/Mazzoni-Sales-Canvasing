// frontend/src/pages/CustomerContactDetail.jsx
// Figma "28 Contact Detail": detail satu kontak customer, dibuka setelah Save Contact.
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { getCustomer, getCustomerContacts } from '../api'
import { Screen } from '../components/ui'
import { useUi } from '../context/UiContext'
import { listOf } from '../lib/format'
import '../styles/customerdetail.css'

const PREF = { CELL: 'Cell Phone', PHONE: 'Phone Call', EMAIL: 'Email' }
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const dstr = (v) => {
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? '-' : `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`
}

function Tel({ value }) {
  if (!value) return '—'
  return (
    <a className="cdt-tel" href={`tel:${String(value).replace(/[^\d+]/g, '')}`}>
      {value}
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#1E4FD6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z" />
      </svg>
    </a>
  )
}

export default function CustomerContactDetail() {
  const { id, cid } = useParams()
  const nav = useNavigate()
  const { showToast } = useUi()
  const [cname, setCname] = useState('')
  const [p, setP] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    ; (async () => {
      try {
        const [c, rows] = await Promise.all([getCustomer(id).catch(() => null), getCustomerContacts(id)])
        if (!alive) return
        setCname(c?.name || '')
        setP(listOf(rows).find((x) => String(x.id) === String(cid)) || null)
      } catch (e) {
        if (alive) showToast(e.message || 'Gagal memuat kontak', { warn: true })
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => { alive = false }
  }, [id, cid, showToast])

  const back = () => nav(`/customers/${id}`, { state: { tab: 'contact' }, replace: true })

  const rows = p
    ? [
        ['Name', p.name || '—'],
        ['Title', p.title || '—'],
        ['Phone', <Tel key="p" value={p.phone} />],
        ['Cell Phone', <Tel key="c" value={p.cell_phone} />],
        ['Home', p.home_phone || '—'],
        ['Alternate', p.alt_phone || '—'],
        ['Email', p.email || '—'],
        ['Comment', [PREF[p.preferred_contact], p.comment].filter(Boolean).join(', ') || '—'],
        ['Registered By', `${p.created_by_name || '—'} · ${dstr(p.created_at)}`],
      ]
    : []

  return (
    <Screen noNav className="cd-page cf-page">
      <div className="topbar cd-top">
        <button type="button" className="back" aria-label="Kembali" onClick={back}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
        </button>
        <div className="tt" style={{ flex: 1, minWidth: 0 }}>
          <div>{p?.name || 'Kontak'}</div>
          <div className="cf-sub">{cname}</div>
        </div>
      </div>

      <div className="cd-scroll cf-scroll">
        {loading ? (
          <div className="loading-center">Memuat…</div>
        ) : !p ? (
          <div className="muted">Kontak tidak ditemukan</div>
        ) : (
          <>
            <div className="cdt-h">Detail Kontak</div>
            <div className="cdt-card">
              {rows.map(([k, v]) => (
                <div key={k} className="cdt-row">
                  <span className="cdt-k">{k}</span>
                  <span className="cdt-v">{v}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </Screen>
  )
}