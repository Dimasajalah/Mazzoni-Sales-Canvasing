//frontend/src/pages/ArInvoiceLineDetail.jsx
// Detail line invoice (template "Line 1"): dibuka dari baris di Invoice Lines, rute /ar/invoice/:id/lines/:lineId.
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { getAging } from '../api'
import { Screen } from '../components/ui'
import { fmtIdr } from '../lib/money'
import '../styles/arinvoicedetail.css'
import '../styles/arinvoicelinedetail.css'

const nf = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 })
const n0 = (v) => Number(v) || 0

function Row({ label, value, red, bold }) {
  return (
    <div className="ard-row">
      <span className="ard-l">{label}</span>
      <span className={`ard-v${red ? ' red' : ''}${bold ? ' big' : ''}`}>{value}</span>
    </div>
  )
}

export default function ArInvoiceLineDetail() {
  const { id, lineId } = useParams()
  const nav = useNavigate()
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

  const back = () => nav(`/ar/invoice/${id}/lines`)
  const lines = Array.isArray(inv?.lines) ? inv.lines : []
  const line = lines.find((x) => String(x.id) === String(lineId))

  if (status !== 'ready' || !line) {
    const msg = status === 'loading' ? 'Memuat…' : status === 'error' ? 'Gagal memuat invoice.' : 'Line tidak ditemukan.'
    return (
      <Screen noNav>
        <div className="arld-page" />
        <div className="arld-empty">{msg}</div>
        {status === 'loading' ? null : (
          <button
            type="button"
            className="arld-retry"
            onClick={() => (status === 'error' ? (setStatus('loading'), setAttempt((n) => n + 1)) : nav('/ar'))}
          >
            {status === 'error' ? 'Muat ulang' : 'Kembali'}
          </button>
        )}
      </Screen>
    )
  }

  const gross = n0(line.quantity) * n0(line.unit_price)
  const disc = n0(line.discount_amount)
  const subtotal = inv.subtotal != null ? n0(inv.subtotal) : lines.reduce((s, l) => s + n0(l.amount), 0)
  const invAmount = inv.invoice_amount != null ? n0(inv.invoice_amount) : subtotal
  const sub = [line.group_name, line.packing_slip ? `Packing Slip ${line.packing_slip}` : ''].filter(Boolean).join(' · ')

  return (
    <Screen noNav>
      <div className="arld-page" />
      <div className="arld-top">
        <button type="button" className="arld-back" aria-label="Kembali" onClick={back}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#16222B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>
        <div className="arld-t1">Line {line.line_no}</div>
      </div>

      <div className="arld-body">
        <div className="arld-lbl">Line Detail</div>
        <div className="ard-card arld-line">
          <div className="arld-so">{line.so_ref || '-'}</div>
          <div className="arld-nm">{[line.part_num, line.description].filter(Boolean).join(' · ') || '-'}</div>
          {sub ? <div className="arld-sub">{sub}</div> : null}
          <div className="arld-hr" />
          <div className="arld-r">
            <span className="ard-l">{nf.format(n0(line.quantity))}{line.uom ? ` ${line.uom}` : ''} × {fmtIdr(line.unit_price)}</span>
            <span className="ard-v">{fmtIdr(gross)}</span>
          </div>
          <div className="arld-r">
            <span className="ard-l">Discount{n0(line.discount_pct) ? ` ${nf.format(n0(line.discount_pct))}%` : ''}</span>
            <span className={`ard-v${disc ? ' red' : ''}`}>{disc ? `−${fmtIdr(disc)}` : fmtIdr(0)}</span>
          </div>
          <div className="arld-r">
            <span className="ard-l">Tax</span>
            <span className="ard-v">{fmtIdr(n0(line.tax_amount))}</span>
          </div>
          <div className="arld-tot">
            <span>Total</span>
            <span>{fmtIdr(line.amount)}</span>
          </div>
        </div>

        <div className="ard-card">
          <div className="ard-h">Invoice Totals</div>
          <Row label="Subtotal" value={fmtIdr(subtotal)} />
          <Row label="Less Adv Billed" value={fmtIdr(n0(inv.adv_billed))} />
          <Row label="Tax" value={fmtIdr(n0(inv.tax_amount))} />
          <Row label="Less Prepaid Deposits" value={fmtIdr(n0(inv.prepaid_deposits))} />
          <Row label="Rounding" value={fmtIdr(n0(inv.rounding))} />
          <Row label="Less Cash Deposits" value={fmtIdr(n0(inv.cash_deposits))} />
          <Row label="Invoice Amount" value={fmtIdr(invAmount)} />
          <Row label="Deposit Balance" value={fmtIdr(n0(inv.deposit_balance))} />
          <Row label="Invoice Balance" value={fmtIdr(inv.balance)} red />
        </div>
      </div>
    </Screen>
  )
}