// frontend/src/pages/QuotationCompetitorDetail.jsx
// Figma "33 Customer Detail Create Opportunity" (Competitor Detail di Quotation).
// Isian bisa diubah di layar; endpoint untuk menyimpan perubahan competitor belum terkonfirmasi.
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { getCompetitors, getCustomer, getLead, getQuote, updateCompetitor, updateQuoteCompetitor } from '../api'
import { Screen } from '../components/ui'
import { useUi } from '../context/UiContext'
import { useShortScrollThumb } from '../hooks/useShortScrollThumb'
import { listOf } from '../lib/format'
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

function In({ label, value, onChange, mode }) {
    return (
        <div className="qsd-f">
            <div className="qsd-l">{label}</div>
            <input className="qsd-in" value={value} inputMode={mode} placeholder="—" onChange={(e) => onChange(e.target.value)} />
        </div>
    )
}

export default function QuotationCompetitorDetail() {
    const { id, cid } = useParams()
    const nav = useNavigate()
    const { showToast } = useUi()
    const [quote, setQuote] = useState(null)
    const [cname, setCname] = useState('')
    const [found, setFound] = useState(false)
    const [loading, setLoading] = useState(true)
    const [name, setName] = useState('')
    const [prime, setPrime] = useState(false)
    const [phone, setPhone] = useState('')
    const [fax, setFax] = useState('')
    const [email, setEmail] = useState('')
    const [url, setUrl] = useState('')
    const [comment, setComment] = useState('')
    const [saving, setSaving] = useState(false)
    const { scrollRef, trackRef, thumbRef } = useShortScrollThumb(`${loading}:${name}`)

    useEffect(() => {
        let alive = true
            ; (async () => {
                try {
                    const q = await getQuote(id)
                    if (!alive) return
                    setQuote(q)

                    let cn = q.customer?.name || q.lead?.business_name || q.customer_name || ''
                    if (!cn) {
                        const r = q.customer_id
                            ? await getCustomer(q.customer_id).catch(() => null)
                            : q.lead_id ? await getLead(q.lead_id).catch(() => null) : null
                        cn = r?.name || r?.business_name || ''
                    }

                    const rows = listOf(q.competitors ?? q.quote_competitors ?? [])
                    const row = rows.find((r) => String(r.competitor_id ?? r.competitor?.id ?? r.id) === String(cid))
                    const m = listOf(await getCompetitors().catch(() => [])).find((x) => String(x.id) === String(cid))
                    if (!alive) return
                    setCname(cn)
                    if (row || m) {
                        const x = { ...(m || {}), ...(row?.competitor || {}) }
                        setFound(true)
                        setName(x.name || `Competitor #${cid}`)
                        setPhone(x.phone || '')
                        setFax(x.fax || '')
                        setEmail(x.email || '')
                        setUrl(x.url || '')
                        setComment(row?.comment || '')
                        setPrime(/prime/i.test(row?.comment || ''))
                    }
                } catch (e) {
                    if (alive) showToast(e.message || 'Gagal memuat competitor', { warn: true })
                } finally {
                    if (alive) setLoading(false)
                }
            })()
        return () => { alive = false }
    }, [id, cid, showToast])

    const code = quote
        ? String(quoteNo(quote)).replace(/^QUO-/, '')
        : ''
    const [stText, stKey] = STATUS[String(quote?.status || '').toUpperCase()] || ['Open', 'open']

    const goTab = (k) => {
        if (k === 'details') nav(`/quotes/${id}`)
        else if (k === 'sales') nav(`/quotes/${id}/salesperson`)
        else if (k === 'comp') nav(`/quotes/${id}/competitor`, { replace: true })
        else nav(`/quotes/${id}/orders`)
    }
    const master = () => showToast('Competitor Master segera hadir', { warn: true })
    const save = async () => {
        if (saving) return
        if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
            showToast('Format email tidak valid', { warn: true })
            return
        }
        const hadPrime = /prime/i.test(comment)
        let next = comment
        if (prime && !hadPrime) next = comment.trim() ? `${comment.trim()} · Prime Competitor` : 'Prime Competitor'
        if (!prime && hadPrime) next = comment.replace(/\s*·?\s*prime competitor/gi, '').trim()
        setSaving(true)
        try {
            await updateCompetitor(cid, { name, phone: phone.trim(), fax: fax.trim(), email: email.trim(), url: url.trim() })
            await updateQuoteCompetitor(id, cid, { comment: next })
            showToast('Competitor disimpan')
            nav(`/quotes/${id}/orders`, { replace: true })
        } catch (e) {
            showToast(e.message || 'Gagal menyimpan competitor', { warn: true })
            setSaving(false)
        }
    }

    return (
        <Screen noNav className="cd-page lts-page so-page">
            <div className="topbar cd-top">
                <button type="button" className="back" aria-label="Kembali" onClick={() => nav(`/quotes/${id}/competitor`, { replace: true })}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M15 6l-6 6 6 6" />
                    </svg>
                </button>
                <div className="tt" style={{ flex: 1, minWidth: 0 }}>
                    <div>Competitor Detail</div>
                    <div className="tt-sub">{code}{cname ? ` - ${cname}` : ''}</div>
                </div>
                {quote ? <span className={`qsp-chip ${stKey}`}>{stText}</span> : null}
            </div>

            <div className="cd-scroll so-scroll" ref={scrollRef}>
                {loading ? (
                    <div className="loading-center">Memuat…</div>
                ) : !quote || !found ? (
                    <div className="muted">Competitor tidak ditemukan</div>
                ) : (
                    <>
                        <div className="qsd-card">
                            <div className="qsd-f">
                                <div className="qsd-l">Competitor *</div>
                                <button type="button" className="qcd-sel" onClick={master}>
                                    <span>{name}</span>
                                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#1E4FD6" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                        <path d="M6 9l6 6 6-6" />
                                    </svg>
                                </button>
                                <div className="qsd-hint qcd-hint">Dipilih dari Competitor Master — tap buat ganti atau daftarin yang baru.</div>
                            </div>

                            <button type="button" className="qsd-pri in" role="checkbox" aria-checked={prime} onClick={() => setPrime((v) => !v)}>
                                <span className={`qsd-ck sm${prime ? ' on' : ''}`}>
                                    {prime ? (
                                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                            <path d="M20 6L9 17l-5-5" />
                                        </svg>
                                    ) : null}
                                </span>
                                Prime Competitor
                            </button>
                            <div className="qsd-hint qcd-hint">Prime Competitor = pesaing utama yang paling sering dihadapi buat jenis produk ini.</div>

                            <In label="Phone" value={phone} onChange={setPhone} mode="tel" />
                            <In label="Fax" value={fax} onChange={setFax} mode="tel" />
                            <In label="Email" value={email} onChange={setEmail} mode="email" />
                            <In label="URL" value={url} onChange={setUrl} mode="url" />
                        </div>

                        <button type="button" className="qsd-save" onClick={save}>Save</button>
                        <div className="ol-pad" aria-hidden="true" />
                    </>
                )}
            </div>
            <div className="lts-track" ref={trackRef} aria-hidden="true"><i className="lts-thumb" ref={thumbRef} /></div>

            <nav className="so-tabs" aria-label="Quotation">
                {TABS.map(([k, label]) => (
                    <button key={k} type="button" className={`so-tab${k === 'comp' ? ' on' : ''}`} onClick={() => goTab(k)}>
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