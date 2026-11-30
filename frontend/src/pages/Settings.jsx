// frontend/src/pages/Settings.jsx
// Halaman Settings (template "21 Settings 1" + "21 Settings P21"): dibuka dari tombol Settings di sidebar / halaman Profile, rute /settings.
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Screen } from '../components/ui'
import { Sidebar } from '../components/Sidebar'
import { useAuth } from '../context/AuthContext'
import { useUi } from '../context/UiContext'
import { canOrder } from '../lib/roles'
import '../styles/settings.css'

const KEY = 'mazzoni_settings_v1'
const DEFAULTS = {
  language: 'Bahasa Indonesia',
  recordLimit: 10000,
  maxAge: 12,
  radius: 500,
  wifiOnly: false,
  nPart: true,
  nCash: true,
  nCase: true,
  nQuote: true,
  gpsRequired: true,
  photoQuality: 'Sedang',
  lastSync: '2026-11-16T09:12:00',
}
const QUALITIES = ['Rendah', 'Sedang', 'Tinggi']

function readSettings() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }
  } catch {
    return { ...DEFAULTS }
  }
}

function fmtSync(iso) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '-'
  const date = d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
  const time = `${String(d.getHours()).padStart(2, '0')}.${String(d.getMinutes()).padStart(2, '0')}`
  return `${date}, ${time}`
}

const Ic = ({ tone, children }) => (
  <span className={`stg-ic ${tone}`}>
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  </span>
)

const Chev = () => (
  <svg className="stg-chev" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="#B9BDC7" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4.5 3l3 3-3 3" />
  </svg>
)

function Toggle({ on, onChange, label }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className={`stg-tg${on ? ' on' : ''}`} onClick={() => onChange(!on)}>
      <i />
    </button>
  )
}

export default function Settings() {
  const nav = useNavigate()
  const { user, logout } = useAuth()
  const { showToast } = useUi()
  const [s, setS] = useState(readSettings)
  const [sidebarOpen, setSidebarOpen] = useState(false)

  const set = (patch) =>
    setS((prev) => {
      const next = { ...prev, ...patch }
      try {
        localStorage.setItem(KEY, JSON.stringify(next))
      } catch {
        /* abaikan */
      }
      return next
    })

  // Angka: boleh kosong saat mengetik, dipaksa minimal 1 saat selesai (blur)
  const numField = (field, suffix) => (
    <div className="stg-fld">
      <input
        type="text"
        inputMode="numeric"
        value={s[field]}
        onChange={(e) => set({ [field]: e.target.value.replace(/\D/g, '') })}
        onBlur={() => {
          const n = Number(s[field])
          const v = n >= 1 ? n : DEFAULTS[field]
          if (v !== s[field]) set({ [field]: v })
          if (field === 'recordLimit' || field === 'maxAge') showToast('Pengaturan disimpan. Data cache di device akan direset.')
        }}
      />
      {suffix ? <span>{suffix}</span> : null}
    </div>
  )

  const soon = (name) => () => showToast(`${name} segera hadir`, { warn: true })

  async function doLogout() {
    if (confirm('Keluar dari aplikasi?')) {
      await logout()
      nav('/login', { replace: true })
    }
  }

  return (
    <Screen noNav>
      <div className="stg-page" />
      <div className="stg-top home-topbar">
        <button type="button" className="stg-menu" aria-label="Menu" onClick={() => setSidebarOpen((v) => !v)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#16222B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
        <div className="stg-title">Settings</div>
        <div className="stg-acts">
          <button type="button" className="stg-hic red" aria-label="Pemberitahuan" onClick={() => nav('/notifications')}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 8a6 6 0 1112 0c0 7 3 8 3 8H3s3-1 3-8M10 21h4" />
            </svg>
          </button>
          <button type="button" className="stg-hic" aria-label="Bantuan" onClick={() => showToast('Bantuan segera hadir', { warn: true })}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" /><path d="M9.5 9a2.5 2.5 0 014.8 1c0 1.6-2.3 2-2.3 3.5M12 17h.01" />
            </svg>
          </button>
          <button type="button" className="stg-hic" aria-label="Muat ulang" onClick={() => setS(readSettings())}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 12a9 9 0 0115-6.7M21 12a9 9 0 01-15 6.7" /><path d="M18 3v4h-4M6 21v-4h4" />
            </svg>
          </button>
        </div>
      </div>

      <div className="stg-sec">UMUM</div>
      <div className="stg-card">
        <div className="stg-item col">
          <div className="stg-r">
            <Ic tone="b"><circle cx="8" cy="8" r="6" /><path d="M2 8h12M8 2c2 2 2 10 0 12M8 2c-2 2-2 10 0 12" /></Ic>
            <div className="stg-tx"><b>Language</b><span>Bahasa aplikasi</span></div>
          </div>
          <button type="button" className="stg-sel" onClick={() => showToast('Hanya Bahasa Indonesia yang tersedia', { warn: true })}>
            <b>{s.language}</b>
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="#8A8F9C" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"><path d="M3 4.5l3 3 3-3" /></svg>
          </button>
        </div>
        <div className="stg-sep" />
        <div className="stg-item col">
          <div className="stg-r">
            <Ic tone="r"><path d="M3.3 2h9.4v12H3.3z" /><path d="M6 5.3h4M6 8h4" /></Ic>
            <div className="stg-tx"><b>Record Limit from ERP</b><span>Mengubah nilai ini akan mereset data cache di device.</span></div>
          </div>
          {numField('recordLimit')}
        </div>
        <div className="stg-sep" />
        <div className="stg-item col">
          <div className="stg-r">
            <Ic tone="p"><rect x="2" y="3.3" width="12" height="10.7" rx="1.5" /><path d="M2 6h12M5 2v2.6M11 2v2.6" /></Ic>
            <div className="stg-tx"><b>Max Transactional Age</b><span>Mengubah nilai ini akan mereset data cache di device.</span></div>
          </div>
          {numField('maxAge', 'bulan')}
        </div>
        <div className="stg-sep" />
        <div className="stg-item col">
          <div className="stg-r">
            <Ic tone="g"><circle cx="8" cy="8" r="6" /><circle cx="8" cy="8" r="2.4" /><path d="M8 2v2M8 12v2M2 8h2M12 8h2" /></Ic>
            <div className="stg-tx"><b>Radius customer terdekat</b><span>Untuk daftar customer sekitar &amp; Canvassing</span></div>
          </div>
          {numField('radius', 'meter')}
        </div>
      </div>

      <div className="stg-sec">DATA</div>
      <div className="stg-card">
        <div className="stg-item">
          <Ic tone="t"><circle cx="8" cy="8" r="6" /><path d="M10.7 2v3.3H14" /></Ic>
          <div className="stg-tx"><b>Sinkronisasi</b><span>Terakhir sync {fmtSync(s.lastSync)}</span></div>
          <button
            type="button"
            className="stg-sync"
            onClick={() => {
              set({ lastSync: new Date().toISOString() })
              showToast('Sinkronisasi selesai')
            }}
          >
            Sync
          </button>
        </div>
        <div className="stg-sep" />
        <div className="stg-item">
          <Ic tone="t"><circle cx="8" cy="8" r="6" /><path d="M10.7 2v3.3H14" /></Ic>
          <div className="stg-tx"><b>Sync hanya lewat Wi-Fi</b><span>Hemat kuota data</span></div>
          <Toggle on={s.wifiOnly} onChange={(v) => set({ wifiOnly: v })} label="Sync hanya lewat Wi-Fi" />
        </div>
      </div>

      <div className="stg-sec">NOTIFIKASI</div>
      <div className="stg-card">
        {[
          ['nPart', 'Part baru didaftarkan'],
          ['nCash', 'Cash Receipt'],
          ['nCase', 'New Case In Invoice'],
          ['nQuote', 'Quotation Downloader'],
        ].map(([k, label], i) => (
          <div key={k}>
            {i > 0 ? <div className="stg-sep" /> : null}
            <div className="stg-item">
              <Ic tone="o"><rect x="2" y="3.3" width="12" height="9.4" rx="1.6" /><path d="M2.4 4.4L8 8.6l5.6-4.2" /></Ic>
              <div className="stg-tx"><b>{label}</b></div>
              <Toggle on={s[k]} onChange={(v) => set({ [k]: v })} label={label} />
            </div>
          </div>
        ))}
      </div>

      <div className="stg-sec">KUNJUNGAN</div>
      <div className="stg-card">
        <div className="stg-item">
          <Ic tone="r"><path d="M8 14.5s4.7-4 4.7-7.7a4.7 4.7 0 10-9.4 0C3.3 10.5 8 14.5 8 14.5z" /><circle cx="8" cy="6.8" r="1.7" /></Ic>
          <div className="stg-tx"><b>Lokasi wajib saat check-in</b><span>GPS dicek terhadap radius customer</span></div>
          <Toggle on={s.gpsRequired} onChange={(v) => set({ gpsRequired: v })} label="Lokasi wajib saat check-in" />
        </div>
        <div className="stg-sep" />
        <div className="stg-item">
          <Ic tone="b"><rect x="1.4" y="3" width="13.2" height="10" rx="1.8" /><circle cx="8" cy="8" r="2.4" /></Ic>
          <div className="stg-tx"><b>Kualitas foto bukti</b><span>Petty Cash, RMA, Pembayaran</span></div>
          <button
            type="button"
            className="stg-q"
            onClick={() => set({ photoQuality: QUALITIES[(QUALITIES.indexOf(s.photoQuality) + 1) % QUALITIES.length] })}
          >
            {s.photoQuality}
          </button>
        </div>
      </div>

      <div className="stg-sec">APLIKASI</div>
      <div className="stg-card">
        {[
          ['Application Log', 'o', <><path d="M3.3 1.8h7.3l2.4 2.4v10H3.3z" /><path d="M5.5 7h5M5.5 9.5h5M5.5 12h3" /></>],
          ['Reset Application?', 'r', <><circle cx="8" cy="8" r="6" /><path d="M8 4.7v3.6M8 10.6v.1" /></>],
          ['Clear Cached Data', 'g', <><path d="M3 4.5h10M6.2 4.5V3h3.6v1.5M4.3 4.5l.6 8.5h6.2l.6-8.5" /></>],
          ['Initialize Data Services', 'o', <><circle cx="8" cy="8" r="6" /><path d="M6.7 5.7L10.7 8l-4 2.3z" /></>],
          ['Geocode Customers', 't', <><path d="M8 14.5s4.7-4 4.7-7.7a4.7 4.7 0 10-9.4 0C3.3 10.5 8 14.5 8 14.5z" /><path d="M8 2.1v9" /></>],
          ['Call Type Mappings', 'p', <><rect x="6" y="1.5" width="4" height="3.3" rx=".6" /><rect x="1.4" y="11.2" width="4" height="3.3" rx=".6" /><rect x="10.6" y="11.2" width="4" height="3.3" rx=".6" /><path d="M8 4.8v2.6M3.4 11.2V7.4h9.2v3.8" /></>],
        ].map(([label, tone, icon], i) => (
          <div key={label}>
            {i > 0 ? <div className="stg-sep" /> : null}
            <button type="button" className="stg-item stg-btn" onClick={soon(label)}>
              <Ic tone={tone}>{icon}</Ic>
              <div className="stg-tx"><b>{label}</b></div>
              <Chev />
            </button>
          </div>
        ))}
      </div>
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} canOrder={canOrder(user)} onLogout={doLogout} />
    </Screen>
  )
}