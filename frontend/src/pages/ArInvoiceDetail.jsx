//frontend/src/pages/ArInvoiceDetail.jsx
// Detail AR Invoice (template "AR Invoice Customer Detail"): dibuka dari baris daftar AR Invoice, rute /ar/invoice/:id.
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { getAging } from '../api'
import { Screen } from '../components/ui'
import { useUi } from '../context/UiContext'
import { fmtIdr } from '../lib/money'
import '../styles/arinvoicedetail.css'

const noInv = (n) => (/^\d+$/.test(String(n ?? '')) ? `INV ${n}` : String(n ?? ''))
const plainNo = (n) => String(n ?? '').replace(/^INV[\s-]*/i, '')
const fmtDmy = (iso) => {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/)
    return m ? `${m[3]}/${m[2]}/${m[1]}` : ''
}

function Row({ label, value, red, top }) {
    return (
        <div className={`ard-row${top ? ' top' : ''}`}>
            <span className="ard-l">{label}</span>
            <span className={`ard-v${red ? ' red' : ''}`}>{value || '-'}</span>
        </div>
    )
}

export default function ArInvoiceDetail() {
    const { id } = useParams()
    const nav = useNavigate()
    const { showToast } = useUi()
    const [inv, setInv] = useState(null)
    const [status, setStatus] = useState('loading') // loading | ready | missing | error
    const [attempt, setAttempt] = useState(0)

    useEffect(() => {
        let alive = true
        getAging({})
            .then((d) => {
                if (!alive) return
                const row = (d?.invoices || []).find((x) => String(x.id) === String(id))
                setInv(row || null)
                setStatus(row ? 'ready' : 'missing')
            })
            .catch(() => alive && setStatus('error'))
        return () => {
            alive = false
        }
    }, [id, attempt])

    const back = () => nav('/ar')

    if (status !== 'ready') {
        return (
            <Screen noNav>
                <div className="ard-page" />
                <div className="ard-empty">
                    {status === 'loading' ? 'Memuat…' : status === 'missing' ? 'Invoice tidak ditemukan.' : 'Gagal memuat invoice.'}
                </div>
                {status === 'loading' ? null : (
                    <button
                        type="button"
                        className="ard-retry"
                        onClick={() => (status === 'error' ? (setStatus('loading'), setAttempt((n) => n + 1)) : back())}
                    >
                        {status === 'error' ? 'Muat ulang' : 'Kembali'}
                    </button>
                )}
            </Screen>
        )
    }

    const days = Number(inv.days_overdue) || 0
    const od = days > 0
    const year = String(inv.invoice_date || '').slice(0, 4)
    const hasCase = Number(inv.case_count) > 0 || inv.case_no
    const caseNo = inv.case_no || inv.case_count
    const lineCount = Number(inv.line_count) || (Array.isArray(inv.lines) ? inv.lines.length : 0)

    return (
        <Screen noNav>
            <div className="ard-page" />
            <div className="ard-top">
                <button type="button" className="ard-back" aria-label="Kembali" onClick={back}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#16222B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M15 6l-6 6 6 6" />
                    </svg>
                </button>
                <div className="ard-tt">
                    <div className="ard-t1">{noInv(inv.invoice_number)}</div>
                    <div className="ard-t2">{inv.customer?.name || '-'}</div>
                </div>
                <span className="ard-pill">Posted</span>
            </div>

            <div className="ard-body">
                <div className="ard-bal">
                    <div>
                        <div className="ard-bl">Invoice Balance</div>
                        <div className={`ard-bv${od ? ' red' : ''}`}>{fmtIdr(inv.balance)}</div>
                    </div>
                    {od ? (
                        <div className="ard-days">
                            <span className="ard-dl">Days Over</span>
                            <span className="ard-dv">{days}</span>
                        </div>
                    ) : null}
                </div>

                {hasCase ? (
                    <div className="ard-case">
                        <div className="ard-ci">
                            <div className="ard-ch">
                                <span className="ard-cn">Case {caseNo}</span>
                                <span className="ard-cs">{inv.case_status || 'Open'}</span>
                            </div>
                            {inv.case_title ? <div className="ard-ct">{inv.case_title}</div> : null}
                            {inv.case_opened_at ? <div className="ard-co">Dibuka {fmtDmy(inv.case_opened_at)}</div> : null}
                        </div>
                        <button type="button" className="ard-cb" onClick={() => showToast('Halaman case menyusul', { warn: true })}>
                            Lihat Case
                        </button>
                    </div>
                ) : null}

                <div className="ard-card">
                    <div className="ard-h">Invoice</div>
                    <Row label="Invoice" value={plainNo(inv.invoice_number)} />
                    <Row label="Type" value={inv.invoice_type} />
                    <Row label="Legal Number" value={inv.legal_number} />
                    <Row label="Sales Order" value={inv.sales_order} />
                    <Row label="Document Type" value="AR Invoices" />
                    <Row label="Fiscal Year" value={year} />
                </div>

                <div className="ard-card">
                    <div className="ard-h">Sold To / Bill To</div>
                    <Row label="Customer" value={inv.bill_to_code || inv.customer?.customer_code} />
                    <Row label="Name" value={inv.customer?.name} />
                    <Row label="Alamat" value={inv.bill_to_address} top />
                </div>

                <div className="ard-card">
                    <div className="ard-h">Dates &amp; Terms</div>
                    <Row label="Invoice Date" value={fmtDmy(inv.invoice_date)} />
                    <Row label="Apply Date" value={fmtDmy(inv.apply_date || inv.invoice_date)} />
                    <Row label="Due Date" value={fmtDmy(inv.due_date)} red={od} />
                    <Row label="Terms" value={inv.terms} />
                    <Row label="Currency" value={inv.currency || 'IDR'} />
                </div>

                <button type="button" className="ard-lines" onClick={() => nav(`/ar/invoice/${inv.id}/lines`)}>
                    Lines ({lineCount})
                    <svg className="ard-lc" width="15" height="15" viewBox="0 0 15 15" fill="none" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M5.63 3.75L9.38 7.5l-3.75 3.75" />
                    </svg>
                </button>
            </div>

            <div className="ard-bar">
                <button type="button" className="ard-cat" onClick={() => nav(`/ar/invoice/${inv.id}/pay`)}>
                    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="1.5" y="3" width="13" height="10" rx="2" />
                        <path d="M1.5 6.6h13" />
                    </svg>
                    Catat Pembayaran
                </button>
            </div>
        </Screen>
    )
}