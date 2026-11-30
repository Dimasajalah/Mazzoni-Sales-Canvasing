// frontend/src/components/master/SalesCashDeskAdmin.jsx
// Mapping Sales <-> Petty Cash Desk Epicor (pengganti config statis). Semua sales ditampilkan
// sekaligus; dropdown desk-nya ditarik live dari Epicor (fitur "lookup" dari tim functional),
// bukan diketik manual, biar nggak typo CashDeskID.
import { useEffect, useState } from 'react'
import { deleteSalesCashDeskMap, getSalesCashDeskAdmin, saveSalesCashDeskMap, searchEpicorCashDesks } from '../../api'

export default function SalesCashDeskAdmin({ showToast }) {
  const [salesUsers, setSalesUsers] = useState([])
  const [mappings, setMappings] = useState([])
  const [desks, setDesks] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(null) // username yang lagi disimpan
  const [pending, setPending] = useState({}) // { [username]: cash_desk_id dipilih di dropdown }

  const load = async () => {
    setLoading(true)
    try {
      const [admin, deskList] = await Promise.all([getSalesCashDeskAdmin(), searchEpicorCashDesks()])
      setSalesUsers(admin.sales_users || [])
      setMappings(admin.mappings || [])
      setDesks((deskList || []).filter((d) => !d.Inactive))
    } catch (e) {
      showToast(e.message || 'Gagal memuat data', { warn: true })
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { load() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const mapOf = (username) => mappings.find((m) => m.sales_username === username)

  const [credForm, setCredForm] = useState({}) // { [username]: { epicor_username, epicor_password } }

  const [deleting, setDeleting] = useState(null) // mapping id yang lagi dihapus

  const remove = async (mapping) => {
    if (!confirm(`Hapus mapping ${mapping.sales_username} -> ${mapping.cash_desk_id}?`)) return
    setDeleting(mapping.id)
    try {
      await deleteSalesCashDeskMap(mapping.id)
      showToast('Mapping dihapus')
      load()
    } catch (e) {
      showToast(e.message || 'Gagal menghapus', { warn: true })
    } finally {
      setDeleting(null)
    }
  }

  const save = async (username) => {
    const deskId = pending[username] ?? mapOf(username)?.cash_desk_id
    if (!deskId) {
      showToast('Pilih Cash Desk dulu', { warn: true })
      return
    }
    setSaving(username)
    try {
      const cred = credForm[username] || {}
      await saveSalesCashDeskMap({
        sales_username: username,
        cash_desk_id: deskId,
        epicor_username: cred.epicor_username || undefined,
        epicor_password: cred.epicor_password || undefined,
      })
      showToast('Mapping tersimpan')
      setCredForm((f) => ({ ...f, [username]: {} }))
      load()
    } catch (e) {
      showToast(e.message || 'Gagal menyimpan', { warn: true })
    } finally {
      setSaving(null)
    }
  }

  if (loading) return <div className="loading-center">Memuat…</div>

  return (
    <div>
      <p className="sub">
        Pilih Petty Cash Desk Epicor untuk tiap sales. Daftar desk ditarik langsung dari Epicor
        (Erp.BO.PCashDeskSvc) — bukan diketik manual.
      </p>
      {salesUsers.length === 0 ? (
        <div className="muted" style={{ padding: 16, fontSize: 13 }}>Belum ada user dengan role sales.</div>
      ) : (
        salesUsers.map((u) => {
          const current = mapOf(u.username)
          const selected = pending[u.username] ?? current?.cash_desk_id ?? ''
          return (
            <div key={u.id} className="card" style={{ marginBottom: 10, padding: 12 }}>
              <div style={{ fontWeight: 700, fontSize: 13.5 }}>{u.name}</div>
              <div className="muted" style={{ fontSize: 11.5, marginBottom: 8 }}>{u.username}</div>
              <div style={{ display: 'flex', gap: 8 }}>
                <select
                  style={{ flex: 1 }}
                  value={selected}
                  onChange={(e) => setPending((p) => ({ ...p, [u.username]: e.target.value }))}
                >
                  <option value="">— Pilih Cash Desk —</option>
                  {desks.map((d) => (
                    <option key={d.CashDeskID} value={d.CashDeskID}>
                      {d.CashDeskID} — {d.Name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn sm"
                  disabled={saving === u.username || !selected || selected === current?.cash_desk_id}
                  onClick={() => save(u.username)}
                >
                  {saving === u.username ? '…' : 'Simpan'}
                </button>
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <input
                  type="text"
                  placeholder="Login Epicor (username)"
                  style={{ flex: 1 }}
                  value={credForm[u.username]?.epicor_username ?? ''}
                  onChange={(e) => setCredForm((f) => ({ ...f, [u.username]: { ...f[u.username], epicor_username: e.target.value } }))}
                />
                <input
                  type="password"
                  placeholder={current?.epicor_username ? 'Password baru (kosongkan jika tetap)' : 'Password Epicor'}
                  style={{ flex: 1 }}
                  value={credForm[u.username]?.epicor_password ?? ''}
                  onChange={(e) => setCredForm((f) => ({ ...f, [u.username]: { ...f[u.username], epicor_password: e.target.value } }))}
                />
              </div>
              {current && (
                <div className="muted" style={{ fontSize: 10.5, marginTop: 6, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>Cash Desk: {current.cash_desk_id} · Login Epicor: {current.epicor_username || 'belum diisi (pakai akun servis)'}</span>
                  <button
                    type="button"
                    style={{ border: 0, background: 'none', color: 'var(--primary)', fontSize: 10.5, fontWeight: 700, cursor: 'pointer', flex: 'none' }}
                    disabled={deleting === current.id}
                    onClick={() => remove(current)}
                  >
                    {deleting === current.id ? 'Menghapus…' : 'Hapus'}
                  </button>
                </div>
              )}
            </div>
          )
        })
      )}
    </div>
  )
}