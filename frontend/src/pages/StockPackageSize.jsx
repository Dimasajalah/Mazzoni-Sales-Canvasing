// frontend/src/pages/StockPackageSize.jsx
// Figma "22 Customer Filter Journey 2": halaman Package Size (daftar centang ukuran kemasan) yang dibuka
// dari form Filter Part di halaman Part On Hand. State dikirim lewat router (flt, q, opts, draft).
import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Screen } from '../components/ui'
import { gramLabel } from '../components/StockFilterSheet'
import '../styles/stock.css'

const DOTS = ['#9C9487', '#C9560F', '#8A6D1A', '#1E4FD6', '#1F8A4C', '#D1283F', '#0D9488']
// Urutan ukuran persis seperti template Figma (sengaja tidak terurut): 100 g, 250 g, 9 g, 10 g, 1 Kg, 500 g, 6 g.
const TEMPLATE_ORDER = [100, 250, 9, 10, 1000, 500, 6]

export default function StockPackageSize() {
  const nav = useNavigate()
  const st = useLocation().state
  const [sel, setSel] = useState(st?.draft?.sizes || [])

  if (!st?.draft) return <Navigate to="/stock" replace />

  const rank = (g) => { const i = TEMPLATE_ORDER.indexOf(Number(g)); return i === -1 ? TEMPLATE_ORDER.length + Number(g) : i }
  const sizes = [...(st.opts?.sizes || [])].sort((a, b) => rank(a) - rank(b))
  const toggle = (g) => setSel((s) => (s.includes(g) ? s.filter((x) => x !== g) : [...s, g]))
  const goBack = (picked) => nav('/stock', { replace: true, state: { flt: st.flt, q: st.q, opts: st.opts, draft: { ...st.draft, sizes: picked } } })

  return (
    <Screen noNav className="stk-ps">
      <div className="topbar">
        <button type="button" className="back" aria-label="Kembali" onClick={() => goBack(st.draft.sizes || [])}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
        </button>
        <div className="tt">Package Size</div>
      </div>

      <div className="stk-ps-body">
        {sizes.length === 0 ? (
          <div className="muted">Belum ada data Package Size</div>
        ) : (
          <div className="stk-ps-card">
            {sizes.map((g, i) => {
              const on = sel.includes(g)
              return (
                <button key={g} type="button" className={'stk-ps-row' + (on ? ' on' : '')} aria-pressed={on} onClick={() => toggle(g)}>
                  <span className="stk-ps-cb" aria-hidden="true">
                    {on ? (
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg>
                    ) : null}
                  </span>
                  <i className="stk-ps-dot" style={{ background: DOTS[i % DOTS.length] }} />
                  <span className="stk-ps-l">{gramLabel(g)}</span>
                </button>
              )
            })}
          </div>
        )}
      </div>

      <div className="stk-ps-bar">
        <button type="button" className="stk-ps-apply" onClick={() => goBack(sel)}>
          {sel.length ? `Terapkan (${sel.length} dipilih)` : 'Terapkan'}
        </button>
      </div>
    </Screen>
  )
}