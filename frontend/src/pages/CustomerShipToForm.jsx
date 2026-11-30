// frontend/src/pages/CustomerShipToForm.jsx
// Figma "28 Ship To Form" (Add Ship To): dibuka dari tombol + di tab Ship To Customer Detail.
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { createCustomerShipTo, getCustomer, getCustomerShipTos } from '../api'
import { Screen } from '../components/ui'
import { useUi } from '../context/UiContext'
import { listOf } from '../lib/format'
import '../styles/customerdetail.css'

function F({ label, children }) {
    return (
        <div className="cf-f">
            <div className="cf-l">{label}</div>
            {children}
        </div>
    )
}

export default function CustomerShipToForm() {
    const { id } = useParams()
    const nav = useNavigate()
    const { showToast } = useUi()
    const [cname, setCname] = useState('')
    const [items, setItems] = useState([])
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [name, setName] = useState('')
    const [address, setAddress] = useState('')
    const [kecamatan, setKecamatan] = useState('')
    const [kelurahan, setKelurahan] = useState('')
    const [city, setCity] = useState('')
    const [postal, setPostal] = useState('')
    const [province, setProvince] = useState('')
    const [country, setCountry] = useState('Indonesia')
    const [primary, setPrimary] = useState(false)

    useEffect(() => {
        let alive = true
            ; (async () => {
                try {
                    const [c, rows] = await Promise.all([getCustomer(id).catch(() => null), getCustomerShipTos(id)])
                    if (!alive) return
                    setCname(c?.name || '')
                    setItems(listOf(rows))
                } catch (e) {
                    if (alive) showToast(e.message || 'Gagal memuat Ship To', { warn: true })
                } finally {
                    if (alive) setLoading(false)
                }
            })()
        return () => { alive = false }
    }, [id, showToast])

    const back = () => nav(`/customers/${id}`, { state: { tab: 'shipto' }, replace: true })
    const curPrimary = items.find((s) => Number(s.is_primary))?.name || ''

    const save = async () => {
        if (saving) return
        const missing = [
            ['Name', name], ['Address 1', address], ['Kecamatan', kecamatan], ['Kelurahan', kelurahan],
            ['City / Regency', city], ['Postal Code', postal], ['Province', province], ['Country', country],
        ].find(([, v]) => !String(v).trim())
        if (missing) { showToast(`${missing[0]} wajib diisi`, { warn: true }); return }
        setSaving(true)
        try {
            const saved = await createCustomerShipTo(id, {
                name: name.trim(),
                address: address.trim(),
                kecamatan: kecamatan.trim(),
                kelurahan: kelurahan.trim(),
                city: city.trim(),
                postal_code: postal.trim(),
                province: province.trim(),
                country: country.trim(),
                is_primary: primary,
            })
            showToast('Ship To ditambahkan')
            if (saved?.id) nav(`/customers/${id}/ship-tos/${saved.id}/detail`, { replace: true })
            else back()
        } catch (e) {
            showToast(e.message || 'Gagal menyimpan Ship To', { warn: true })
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
                    <div>Add Ship To</div>
                    <div className="cf-sub">{cname}</div>
                </div>
            </div>

            <div className="cd-scroll cf-scroll">
                {loading ? (
                    <div className="loading-center">Memuat…</div>
                ) : (
                    <>
                        <div className="sf-id">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6B7280" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <path d="M4 10.5L12 4l8 6.5V19a1 1 0 01-1 1H5a1 1 0 01-1-1z" />
                            </svg>
                            <span className="sf-id-m"><small>Ship To ID</small><b>{items.length + 1}</b></span>
                            <span className="sf-id-a">Auto-generated</span>
                        </div>

                        <div className="cf-card">
                            <div className="cf-h">
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#16222B" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                    <path d="M4 10.5L12 4l8 6.5V19a1 1 0 01-1 1H5a1 1 0 01-1-1z" />
                                </svg>
                                Ship To Information
                            </div>
                            <F label="Name *">
                                <input className="cf-in" value={name} placeholder="e.g. Depo Solo" onChange={(e) => setName(e.target.value)} />
                            </F>
                        </div>

                        <div className="cf-card">
                            <div className="cf-h">
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#16222B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                    <path d="M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11z" /><circle cx="12" cy="10" r="2.5" />
                                </svg>
                                Ship To Address
                            </div>
                            <F label="Address 1 *">
                                <textarea className="cf-in" value={address} placeholder="Jl., No., RT/RW, landmark" onChange={(e) => setAddress(e.target.value)} />
                            </F>
                            <div className="cf-g2">
                                <F label="Kecamatan *">
                                    <input className="cf-in" value={kecamatan} placeholder="e.g. Jati" onChange={(e) => setKecamatan(e.target.value)} />
                                </F>
                                <F label="Kelurahan *">
                                    <input className="cf-in" value={kelurahan} placeholder="e.g. Loram Wetan" onChange={(e) => setKelurahan(e.target.value)} />
                                </F>
                            </div>
                            <div className="cf-g2">
                                <F label="City / Regency *">
                                    <input className="cf-in" value={city} placeholder="e.g. Kudus" onChange={(e) => setCity(e.target.value)} />
                                </F>
                                <F label="Postal Code *">
                                    <input className="cf-in" inputMode="numeric" value={postal} placeholder="e.g. 59343" onChange={(e) => setPostal(e.target.value)} />
                                </F>
                            </div>
                            <div className="cf-g2">
                                <F label="Province *">
                                    <input className="cf-in" value={province} placeholder="e.g. Jawa Tengah" onChange={(e) => setProvince(e.target.value)} />
                                </F>
                                <F label="Country *">
                                    <input className="cf-in" value={country} placeholder="Indonesia" onChange={(e) => setCountry(e.target.value)} />
                                </F>
                            </div>
                        </div>

                        <div className="cf-prim">
                            <div>
                                <b>Primary Ship To</b>
                                <span>Jadi default saat bikin Sales Order baru{curPrimary ? ` — gantiin ${curPrimary}` : ''}</span>
                            </div>
                            <button type="button" role="switch" aria-checked={primary} className={`cf-sw${primary ? ' on' : ''}`} onClick={() => setPrimary((v) => !v)}><i /></button>
                        </div>
                        <div className="cf-pad" aria-hidden="true" />
                    </>
                )}
            </div>

            {!loading ? (
                <div className="cf-bar">
                    <button type="button" className="cf-save" onClick={save}>{saving ? 'Menyimpan…' : 'Save Ship To'}</button>
                </div>
            ) : null}
        </Screen>
    )
}