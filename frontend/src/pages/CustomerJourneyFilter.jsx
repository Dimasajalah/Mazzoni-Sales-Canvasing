// frontend/src/pages/CustomerJourneyFilter.jsx
// Dokumen "22 Customer Filter Journey" (Figma) — halaman penuh, dibuka dari Filter Customer.
import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Screen } from '../components/ui'
import '../styles/customerjourneyfilter.css'

const STAGES = [
  ['PROSPEK', 'Prospect'],
  ['BRAND_AWARENESS', 'Brand Awareness'],
  ['SAMPLING', 'Sampling'],
  ['QUOTATION', 'Quotation'],
  ['WIN', 'Win'],
  ['LOSE', 'Lose'],
  ['DISTRIBUTION', 'Customer'],
]
const STAGE_DOT = {
  PROSPEK: '#9C9487', BRAND_AWARENESS: '#C9560F', SAMPLING: '#8A6D1A',
  QUOTATION: '#1E4FD6', WIN: '#1F8A4C', LOSE: '#D1283F', DISTRIBUTION: '#0D9488',
}
const STAGE_SUB = { DISTRIBUTION: 'Sudah Win, aktif repeat order (Distribution)' }

export default function CustomerJourneyFilter() {
  const nav = useNavigate()
  const loc = useLocation()
  const [selected, setSelected] = useState(loc.state?.filterStages || [])

  const toggle = (k) => setSelected((prev) => (prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]))

  const apply = () => {
    nav('/customers', { replace: true, state: { filterStages: selected, filterGroups: loc.state?.filterGroups, openFilter: true } })
  }

  return (
    <Screen noNav className="cjf-page">
      <div className="topbar">
        <button type="button" className="back" aria-label="Kembali" onClick={() => nav(-1)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
        </button>
        <div className="tt">
          <div>Journey</div>
          <div className="tt-sub">Pilih satu atau beberapa tahap pipeline</div>
        </div>
      </div>

      <div className="cjf-card">
        {STAGES.map(([k, label]) => {
          const on = selected.includes(k)
          return (
            <div key={k} className={`cjf-item${on ? ' on' : ''}`} onClick={() => toggle(k)} role="button" tabIndex={0}>
              <span className={`cjf-check${on ? ' on' : ''}`}>
                {on && <svg width="11" height="8" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12l5 5L20 6" /></svg>}
              </span>
              <span className="cjf-dot" style={{ background: STAGE_DOT[k] }} />
              <div>
                <div className="cjf-label">{label}</div>
                {STAGE_SUB[k] && <div className="cjf-desc">{STAGE_SUB[k]}</div>}
              </div>
            </div>
          )
        })}
      </div>

      <div className="cjf-bottom">
        <button type="button" className="cjf-apply" onClick={apply}>
          Terapkan{selected.length > 0 ? ` (${selected.length} dipilih)` : ''}
        </button>
      </div>
    </Screen>
  )
}