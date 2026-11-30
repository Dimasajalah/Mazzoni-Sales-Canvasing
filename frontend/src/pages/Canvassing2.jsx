// frontend/src/pages/Canvassing2.jsx
// Riwayat kunjungan harian, sesuai mockup Figma "01 Home" (tab Canvassing).
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getVisitsDaily } from '../api'
import { Screen } from '../components/ui'
import { useState as useStateAlias } from 'react' // (tidak perlu, abaikan baris ini)
import { Sidebar } from '../components/Sidebar'
import { useAuth } from '../context/AuthContext'
import { canOrder } from '../lib/roles'
import '../styles/canvassinglist.css'

function fmtDate(iso) {
    const d = new Date(iso)
    const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
    return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`
}
function fmtTime(iso) {
    const d = new Date(iso)
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
function shiftDate(dateStr, delta) {
    const d = new Date(dateStr + 'T00:00:00')
    d.setDate(d.getDate() + delta)
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${y}-${m}-${day}`
}

export default function Canvassing2() {
    const nav = useNavigate()
    const { user, logout } = useAuth()
    const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10))
    const [data, setData] = useState(null)
    const [tab, setTab] = useState('all') // all | ongoing | done
    const [sidebarOpen, setSidebarOpen] = useState(false)

    useEffect(() => {
        let alive = true
        getVisitsDaily(date).then((d) => alive && setData(d)).catch(() => alive && setData(null))
        return () => { alive = false }
    }, [date])

    const visits = (data?.visits || []).filter((v) => {
        if (tab === 'ongoing') return v.is_open
        if (tab === 'done') return !v.is_open
        return true
    })

    return (
        <Screen className="home-screen">
            <div className="home-page">
                <div className="home-topbar">
                    <button type="button" className="dots" aria-label="Menu" onClick={() => setSidebarOpen((v) => !v)}>
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M4 7h16M4 12h16M4 17h16" />
                        </svg>
                    </button>
                    <div className="ab-spacer" aria-hidden="true" />
                    <div className="ab-title">Canvassing</div>
                    <div className="ab-actions">
                        <button type="button" className="ab-icon ab-icon-accent" aria-label="Notifications" onClick={() => nav('/notifications')}>
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M6 8a6 6 0 1112 0c0 7 3 8 3 8H3s3-1 3-8M10 21h4" />
                            </svg>
                        </button>
                        <button type="button" className="ab-icon" aria-label="Bantuan" onClick={() => { }}>
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <circle cx="12" cy="12" r="10" /><path d="M9.5 9a2.5 2.5 0 014.8 1c0 1.6-2.3 2-2.3 3.5M12 17h.01" />
                            </svg>
                        </button>
                        <button type="button" className="ab-icon" aria-label="Muat ulang" onClick={() => setDate((d) => d)}>
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M3 12a9 9 0 0115-6.7M21 12a9 9 0 01-15 6.7" /><path d="M18 3v4h-4M6 21v-4h4" />
                            </svg>
                        </button>
                    </div>
                </div>

                <div className="cvl-datebar">
                    <button type="button" className="cvl-date-ic" onClick={() => setDate((d) => shiftDate(d, -1))} aria-label="Hari sebelumnya">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
                    </button>
                    <span className="cvl-date-text">{fmtDate(date)}</span>
                    <button type="button" className="cvl-date-ic" onClick={() => setDate((d) => shiftDate(d, 1))} aria-label="Hari berikutnya">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6" /></svg>
                    </button>
                </div>

                <div className="cvl-count">{data?.total ?? 0} kunjungan</div>

                <div className="cvl-subtabs">
                    <button type="button" className={tab === 'all' ? 'active' : ''} onClick={() => setTab('all')}>Semua <span>{data?.total ?? 0}</span></button>
                    <button type="button" className={tab === 'ongoing' ? 'active' : ''} onClick={() => setTab('ongoing')}>Sedang Jalan <span>{data?.ongoing ?? 0}</span></button>
                    <button type="button" className={tab === 'done' ? 'active' : ''} onClick={() => setTab('done')}>Selesai <span>{data?.done ?? 0}</span></button>
                </div>

                <div className="cvl-header-row">
                    <span>Aktivitas</span>
                    <span>Checkout</span>
                </div>

                {!data ? (
                    <div className="loading-center">Memuat…</div>
                ) : visits.length === 0 ? (
                    <div className="tp-empty">Tidak ada kunjungan.</div>
                ) : (
                    <div className="cvl-list">
                        {visits.map((v) => (
                            <div key={v.visit_id} className="cvl-row">
                                <div className="cvl-row-top">
                                    <span className="cvl-dot" />
                                    <span className="cvl-checkin">Check-in · {fmtTime(v.checkin_at)}</span>
                                </div>
                                <div className="cvl-name">{v.customer_name}</div>
                                <div className="cvl-badges">
                                    {v.badges.map((b, i) => (
                                        <span key={i} className={`cvl-badge ${b.tone}`}>✓ {b.label}</span>
                                    ))}
                                </div>
                                <div className="cvl-side">
                                    {v.is_open ? (
                                        <span className="cvl-ongoing">Berjalan</span>
                                    ) : (
                                        <div className="cvl-timeblock">
                                            <span className="cvl-checkout-time">{fmtTime(v.checkout_at)}</span>
                                            <span className="cvl-duration">{v.duration_minutes ?? 0} mnt</span>
                                        </div>
                                    )}
                                    <button type="button" className="cvl-log" onClick={() => nav(`/canvassing/${v.visit_id}`)}>
                                        Log
                                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6" /></svg>
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
            <Sidebar
                open={sidebarOpen}
                onClose={() => setSidebarOpen(false)}
                canOrder={canOrder(user)}
                onLogout={async () => {
                    if (!confirm('Keluar dari aplikasi?')) return
                    await logout()
                    nav('/login', { replace: true })
                }}
            />
        </Screen>
    )
}