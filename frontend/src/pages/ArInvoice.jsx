//frontend/src/pages/ArInvoice.jsx
// AR Invoice (template "20 Menu Part On hand" = daftar invoice piutang): dibuka dari sidebar Home, rute /ar.
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getAging, getPayments } from '../api'
import { Screen } from '../components/ui'
import { Sidebar } from '../components/Sidebar'
import { useAuth } from '../context/AuthContext'
import { useUi } from '../context/UiContext'
import { useUnreadNotifications } from '../hooks/useUnreadNotifications'
import { listOf } from '../lib/format'
import { canOrder } from '../lib/roles'
import { fmtIdr } from '../lib/money'
import '../styles/arinvoice.css'

const nf = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 })
const num = (v) => nf.format(Math.round(Number(v) || 0))

// Enam kelompok umur piutang sesuai template (batas atas termasuk: hari ke-30 masih "Over 14")
const BUCKETS = [
    { key: 'cur', label: 'Current', max: 7 },
    { key: 'o7', label: 'Over 7', max: 14 },
    { key: 'o14', label: 'Over 14', max: 30 },
    { key: 'o30', label: 'Over 30', max: 60 },
    { key: 'o60', label: 'Over 60', max: 100, red: true },
    { key: 'o100', label: 'Over 100', max: Infinity, red: true },
]
const bucketIdx = (days) => BUCKETS.findIndex((b) => days <= b.max)

// Sort Aging (template): kelompok umur piutang berdasarkan hari lewat jatuh tempo
const AGES = [
    { value: 'all', label: 'Semua umur', min: 0, max: Infinity },
    { value: '0-30', label: '0–30 hari', min: 0, max: 30 },
    { value: '31-60', label: '31–60 hari', min: 31, max: 60 },
    { value: '61-100', label: '61–100 hari', min: 61, max: 100 },
    { value: '100+', label: '>100 hari', min: 101, max: Infinity },
]
const inAge = (a, days) => days >= a.min && days <= a.max

const STATUS = [
    { value: 'all', label: 'ALL' },
    { value: 'overdue', label: 'Overdue' },
    { value: 'current', label: 'Belum jatuh tempo' },
]

const fmtAsOf = (iso) => {
    const d = iso ? new Date(iso) : new Date()
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
}
// Nomor dari Epicor berupa angka saja (10019): tampilkan sebagai "INV 10019" seperti template
const noInv = (n) => (/^\d+$/.test(String(n ?? '')) ? `INV ${n}` : String(n ?? ''))
const fmtDmy = (iso) => {
    const d = iso ? new Date(iso) : null
    if (!d || Number.isNaN(d.getTime())) return ''
    const p = (n) => String(n).padStart(2, '0')
    return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`
}

const Chev = () => (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="#B9BDC7" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4.5 3l3 3-3 3" />
    </svg>
)

// Isi bottom sheet "Sort Aging": pilih satu kelompok umur, Reset kembali ke Semua umur, Tampilkan menerapkan.
function AgeSheet({ value, counts, onApply, onClose }) {
    const [sel, setSel] = useState(value)
    return (
        <div className="ars">
            <div className="ars-head">
                <span className="ars-title">Sort Aging</span>
                <button type="button" className="ars-x" aria-label="Tutup" onClick={onClose}>
                    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="#8A8F9C" strokeWidth="1.6" strokeLinecap="round">
                        <path d="M1.5 1.5l7 7M8.5 1.5l-7 7" />
                    </svg>
                </button>
            </div>
            <div className="ars-list">
                {AGES.map((a) => (
                    <button key={a.value} type="button" className={`ars-row${sel === a.value ? ' on' : ''}`} onClick={() => setSel(a.value)}>
                        <span className="ars-radio">{sel === a.value ? <i /> : null}</span>
                        <span className="ars-lb">{a.label}</span>
                        <span className="ars-ct">{counts[a.value] ?? 0} invoice</span>
                    </button>
                ))}
            </div>
            <div className="ars-acts">
                <button type="button" className="ars-reset" onClick={() => setSel('all')}>Reset</button>
                <button type="button" className="ars-apply" onClick={() => onApply(sel)}>Tampilkan</button>
            </div>
        </div>
    )
}

export default function ArInvoice() {
    const { showToast, openSheet, closeSheet } = useUi()
    const nav = useNavigate()
    const { user, logout } = useAuth()
    const { unread } = useUnreadNotifications(true)
    const [sidebarOpen, setSidebarOpen] = useState(false)
    const [data, setData] = useState(null)
    const [status, setStatus] = useState('loading') // loading | ready | error
    const [attempt, setAttempt] = useState(0)
    const [q, setQ] = useState('')
    const [filter, setFilter] = useState('all')
    const [age, setAge] = useState('all')
    const [tab, setTab] = useState('inv') // inv | pay
    const [pays, setPays] = useState([])
    const [payStatus, setPayStatus] = useState('loading') // loading | ready | error
    const [payAttempt, setPayAttempt] = useState(0)

    useEffect(() => {
        let alive = true
        getAging({})
            .then((d) => alive && (setData(d), setStatus('ready')))
            .catch(() => alive && setStatus('error'))
        return () => {
            alive = false
        }
    }, [attempt])

    // Pembayaran dimuat setiap tab dibuka (dan saat dimuat ulang lewat payAttempt)
    useEffect(() => {
        if (tab !== 'pay') return undefined
        let alive = true
        setPayStatus('loading')
        getPayments({ per_page: 100 })
            .then((d) => alive && (setPays(listOf(d)), setPayStatus('ready')))
            .catch(() => alive && setPayStatus('error'))
        return () => {
            alive = false
        }
    }, [tab, payAttempt])

    const payRows = useMemo(() => {
        const k = q.trim().toLowerCase()
        return pays.filter((x) => {
            if (!k) return true
            return [x.reference, x.invoice?.invoice_number, x.customer?.name].some((v) => String(v || '').toLowerCase().includes(k))
        })
    }, [pays, q])
    const payTotal = useMemo(() => payRows.reduce((sum, x) => sum + (Number(x.amount) || 0), 0), [payRows])

    const invoices = useMemo(
        () => (data?.invoices || []).filter((i) => Number(i.balance) > 0),
        [data],
    )

    // Ringkasan dihitung dari invoice terbuka milik pengguna
    const sums = useMemo(() => {
        const per = BUCKETS.map(() => 0)
        let total = 0
        const custs = new Set()
        invoices.forEach((i) => {
            const b = Number(i.balance) || 0
            per[bucketIdx(Number(i.days_overdue) || 0)] += b
            total += b
            custs.add(i.customer_id)
        })
        return { per, total, customers: custs.size, overdue: per[4] + per[5] }
    }, [invoices])

    const shown = useMemo(() => {
        const k = q.trim().toLowerCase()
        let rows = invoices.filter((i) => {
            const days = Number(i.days_overdue) || 0
            const od = days > 0
            const ag = AGES.find((a) => a.value === age)
            if (ag && !inAge(ag, days)) return false
            if (filter === 'overdue' && !od) return false
            if (filter === 'current' && od) return false
            if (!k) return true
            return [i.invoice_number, i.legal_number, i.customer?.name].some((s) => String(s || '').toLowerCase().includes(k))
        })
        const t = (i) => new Date(i.invoice_date).getTime() || 0
        // Urutan tetap "Created: Terbaru" (tanggal invoice terbaru dulu)
        rows = [...rows].sort((a, b) => t(b) - t(a) || b.id - a.id)
        return rows
    }, [invoices, q, filter, age])

    const ageCounts = useMemo(
        () => Object.fromEntries(AGES.map((a) => [a.value, invoices.filter((i) => inAge(a, Number(i.days_overdue) || 0)).length])),
        [invoices],
    )

    // key berubah tiap dibuka supaya pilihan di sheet mulai dari filter yang sedang aktif
    const pickAge = () =>
        openSheet(
            '',
            <AgeSheet
                key={Date.now()}
                value={age}
                counts={ageCounts}
                onApply={(v) => {
                    setAge(v)
                    closeSheet()
                }}
                onClose={closeSheet}
            />,
        )

    return (
        <Screen noNav>
            <div className="ari-page" />
            {/* Header sama dengan Home (template: kotak ☰ beige, judul, tiga ikon di kanan) */}
            <div className="home-topbar">
                <button type="button" className="dots" aria-label="Menu" onClick={() => setSidebarOpen((v) => !v)}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M4 7h16M4 12h16M4 17h16" />
                    </svg>
                </button>
                <div className="ab-title">AR Invoice</div>
                <div className="ab-actions">
                    <button type="button" className="ab-icon ab-icon-accent" aria-label="Notifications" onClick={() => nav('/notifications')}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M6 8a6 6 0 1112 0c0 7 3 8 3 8H3s3-1 3-8M10 21h4" />
                        </svg>
                        {unread > 0 ? <span className="bdot" /> : null}
                    </button>
                    <button type="button" className="ab-icon" aria-label="Bantuan" onClick={() => showToast('Bantuan segera hadir', { warn: true })}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <circle cx="12" cy="12" r="10" /><path d="M9.5 9a2.5 2.5 0 014.8 1c0 1.6-2.3 2-2.3 3.5M12 17h.01" />
                        </svg>
                    </button>
                    <button type="button" className="ab-icon" aria-label="Muat ulang" onClick={() => { setStatus('loading'); setAttempt((n) => n + 1); setPayAttempt((n) => n + 1) }}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M3 12a9 9 0 0115-6.7M21 12a9 9 0 01-15 6.7" /><path d="M18 3v4h-4M6 21v-4h4" />
                        </svg>
                    </button>
                </div>
            </div>

            {status === 'loading' ? (
                <div className="ari-empty">Memuat…</div>
            ) : status === 'error' ? (
                <div className="ari-empty">
                    Invoice belum bisa dimuat.
                    <button type="button" className="ari-retry" onClick={() => { setStatus('loading'); setAttempt((n) => n + 1) }}>Muat ulang</button>
                </div>
            ) : (
                <>
                    <div className="ari-sum">
                        <div className="ari-sl">Total Outstanding</div>
                        <div className="ari-st">{fmtIdr(sums.total)}</div>
                        <div className="ari-ss">{tab === 'pay' ? 'Aging' : 'Outstanding'} {sums.customers} customer anda per {fmtAsOf(data?.as_of)}</div>
                        <div className="ari-od">
                            <span className="ari-dot" />
                            <span className="ari-odl">Overdue Outstanding</span>
                            <span className="ari-odv">{fmtIdr(sums.overdue)}</span>
                        </div>
                    </div>

                    <div className="ari-tiles">
                        {BUCKETS.map((b, i) => (
                            <div key={b.key} className={`ari-tile ${b.red ? 'red' : ''}`}>
                                <div className="ari-tl">{b.label}</div>
                                <div className={`ari-tv ${b.key === 'cur' && !sums.per[i] ? 'zero' : ''}`}>{num(sums.per[i])}</div>
                            </div>
                        ))}
                    </div>

                    <div className="ari-tabs">
                        <button type="button" className={tab === 'inv' ? 'on' : ''} onClick={() => { setTab('inv'); setQ('') }}>Invoice</button>
                        <button type="button" className={tab === 'pay' ? 'on' : ''} onClick={() => { setTab('pay'); setQ('') }}>Pembayaran</button>
                    </div>

                    <div className="ari-search">
                        <svg className="ari-si" width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="#8A8F9C" strokeWidth="1.28" strokeLinecap="round">
                            <circle cx="6.2" cy="6.2" r="4.1" />
                            <path d="M9.6 9.6l2 2" />
                        </svg>
                        <input type="text" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tab === 'pay' ? 'Cari nomor pembayaran' : 'Cari nomor invoice / customer'} aria-label={tab === 'pay' ? 'Cari nomor pembayaran' : 'Cari nomor invoice / customer'} />
                    </div>

                    {tab === 'inv' ? (<>
                        <div className="ari-frow">
                            <div className="ari-sel">
                                <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter status">
                                    {STATUS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                                </select>
                                <svg width="8" height="8" viewBox="0 0 8 8" fill="none" stroke="#B9BDC7" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"><path d="M1.5 3l2.5 2.5L6.5 3" /></svg>
                            </div>
                            <button type="button" className={`ari-sort${age !== 'all' ? ' on' : ''}`} onClick={pickAge}>
                                <svg width="13" height="13" viewBox="0 0 13 13" fill="none" stroke="#4B3F2F" strokeWidth="1.19" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M3.5 2v9M1.5 9l2 2 2-2M9.5 11V2M7.5 4l2-2 2 2" />
                                </svg>
                                Sort
                            </button>
                            <span className="ari-cur">
                                <svg width="13" height="13" viewBox="0 0 13 13" fill="none" stroke="#1E4FD6" strokeWidth="1.19" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M3.5 2v9M1.5 9l2 2 2-2M9.5 11V2M7.5 4l2-2 2 2" />
                                </svg>
                                Created: Terbaru
                            </span>
                        </div>

                        <div className="ari-list">
                            {shown.length === 0 ? (
                                <div className="ari-none">{invoices.length ? 'Tidak ada invoice yang cocok.' : 'Tidak ada piutang terbuka.'}</div>
                            ) : (
                                shown.map((i) => {
                                    const od = (Number(i.days_overdue) || 0) > 0
                                    const sub = [i.legal_number, fmtDmy(i.invoice_date)].filter(Boolean).join(' · ')
                                    return (
                                        <button key={i.id} type="button" className="ari-row" onClick={() => nav(`/ar/invoice/${i.id}`)}>
                                            <span className="ari-rm">
                                                <span className="ari-no">
                                                    {noInv(i.invoice_number)}
                                                    {od ? <span className="ari-badge od">Overdue</span> : null}
                                                </span>
                                                {sub ? <span className="ari-sub">{sub}</span> : null}
                                                <span className="ari-cu">{i.customer?.name || '-'}</span>
                                            </span>
                                            <span className="ari-rr">
                                                <span className={`ari-amt ${od ? 'od' : ''}`}>{fmtIdr(i.balance)}</span>
                                                {Number(i.case_count) > 0 ? <span className="ari-badge case">Case {i.case_count}</span> : null}
                                            </span>
                                            <Chev />
                                        </button>
                                    )
                                })
                            )}
                        </div>
                    </>) : (
                        <>
                            <div className="ari-phead">
                                <span>Receipt Collection</span>
                                <span>Total {fmtIdr(payTotal)}</span>
                            </div>
                            {payStatus === 'error' ? (
                                <div className="ari-empty">
                                    Pembayaran belum bisa dimuat.
                                    <button type="button" className="ari-retry" onClick={() => setPayAttempt((n) => n + 1)}>Muat ulang</button>
                                </div>
                            ) : payStatus !== 'ready' ? (
                                <div className="ari-empty">Memuat…</div>
                            ) : (
                                <div className="ari-list ari-plist">
                                    {payRows.length === 0 ? (
                                        <div className="ari-none">{pays.length ? 'Tidak ada pembayaran yang cocok.' : 'Belum ada pembayaran.'}</div>
                                    ) : (
                                        payRows.map((x) => {
                                            const d = x.payment_date ? new Date(x.payment_date) : null
                                            const ok = d && !Number.isNaN(d.getTime())
                                            const sub = [x.invoice?.invoice_number ? noInv(x.invoice.invoice_number) : null, x.customer?.name].filter(Boolean).join(' · ')
                                            return (
                                                <div key={x.id} className="ari-prow">
                                                    <span className="ari-pd">
                                                        <span>{ok ? `${d.getDate()} ${d.toLocaleDateString('id-ID', { month: 'short' })}` : '-'}</span>
                                                        <span>{ok ? d.getFullYear() : ''}</span>
                                                    </span>
                                                    <span className="ari-pm">
                                                        <span className="ari-pno">{x.reference || `PAY-${x.id}`}</span>
                                                        {sub ? <span className="ari-psub">{sub}</span> : null}
                                                    </span>
                                                    <span className="ari-pamt">{fmtIdr(x.amount)}</span>
                                                </div>
                                            )
                                        })
                                    )}
                                </div>
                            )}
                            <div className="ari-bar">
                                <button
                                    type="button"
                                    className="ari-cat"
                                    onClick={() => {
                                        const top = [...invoices].sort((a, b) => (Number(b.days_overdue) || 0) - (Number(a.days_overdue) || 0))[0]
                                        if (top) nav(`/ar/invoice/${top.id}`)
                                        else showToast('Tidak ada invoice terbuka', { warn: true })
                                    }}
                                >
                                    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                                        <rect x="1.5" y="3" width="13" height="10" rx="2" />
                                        <path d="M1.5 6.6h13" />
                                    </svg>
                                    Catat Pembayaran
                                </button>
                            </div>
                        </>)}
                </>
            )}

            <Sidebar
                open={sidebarOpen}
                onClose={() => setSidebarOpen(false)}
                badges={{ arInvoice: sums.overdue > 0 ? invoices.filter((i) => Number(i.days_overdue) > 0).length : undefined }}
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