// frontend/src/pages/QuotationCompetitorMasterDetail.jsx
// Figma "09n1 Competitor Master Detail": data master competitor (dibuka dari Competitor Master).
// Isian bisa diubah di layar; endpoint untuk menyimpan perubahan master belum ada.
import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { attachQuoteCompetitor, getCompetitors, updateCompetitor } from '../api'
import { Screen } from '../components/ui'
import { useUi } from '../context/UiContext'
import { useShortScrollThumb } from '../hooks/useShortScrollThumb'
import { initials, listOf } from '../lib/format'
import '../styles/customerdetail.css'
import '../styles/salesorder.css'

const COUNTRIES = ['Indonesia', 'Malaysia', 'Singapore', 'Thailand', 'Vietnam', 'Philippines']
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function In({ label, value, onChange, mode, ta, tall }) {
  return (
    <div className="qsd-f">
      <div className="qsd-l">{label}</div>
      {ta ? (
        <textarea className={`qsd-in ta${tall ? ' tall' : ''}`} value={value} placeholder={ta === true ? '—' : ta} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input className="qsd-in" value={value} inputMode={mode} placeholder="—" onChange={(e) => onChange(e.target.value)} />
      )}
    </div>
  )
}

const Head = ({ icon, text }) => (
  <div className="cmd-h">
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#6B7280" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {icon}
    </svg>
    {text}
  </div>
)

export default function QuotationCompetitorMasterDetail() {
  const { id, cid } = useParams()
  const nav = useNavigate()
  const loc = useLocation()
  const backTo = loc.state?.back || `/quotes/${id}/competitor-master`
  const { showToast } = useUi()
  const [rec, setRec] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [fax, setFax] = useState('')
  const [email, setEmail] = useState('')
  const [url, setUrl] = useState('')
  const [address, setAddress] = useState('')
  const [city, setCity] = useState('')
  const [stateProv, setStateProv] = useState('')
  const [postal, setPostal] = useState('')
  const [country, setCountry] = useState('Indonesia')
  const [comments, setComments] = useState('')
  const [inactive, setInactive] = useState(false)
  const { scrollRef, trackRef, thumbRef } = useShortScrollThumb(`${loading}:${rec?.id}`)

  useEffect(() => {
    let alive = true
    ; (async () => {
      try {
        const m = listOf(await getCompetitors()).find((x) => String(x.id) === String(cid))
        if (!alive) return
        if (m) {
          setRec(m)
          setName(m.name || '')
          setPhone(m.phone || '')
          setFax(m.fax || '')
          setEmail(m.email || '')
          setUrl(m.url || '')
          setAddress(m.address || '')
          setCity(m.city || '')
          setStateProv(m.state_prov || '')
          setPostal(m.postal_code || '')
          setCountry(m.country || 'Indonesia')
          setComments(m.comments || '')
          setInactive(Boolean(Number(m.inactive)))
        }
      } catch (e) {
        if (alive) showToast(e.message || 'Gagal memuat competitor', { warn: true })
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => { alive = false }
  }, [cid, showToast])

  const code = rec ? (rec.code || String(rec.id)) : ''
  const countries = COUNTRIES.includes(country) ? COUNTRIES : [country, ...COUNTRIES]

  const save = async () => {
    if (saving) return
    if (!name.trim()) { showToast('Name wajib diisi', { warn: true }); return }
    if (email.trim() && !EMAIL.test(email.trim())) { showToast('Format email tidak valid', { warn: true }); return }
    setSaving(true)
    try {
      await updateCompetitor(cid, {
        name: name.trim(),
        phone: phone.trim(),
        fax: fax.trim(),
        email: email.trim(),
        url: url.trim(),
        address: address.trim(),
        city: city.trim(),
        state_prov: stateProv.trim(),
        postal_code: postal.trim(),
        country,
        comments: comments.trim(),
        inactive,
      })
      await attachQuoteCompetitor(id, { competitor_id: rec.id })
      showToast('Competitor ditambahkan')
      nav(`/quotes/${id}/competitor`, { replace: true })
    } catch (e) {
      showToast(e.message || 'Gagal menyimpan competitor', { warn: true })
      setSaving(false)
    }
  }

  return (
    <Screen noNav className="cd-page lts-page so-page">
      <div className="topbar cd-top">
      <button type="button" className="back" aria-label="Kembali" onClick={() => nav(backTo, { replace: true })}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>
        <div className="tt" style={{ flex: 1, minWidth: 0 }}>
          <div>Competitor Detail</div>
          <div className="tt-sub">{rec ? `${rec.name}${code ? ` · ${code}` : ''}` : ''}</div>
        </div>
        {rec ? <span className="cmd-av">{initials(rec.name || '')}</span> : null}
      </div>

      <div className="cd-scroll so-scroll" ref={scrollRef}>
        {loading ? (
          <div className="loading-center">Memuat…</div>
        ) : !rec ? (
          <div className="muted">Competitor tidak ditemukan</div>
        ) : (
          <>
            <div className="cmd-card">
              <Head icon={<><circle cx="12" cy="8" r="3.5" /><path d="M5 20c0-3.5 3-6 7-6s7 2.5 7 6" /></>} text="Competitor" />
              <div className="qsd-f">
                <div className="qsd-l">Competitor ID *</div>
                <div className="cmd-lock">
                  <span>{code}</span>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#9C9487" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="5" y="11" width="14" height="9" rx="2" />
                    <path d="M8 11V8a4 4 0 018 0v3" />
                  </svg>
                </div>
                <div className="qsd-hint qcd-hint">ID record yang udah ada terkunci, nggak bisa diubah — beda kalau daftarin competitor baru lewat (+), ID-nya baru boleh diisi manual.</div>
              </div>
              <In label="Name *" value={name} onChange={setName} />
              <div className="qsd-g2">
                <In label="Phone" value={phone} onChange={setPhone} mode="tel" />
                <In label="Fax" value={fax} onChange={setFax} mode="tel" />
              </div>
              <In label="Email" value={email} onChange={setEmail} mode="email" />
              <In label="URL" value={url} onChange={setUrl} mode="url" />
            </div>

            <div className="cmd-card">
              <Head icon={<><path d="M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11z" /><circle cx="12" cy="10" r="2.5" /></>} text="Mailing Address" />
              <In label="Address" value={address} onChange={setAddress} ta />
              <div className="qsd-g2">
                <In label="City" value={city} onChange={setCity} />
                <In label="State/Prov" value={stateProv} onChange={setStateProv} />
              </div>
              <div className="qsd-g2">
                <In label="Postal Code" value={postal} onChange={setPostal} mode="numeric" />
                <div className="qsd-f">
                  <div className="qsd-l">Country</div>
                  <div className="so-box so-sel cmd-sel">
                    <select value={country} onChange={(e) => setCountry(e.target.value)}>
                      {countries.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                    <svg className="so-chev" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#6B7280" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M6 9l6 6 6-6" />
                    </svg>
                  </div>
                </div>
              </div>
            </div>

            <div className="cmd-card">
              <Head icon={<><path d="M5 5h14v10H9l-4 4z" /></>} text="Comments" />
              <In label="" value={comments} onChange={setComments} ta="Catatan tambahan soal competitor ini…" tall />
            </div>

            <div className="cmd-card">
              <Head icon={<><circle cx="12" cy="12" r="3" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" /></>} text="Options" />
              <div className="cmd-tg">
                Inactive
                <button type="button" role="switch" aria-checked={inactive} className={`ol-sw${inactive ? ' on' : ''}`} onClick={() => setInactive((v) => !v)}><i /></button>
              </div>
              <div className="qsd-hint qcd-hint">Competitor nonaktif nggak muncul lagi di pilihan tab Competitor saat bikin Quotation baru.</div>
            </div>
            <div className="cmd-pad" aria-hidden="true" />
          </>
        )}
      </div>
      <div className="lts-track" ref={trackRef} aria-hidden="true"><i className="lts-thumb" ref={thumbRef} /></div>

      {rec ? (
        <div className="cmd-bar">
          <button type="button" className="qsd-save" onClick={save}>Save Competitor</button>
        </div>
      ) : null}
    </Screen>
  )
}