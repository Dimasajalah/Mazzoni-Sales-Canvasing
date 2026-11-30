// frontend/src/pages/Journey.jsx
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { getLeads } from '../api'
import { Screen } from '../components/ui'
import { Sidebar } from '../components/Sidebar'
import CreateOpportunitySheet from '../components/CreateOpportunitySheet'
import { useAuth } from '../context/AuthContext'
import { useUi } from '../context/UiContext'
import { canOrder } from '../lib/roles'
import { useDragScroll } from '../hooks/useDragScroll'
import { daysFromToday, initials, listOf } from '../lib/format'
import '../styles/journey.css'

// key, label chip (pendek), label heading (penuh), warna aktif -- warna sama persis dengan warna kartu
// stage itu sendiri di layar ringkasan Journey.
const CHIPS = [
    [null, 'All', 'All', '#1A1F2B'],
    ['PROSPEK', 'Prospect', 'Prospect', '#9C9487'],
    ['BRAND_AWARENESS', 'Brand Aw.', 'Brand Awareness', '#1E4FD6'],
    ['SAMPLING', 'Sample', 'Sample', '#C9A227'],
    ['QUOTATION', 'Quotation', 'Quotation', '#7C3AED'],
    ['WIN', 'Win', 'Win', '#1F8A4C'],
    ['DISTRIBUTION', 'Distribution', 'Distribution', '#0D9488'],
    ['LOSE', 'Lose', 'Lose', '#D1283F'],
]
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// Variasi warna avatar daftar customer -- murni dekoratif, berputar per baris (sama pola dengan Home.jsx TOP 10 Outstanding).
const ROW_AVATAR_TONES = [
    { bg: '#F1ECDF', fg: '#6B5E4C' },
    { bg: '#FEECEE', fg: '#D1283F' },
    { bg: '#EEF2FF', fg: '#1E4FD6' },
    { bg: '#FFF7E0', fg: '#C9A227' },
    { bg: '#F3EEFF', fg: '#7C3AED' },
    { bg: '#EAF3E6', fg: '#1F8A4C' },
    { bg: '#DEF4F2', fg: '#0D9488' },
]

const fmtDay = (iso) => { const d = new Date(iso); return `${d.getDate()} ${MONTHS[d.getMonth()]}` }

const fmtFullDate = (iso) => { const d = new Date(iso); return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}` }

// Badge status di chip Brand Awareness (Figma 41): nama task aktif, dua baris. Nama pendek untuk task yang namanya panjang.
const TASK_BADGE_LABEL = { VRFKSNOO: 'Verifikasi NOO' }
const QUOTE_BADGE = { CREATEQ: ['Create', 'Quotation'], SENDQ: ['Send', 'Quotation'] } // Figma 09
const splitBadge = (label) => {
    const w = String(label).trim().split(/\s+/)
    return w.length > 1 ? [w[0], w.slice(1).join(' ')] : [w[0]]
}

export default function Journey() {
    const nav = useNavigate()
    const loc = useLocation()
    const { user, logout } = useAuth()
    const { showToast, openSheet, closeSheet } = useUi()
    const [leads, setLeads] = useState([])
    const [loading, setLoading] = useState(true)
    const [sidebarOpen, setSidebarOpen] = useState(false)
    const [chip, setChip] = useState(() => window.history.state?.usr?.chip ?? null)
    const [chipsSeg, setChipsSeg] = useState(0)
    const chipsRef = useDragScroll()

    const load = async () => {
        setLoading(true)
        try {
            setLeads(listOf(await getLeads({ per_page: 100 })))
        } catch (e) {
            showToast(e.message || 'Gagal muat Journey', { warn: true })
        } finally {
            setLoading(false)
        }
    }
    useEffect(() => { load() }, [])


    // Datang dari "Create Opportunity" di Customer Detail (dokumen hal. 34): halaman Journey
    // dimuat dulu, lalu panel sheet-nya muncul di atasnya. State dibersihkan setelah dibuka
    // supaya sheet tidak ikut kebuka lagi kalau user menekan tombol back ke halaman ini.
    useEffect(() => {
        if (loc.state?.openCreateOpportunity && loc.state?.customer) {
            const customer = loc.state.customer
            openSheet(
                '',
                <CreateOpportunitySheet customer={customer} showToast={showToast} onClose={closeSheet} />,
            )
            nav(loc.pathname, { replace: true, state: {} })
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [loc.state])

    const withStage = useMemo(() => leads
        .map((l) => ({
            ...l,
            derivedStage: !l.status_customer || l.status_customer === 'LEAD' ? 'PROSPEK' : l.status_customer,
        }))
        .filter((l) => l.derivedStage !== 'SAMPLING' || l.current_task), [leads])

    const total = withStage.length
    const activeCount = withStage.filter((l) => !['WIN', 'DISTRIBUTION', 'LOSE'].includes(l.derivedStage)).length

    const rows = chip ? withStage.filter((l) => l.derivedStage === chip) : withStage
    const activeChip = CHIPS.find(([k]) => k === chip) || CHIPS[0]

    const ordering = canOrder(user)

    // Thumb scroll bar buatan sendiri (Figma 47: 5 x 164 px, tetap pendek). Scroll bar bawaan browser disembunyikan di journey.css.
    const thumbRef = useRef(null)
    useEffect(() => {
        const el = document.querySelector('.jp-page')
        const thumb = thumbRef.current
        const bar = el.querySelector('.home-topbar')
        if (!el || !thumb) return undefined
        const H = 164
        const update = () => {
            const max = el.scrollHeight - el.clientHeight
            if (max <= 8) { thumb.style.display = 'none'; return }
            thumb.style.display = 'block'
            const off = bar ? bar.getBoundingClientRect().bottom - el.getBoundingClientRect().top : 0
            const track = el.clientHeight - off - H - 8
            thumb.style.top = `${el.scrollTop + off + 4 + (el.scrollTop / max) * track}px`
        }
        update()
        el.addEventListener('scroll', update, { passive: true })
        const ro = new ResizeObserver(update)
        ro.observe(el)
        return () => { el.removeEventListener('scroll', update); ro.disconnect() }
    }, [loading, rows.length])

    const handleChipsScroll = (e) => {
        const el = e.currentTarget
        const max = el.scrollWidth - el.clientWidth
        if (max <= 0) { setChipsSeg(0); return }
        const frac = el.scrollLeft / max
        setChipsSeg(Math.min(2, Math.floor(frac * 3)))
    }

    return (
        <Screen className="jp-page">
            <div className="home-topbar">
                <button type="button" className="dots" aria-label="Menu" onClick={() => setSidebarOpen((v) => !v)}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M4 7h16M4 12h16M4 17h16" />
                    </svg>
                </button>
                <div className="ab-title">Journey</div>
                <div className="ab-actions">
                    <button type="button" className="ab-icon ab-icon-accent" aria-label="Notifications" onClick={() => nav('/notifications')}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M6 8a6 6 0 1112 0c0 7 3 8 3 8H3s3-1 3-8M10 21h4" />
                        </svg>
                    </button>
                    <button type="button" className="ab-icon" aria-label="Bantuan" onClick={() => showToast('Bantuan segera hadir', { warn: true })}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <circle cx="12" cy="12" r="10" /><path d="M9.5 9a2.5 2.5 0 014.8 1c0 1.6-2.3 2-2.3 3.5M12 17h.01" />
                        </svg>
                    </button>
                    <button type="button" className="ab-icon" aria-label="Muat ulang" onClick={load}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M3 12a9 9 0 0115-6.7M21 12a9 9 0 01-15 6.7" /><path d="M18 3v4h-4M6 21v-4h4" />
                        </svg>
                    </button>
                </div>
            </div>

            <div className="jp-hero">
                <svg className="jp-hero-deco" width="130" height="130" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,.15)" strokeWidth="1.3" aria-hidden="true">
                    <path d="M3 11l9-8 9 8v10a1 1 0 01-1 1h-5v-7H9v7H4a1 1 0 01-1-1z" />
                </svg>
                <div className="jp-hero-label">Total customers in Journey</div>
                <div className="jp-hero-value">{loading ? '…' : total}</div>
                <div className="jp-hero-split">
                    <div><span>Active in pipeline</span><strong>{loading ? '…' : activeCount}</strong></div>
                    <div><span>Win / Dist. / Lose</span><strong>{loading ? '…' : total - activeCount}</strong></div>
                </div>
            </div>

            <div className="jp-chips" ref={chipsRef} onScroll={handleChipsScroll}>
                {CHIPS.map(([k, label, , color]) => (
                    <button
                        key={label}
                        type="button"
                        className={`jp-chip${chip === k ? ' active' : ''}`}
                        style={chip === k
                            ? { background: color, color: k === 'SAMPLING' ? '#1A1F2B' : '#FFFFFF' }
                            : undefined}
                        onClick={() => setChip(k)}
                    >
                        {label}
                    </button>
                ))}
            </div>

            <div className="jp-scrollbar">
                <span className={chipsSeg === 0 ? 'on' : ''} />
                <span className={chipsSeg === 1 ? 'on' : ''} />
                <span className={chipsSeg === 2 ? 'on' : ''} />
            </div>

            <div className="jp-filter-head">
                <span className="jp-filter-name">{activeChip[2]}</span>
                <span className="jp-filter-num">{loading ? '…' : rows.length}</span>
            </div>
            <div className="jp-filter-sub">{loading ? '' : `${rows.length} of ${total} customers in Journey`}</div>

            <div className="jp-divider" />

            {loading ? (
                <div className="loading-center">Memuat…</div>
            ) : rows.length === 0 ? (
                <div className="tp-empty">Belum ada customer pada tahap ini.</div>
            ) : (
                <div className="jp-list">
                    {rows.map((l, i) => {
                        const av = ROW_AVATAR_TONES[i % ROW_AVATAR_TONES.length]
                        const task = l.current_task
                        const overdue = task?.due_date && daysFromToday(task.due_date) < 0
                        // Badge dipastikan hanya untuk kasus yang datanya ada: terlambat (Overdue), atau tugas tahap
                        // Sampling (Feedback/Sample). Quotation/Win/Distribution/Lose BELUM ditampilkan -- field status
                        // Quote dan tanggal ditutup belum terkonfirmasi, lihat catatan di percakapan.
                        let badge = null
                        if (l.derivedStage === 'WIN' && l.closed_at) {
                            badge = { lines: ['Win', fmtFullDate(l.closed_at)], color: '#1F8A4C' }
                        } else if (l.derivedStage === 'LOSE') {
                            badge = { lines: ['Lose'], color: '#D1283F', inline: true }
                        } else if (overdue) {
                            const stageShort = CHIPS.find(([k]) => k === l.derivedStage)?.[1]
                            badge = { lines: [stageShort, 'Overdue'], color: '#D1283F' }
                        } else if (l.derivedStage === 'SAMPLING' && task?.pipeline_step === 'sampling' && task?.name) {
                            const name = String(task.name)
                            const ship = /^(Pengiriman|Feedback)(?: Sample (\d+))?$/.exec(name) // Figma 60: "Pengiriman / 1/3"
                            const m = /^Pemberian Sample (\d+)$/.exec(name)
                            const n = m ? `${m[1]}/3` : name
                            const allDone = /^(\d+)\/\1$/.test(n) // 3/3: semua sample selesai
                            badge = ship
                                ? { lines: [ship[1], `${ship[2] || 1}/3`], color: '#D1283F' }
                                : { lines: ['Sample', n], color: allDone ? '#1F8A4C' : '#8A6D1A' }
                        } else if (l.derivedStage === 'QUOTATION' && task?.name) {
                            badge = QUOTE_BADGE[task.code]
                                ? { lines: QUOTE_BADGE[task.code], color: task.code === 'SENDQ' ? '#9C9487' : '#7C3AED' }
                                : { lines: ['Quotation', task.name], color: task.name === 'Draft' ? '#9C9487' : '#7C3AED' }
                        } else if (l.derivedStage === 'DISTRIBUTION') {
                            badge = { lines: ['Distribution'], color: '#0D9488', inline: true }
                        } else if (l.derivedStage === 'PROSPEK') {
                            badge = { lines: ['Prospect'], color: '#9C9487', inline: true }
                        } else if (l.derivedStage === 'BRAND_AWARENESS' && task?.name) {
                            badge = { lines: splitBadge(TASK_BADGE_LABEL[task.code] || task.name), color: '#D1283F' }
                        }

                        return (
                            <button
                                type="button"
                                key={l.id}
                                className="jp-row"
                                onClick={() => (task?.status === 'OPEN'
                                    ? nav(`/leads/${l.id}/task${/^Pemberian Sample ([2-9])$/.test(task.name || '') ? '/line' : ''}`)
                                    : ['WIN', 'DISTRIBUTION', 'LOSE'].includes(l.derivedStage)
                                        ? nav(`/leads/${l.id}/task`)
                                        : nav('/checkin', { state: { leadId: l.id, lead: l } }))}
                            >
                                <span className="jp-row-av" style={{ background: av.bg, color: av.fg }}>{initials(l.business_name)}</span>
                                <div className={`jp-row-main${badge && !badge.inline ? ' has-badge' : ''}`}>
                                    <div className="jp-row-name">{l.business_name}</div>
                                    <div className="jp-row-meta">{[l.business_type, [l.city, l.province].filter(Boolean).join(', ')].filter(Boolean).join(' · ')}</div>
                                </div>
                                {badge && (
                                                                        <span className={`jp-row-badge${badge.inline ? ' inline' : ''}`} style={{ color: badge.color }}>
                                        {badge.lines.map((t, i) => <span key={i}>{t}</span>)}
                                    </span>
                                )}
                                <svg className="jp-row-chev" width="11" height="19" viewBox="0 0 24 24" fill="none" stroke="#D6CFC0" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M9 18l6-6-6-6" />
                                </svg>
                            </button>
                        )
                    })}
                </div>
            )}

            <div className="jp-thumb" ref={thumbRef} aria-hidden="true" />

            <Sidebar
                open={sidebarOpen}
                onClose={() => setSidebarOpen(false)}
                canOrder={ordering}
                onLogout={async () => {
                    if (!confirm('Keluar dari aplikasi?')) return
                    await logout()
                    nav('/login', { replace: true })
                }}
            />
        </Screen>
    )
}