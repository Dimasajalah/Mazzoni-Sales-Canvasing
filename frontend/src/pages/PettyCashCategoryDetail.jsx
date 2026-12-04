// frontend/src/pages/PettyCashCategoryDetail.jsx
import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { getCashAdvanceDocuments } from '../api'
import { Screen, TopBar } from '../components/ui'
import { useUi } from '../context/UiContext'
import { fmtIdr } from '../lib/money'
import { autoCategoryIcon } from '../lib/categoryIcon'
import '../styles/cashadvance.css'

// Sama dengan CashAdvance.jsx — warna & ikon per kategori (FDD 2.3 / UD01_BMT_MobCategory)
const CATEGORY_ICON = {
    Hotel: { bg: '#C9A227', path: <path d="M3 18v-7a2 2 0 012-2h5a2 2 0 012 2v2M3 18v2M3 18h18v2M14 11h5a2 2 0 012 2v5" /> },
    Bensin: { bg: '#E2672A', path: <path d="M4 21V6a1 1 0 011-1h5a1 1 0 011 1v15M4 21h8M15 10h2.5a1.5 1.5 0 011.5 1.5V17a1.5 1.5 0 003 0v-5l-2-2" /> },
    'Makan & Minum': { bg: '#1F8A4C', path: <path d="M6 3v6a2 2 0 002 2 2 2 0 002-2V3M8 11v10M17 3c-1.5 0-3 1.5-3 4v3h2v8" /> },
    Tol: { bg: '#1E4FD6', path: (<><path d="M3 13l1.5-5h11L17 13M3 13h14M3 13v5h14v-5" /><circle cx="6.5" cy="18" r="1.2" /><circle cx="14.5" cy="18" r="1.2" /></>) },
    Parkir: { bg: '#7C3AED', path: (<><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 16V7h3a2.5 2.5 0 010 5H9" /></>) },
    'Lain-lain': { bg: '#6B7280', path: (<><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="1.3" fill="white" /></>) },
}

const OPR_TYPE_DISPLAY = {
    'BIAYA INAP': 'Hotel',
    'BIAYA BBM': 'Bensin',
    'BIAYA MAKAN': 'Makan & Minum',
    'BIAYA TOL': 'Tol',
    'BIAYA PARKIR': 'Parkir',
    'BIAYA LAIN': 'Lain-lain',
}

export default function PettyCashCategoryDetail() {
    const { operationType } = useParams()
    const { state } = useLocation()
    const nav = useNavigate()
    const { showToast } = useUi()
    const [docs, setDocs] = useState(null)

    useEffect(() => {
        getCashAdvanceDocuments(state?.month, 'issue', operationType).then(setDocs).catch(() => setDocs([]))
    }, [operationType, state?.month])

    const displayName = state?.displayName || OPR_TYPE_DISPLAY[operationType] || operationType
    const isLainLain = displayName === 'Lain-lain'
    const total = (docs || []).reduce((sum, d) => sum + d.amount, 0)
    const iconDef = CATEGORY_ICON[displayName] || autoCategoryIcon(operationType, displayName)
    return (
        <Screen className="ca-cat-page">
            <TopBar title={displayName.toUpperCase()} />

            <div className="ca-cat-total-card">
                <span className="ca-cat-total-ic" style={{ background: iconDef.bg }}>
                    {iconDef.letter ? (
                        <b style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', height: '100%', color: '#fff', fontSize: 18, fontWeight: 700 }}>{iconDef.letter}</b>
                    ) : (
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                            {iconDef.path}
                        </svg>
                    )}
                </span>
                <span className="ca-cat-total-info">
                    <span>Total {displayName}</span>
                    <strong>{fmtIdr(total)}</strong>
                </span>
                <span className="ca-cat-total-badge">{docs?.length ?? 0} pengeluaran</span>
            </div>

            {docs === null ? (
                <div className="loading-center">Memuat…</div>
            ) : docs.length === 0 ? (
                <div className="ca-cat-empty">
                    <span className="ca-cat-empty-ic">
                        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#9C9487" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M20.59 13.41L13.42 20.58a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z" />
                            <circle cx="7" cy="7" r="1.2" fill="#9C9487" stroke="none" />
                        </svg>
                    </span>
                    <strong>Belum ada pengeluaran {displayName} bulan ini</strong>
                    <small>{isLainLain ? 'Kategori ini untuk pengeluaran operasional di luar kategori terdaftar' : 'Belum ada dokumen pada bulan ini'}</small>
                </div>
            ) : (
                <div className="ca-doc-list">
                    <div className="ca-doc-header with-chev">
                        <span>Tanggal</span>
                        <span>Cash Document</span>
                        <span className="ca-doc-head-amount">Nominal</span>
                        <span />
                    </div>
                    {docs.map((d) => {
                        const dt = splitDate(d.creation_date)
                        return (
                            <div key={d.cash_document} className="ca-doc-row with-chev" onClick={() => nav(`/cash-advance/document/${d.cash_document}`)} role="button" tabIndex={0} style={{ cursor: 'pointer' }}>
                                <span className="ca-doc-date">
                                    <strong>{dt.day}</strong>
                                    <small>{dt.year}</small>
                                </span>
                                <span>
                                    <strong>{d.cash_document}</strong>
                                    {d.posted && <small className="ca-legal-issue">✓ Posted</small>}
                                </span>

                                <span className="ca-amount-neg">- {fmtIdr(d.amount)}</span>
                                <svg className="ca-doc-chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M9 6l6 6-6 6" />
                                </svg>
                            </div>
                        )
                    })}
                </div>
            )}

            <div className="ca-bottom-bar">
                <button className="ca-fab-save" onClick={() => nav('/cash-advance/new', { state: { operationType, displayName } })}>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 5v14M5 12h14" />
                    </svg>
                    Catat Pengeluaran
                </button>
            </div>
        </Screen>
    )
}

function splitDate(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '')
    const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
    if (!m) return { day: '', year: '' }
    return { day: `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]}`, year: m[1] }
}