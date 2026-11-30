// frontend/src/pages/SalesOrderTotals.jsx
// Figma "33 Customer Detail Create Opportunity" (tab Order Total): ringkasan angka order.
// Angka diturunkan dari order dan line-nya; belum ada data pajak, deposit, advance, maupun komisi.
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { getCustomer, getEpicorTotals, getOrder } from '../api'
import { Screen } from '../components/ui'
import { useShortScrollThumb } from '../hooks/useShortScrollThumb'
import SoMore from '../components/SoMore'
import { useUi } from '../context/UiContext'
import '../styles/customerdetail.css'
import '../styles/salesorder.css'

const rp = (n) => `Rp ${Number(n || 0).toLocaleString('id-ID')}`

const TabIc = {
    details: (<><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5M10 13h6M10 17h6" /></>),
    total: (<><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" /></>),
    activity: (<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>),
    more: (<><circle cx="5" cy="12" r="1.4" /><circle cx="12" cy="12" r="1.4" /><circle cx="19" cy="12" r="1.4" /></>),
}
const TABS = [['details', 'Details'], ['total', 'Order Total'], ['activity', 'Activity'], ['more', 'More']]

function LocalTotals() {
    const { id } = useParams()
    const nav = useNavigate()
    const { showToast } = useUi()
    const [order, setOrder] = useState(null)
    const [customer, setCustomer] = useState(null)
    const [loading, setLoading] = useState(true)
    const [more, setMore] = useState(false)
    const { scrollRef, trackRef, thumbRef } = useShortScrollThumb(`${loading}:${order?.id}`, true)

    useEffect(() => {
        let alive = true
            ; (async () => {
                try {
                    const o = await getOrder(id)
                    if (!alive) return
                    setOrder(o)
                    const c = o.customer || (o.customer_id ? await getCustomer(o.customer_id).catch(() => null) : null)
                    if (alive) setCustomer(c)
                } catch (e) {
                    if (alive) showToast(e.message || 'Gagal memuat Order Total', { warn: true })
                } finally {
                    if (alive) setLoading(false)
                }
            })()
        return () => { alive = false }
    }, [id, showToast])

    const lines = order?.lines || []
    const sum = (f) => lines.reduce((s, x) => s + Number(f(x) || 0), 0)
    const discount = sum((x) => x.discount) || Number(order?.discount || 0)
    const misc = sum((x) => x.misc_charge_amount)
    const total = Number(order?.total || 0)
    const commissions = 0
    const hold = Boolean(customer?.credit_hold)

    const rows = [
        ['Lines', lines.length],
        ['Releases', lines.length],
        ['Charges', rp(0)],
        ['Discount', rp(discount)],
        ['Misc', rp(misc)],
        ['Tax', rp(0)],
        ['Rounding', rp(0)],
        ['Order Total', rp(total)],
        ['Deposit Balance', rp(0)],
        ['Advance Balance', rp(0)],
        ['Commissions', rp(commissions)],
        ['Net Sale', rp(total - commissions)],
    ]

    const goBack = () => nav('/journey', { state: { chip: 'DISTRIBUTION' }, replace: true })
    const tab = (k) => {
        if (k === 'more') { setMore((v) => !v); return }
        setMore(false)
        if (k === 'details') nav(`/orders/${id}`)
        else if (k === 'activity') nav(`/orders/${id}/activity`)
      }

    return (
        <Screen noNav className="cd-page lts-page so-page">
            <div className="topbar cd-top">
                <button type="button" className="back" aria-label="Kembali" onClick={goBack}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M15 6l-6 6 6 6" />
                    </svg>
                </button>
                <div className="tt" style={{ flex: 1, minWidth: 0 }}>
                    <div>{order?.order_number || ''}</div>
                    <div className="tt-sub">{customer?.name || ''}</div>
                </div>
                {order ? <span className={`so-chip${hold ? ' hold' : ''}`}>{hold ? 'Hold' : 'Open'}</span> : null}
            </div>

            <div className="cd-scroll so-scroll" ref={scrollRef}>
                {loading ? (
                    <div className="loading-center">Memuat…</div>
                ) : !order ? (
                    <div className="muted">Sales Order tidak ditemukan</div>
                ) : (
                    <div className="so-card">
                        <div className="so-h">Order Totals</div>
                        <div className="ot-box">
                            {rows.map(([k, v]) => (
                                <div className="ot-r" key={k}>
                                    <span>{k}</span>
                                    <span>{v}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
                {order ? <div className="ot-pad" aria-hidden="true" /> : null}
            </div>

            <div className="lts-track" ref={trackRef} aria-hidden="true"><i className="lts-thumb" ref={thumbRef} /></div>

            <nav className="so-tabs" aria-label="Sales Order">
                {TABS.map(([k, label]) => (
                    <button key={k} type="button" className={`so-tab${(more ? k === 'more' : k === 'total') ? ' on' : ''}`} onClick={() => tab(k, label)}>
                        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            {TabIc[k]}
                        </svg>
                        {label}
                    </button>
                ))}
            </nav>
            {more ? <SoMore orderId={id} onClose={() => setMore(false)} /> : null}
        </Screen>
    )
}


// FDD 4.17 B01-B03: Order Totals dari Epicor (OrderHed), hanya dibaca.
function EpicorTotals() {
    const { orderNum } = useParams()
    const nav = useNavigate()
    const { showToast } = useUi()
    const [t, setT] = useState(null)
    const [loading, setLoading] = useState(true)
    const [more, setMore] = useState(false)
    const { scrollRef, trackRef, thumbRef } = useShortScrollThumb(`${loading}:${t?.order_number}`, true)

    useEffect(() => {
        let alive = true
            ; (async () => {
                try {
                    const r = await getEpicorTotals(orderNum)
                    if (alive) setT(r)
                } catch (e) {
                    if (alive) showToast(e.message || 'Gagal memuat Order Total', { warn: true })
                } finally {
                    if (alive) setLoading(false)
                }
            })()
        return () => { alive = false }
    }, [orderNum, showToast])

    const rows = t ? [
        ['Lines', t.lines],
        ['Releases', t.releases],
        ['Charges', rp(t.charges)],
        ['Discount', rp(t.discount)],
        ['Misc', rp(t.misc)],
        ['Tax', rp(t.tax)],
        ['Rounding', rp(t.rounding)],
        ['Order Total', rp(t.order_total)],
        ['Deposit Balance', rp(t.deposit_balance)],
        ['Advance Balance', rp(t.advance_balance)],
        ['Commissions', rp(t.commissions)],
        ['Net Sale', rp(t.net_sale)],
    ] : []

    const base = `/orders/epicor/${orderNum}`
    const goBack = () => nav('/journey', { state: { chip: 'DISTRIBUTION' }, replace: true })
    const tab = (k) => {
        if (k === 'more') { setMore((v) => !v); return }
        setMore(false)
        if (k === 'details') nav(base)
        else if (k === 'activity') nav(`${base}/activity`)
    }

    return (
        <Screen noNav className="cd-page lts-page so-page">
            <div className="topbar cd-top">
                <button type="button" className="back" aria-label="Kembali" onClick={goBack}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M15 6l-6 6 6 6" />
                    </svg>
                </button>
                <div className="tt" style={{ flex: 1, minWidth: 0 }}>
                    <div>{t?.order_number || ''}</div>
                    <div className="tt-sub">{t?.customer_name || ''}</div>
                </div>
                {t ? <span className="so-chip">{t.open ? 'Open' : 'Closed'}</span> : null}
            </div>

            <div className="cd-scroll so-scroll" ref={scrollRef}>
                {loading ? (
                    <div className="loading-center">Memuat…</div>
                ) : !t ? (
                    <div className="muted">Sales Order tidak ditemukan</div>
                ) : (
                    <div className="so-card">
                        <div className="so-h">Order Totals</div>
                        <div className="ot-box">
                            {rows.map(([k, v]) => (
                                <div className="ot-r" key={k}>
                                    <span>{k}</span>
                                    <span>{v}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
                {t ? <div className="ot-pad" aria-hidden="true" /> : null}
            </div>

            <div className="lts-track" ref={trackRef} aria-hidden="true"><i className="lts-thumb" ref={thumbRef} /></div>

            <nav className="so-tabs" aria-label="Sales Order">
                {TABS.map(([k, label]) => (
                    <button key={k} type="button" className={`so-tab${(more ? k === 'more' : k === 'total') ? ' on' : ''}`} onClick={() => tab(k)}>
                        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            {TabIc[k]}
                        </svg>
                        {label}
                    </button>
                ))}
            </nav>
            {more ? <SoMore onClose={() => setMore(false)} /> : null}
        </Screen>
    )
}

// Order Epicor memakai komponen Epicor; Order lokal tetap memakai layar lama tanpa perubahan.
export default function SalesOrderTotals() {
    const { orderNum } = useParams()
    return orderNum ? <EpicorTotals /> : <LocalTotals />
}