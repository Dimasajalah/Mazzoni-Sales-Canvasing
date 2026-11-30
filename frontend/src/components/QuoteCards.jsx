// frontend/src/components/QuoteCards.jsx
// Figma hal. 33: kartu Quote Header, Customer Info, Bill To, Salesperson, Quoted Tracking, Comment Quote, tombol Lines,
// kartu total, dan Save. Dipakai di halaman task Create Quotation (di bawah kartu customer) dan di halaman Quote.
// LeadQuoteCards memuat Quotation milik lead lebih dulu; kalau lead belum punya Quotation, tidak menampilkan apa-apa.
import { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { createPortal } from 'react-dom'
import { getCustomers, getQuote, getQuotePdf, getQuotes, getSalesReps, saveQuoteHeader } from '../api'
import { useUi } from '../context/UiContext'
import { listOf } from '../lib/format'
import { quoteNo } from '../lib/leadCode'
import { fmtIdr } from '../lib/money'
import '../styles/quotedetail.css'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const parse = (v) => {
  if (!v) return null
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v))
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? null : d
}
const longD = (v) => { const d = parse(v); return d ? `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}` : '—' }
const shortD = (v) => { const d = parse(v); return d ? `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}` : '—' }
const addr = (o) => [o?.address, o?.city, o?.province].filter(Boolean).join(', ')
const TERMS = [
  { value: '2D', label: '2 Days' },
  { value: '7D', label: '7 Days' },
  { value: '14D', label: '14 Days' },
  { value: '30D', label: '30 Days' },
  { value: '45D', label: '45 Days' },
  { value: '60D', label: '60 Days' },
  { value: 'CASH', label: 'CASH' },
]

const discLabel = (ls) => {
  if (ls.length !== 1) return 'Line Disc'
  const p = [1, 2, 3, 4].map((i) => Number(ls[0][`disc${i}_percent`]) || 0).map((v, i) => (v > 0 ? `${i + 1} (${v}%)` : null)).filter(Boolean)
  return p.length ? `Line Disc ${p.join(' · ')}` : 'Total Disc'
}

const Chevron = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6" /></svg>
)
const CalIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#6B7280" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 11h18" />
  </svg>
)

function DateBox({ value, onChange, text, disabled, icon, className = '' }) {
  return (
    <label className={`qd-box qd-date ${className}`}>
      <span>{text}</span>
      {icon}
      <input
        type="date"
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
        onClick={(e) => { try { e.currentTarget.showPicker?.() } catch { /* abaikan */ } }}
        disabled={disabled}
      />
    </label>
  )
}

export default function QuoteCards({ quote, lead, onSaved }) {
  const loc = useLocation()
  const nav = useNavigate()
  const { showToast } = useUi()
  const [customers, setCustomers] = useState([])
  const [busy, setBusy] = useState(false)
  const [customerId, setCustomerId] = useState('')
  const [po, setPo] = useState('')
  const [term, setTerm] = useState('')
  const [due, setDue] = useState('')
  const [followUp, setFollowUp] = useState('')
  const [notes, setNotes] = useState('')
  const [saved, setSaved] = useState(false)
  const [dl, setDl] = useState(false)
  const [quotedOn, setQuotedOn] = useState(true)
  const [reps, setReps] = useState([])
  const [repCode, setRepCode] = useState('')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [changes, setChanges] = useState('')
  const [changesErr, setChangesErr] = useState(false)

  const apply = useCallback((q) => {
    setCustomerId(q.customer_id ? String(q.customer_id) : '')
    setPo(q.customer_po || '')
    setTerm(q.payment_term || '')
    setDue(q.due_date || '')
    setFollowUp(q.follow_up_date || '')
    setNotes(q.notes || '')
    setRepCode(q.primary_rep_code || '')
  }, [])

  useEffect(() => { apply(quote) }, [quote, apply])

  useEffect(() => {
    let alive = true
    getCustomers({ per_page: 100 }).then((c) => { if (alive) setCustomers(listOf(c)) }).catch(() => { if (alive) setCustomers([]) })
    return () => { alive = false }
  }, [])

  useEffect(() => {
    let alive = true
    getSalesReps().then((r) => { if (alive) setReps(listOf(r)) }).catch(() => { })
    return () => { alive = false }
  }, [])

  const closed = ['WON', 'LOST'].includes(quote.status)
  const win = quote.status === 'WON'
  const view = closed && !win
  const unreg = (quote.lines || []).some((l) => l.product && !l.product.epicor_part_num)
  const isSaved = saved || Boolean(quote.customer_id && quote.payment_term)
  const customer = customers.find((c) => String(c.id) === customerId) || null
  const code = quoteNo(quote)
  const who = lead?.business_name || quote.lead?.business_name || quote.customer?.name || ''
  const n = quote.lines?.length ?? 0
  const entry = parse(quote.entry_date)
  const daysOpen = entry ? Math.max(0, Math.floor((Date.now() - entry.getTime()) / 86400000)) + 1 : 0
  const quotedText = quote.quoted_at ? longD(quote.quoted_at) : '—'
  const expiresText = quote.expires_at ? longD(quote.expires_at) : '—'

  const save = async (changeText) => {
    if (busy || view) return
    setBusy(true)
    try {
      await saveQuoteHeader(quote.id, {
        customer_id: customerId ? Number(customerId) : null,
        customer_po: po.trim() || null,
        payment_term: term || null,
        due_date: due || null,
        follow_up_date: followUp || null,
        notes: notes.trim() || null,
        primary_rep_code: repCode && repCode !== quote.primary_rep_code ? repCode : undefined,
        change_description: changeText ? changeText.trim() : undefined,
        quoted: win && quotedOn ? true : undefined,
      })
      onSaved?.(await getQuote(quote.id))
      showToast('Quotation tersimpan')
      setSaved(true)
    } catch (e) {
      if (e?.errors?.change_description) {
        setChanges('')
        setChangesErr(false)
        setConfirmOpen(true)
      } else {
        showToast(e?.message || 'Gagal menyimpan Quotation', { error: true })
      }
    } finally {
      setBusy(false)
    }
  }

  const onSaveClick = () => {
    if (busy || view) return
    if (win && quotedOn) {
      setChanges('')
      setChangesErr(false)
      setConfirmOpen(true)
      return
    }
    save()
  }

  const confirmSave = async () => {
    if (!changes.trim()) {
      setChangesErr(true)
      return
    }
    setConfirmOpen(false)
    await save(changes)
  }

  const download = async () => {
    if (dl) return
    setDl(true)
    try {
      const f = await getQuotePdf(quote.id)
      const bin = atob(f.base64)
      const bytes = new Uint8Array(bin.length)
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
      const url = URL.createObjectURL(new Blob([bytes], { type: f.mime || 'application/pdf' }))
      const a = document.createElement('a')
      a.href = url
      a.download = f.filename || `Quotation-${code}.pdf`
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 10000)
    } catch (e) {
      showToast(e?.message || 'Gagal mengunduh report', { error: true })
    } finally {
      setDl(false)
    }
  }

  // Enter di kolom isian tidak boleh mengirim form task yang membungkus kartu ini
  const noEnter = (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.preventDefault() }

  return (
    <div onKeyDown={noEnter}>
      {win && unreg && (
        <div className="qd-reg">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#8A6D1A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 9v4M12 17h.01" /><path d="M10.3 3.9L2.4 17.6A2 2 0 004.1 20.6h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" /></svg>
          You Must Register Part in Quote Line
        </div>
      )}
      {win && (
        <div className="qd-wrow">
          <button
            type="button"
            className="qd-journey"
            onClick={() => nav(quote.lead_id ? `/leads/${quote.lead_id}/task` : '/journey')}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1E4FD6" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
            Lihat Journey
          </button>
          <label className={`qd-quoted${quotedOn ? ' on' : ''}`}>
            <input type="checkbox" checked={quotedOn} onChange={(e) => setQuotedOn(e.target.checked)} />
            <i aria-hidden="true">{quotedOn && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg>}</i>
            Quoted
          </label>
        </div>
      )}
      {isSaved && !win && quote.lead_id && (
        <button
          type="button"
          className="qd-back"
          onClick={() => (window.history.state?.idx > 0 ? nav(-1) : nav(`/leads/${quote.lead_id}/task`, { replace: true }))}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1E4FD6" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
          <span className="qd-back-t">
            <b>Kembali ke Task</b>
            <small>Create Quotation (CREATEQ)</small>
            <small>simpan quote ini, baru isi Task Completion di task-nya.</small>
          </span>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#9FB3E0" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6" /></svg>
        </button>
      )}

      <div className="qd-card">
        <div className="qd-ct">Quote Header</div>
        <div className="qd-grid2">
          <div><span className="qd-lb">Quote Number</span><div className="qd-box ro">{code}</div></div>
          <div><span className="qd-lb">PO</span><input className="qd-box" value={po} onChange={(e) => setPo(e.target.value)} readOnly={closed} /></div>
        </div>
        <div className="qd-grid3" style={{ marginTop: 10 }}>
          <div><span className="qd-lb">Open</span><div className="qd-box sm ro">{shortD(quote.entry_date)}</div></div>
          <div><span className="qd-lb">Due</span><DateBox className="sm" value={due} onChange={setDue} text={due ? shortD(due) : '—'} disabled={closed} /></div>
          <div><span className="qd-lb">Days Open</span><div className="qd-box sm ro mut">{daysOpen}</div></div>
        </div>
      </div>

      <div className="qd-card">
        <div className="qd-ct">Customer Info</div>
        <span className="qd-lb">Customer *</span>
        <select className="qd-box" value={customerId} onChange={(e) => setCustomerId(e.target.value)} disabled={view}>
          <option value="">{who || '—'}</option>
          {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <div className="qd-addr">{addr(customer) || addr(lead) || '—'}</div>
      </div>

      <div className="qd-card">
        <div className="qd-ct">Bill To</div>
        <span className="qd-lb">Terms *</span>
        <select className="qd-box" value={term} onChange={(e) => setTerm(e.target.value)} disabled={view}>
          <option value="">— Select —</option>
          {TERMS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
      </div>

      <div className="qd-card">
        <div className="qd-ct">Salesperson</div>
        <span className="qd-lb">Territory</span>
        <div className="qd-box ro">{customer?.territory || quote.salesperson?.territory || '—'}</div>
        <span className="qd-lb" style={{ marginTop: 12 }}>Primary Salesperson</span>
        <select className="qd-box" value={repCode} onChange={(e) => setRepCode(e.target.value)} disabled={view}>
          {!repCode ? <option value="">—</option> : null}
          {repCode && !reps.some((r) => r.code === repCode) ? <option value={repCode}>{quote.primary_rep_name || repCode}</option> : null}
          {reps.map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}
        </select>
      </div>

      <div className="qd-card">
        <div className="qd-ct">Quoted Tracking</div>
        <div className="qd-grid2">
          <div><span className="qd-lb">Quoted Date <small>(auto)</small></span><div className="qd-box sm ro mut">{quotedText}</div></div>
          <div><span className="qd-lb">Expires Date <small>(auto)</small></span><div className="qd-box sm ro mut">{expiresText}</div></div>
        </div>
        <span className="qd-lb" style={{ marginTop: 10 }}>Follow Up Date</span>
        <DateBox value={followUp} onChange={setFollowUp} text={followUp ? longD(followUp) : '—'} icon={<CalIcon />} disabled={view} />
        <div className="qd-ct sub">Dates</div>
        <div className="qd-grid2">
        <div><span className="qd-lb">Need by</span><div className="qd-box sm ro mut">{longD(quote.need_by_date)}</div></div>
        <div><span className="qd-lb">Ship by</span><div className="qd-box sm ro mut">{longD(quote.ship_by_date)}</div></div>
        </div>
      </div>

      <div className="qd-cm">
        <span className="qd-lb">Comment Quote</span>
        <textarea
          className="qd-text"
          rows={3}
          maxLength={2000}
          placeholder="What was introduced, prospect's initial reaction, etc."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          readOnly={closed}
        />
      </div>

      <button type="button" className="qd-lines" onClick={() => nav(`/quotes/${quote.id}/lines`, { state: loc.state })}>
        Lines ({n})
        <Chevron />
      </button>

      <div className="qd-tot">
        <div className="qd-tr"><span>Total Gross</span><span>{fmtIdr(quote.subtotal)}</span></div>
        <div className="qd-tr"><span>{win ? discLabel(quote.lines || []) : 'Total Disc'}</span><span>− {fmtIdr(quote.discount_total)}</span></div>
        <div className="qd-td" />
        <div className="qd-tr big"><span>{win ? 'Total Deal' : 'Total'}</span><span>{fmtIdr(quote.total)}</span></div>
      </div>

      <button type="button" className="qd-save" onClick={onSaveClick} disabled={busy || view}>
        {busy ? 'Menyimpan…' : 'Save'}
      </button>
      {isSaved && !win && (
        <button type="button" className="qd-dl" onClick={download} disabled={dl}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#374151" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 3v12M7 10l5 5 5-5M4 21h16" />
          </svg>
          {dl ? 'Menyiapkan…' : 'Download SSRS Quotation Report'}
        </button>
      )}

      {confirmOpen && createPortal(
        <div className="qd-ov" role="dialog" aria-label="Changes">
          <div className="qd-modal">
            <div className="qd-mt">Changes</div>
            <div className="qd-warn">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#B9791A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 9v4M12 17h.01" /><path d="M10.3 3.9L2.4 17.6A2 2 0 004.1 20.6h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" /></svg>
              <span>Quote ini ditandai Quoted. Isi perubahan apa yang terjadi dari versi sebelumnya sebelum disimpan.</span>
            </div>
            <span className="qd-lb">Changes *</span>
            <textarea
              className={`qd-mta${changesErr ? ' err' : ''}`}
              maxLength={1000}
              placeholder="Contoh: Quote ver 1 udah terkirim ke customer, sekarang terkirim ver 2"
              value={changes}
              onChange={(e) => { setChanges(e.target.value); if (e.target.value.trim()) setChangesErr(false) }}
            />
            {changesErr && <div className="qd-merr">Changes wajib diisi.</div>}
            <div className="qd-mnote">Catatan ini kesimpan sebagai riwayat revisi quote</div>
            <button type="button" className="qd-mok" onClick={confirmSave} disabled={busy || !changes.trim()}>OK</button>
            <button type="button" className="qd-mcancel" onClick={() => setConfirmOpen(false)}>Cancel</button>
          </div>
        </div>,
        document.querySelector('.qd-page') || document.body,
      )}
    </div>
  )
}

export function LeadQuoteCards({ lead }) {
  const [quote, setQuote] = useState(null)

  useEffect(() => {
    if (!lead?.id) return undefined
    let alive = true
      ; (async () => {
        try {
          const list = listOf(await getQuotes({ lead_id: lead.id }))
          const q = list[0] ? await getQuote(list[0].id) : null
          if (alive) setQuote(q)
        } catch {
          if (alive) setQuote(null)
        }
      })()
    return () => { alive = false }
  }, [lead?.id])

  if (!quote) return null
  return <QuoteCards quote={quote} lead={lead} onSaved={setQuote} />
}