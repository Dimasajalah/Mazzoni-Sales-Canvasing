//frontend/src/pages/ArInvoiceLines.jsx
// Invoice Lines (template "Quotation Lines" versi invoice): dibuka dari tombol "Lines" di detail AR Invoice, rute /ar/invoice/:id/lines.
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { getAging } from '../api'
import { Screen } from '../components/ui'
import { useUi } from '../context/UiContext'
import { fmtIdr } from '../lib/money'
import '../styles/arinvoicelines.css'

const nf = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 })
const noInv = (n) => (/^\d+$/.test(String(n ?? '')) ? `INV ${n}` : String(n ?? ''))

export default function ArInvoiceLines() {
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

  const back = () => nav(`/ar/invoice/${id}`)

  if (status !== 'ready') {
    return (
      <Screen noNav>
        <div className="arl-page" />
        <div className="arl-empty">
          {status === 'loading' ? 'Memuat…' : status === 'missing' ? 'Invoice tidak ditemukan.' : 'Gagal memuat invoice.'}
        </div>
        {status === 'loading' ? null : (
          <button
            type="button"
            className="arl-retry"
            onClick={() => (status === 'error' ? (setStatus('loading'), setAttempt((n) => n + 1)) : nav('/ar'))}
          >
            {status === 'error' ? 'Muat ulang' : 'Kembali'}
          </button>
        )}
      </Screen>
    )
  }

  const lines = Array.isArray(inv.lines) ? inv.lines : []
  const total = lines.reduce((s, l) => s + (Number(l.amount) || 0), 0)

  return (
    <Screen noNav>
      <div className="arl-page" />
      <div className="arl-top">
        <button type="button" className="arl-back" aria-label="Kembali" onClick={back}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#16222B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>
        <div className="arl-tt">
          <div className="arl-t1">Invoice Lines</div>
          <div className="arl-t2">{noInv(inv.invoice_number)} · {inv.customer?.name || '-'}</div>
        </div>
      </div>

      <div className="arl-list">
        {lines.length === 0 ? (
          <div className="arl-empty">Belum ada line pada invoice ini.</div>
        ) : (
          lines.map((l, i) => (
            <button key={l.id ?? i} type="button" className="arl-row" onClick={() => nav(`/ar/invoice/${id}/lines/${l.id}`)}>
              <span className="arl-no">{l.line_no ?? i + 1}</span>
              <span className="arl-tx">
                <span className="arl-pn">{l.part_num || '-'}</span>
                <span className="arl-ds">{l.description || '-'}</span>
              </span>
              <span className="arl-qty">{nf.format(Number(l.quantity) || 0)}{l.uom ? ` ${l.uom}` : ''}</span>
              <svg className="arl-ch" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#9C9487" strokeWidth="1.47" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 4l4 4-4 4" />
              </svg>
            </button>
          ))
        )}
      </div>

      <div className="arl-bar">
        <span>Total ({lines.length} line{lines.length > 1 ? 's' : ''})</span>
        <span>{fmtIdr(total)}</span>
      </div>
    </Screen>
  )
}