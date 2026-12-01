//frontend/src/pages/Checkin.jsx
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { checkinVisit, getCustomer, getCustomers, getLead } from '../api'
import CheckinMap from '../components/CheckinMap'
import { Screen, TopBar } from '../components/ui'
import { useUi } from '../context/UiContext'
import { useGeolocation } from '../hooks/useGeolocation'
import { haversineMeters, initials, listOf } from '../lib/format'

const RADIUS = 150

const gpsMessage = (e) =>
  e?.code === 1
    ? 'Izin lokasi ditolak. Aktifkan izin lokasi untuk aplikasi ini.'
    : e?.code === 3
      ? 'GPS terlalu lama merespons. Coba lagi di tempat terbuka.'
      : 'Lokasi tidak bisa diambil. Pastikan GPS aktif.'

export default function Checkin() {
  const loc = useLocation()
  const nav = useNavigate()
  const { showToast } = useUi()
  const { coords, refresh, loading: gpsLoading } = useGeolocation()

  const leadId = loc.state?.leadId || null
  const [lead, setLead] = useState(loc.state?.lead || null)
  const [customers, setCustomers] = useState([])
  const [customerId, setCustomerId] = useState(loc.state?.customerId || '')
  const [busy, setBusy] = useState(false)
  const [photo, setPhoto] = useState(null)
  const [successInfo, setSuccessInfo] = useState(null)
  const camRef = useRef(null)
  const galleryRef = useRef(null)
  const photoUrl = useMemo(
    () => (photo && typeof URL.createObjectURL === 'function' ? URL.createObjectURL(photo) : null),
    [photo],
  )
  useEffect(
    () => () => {
      if (photoUrl && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(photoUrl)
    },
    [photoUrl],
  )

  const [fixedCustomer, setFixedCustomer] = useState(null)

  useEffect(() => {
    if (leadId) {
      if (!lead) getLead(leadId).then(setLead).catch((e) => showToast(e.message, { warn: true }))
      return
    }
    // customerId sudah ditentukan dari halaman sebelumnya -> ambil langsung by ID,
    // jangan cari di daftar paginated (bisa meleset kalau customer tidak ada di halaman pertama).
    if (loc.state?.customerId) {
      setCustomerId(String(loc.state.customerId))
      getCustomer(loc.state.customerId).then(setFixedCustomer).catch((e) => showToast(e.message, { warn: true }))
      return
    }
    getCustomers({})
      .then((d) => {
        const list = listOf(d)
        setCustomers(list)
        if (!customerId && list[0]) setCustomerId(String(list[0].id))
      })
      .catch((e) => showToast(e.message, { warn: true }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leadId])

  useEffect(() => {
    refresh().catch(() => { })
  }, [refresh])

  const customer = useMemo(
    () => (leadId ? null : fixedCustomer || customers.find((c) => String(c.id) === String(customerId))),
    [leadId, customers, customerId, fixedCustomer],
  )
  const target = leadId ? lead : customer

  const dist = useMemo(() => {
    if (!coords || !target?.latitude) return null
    return haversineMeters(
      { lat: coords.lat, lng: coords.lng },
      { lat: Number(target.latitude), lng: Number(target.longitude) },
    )
  }, [coords, target])

  const far = dist != null && dist > RADIUS
  const radiusFill = dist != null ? Math.min(100, (dist / RADIUS) * 100) : 0

  const doCheckin = async () => {
    if ((!leadId && !customerId) || !coords) {
      showToast(leadId ? 'Aktifkan GPS' : 'Pilih customer & aktifkan GPS', { warn: true })
      return
    }
    if (!photo) {
      showToast('Foto toko wajib diambil', { warn: true })
      return
    }
    setBusy(true)
    try {
      const visit = await checkinVisit({
        ...(leadId ? { lead_id: leadId } : { customer_id: customerId }),
        latitude: coords.lat,
        longitude: coords.lng,
        accuracy: coords.accuracy,
        photo,
      })
      const valid = visit?.valid ?? visit?.within_radius ?? !far
      if (!valid) {
        showToast(`Di luar radius (${Math.round(dist)} m)`, { warn: true })
        setBusy(false)
        return
      }

      const visitId = visit?.id || visit?.visit_id
      const returning = Boolean(visit?.lead || lead)
      const navTarget = returning ? `/choose-activity/${visitId}` : `/visit-mode/${visitId}`
      const navState = {
        visitId,
        visit,
        customer,
        lead: visit?.lead || lead,
        distance: visit?.distance ?? dist,
        checkedInAt: new Date().toISOString(),
      }

      setSuccessInfo({ name: targetName, distance: visit?.distance ?? dist })
      setTimeout(() => nav(navTarget, { replace: true, state: navState }), 2000)
    } catch (e) {
      const detail = Object.values(e?.errors || e?.data?.errors || e?.response?.data?.errors || {}).flat()[0]
      showToast(detail || e.message || 'Check-in gagal', { error: true })
      setBusy(false)
    }
  }

  const fixedTarget = !!leadId || !!loc.state?.customerId
  const matched = dist != null && !far
  const targetName = leadId ? lead?.business_name : customer?.name
  const targetType = target?.business_type || target?.customer_group
  const targetCity = [target?.city, target?.province].filter(Boolean).join(', ')
  const targetAddress = target?.address || [targetType, targetCity].filter(Boolean).join(' · ')
  const ready = !!coords && !!target && !far && !!photo

  return (
    <>
      <Screen noNav>
        <TopBar title="Sales Visit" />

        {!fixedTarget && (
          <div className="field">
            <label>Customer</label>
            <select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="ck-cust-card">
          <span className="ck-cust-av">{initials(targetName || '?')}</span>
          <div className="ck-cust-body">
            <div className="ck-cust-name">{targetName || 'Memuat…'}</div>
            <div className="ck-cust-addr">{targetAddress || '—'}</div>
          </div>
        </div>

        <div className="ck-status-card">
          <div className="ck-status-head">
            <span>Status Lokasi</span>
            {coords && (
              <span className="ck-gps-badge">
                GPS aktif · akurasi ±{coords.accuracy ? Math.round(coords.accuracy) : '—'} m
              </span>
            )}
          </div>
          <div className="ck-map">
            <CheckinMap
              userCoords={coords}
              customerCoords={target?.latitude ? { lat: Number(target.latitude), lng: Number(target.longitude) } : null}
              radius={RADIUS}
              height={190}
            />
            {!coords && <div className="ck-wait">{gpsLoading ? 'Mencari GPS…' : 'Menunggu GPS…'}</div>}
          </div>
          {coords && (
            <div className="ck-coord-text">
              {coords.lat.toFixed(4)}, {coords.lng.toFixed(4)}{targetAddress ? ` · ${targetAddress}` : ''}
            </div>
          )}
          <button type="button" className="ck-relocate" onClick={() => refresh().catch((e) => showToast(gpsMessage(e), { warn: true }))}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 12a9 9 0 0115-6.7M21 12a9 9 0 01-15 6.7" /><path d="M18 3v4h-4M6 21v-4h4" />
            </svg>
            Ambil Ulang Lokasi
          </button>
        </div>

        <div className="ck-dist-card">
          <div className="ck-dist-head">
            <span>Jarak ke lokasi customer terdaftar</span>
            {dist != null && (
              <span className={`ck-dist-badge${far ? ' bad' : ''}`}>{far ? 'Di luar radius' : 'Dalam radius'}</span>
            )}
          </div>
          <div className="ck-dist-value">{dist != null ? `${Math.round(dist)} m` : '—'}</div>
          <div className="ck-dist-bar">
            <span style={{ width: `${radiusFill}%`, background: far ? 'var(--primary)' : 'var(--green)' }} />
          </div>
          <div className="ck-dist-note">
            {target && !target.latitude
              ? 'Lokasi toko belum terdaftar. Check-in pertama akan menyimpan lokasimu sekarang sebagai lokasi toko.'
              : `Check-in hanya valid bila ≤ ${RADIUS} m dari koordinat customer terdaftar.`}
          </div>
        </div>

        <div className="ck-card">
          <div className="ck-card-t">Foto Toko *</div>
          <button type="button" className={`ck-cam${photoUrl ? ' has' : ''}`} onClick={() => camRef.current?.click()}>
            {photoUrl ? (
              <img src={photoUrl} alt="Foto toko" />
            ) : (
              <>
                <b>Foto depan toko belum diambil</b>
                <small>Wajib diisi untuk check-in — tampak depan toko atau signage</small>
              </>
            )}
          </button>
          <div className="ck-photo-actions">
            <button type="button" className="ck-photo-btn primary" onClick={() => camRef.current?.click()}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 7h3l2-3h6l2 3h3a1 1 0 011 1v11a1 1 0 01-1 1H4a1 1 0 01-1-1V8a1 1 0 011-1z" /><circle cx="12" cy="13" r="3.5" />
              </svg>
              {photoUrl ? 'Ambil Ulang' : 'Buka Kamera'}
            </button>
            <button type="button" className="ck-photo-btn" onClick={() => galleryRef.current?.click()}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 16V4M7 9l5-5 5 5" /><path d="M4 16v3a1 1 0 001 1h14a1 1 0 001-1v-3" />
              </svg>
              Unggah dari Perangkat
            </button>
          </div>
          <input
            ref={camRef}
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) setPhoto(f)
              e.target.value = ''
            }}
          />
          <input
            ref={galleryRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) setPhoto(f)
              e.target.value = ''
            }}
          />
        </div>

        <button type="button" className="btn ok ck-submit" disabled={busy || !ready} onClick={doCheckin}>
          {busy ? (
            'Check-in…'
          ) : (
            <>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="9" />
                <path d="M8.5 12.5l2.5 2.5 4.5-5" />
              </svg>
              Check-in Sekarang
            </>
          )}
        </button>

      </Screen>
      {successInfo && (
        <div className="ck-success-bg">
          <div className="ck-success-card">
            <span className="ck-success-ic">
              <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20 6L9 17l-5-5" />
              </svg>
            </span>
            <div className="ck-success-t">Check-in Berhasil</div>
            <div className="ck-success-s">{successInfo.name}</div>
            {successInfo.distance != null && (
              <div className="ck-success-s">{Math.round(successInfo.distance)} m dari lokasi terdaftar</div>
            )}
          </div>
        </div>
      )}
    </>
  )
}