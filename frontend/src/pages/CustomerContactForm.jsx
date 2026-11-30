// frontend/src/pages/CustomerContactForm.jsx
// Figma "28 Contact Form" (Add Contact), dibuka dari daftar kontak di tab Contact Customer Detail.
// Kontak yang diketuk tampil di form; Save Contact memperbarui kontak itu.
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { createCustomerContact, getCustomer, getCustomerContacts, updateCustomerContact } from '../api'
import { Screen } from '../components/ui'
import { useUi } from '../context/UiContext'
import { listOf } from '../lib/format'
import '../styles/customerdetail.css'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PREF = [['CELL', 'Cell Phone'], ['PHONE', 'Phone Call'], ['EMAIL', 'Email']]

function F({ label, children }) {
  return (
    <div className="cf-f">
      <div className="cf-l">{label}</div>
      {children}
    </div>
  )
}

export default function CustomerContactForm() {
  const { id, cid } = useParams()
  const isNew = cid === 'new'
  const nav = useNavigate()
  const { showToast } = useUi()
  const [cname, setCname] = useState('')
  const [found, setFound] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState('')
  const [title, setTitle] = useState('')
  const [phone, setPhone] = useState('')
  const [cell, setCell] = useState('')
  const [home, setHome] = useState('')
  const [alt, setAlt] = useState('')
  const [email, setEmail] = useState('')
  const [pref, setPref] = useState('CELL')
  const [comment, setComment] = useState('')
  const [primary, setPrimary] = useState(false)

  useEffect(() => {
    let alive = true
    ; (async () => {
      try {
        const [c, rows] = await Promise.all([getCustomer(id).catch(() => null), isNew ? Promise.resolve([]) : getCustomerContacts(id)])
        if (!alive) return
        setCname(c?.name || '')
        if (isNew) { setFound(true); return }
        const p = listOf(rows).find((x) => String(x.id) === String(cid))
        if (p) {
          setFound(true)
          setName(p.name || '')
          setTitle(p.title || '')
          setPhone(p.phone || '')
          setCell(p.cell_phone || '')
          setHome(p.home_phone || '')
          setAlt(p.alt_phone || '')
          setEmail(p.email || '')
          setPref(p.preferred_contact || 'CELL')
          setComment(p.comment || '')
          setPrimary(Boolean(Number(p.is_primary)))
        }
      } catch (e) {
        if (alive) showToast(e.message || 'Gagal memuat kontak', { warn: true })
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => { alive = false }
  }, [id, cid, showToast])

  const back = () => nav(`/customers/${id}`, { state: { tab: 'contact' }, replace: true })

  const save = async () => {
    if (saving) return
    if (!name.trim()) { showToast('Full Name wajib diisi', { warn: true }); return }
    if (!phone.trim()) { showToast('Phone wajib diisi', { warn: true }); return }
    if (email.trim() && !EMAIL.test(email.trim())) { showToast('Format email tidak valid', { warn: true }); return }
    const payload = {
      name: name.trim(),
      title: title.trim(),
      phone: phone.trim(),
      cell_phone: cell.trim(),
      home_phone: home.trim(),
      alt_phone: alt.trim(),
      email: email.trim(),
      preferred_contact: pref,
      comment: comment.trim(),
      is_primary: primary,
    }
    setSaving(true)
    try {
        const saved = isNew ? await createCustomerContact(id, payload) : await updateCustomerContact(id, cid, payload)
        showToast(isNew ? 'Kontak ditambahkan' : 'Kontak disimpan')
        nav(`/customers/${id}/contacts/${saved?.id ?? cid}/detail`, { replace: true })
    } catch (e) {
      showToast(e.message || 'Gagal menyimpan kontak', { warn: true })
      setSaving(false)
    }
  }

  return (
    <Screen noNav className="cd-page cf-page">
      <div className="topbar cd-top">
        <button type="button" className="back" aria-label="Kembali" onClick={back}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
        </button>
        <div className="tt" style={{ flex: 1, minWidth: 0 }}>
          <div>Add Contact</div>
          <div className="cf-sub">{cname}</div>
        </div>
      </div>

      <div className="cd-scroll cf-scroll">
        {loading ? (
          <div className="loading-center">Memuat…</div>
        ) : !found ? (
          <div className="muted">Kontak tidak ditemukan</div>
        ) : (
          <>
            <div className="cf-card">
              <div className="cf-h">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#16222B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0116 0" />
                </svg>
                Contact Information
              </div>
              <F label="Full Name *">
                <input className="cf-in" value={name} placeholder="e.g. Budi Santoso" onChange={(e) => setName(e.target.value)} />
              </F>
              <F label="Title">
                <input className="cf-in" value={title} placeholder="Ketik title" onChange={(e) => setTitle(e.target.value)} />
              </F>
              <div className="cf-g2">
                <F label="Phone *">
                  <input className="cf-in" inputMode="tel" value={phone} placeholder="024-xxxxxxx" onChange={(e) => setPhone(e.target.value)} />
                </F>
                <F label="Cell Phone">
                  <input className="cf-in" inputMode="tel" value={cell} placeholder="0812-xxxx" onChange={(e) => setCell(e.target.value)} />
                </F>
              </div>
              <div className="cf-g2">
                <F label="Home">
                  <input className="cf-in" inputMode="tel" value={home} placeholder="Optional" onChange={(e) => setHome(e.target.value)} />
                </F>
                <F label="Alternate">
                  <input className="cf-in" inputMode="tel" value={alt} placeholder="Optional" onChange={(e) => setAlt(e.target.value)} />
                </F>
              </div>
              <F label="Email">
                <input className="cf-in" inputMode="email" value={email} placeholder="name@mail.com" onChange={(e) => setEmail(e.target.value)} />
              </F>
            </div>

            <div className="cf-card">
              <div className="cf-h">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#16222B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z" />
                </svg>
                Preferred Contact
              </div>
              <div className="cf-seg">
                {PREF.map(([k, label]) => (
                  <button key={k} type="button" className={`cf-opt${pref === k ? ' on' : ''}`} onClick={() => setPref(k)}>{label}</button>
                ))}
              </div>
              <F label="Comment">
                <textarea className="cf-in" value={comment} placeholder="Misal: hanya bisa dihubungi setelah jam 14.00" onChange={(e) => setComment(e.target.value)} />
              </F>
            </div>

            <div className="cf-prim">
              <div>
                <b>Set as Primary Contact</b>
                <span>Shown first, used as default for calls from this app</span>
              </div>
              <button type="button" role="switch" aria-checked={primary} className={`cf-sw${primary ? ' on' : ''}`} onClick={() => setPrimary((v) => !v)}><i /></button>
            </div>
            <div className="cf-pad" aria-hidden="true" />
          </>
        )}
      </div>

      {found ? (
        <div className="cf-bar">
          <button type="button" className="cf-save" onClick={save}>{saving ? 'Menyimpan…' : 'Save Contact'}</button>
        </div>
      ) : null}
    </Screen>
  )
}