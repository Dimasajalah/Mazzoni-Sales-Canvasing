// frontend/src/pages/StockProductGroup.jsx
// Figma "22 Customer Filter Journey 3": halaman Product Group (daftar centang kategori) yang dibuka
// dari form Filter Part di halaman Part On Hand. State dikirim lewat router (flt, q, opts, draft).
import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Screen } from '../components/ui'
import '../styles/stock.css'

const DOTS = ['#9C9487', '#C9560F', '#8A6D1A', '#1E4FD6', '#1F8A4C', '#D1283F', '#0D9488']
// Urutan kategori seperti template Figma; kategori lain dari data menyusul, urut abjad.
const TEMPLATE_ORDER = ['seasoning gt', 'seasoning ind', 'chili powder', 'soy sauce', 'cooking sauce', 'chili sauce', 'mayonnaise']

export default function StockProductGroup() {
  const nav = useNavigate()
  const st = useLocation().state
  const [sel, setSel] = useState(st?.draft?.groups || [])

  if (!st?.draft) return <Navigate to="/stock" replace />

  const rank = (g) => {
    const i = TEMPLATE_ORDER.indexOf(String(g).toLowerCase())
    return i === -1 ? TEMPLATE_ORDER.length : i
  }
  const groups = [...(st.opts?.groups || [])].sort((a, b) => rank(a) - rank(b) || String(a).localeCompare(String(b)))
  const toggle = (g) => setSel((s) => (s.includes(g) ? s.filter((x) => x !== g) : [...s, g]))
  const goBack = (picked) => nav('/stock', { replace: true, state: { flt: st.flt, q: st.q, opts: st.opts, draft: { ...st.draft, groups: picked } } })

  return (
    <Screen noNav>
      <div className="topbar">
        <button type="button" className="back" aria-label="Kembali" onClick={() => goBack(st.draft.groups || [])}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
        </button>
        <div className="tt">Product Group</div>
      </div>

      <div className="stk-ps-body">
        {groups.length === 0 ? (
          <div className="muted">Belum ada data Product Group</div>
        ) : (
          <div className="stk-ps-card">
            {groups.map((g, i) => {
              const on = sel.includes(g)
              return (
                <button key={g} type="button" className={'stk-ps-row' + (on ? ' on' : '')} aria-pressed={on} onClick={() => toggle(g)}>
                  <span className="stk-ps-cb" aria-hidden="true">
                    {on ? (
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg>
                    ) : null}
                  </span>
                  <i className="stk-ps-dot" style={{ background: DOTS[i % DOTS.length] }} />
                  <span className="stk-ps-l">{g}</span>
                </button>
              )
            })}
          </div>
        )}
      </div>

      <div className="stk-ps-bar">
        <button type="button" className="stk-ps-apply" onClick={() => goBack(sel)}>
          Terapkan
        </button>
      </div>
    </Screen>
  )
}