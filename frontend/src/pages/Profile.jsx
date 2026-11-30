// frontend/src/pages/Profile.jsx
// Halaman Profile (template "20 Profile 1"): dibuka dari tombol Profile di sidebar Home, rute /profile.
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getCashAdvanceSummary, getMyAchievement } from '../api'
import { Screen } from '../components/ui'
import { Sidebar } from '../components/Sidebar'
import { useAuth } from '../context/AuthContext'
import { useUi } from '../context/UiContext'
import { initials } from '../lib/format'
import { canOrder, roleLabel } from '../lib/roles'
import '../styles/profile.css'

const nf = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 })
const rp = (v) => (v == null ? '-' : `Rp ${nf.format(Math.round(Number(v) || 0))}`)
const pctFmt = (v) => `${(Math.round(v * 10) / 10).toString().replace('.', ',')}%`

function periodLabel(p) {
  const m = /^(\d{4})-(\d{2})$/.exec(p || '')
  if (!m) return '-'
  return new Date(Number(m[1]), Number(m[2]) - 1, 1).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })
}

// Ambang status KPI (belum ada di blueprint; disesuaikan bila ada aturan resmi)
function kpiStatus(p) {
  if (p >= 100) return { label: 'EXCELLENT', cls: 'g' }
  if (p >= 80) return { label: 'GOOD', cls: 'g' }
  if (p >= 60) return { label: 'FAIR', cls: 'a' }
  return { label: 'LOW', cls: 'r' }
}

function Row({ label, value }) {
  return (
    <div className="prf-row">
      <span>{label}</span>
      <b>{value || '-'}</b>
    </div>
  )
}

const Chev = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="#B9BDC7" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4.5 3l3 3-3 3" />
  </svg>
)

export default function Profile() {
  const { user, logout } = useAuth()
  const { showToast } = useUi()
  const nav = useNavigate()
  const [ca, setCa] = useState(null)
  const [ach, setAch] = useState(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)

  const load = useCallback(() => {
    const d = new Date()
    const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    getCashAdvanceSummary(month).then(setCa).catch(() => setCa(null))
    getMyAchievement().then((r) => setAch(r?.last || null)).catch(() => setAch(null))
  }, [])

  useEffect(() => { load() }, [load])

  const name = user?.name || 'Sales'
  const wf = user?.employee_id || user?.salesperson_code
  const code = user?.salesperson_code || user?.employee_id
  const role = user?.role_code || (user ? roleLabel(user) : '')

  const received = Number(ca?.total_receipt) || 0
  const used = Number(ca?.total_issue) || 0
  const usedPct = received > 0 ? Math.min(100, (used / received) * 100) : 0

  const hasKpi = ach && Number(ach.target) > 0 && ach.actual != null
  const acv = hasKpi ? (Number(ach.actual) / Number(ach.target)) * 100 : null
  const st = hasKpi ? kpiStatus(acv) : null
  const ring = hasKpi ? Math.min(100, acv) : 0

  async function doLogout() {
    if (confirm('Keluar dari aplikasi?')) {
      await logout()
      nav('/login', { replace: true })
    }
  }

  return (
    <Screen noNav>
      <div className="prf-page" />
      <div className="prf-top home-topbar">
        <button type="button" className="prf-back" aria-label="Menu" onClick={() => setSidebarOpen((v) => !v)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#16222B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
        <div className="prf-title">Profile</div>
        <div className="prf-acts">
          <button type="button" className="prf-ic red" aria-label="Pemberitahuan" onClick={() => nav('/notifications')}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 8a6 6 0 1112 0c0 7 3 8 3 8H3s3-1 3-8M10 21h4" />
            </svg>
          </button>
          <button type="button" className="prf-ic" aria-label="Bantuan" onClick={() => showToast('Bantuan segera hadir', { warn: true })}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" /><path d="M9.5 9a2.5 2.5 0 014.8 1c0 1.6-2.3 2-2.3 3.5M12 17h.01" />
            </svg>
          </button>
          <button type="button" className="prf-ic" aria-label="Muat ulang" onClick={load}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 12a9 9 0 0115-6.7M21 12a9 9 0 01-15 6.7" /><path d="M18 3v4h-4M6 21v-4h4" />
            </svg>
          </button>
        </div>
      </div>

      <div className="prf-card prf-id">
        <div className="prf-idh">
          <div className="prf-av">{initials(name)}</div>
          <div className="prf-idt">
            <div className="prf-nm">{name}</div>
            <div className="prf-tr">{user?.territory || '-'}</div>
            <div className="prf-pills">
              <span className="prf-pill g">{code || '-'}</span>
              <span className="prf-pill b">{role || '-'}</span>
            </div>
          </div>
        </div>
        <div className="prf-rows">
          <Row label="Work Force ID" value={wf} />
          <Row label="Person/Contact ID" value={user?.person_contact_id} />
          <Row label="Role" value={user?.role_name || (user ? roleLabel(user) : '')} />
          <Row label="Role Code" value={user?.role_code} />
          <Row label="Reports To" value={user?.reports_to} />
        </div>
      </div>

      <div className="prf-ca">
        <div className="prf-cah">
          <div>
            <div className="prf-cal">Sisa Saldo Cash Advance</div>
            <div className="prf-cab">{rp(ca?.balance)}</div>
          </div>
          <button type="button" className="prf-open" onClick={() => nav('/cash-advance')}>Buka CA</button>
        </div>
        <div className="prf-bar"><i style={{ width: `${usedPct}%` }} /></div>
        <div className="prf-cab2">
          <div>
            <span>Saldo CA diterima</span>
            <b>{rp(ca ? received : null)}</b>
          </div>
          <div>
            <span>Sudah terpakai ({Math.round(usedPct)}%)</span>
            <b>{rp(ca ? used : null)}</b>
          </div>
        </div>
      </div>

      <div className="prf-card prf-kpi">
        <div className="prf-kh">
          <b>Last Achievement KPI</b>
          <span>Periode {periodLabel(ach?.period)}</span>
        </div>
        <div className="prf-kb">
          <div
            className="prf-ring"
            style={{ background: `conic-gradient(#0B7A70 ${ring * 3.6}deg, #E6E8EE 0)` }}
          >
            <div className="prf-ringin">{hasKpi ? pctFmt(acv) : '-'}</div>
          </div>
          <div className="prf-kt">
            <div className="prf-kl">Total % ACV</div>
            {st ? <span className={`prf-st ${st.cls}`}>{st.label}</span> : <span className="prf-st n">Belum ada data</span>}
            <div className="prf-ks">20 hari kerja · KPI 100%</div>
          </div>
        </div>
      </div>

      <div className="prf-card prf-menu">
        <button type="button" className="prf-mi" onClick={() => nav('/settings')}>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="#fff" stroke="#16222B" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9.78 4.73 L10.05 1.99 L13.95 1.99 L14.22 4.73 L15.57 5.29 L17.70 3.54 L20.46 6.30 L18.71 8.43 L19.27 9.78 L22.01 10.05 L22.01 13.95 L19.27 14.22 L18.71 15.57 L20.46 17.70 L17.70 20.46 L15.57 18.71 L14.22 19.27 L13.95 22.01 L10.05 22.01 L9.78 19.27 L8.43 18.71 L6.30 20.46 L3.54 17.70 L5.29 15.57 L4.73 14.22 L1.99 13.95 L1.99 10.05 L4.73 9.78 L5.29 8.43 L3.54 6.30 L6.30 3.54 L8.43 5.29Z" />
            <circle cx="12" cy="12" r="3.4" />
          </svg>
          <span>Settings</span>
          <Chev />
        </button>
        <div className="prf-sep" />
        <button type="button" className="prf-mi out" onClick={doLogout}>
          <svg width="17" height="17" viewBox="0 0 17 17" fill="none" stroke="#D1283F" strokeWidth="1.42" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6.4 14.9H3.5a1.4 1.4 0 01-1.4-1.4v-10a1.4 1.4 0 011.4-1.4h2.9M11.3 12l3.5-3.5-3.5-3.5M14.8 8.5H6.4" />
          </svg>
          <span>Logout</span>
          <Chev />
        </button>
      </div>
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} canOrder={canOrder(user)} onLogout={doLogout} />
    </Screen>
  )
}