// frontend/src/pages/PettyCashDocumentDetail.jsx
// Figma "16 Petty Cash Issue New" (tampilan dokumen Posted): detail satu Cash Issue, hanya baca.
import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { getCashAdvanceDocument } from '../api'
import { Screen, TopBar } from '../components/ui'
import '../styles/cashadvance.css'

const ICON_BY_SLUG = {
    hotel: { bg: '#C9A227', path: <path d="M3 18v-7a2 2 0 012-2h5a2 2 0 012 2v2M3 18v2M3 18h18v2M14 11h5a2 2 0 012 2v5" /> },
    fuel: { bg: '#E2672A', path: <path d="M4 21V6a1 1 0 011-1h5a1 1 0 011 1v15M4 21h8M15 10h2.5a1.5 1.5 0 011.5 1.5V17a1.5 1.5 0 003 0v-5l-2-2" /> },
    food: { bg: '#1F8A4C', path: <path d="M6 3v6a2 2 0 002 2 2 2 0 002-2V3M8 11v10M17 3c-1.5 0-3 1.5-3 4v3h2v8" /> },
    toll: { bg: '#1E4FD6', path: (<><path d="M3 13l1.5-5h11L17 13M3 13h14M3 13v5h14v-5" /><circle cx="6.5" cy="18" r="1.2" /><circle cx="14.5" cy="18" r="1.2" /></>) },
    parking: { bg: '#7C3AED', path: (<><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 16V7h3a2.5 2.5 0 010 5H9" /></>) },
    other: { bg: '#6B7280', path: (<><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="1.3" fill="white" /></>) },
}

const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']

function fmtDateLong(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '')
    return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : ''
}

export default function PettyCashDocumentDetail() {
    const { cashDocument } = useParams()
    const [doc, setDoc] = useState(null)
    const [error, setError] = useState('')

    useEffect(() => {
        let alive = true
        getCashAdvanceDocument(cashDocument)
            .then((d) => { if (alive) setDoc(d) })
            .catch((e) => { if (alive) setError(e?.message || 'Dokumen tidak dapat dimuat.') })
        return () => { alive = false }
    }, [cashDocument])

    const icon = doc ? (ICON_BY_SLUG[doc.icon] || ICON_BY_SLUG.other) : null
    const files = doc?.attachments || []

    return (
        <Screen className="ca-cat-page">
            <TopBar title={cashDocument} right={doc?.posted ? <span className="ca-doc-pill">Posted</span> : null} />

            {error ? (
                <div className="tp-empty">{error}</div>
            ) : doc === null ? (
                <div className="loading-center">Memuat…</div>
            ) : (
                <>

                    <div className="ca-form-card ca-form-card-wide">
                        <div className="ca-f-date-row">
                            <svg width="14" height="12" viewBox="0 0 24 24" fill="none" stroke="#1E4FD6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" />
                            </svg>
                            <span>{fmtDateLong(doc.creation_date)}</span>
                            <span className="ca-badge-auto ca-badge-auto-inline">AUTO</span>
                        </div>

                        <div className="ca-f-label-row">
                            <span className="ca-f-label">Cash Document</span>
                            <span className="ca-badge-auto ca-badge-auto-inline" style={{ marginRight: 11 }}>AUTO</span>
                        </div>
                        <div className="ca-f-filled-box">
                            <span>{doc.cash_document}</span>
                        </div>

                        <span className="ca-f-label">Kategori *</span>
                        <div className="ca-f-select-wrap" style={{ position: 'relative' }}>
                            <span className="ca-f-select-ic" style={{ background: icon.bg }}>
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                                    {icon.path}
                                </svg>
                            </span>
                            <span className="ca-f-select has-icon">{doc.display_name}</span>
                            <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#6B7280" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}>
                                <path d="M6 9l6 6 6-6" />
                            </svg>
                        </div>

                        <span className="ca-f-label">Nominal *</span>
                        <div className="ca-f-amount-box">
                            <span>Rp</span>
                            <strong style={{ flex: 1, fontSize: 14, color: '#1A1F2B' }}>{Number(doc.amount).toLocaleString('id-ID')}</strong>
                            <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#9C9487" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flex: 'none' }}>
                                <path d="M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z" />
                            </svg>
                        </div>

                        <span className="ca-f-label">Customer (opsional)</span>
                        {doc.customer ? (
                            <div className="ca-customer-chip">
                                <span>{(doc.customer.name || '?').slice(0, 2).toUpperCase()}</span>
                                <div><strong>{doc.customer.name}</strong></div>
                            </div>
                        ) : (
                            <div className="ca-f-filled-box"><span style={{ color: '#9C9487' }}>—</span></div>
                        )}

                        <span className="ca-f-label">Keterangan *</span>
                        <div className="ca-f-textarea" style={{ boxSizing: 'border-box', whiteSpace: 'pre-wrap', minHeight: 122, padding: '8px 11px', fontSize: 12.5, fontWeight: 400, color: '#1A1F2B' }}>
                            {doc.comment || '—'}
                        </div>

                        <div className="ca-f-label-row">
                            <span className="ca-f-label">Lampiran Bukti (Foto) *</span>
                            {files.length > 0 && (
                                <span className="ca-f-photo-count">
                                    <svg width="10" height="7" viewBox="0 0 24 24" fill="none" stroke="#1F8A4C" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12l5 5L20 6" /></svg>
                                    {files.length} foto
                                </span>
                            )}
                        </div>
                        {files.length === 0 ? (
                            <div className="ca-f-filled-box"><span style={{ color: '#9C9487' }}>Tidak ada lampiran</span></div>
                        ) : (
                            <div className="ca-doc-thumbs">
                                {files.map((f, i) => (
                                    <div key={i} className="ca-doc-thumb" title={f.name}>
                                        <svg viewBox="0 0 68 68" aria-hidden="true">
                                            <rect width="68" height="68" fill="#F3EEE3" />
                                            <g transform="rotate(-3 16 9)">
                                                <rect x="16.5" y="9.5" width="35" height="49" rx="3" fill="#FFFFFF" stroke="#DCD3C2" />
                                                <rect x="22" y="17" width="24" height="2" rx="1" fill="#CFC6B2" />
                                                <rect x="22" y="23" width="24" height="2" rx="1" fill="#CFC6B2" />
                                                <rect x="22" y="29" width="18" height="2" rx="1" fill="#CFC6B2" />
                                                <rect x="22" y="37" width="24" height="2" rx="1" fill="#CFC6B2" />
                                                <rect x="22" y="43" width="16" height="2" rx="1" fill="#CFC6B2" />
                                            </g>
                                        </svg>
                                        <i className="ca-doc-thumb-x" aria-hidden="true">
                                            <svg width="8" height="8" viewBox="0 0 8 8" fill="none" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round"><path d="M1 1l6 6M7 1L1 7" /></svg>
                                        </i>
                                        <span>{f.name}</span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </>
            )}
        </Screen>
    )
}