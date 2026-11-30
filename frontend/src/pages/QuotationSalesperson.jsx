// frontend/src/pages/QuotationSalesperson.jsx
// Figma "33 Customer Detail Create Opportunity" (tab Salesperson di detail Quotation).
// Menampilkan salesperson utama Quote; data pembagian (split) belum punya tabel.
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { getAssignableUsers, getCustomer, getLead, getQuote } from '../api'
import { Screen } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useUi } from '../context/UiContext'
import { useShortScrollThumb } from '../hooks/useShortScrollThumb'
import { initials, listOf } from '../lib/format'
import { quoteNo } from '../lib/leadCode'
import '../styles/customerdetail.css'
import '../styles/salesorder.css'

const TabIc = {
    details: (<><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5M10 13h6M10 17h6" /></>),
    sales: (<><circle cx="12" cy="8" r="3.5" /><path d="M5 20c0-3.5 3-6 7-6s7 2.5 7 6" /></>),
    comp: (
        <>
            <polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5" />
            <line x1="13" y1="19" x2="19" y2="13" />
            <line x1="16" y1="16" x2="20" y2="20" />
            <line x1="19" y1="21" x2="21" y2="19" />
            <polyline points="14.5 6.5 18 3 21 3 21 6 17.5 9.5" />
            <line x1="5" y1="14" x2="9" y2="18" />
            <line x1="7" y1="17" x2="4" y2="20" />
            <line x1="3" y1="19" x2="5" y2="21" />
        </>
    ),
    orders: (<><path d="M3 4h2l2.4 11h10.2l2-8H6.2" /><circle cx="9" cy="19.5" r="1.3" /><circle cx="18" cy="19.5" r="1.3" /></>),
}
const TABS = [['details', 'Details'], ['sales', 'Salesperson'], ['comp', 'Competitor'], ['orders', 'Orders']]
const STATUS = { DRAFT: ['Draft', 'draft'], WON: ['Win', 'win'], LOST: ['Lose', 'lose'] }

export default function QuotationSalesperson() {
    const { id } = useParams()
    const nav = useNavigate()
    const { showToast } = useUi()
    const { user } = useAuth()
    const [quote, setQuote] = useState(null)
    const [cname, setCname] = useState('')
    const [people, setPeople] = useState([])
    const [loading, setLoading] = useState(true)
    const { scrollRef, trackRef, thumbRef } = useShortScrollThumb(`${loading}:${people.length}`)

    useEffect(() => {
        let alive = true
            ; (async () => {
                try {
                    const q = await getQuote(id)
                    if (!alive) return
                    setQuote(q)

                    let name = q.customer?.name || q.lead?.business_name || q.customer_name || ''
                    if (!name) {
                        const r = q.customer_id
                            ? await getCustomer(q.customer_id).catch(() => null)
                            : q.lead_id ? await getLead(q.lead_id).catch(() => null) : null
                        name = r?.name || r?.business_name || ''
                    }

                    const sid = q.salesperson_id ?? q.salesperson?.id
                    let sname = q.salesperson?.name || ''
                    if (!sname && sid != null) {
                        if (String(user?.id) === String(sid)) sname = user?.name || ''
                        if (!sname) {
                            const us = listOf(await getAssignableUsers().catch(() => []))
                            sname = us.find((u) => String(u.id) === String(sid))?.name || ''
                        }
                    }
                    if (!alive) return
                    setCname(name)
                    setPeople(sid != null ? [{ id: sid, name: sname || `Salesperson #${sid}`, role: 'Sales Rep', split: 50, primary: true }] : [])
                } catch (e) {
                    if (alive) showToast(e.message || 'Gagal memuat Quotation', { warn: true })
                } finally {
                    if (alive) setLoading(false)
                }
            })()
        return () => { alive = false }
    }, [id, showToast, user?.id]) // eslint-disable-line react-hooks/exhaustive-deps

    const code = quote
        ? String(quoteNo(quote)).replace(/^QUO-/, '')
        : ''
    const [stText, stKey] = STATUS[String(quote?.status || '').toUpperCase()] || ['Open', 'open']

    const goTab = (k) => {
        if (k === 'details') nav(`/quotes/${id}`)
        else if (k === 'comp') nav(`/quotes/${id}/competitor`)
        else if (k === 'orders') nav('/quotes/' + id + '/orders')
    }

    return (
        <Screen noNav className="cd-page lts-page so-page">
            <div className="topbar cd-top">
                <button type="button" className="back" aria-label="Kembali" onClick={() => nav('/quotes', { replace: true })}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M15 6l-6 6 6 6" />
                    </svg>
                </button>
                <div className="tt" style={{ flex: 1, minWidth: 0 }}>
                    <div>{code}</div>
                    <div className="tt-sub">{cname}</div>
                </div>
                {quote ? <span className={`qsp-chip ${stKey}`}>{stText}</span> : null}
            </div>

            <div className="cd-scroll so-scroll" ref={scrollRef}>
                {loading ? (
                    <div className="loading-center">Memuat…</div>
                ) : !quote ? (
                    <div className="muted">Quotation tidak ditemukan</div>
                ) : (
                    <>
                        <div className="qsp-h">Salesperson ({people.length})</div>
                        {people.length === 0 ? (
                            <div className="muted">Belum ada salesperson</div>
                        ) : (
                            <div className="qsp-card">
                                {people.map((p) => (
                                    <button key={p.id} type="button" className="qsp-row" onClick={() => nav(`/quotes/${id}/salesperson/${p.id}`)}>
                                        <span className={`qsp-av${p.primary ? ' p' : ''}`}>{initials(p.name)}</span>
                                        <span className="qsp-m">
                                            <b>{p.name}</b>
                                            <span>{p.role} · Split {p.split}%</span>
                                        </span>
                                        {p.primary ? <em className="qsp-pri">Primary</em> : null}
                                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#D6CFC0" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                            <path d="M9 6l6 6-6 6" />
                                        </svg>
                                    </button>
                                ))}
                            </div>
                        )}
                    </>
                )}
            </div>
            <div className="lts-track" ref={trackRef} aria-hidden="true"><i className="lts-thumb" ref={thumbRef} /></div>

            <nav className="so-tabs" aria-label="Quotation">
                {TABS.map(([k, label]) => (
                    <button key={k} type="button" className={`so-tab${k === 'sales' ? ' on' : ''}`} onClick={() => goTab(k)}>
                        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            {TabIc[k]}
                        </svg>
                        {label}
                    </button>
                ))}
            </nav>
        </Screen>
    )
}