//frontend/src/pages/ArPaymentForm.jsx
// Form Pembayaran AR (template "16 AR Payment Form"): dibuka dari tombol "Catat Pembayaran" di detail AR Invoice, rute /ar/invoice/:id/pay.
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { createPaymentForm, getAging, getPayments } from '../api'
import { Screen } from '../components/ui'
import { useUi } from '../context/UiContext'
import { listOf } from '../lib/format'
import '../styles/arpayment.css'

const nf = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 })
const noInv = (n) => (/^\d+$/.test(String(n ?? '')) ? `INV ${n}` : String(n ?? ''))
const initials = (name) => {
  const w = String(name || '').split(/\s+/).filter((x) => x && !/^(PT|CV|UD|PD)\.?$/i.test(x))
  return w.slice(0, 2).map((x) => x[0]).join('').toUpperCase() || '?'
}
const fmtNow = (d) =>
  `${d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}, ${d
    .toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
    .replace(':', '.')}`
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const Chev = () => (
  <svg className="arp-chev" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="#6B7280" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 4.5l3 3 3-3" />
  </svg>
)

export default function ArPaymentForm() {
  const { id } = useParams()
  const nav = useNavigate()
  const { showToast } = useUi()
  const [inv, setInv] = useState(null)
  const [status, setStatus] = useState('loading') // loading | ready | missing | error
  const [attempt, setAttempt] = useState(0)
  const [now] = useState(() => new Date())
  const [amount, setAmount] = useState('') // hanya digit
  const [note, setNote] = useState('')
  const [photo, setPhoto] = useState(null)
  const [preview, setPreview] = useState('')
  const [saving, setSaving] = useState(false)
  const [docNo, setDocNo] = useState(1)
  const camRef = useRef(null)
  const galRef = useRef(null)

  useEffect(() => {
    let alive = true
    getAging({})
      .then((d) => {
        if (!alive) return
        const row = (d?.invoices || []).find((x) => String(x.id) === String(id))
        setInv(row || null)
        if (row) setAmount(String(Math.round(Number(row.balance) || 0)))
        setStatus(row ? 'ready' : 'missing')
      })
      .catch(() => alive && setStatus('error'))
    return () => {
      alive = false
    }
  }, [id, attempt])

  // Cash Document otomatis: nomor berikutnya dari referensi pembayaran terakhir (CD-001, CD-002, ...)
  useEffect(() => {
    let alive = true
    getPayments({ per_page: 100 })
      .then((d) => {
        if (!alive) return
        const max = listOf(d).reduce((m, p) => {
          const n = Number(String(p.reference || '').match(/^CD-(\d+)$/i)?.[1])
          return Number.isFinite(n) && n > m ? n : m
        }, 0)
        setDocNo(max + 1)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview])

  const back = () => nav(`/ar/invoice/${id}`)

  const pick = (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setPhoto(f)
    setPreview(URL.createObjectURL(f))
  }

  const save = async () => {
    const value = Number(amount) || 0
    if (value <= 0) return showToast('Isi nominal yang diterima', { warn: true })
    if (value > (Number(inv.balance) || 0) + 0.00001) return showToast('Nominal melebihi saldo invoice', { warn: true })
    if (!photo) return showToast('Foto bukti pembayaran wajib diisi', { warn: true })
    setSaving(true)
    try {
      const fd = new FormData()
      fd.append('invoice_id', inv.id)
      if (inv.customer?.id ?? inv.customer_id) fd.append('customer_id', inv.customer?.id ?? inv.customer_id)
      fd.append('amount', value)
      fd.append('method', 'Tunai')
      fd.append('reference', `CD-${String(docNo).padStart(3, '0')}`)
      fd.append('payment_date', ymd(new Date()))
      if (note.trim()) fd.append('notes', note.trim())
      fd.append('proof', photo)
      await createPaymentForm(fd)
      showToast('Pembayaran tercatat')
      nav('/ar', { replace: true })
    } catch (err) {
      showToast(err.message || 'Gagal simpan pembayaran', { error: true })
    } finally {
      setSaving(false)
    }
  }

  if (status !== 'ready') {
    return (
      <Screen noNav>
        <div className="arp-page" />
        <div className="arp-empty">
          {status === 'loading' ? 'Memuat…' : status === 'missing' ? 'Invoice tidak ditemukan.' : 'Gagal memuat invoice.'}
        </div>
        {status === 'loading' ? null : (
          <button
            type="button"
            className="arp-retry"
            onClick={() => (status === 'error' ? (setStatus('loading'), setAttempt((n) => n + 1)) : nav('/ar'))}
          >
            {status === 'error' ? 'Muat ulang' : 'Kembali'}
          </button>
        )}
      </Screen>
    )
  }

  const name = inv.customer?.name || '-'

  return (
    <Screen noNav>
      <div className="arp-page" />
      <div className="arp-top">
        <button type="button" className="arp-back" aria-label="Kembali" onClick={back}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#16222B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>
        <div className="arp-t1">Pembayaran</div>
      </div>

      <div className="arp-body">
        <div className="arp-date">
          <svg width="13" height="13" viewBox="0 0 13 13" fill="none" stroke="#1E4FD6" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="1.6" y="2.2" width="9.8" height="9.2" rx="1.6" />
            <path d="M1.6 5.1h9.8M4.2 1.1v2M8.8 1.1v2" />
          </svg>
          <span className="arp-dt">{fmtNow(now)}</span>
          <span className="arp-auto">AUTO</span>
        </div>

        <div>
          <div className="arp-lbl">Cash Document</div>
          <div className="arp-doc2">
            <b>{docNo}</b>
            <span className="arp-auto s">AUTO</span>
          </div>
        </div>

        <div>
          <div className="arp-lbl">Operation Type</div>
          <div className="arp-sel">
            <span>Terima Pembayaran dari Customer</span>
            <Chev />
          </div>
        </div>

        <div className="arp-card arp-inv">
          <div className="arp-lbl s">INVOICE *</div>
          <div className="arp-fld grey">
            <b>{noInv(inv.invoice_number)}</b>
            <Chev />
          </div>
        </div>

        <div className="arp-card arp-info">
          <div className="arp-h">Payment Info</div>

          <div className="arp-lbl">CUSTOMER *</div>
          <div className="arp-fld grey cust">
            <span className="arp-av">{initials(name)}</span>
            <b>{inv.bill_to_code || '-'}</b>
            <svg className="arp-ok" width="13" height="13" viewBox="0 0 13 13" fill="none" stroke="#1F8A4C" strokeWidth="1.41" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2.7 6.8l2.6 2.5 5-5.4" />
            </svg>
          </div>

          <div className="arp-lbl">CUSTOMER NAME *</div>
          <div className="arp-fld ro">{name}</div>

          <div className="arp-lbl">CONTACT</div>
          <div className="arp-fld white">
            <b>None Selected</b>
            <Chev />
          </div>

          <div className="arp-lbl">NOMINAL DITERIMA *</div>
          <label className="arp-nom">
            <span className="arp-rp">Rp</span>
            <input
              inputMode="numeric"
              value={amount ? nf.format(Number(amount)) : ''}
              onChange={(e) => setAmount(e.target.value.replace(/\D/g, '').slice(0, 15))}
              aria-label="Nominal diterima"
            />
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="#9CA3AF" strokeWidth="1.28" strokeLinecap="round" strokeLinejoin="round">
              <rect x="1.8" y="1.7" width="10.4" height="10.4" rx="2" />
              <path d="M4.5 7h5" />
            </svg>
          </label>

          <div className="arp-lbl photo">
            <span>FOTO BUKTI PEMBAYARAN *</span>
            {photo ? (
              <span className="arp-cnt">
                <svg width="11" height="11" viewBox="0 0 11 11" fill="none" stroke="#1F8A4C" strokeWidth="1.38" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M2 5.7l2.2 2.1 4.6-4.6" />
                </svg>
                1 foto
              </span>
            ) : null}
          </div>
          <div className="arp-ph">
            <div className="arp-th">
              {preview ? (
                <img src={preview} alt="Bukti pembayaran" />
              ) : (
                <span className="arp-doc">
                  <i /><i /><i />
                </span>
              )}
              {photo ? <span className="arp-cap">{photo.name}</span> : null}
            </div>
            <div className="arp-pb">
              <button type="button" className="arp-b1" onClick={() => camRef.current?.click()}>
                <svg width="15" height="15" viewBox="0 0 15 15" fill="none" stroke="#1E4FD6" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M1.2 4.4h2.3l1-1.6h4l1 1.6h2.3v7.4H1.2z" />
                  <circle cx="7.5" cy="8" r="2.1" />
                </svg>
                {photo ? 'Ambil Foto Lagi' : 'Ambil Foto'}
              </button>
              <button type="button" className="arp-b2" onClick={() => galRef.current?.click()}>
                <svg width="15" height="15" viewBox="0 0 15 15" fill="none" stroke="#6B7280" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="1.9" y="1.9" width="11.2" height="11.2" rx="2" />
                  <circle cx="5" cy="5" r="1" />
                  <path d="M13 9.4l-3-3-6.4 6.4" />
                </svg>
                Pilih dari Galeri
              </button>
            </div>
            <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={pick} />
            <input ref={galRef} type="file" accept="image/*" hidden onChange={pick} />
          </div>

          <div className="arp-lbl cm">COMMENT</div>
          <textarea
            className="arp-ta"
            placeholder="Mis. dibayar tunai saat kunjungan"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
          />
        </div>
      </div>

      <div className="arp-bar">
        <button type="button" className="arp-save" onClick={save} disabled={saving}>
          {saving ? 'Menyimpan…' : 'Simpan Pembayaran'}
        </button>
      </div>
    </Screen>
  )
}