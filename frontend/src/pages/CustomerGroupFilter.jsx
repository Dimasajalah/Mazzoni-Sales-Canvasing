// frontend/src/pages/CustomerGroupFilter.jsx
// Dokumen "24 Customer Filter Customer Group" (Figma) — halaman penuh.
// Koreksi: daftar kategori sekarang tetap (14 kategori sesuai template), bukan dinamis dari data.
import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Screen } from '../components/ui'
import '../styles/customerjourneyfilter.css'

const GROUPS = [
  'Hypermarket', 'Supermarket', 'Minimarket', 'Special Outlet', 'Grosir', 'Retail',
  'Toko Bahan Kue', 'Frozen Food', 'Hotel', 'Restaurant', 'Cafe', 'Catering',
  'UMKM B2B', 'Home Industry',
]

export default function CustomerGroupFilter() {
  const nav = useNavigate()
  const loc = useLocation()
  const [selected, setSelected] = useState(loc.state?.filterGroups || [])

  const toggle = (g) => setSelected((prev) => (prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]))

  const apply = () => {
    nav('/customers', { replace: true, state: { filterGroups: selected, filterStages: loc.state?.filterStages, openFilter: true } })
  }

  return (
    <Screen noNav className="cjf-page">
      <div className="topbar">
        <button type="button" className="back" aria-label="Kembali" onClick={() => nav(-1)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
        </button>
        <div className="tt">
          <div>Customer Group</div>
          <div className="tt-sub">Pilih satu atau beberapa kategori</div>
        </div>
      </div>

      <div className="cjf-card">
        {GROUPS.map((g) => {
          const on = selected.includes(g)
          return (
            <div key={g} className={`cjf-item${on ? ' on' : ''}`} onClick={() => toggle(g)} role="button" tabIndex={0}>
              <span className={`cjf-check${on ? ' on' : ''}`}>
                {on && <svg width="11" height="8" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12l5 5L20 6" /></svg>}
              </span>
              <div className="cjf-label">{g}</div>
            </div>
          )
        })}
      </div>

      <div className="cjf-bottom">
        <button type="button" className="cjf-apply" onClick={apply}>Terapkan</button>
      </div>
    </Screen>
  )
}