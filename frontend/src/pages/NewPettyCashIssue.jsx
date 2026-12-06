// frontend/src/pages/NewPettyCashIssue.jsx
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { createCashAdvanceIssue, getCashAdvanceCategories, getCashAdvanceSummary, getNextCashDocument, retryCashAdvanceAttachments, searchCustomersForPicker } from '../api'
import { ApiError } from '../api/client'
import { Screen, TopBar } from '../components/ui'
import { useDebounce } from '../hooks/useDebounce'
import { useUi } from '../context/UiContext'
import { fmtIdr } from '../lib/money'
import { autoCategoryIcon } from '../lib/categoryIcon'
import '../styles/cashadvance.css'

// Sama dengan CATEGORY_ICON di PettyCashCategoryDetail.jsx, tapi keyed by icon slug (field "icon" dari API)
const ICON_BY_SLUG = {
  hotel: { bg: '#C9A227', path: <path d="M3 18v-7a2 2 0 012-2h5a2 2 0 012 2v2M3 18v2M3 18h18v2M14 11h5a2 2 0 012 2v5" /> },
  fuel: { bg: '#E2672A', path: <path d="M4 21V6a1 1 0 011-1h5a1 1 0 011 1v15M4 21h8M15 10h2.5a1.5 1.5 0 011.5 1.5V17a1.5 1.5 0 003 0v-5l-2-2" /> },
  food: { bg: '#1F8A4C', path: <path d="M6 3v6a2 2 0 002 2 2 2 0 002-2V3M8 11v10M17 3c-1.5 0-3 1.5-3 4v3h2v8" /> },
  toll: { bg: '#1E4FD6', path: (<><path d="M3 13l1.5-5h11L17 13M3 13h14M3 13v5h14v-5" /><circle cx="6.5" cy="18" r="1.2" /><circle cx="14.5" cy="18" r="1.2" /></>) },
  parking: { bg: '#7C3AED', path: (<><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 16V7h3a2.5 2.5 0 010 5H9" /></>) },
  other: { bg: '#6B7280', path: (<><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="1.3" fill="white" /></>) },
}

export default function NewPettyCashIssue() {
  const { state } = useLocation()
  const nav = useNavigate()
  const { showToast } = useUi()
  const fileInputRef = useRef(null)
  const [now] = useState(() => new Date())

  const [opType, setOpType] = useState(state?.operationType || '')
  const [categoryList, setCategoryList] = useState([])
  const [cashDocumentPreview, setCashDocumentPreview] = useState(null)
  const [amount, setAmount] = useState('')
  const [customer, setCustomer] = useState(null)
  const [note, setNote] = useState('')
  const [photos, setPhotos] = useState([])
  const [balance, setBalance] = useState(null)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [leaveConfirm, setLeaveConfirm] = useState(false)

  const [issueResult, setIssueResult] = useState(null)
  const [failedNames, setFailedNames] = useState([])
  const [retrying, setRetrying] = useState(false)

  useEffect(() => {
    getCashAdvanceSummary(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`)
      .then((s) => setBalance(s.balance))
      .catch(() => setBalance(null))
  }, [])

  useEffect(() => {
    getCashAdvanceCategories(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`)
    .then((list) => setCategoryList((list || []).filter((c) => c.direction !== 'CR')))
      .catch(() => setCategoryList([]))
  }, [])

  useEffect(() => {
    getNextCashDocument()
      .then((d) => setCashDocumentPreview(d?.cash_document || null))
      .catch(() => setCashDocumentPreview(null))
  }, [])

  function compressPhoto(file) {
    return new Promise((resolve) => {
      const img = new Image()
      const url = URL.createObjectURL(file)
      img.onload = () => {
        const maxSide = 1600
        let { width, height } = img
        if (width > maxSide || height > maxSide) {
          if (width >= height) { height = Math.round((height * maxSide) / width); width = maxSide }
          else { width = Math.round((width * maxSide) / height); height = maxSide }
        }
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        canvas.getContext('2d').drawImage(img, 0, 0, width, height)
        canvas.toBlob((blob) => {
          URL.revokeObjectURL(url)
          if (!blob) { resolve(file); return }
          resolve(new File([blob], file.name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' }))
        }, 'image/jpeg', 0.82)
      }
      img.onerror = () => { URL.revokeObjectURL(url); resolve(file) }
      img.src = url
    })
  }

  async function addPhotos(fileList) {
    const incoming = Array.from(fileList)
    if (incoming.length === 0) return
    if (incoming.length > 1) setErrors((e) => ({ ...e, photos: 'Maksimal 1 foto bukti.' }))
    const compressed = await compressPhoto(incoming[0])
    setPhotos([compressed])
  }

  function validate() {
    const e = {}
    if (!opType) e.opType = 'Pilih kategori pengeluaran.'
    const n = Number(amount)
    if (!amount || n <= 0) e.amount = 'Nominal harus lebih dari Rp 0.'
    else if (balance != null && n > balance) e.amount = 'Nominal melebihi saldo Cash Advance.'
    if (!note.trim()) e.note = 'Keterangan wajib diisi.'
    else if (fullCommentLength() > 1000) e.note = 'Keterangan maksimal 1.000 karakter.'
    if (photos.length === 0) e.photos = 'Lampirkan minimal 1 foto bukti.'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  function fullCommentLength() {
    const suffix = customer ? `\nCustomer: ${customer.id} - ${customer.name}` : ''
    return (note + suffix).length
  }

  async function handleSave() {
    if (saving || !validate()) return
    setSaving(true)
    setErrors((e) => ({ ...e, submit: undefined }))
    try {
      const category = categoryList.find((c) => c.operation_type === opType)
      const form = new FormData()
      form.append('operation_type', opType)
      form.append('display_name', category?.display_name || '')
      form.append('cash_amount', amount)
      if (customer) form.append('customer_ref', `${customer.id} - ${customer.name}`)
      form.append('comment', note)
      photos.forEach((p) => form.append('photos[]', p))

      const result = await createCashAdvanceIssue(form)

      if (result.attachment_failures?.length) {
        setIssueResult(result)
        setFailedNames(result.attachment_failures)
        showToast(`Pengeluaran ${result.cash_document} tersimpan, tetapi foto bukti gagal diunggah.`, { warn: true })
      } else {
        showToast(`Pengeluaran ${result.cash_document} tersimpan`)
        nav('/cash-advance')
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 0) {
        setErrors((e) => ({ ...e, submit: 'Koneksi terputus. Periksa koneksi lalu ketuk Simpan lagi.' }))
      } else if (err instanceof ApiError && err.data?.errors?.code === 'E-05') {
        setErrors((e) => ({ ...e, amount: err.message }))
      } else {
        setErrors((e) => ({ ...e, submit: err.message || 'Pengeluaran gagal disimpan.' }))
      }
    } finally {
      setSaving(false)
    }
  }

  async function handleRetryAttachments() {
    if (!issueResult || retrying) return
    setRetrying(true)
    try {
      const failedFiles = photos.filter((p) => failedNames.includes(p.name))
      const form = new FormData()
      failedFiles.forEach((p) => form.append('photos[]', p))

      const res = await retryCashAdvanceAttachments(issueResult.id, form)
      const stillFailed = res.attachment_failures || []
      setFailedNames(stillFailed)

      if (stillFailed.length === 0) {
        showToast(`Foto bukti ${issueResult.cash_document} berhasil diunggah`)
        nav('/cash-advance')
      }
    } catch (err) {
      showToast(err?.message || 'Gagal mengunggah ulang foto', { error: true })
    } finally {
      setRetrying(false)
    }
  }

  function handleBack() {
    const dirty = opType || amount || note || photos.length > 0
    if (dirty && !leaveConfirm) { setLeaveConfirm(true); return }
    nav(-1)
  }

  if (issueResult) {
    const failedFiles = photos.filter((p) => failedNames.includes(p.name))
    return (
      <Screen className="ca-cat-page">
        <TopBar title="Catat Pengeluaran" onBack={() => nav('/cash-advance')} />
        <div className="ca-retry-panel">
          <p className="ca-retry-title">
            Pengeluaran {issueResult.cash_document} tersimpan, tetapi foto bukti gagal diunggah.
          </p>
          <div className="ca-photos">
            {failedFiles.map((p, i) => (
              <div key={i} className="ca-photo-thumb">
                <img src={URL.createObjectURL(p)} alt={p.name} />
              </div>
            ))}
          </div>
          <button className="ca-btn-primary" disabled={retrying} onClick={handleRetryAttachments}>
            {retrying ? 'Mengunggah…' : 'Coba Lagi'}
          </button>
          <button type="button" className="ca-btn-outline" onClick={() => nav('/cash-advance')}>
            Lanjut Nanti
          </button>
        </div>
      </Screen>
    )
  }

  const selectedCat = categoryList.find((c) => c.operation_type === opType)
  const selectedIcon = selectedCat
    ? (selectedCat.icon === 'auto' ? autoCategoryIcon(selectedCat.operation_type, selectedCat.display_name, selectedCat.icon_name) : (ICON_BY_SLUG[selectedCat.icon] || ICON_BY_SLUG.other))
    : null

  return (
    <Screen className="ca-cat-page">
      <TopBar title="Catat Pengeluaran" onBack={handleBack} />

      <div className="ca-form-card">
        <div className="ca-f-date-row">
          <svg width="14" height="12" viewBox="0 0 24 24" fill="none" stroke="#1E4FD6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" />
          </svg>
          <span>{now.toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' })}, {now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</span>
          <span className="ca-badge-auto ca-badge-auto-inline">AUTO</span>
        </div>

        <span className="ca-f-label">Cash Document</span>
        <div className="ca-f-filled-box">
          <span>{cashDocumentPreview || '—'}</span>
          <span className="ca-badge-auto ca-badge-auto-corner">AUTO</span>
        </div>

        <span className="ca-f-label">Kategori *</span>
        <div className="ca-f-select-wrap">
          {selectedIcon && (
            <span className="ca-f-select-ic" style={{ background: selectedIcon.bg }}>
              {selectedIcon.letter ? (
                <b style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', height: '100%', color: '#fff', fontSize: 11, fontWeight: 700 }}>{selectedIcon.letter}</b>
              ) : (
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  {selectedIcon.path}
                </svg>
              )}
            </span>
          )}
          <select className={`ca-f-select${selectedIcon ? ' has-icon' : ''}`} value={opType} onChange={(e) => setOpType(e.target.value)}>
            <option value="">Pilih kategori</option>
            {categoryList.map((c) => <option key={c.operation_type} value={c.operation_type}>{c.display_name}</option>)}
          </select>
          <svg className="ca-f-select-chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </div>
        {errors.opType && <p className="ca-error-text">{errors.opType}</p>}

        <span className="ca-f-label">Nominal *</span>
        <div className="ca-f-amount-box">
          <span>Rp</span>
          <input type="text" inputMode="numeric" value={amount ? Number(amount).toLocaleString('id-ID') : ''}
            onChange={(e) => setAmount(e.target.value.replace(/\D/g, '').slice(0, 12))} />
        </div>
        {errors.amount && <p className="ca-error-text">{errors.amount}</p>}

        <span className="ca-f-label">Customer (opsional)</span>
        <CustomerPicker value={customer} onChange={setCustomer} />

        <span className="ca-f-label">Keterangan *</span>
        <textarea className="ca-f-textarea" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
        {errors.note && <p className="ca-error-text">{errors.note}</p>}

        <div className="ca-f-label-row">
          <span className="ca-f-label">Lampiran Bukti (Foto) *</span>
          {photos.length > 0 && (
            <span className="ca-f-photo-count">
              <svg width="10" height="7" viewBox="0 0 24 24" fill="none" stroke="#1F8A4C" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12l5 5L20 6" /></svg>
              {photos.length} foto
            </span>
          )}
        </div>
        <div className="ca-f-photo-row">
          {photos.map((p, i) => (
            <div key={i} className="ca-photo-thumb ca-f-photo-thumb">
              <img src={URL.createObjectURL(p)} alt={p.name} />
              <button onClick={() => setPhotos((prev) => prev.filter((_, idx) => idx !== i))}>×</button>
            </div>
          ))}
          <div className="ca-f-photo-actions">
            <button type="button" className="ca-f-photo-btn primary" onClick={() => fileInputRef.current.click()}>
              <svg width="14" height="12" viewBox="0 0 24 24" fill="none" stroke="#1E4FD6" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 7h3l2-3h6l2 3h3a1 1 0 011 1v11a1 1 0 01-1 1H4a1 1 0 01-1-1V8a1 1 0 011-1z" /><circle cx="12" cy="13" r="3.5" />
              </svg>
              Ambil Foto Lagi
            </button>
            <button type="button" className="ca-f-photo-btn" onClick={() => fileInputRef.current.click()}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#6B7280" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="M21 15l-5-5L5 21" />
              </svg>
              Pilih dari Galeri
            </button>
          </div>
        </div>
        <input ref={fileInputRef} type="file" accept="image/jpeg,image/png" capture="environment" hidden onChange={(e) => { addPhotos(e.target.files); e.target.value = '' }} />
        {errors.photos && <p className="ca-error-text">{errors.photos}</p>}
      </div>

      {errors.submit && <p className="ca-error-text" style={{ textAlign: 'center' }}>{errors.submit}</p>}

      <div className="ca-bottom-bar">
        <button className="ca-f-submit" disabled={saving} onClick={handleSave}>{saving ? 'Menyimpan…' : 'Simpan'}</button>
        <p className="ca-f-balance-hint">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#1E4FD6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" /><path d="M12 8v5M12 16h.01" />
          </svg>
          {amount ? <>Saldo berkurang <strong>{fmtIdr(Number(amount))}</strong> dari {fmtIdr(balance ?? 0)}</> : <>Saldo {fmtIdr(balance ?? 0)}</>}
        </p>
      </div>

      {leaveConfirm && (
        <div className="ca-dialog-backdrop">
          <div className="ca-dialog">
            <p>Buang pengeluaran yang belum disimpan?</p>
            <button onClick={() => setLeaveConfirm(false)}>Batal</button>
            <button onClick={() => nav(-1)}>Buang</button>
          </div>
        </div>
      )}
    </Screen>
  )
}

function CustomerPicker({ value, onChange }) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [results, setResults] = useState([])
  const [loaded, setLoaded] = useState(false)
  const focusedRef = useRef(false)
  const debounced = useDebounce(q, 350)

  useEffect(() => {
    if (debounced.length > 0 && debounced.length < 2) return // sedang mengetik huruf ke-1, tunggu
    let alive = true
    searchCustomersForPicker(debounced)
      .then((data) => {
        if (!alive) return
        setResults(data || [])
        setLoaded(true)
        if (focusedRef.current) setOpen(true) // kolom masih fokus saat data datang -> langsung tampilkan
      })
      .catch(() => alive && setResults([]))
    return () => { alive = false }
  }, [debounced])

  if (value) {
    return (
      <div className="ca-customer-chip">
        <span>{(value.name || '?').slice(0, 2).toUpperCase()}</span>
        <div><strong>{value.name}</strong><small>{[value.type, value.city].filter(Boolean).join(' · ')}</small></div>
        <button onClick={() => onChange(null)}>×</button>
      </div>
    )
  }

  return (
    <div style={{ position: 'relative' }}>
      <input className="ca-f-customer-input" placeholder="Cari customer…" value={q}
        onChange={(e) => setQ(e.target.value)}
        onFocus={() => { focusedRef.current = true; if (loaded) setOpen(true) }}
        onBlur={() => { focusedRef.current = false; setTimeout(() => setOpen(false), 180) }} />
      {open && results.length > 0 && (
        <div className="search-results ca-f-customer-results">
          {results.map((c) => (
            <div key={c.id} className="sr-item" role="button" tabIndex={0}
              onMouseDown={() => { onChange(c); setQ(''); setOpen(false) }}>
              <div style={{ fontWeight: 700, fontSize: 13 }}>{c.name}</div>
              <div className="muted" style={{ fontSize: 11 }}>{[c.type, c.city].filter(Boolean).join(' · ')}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}