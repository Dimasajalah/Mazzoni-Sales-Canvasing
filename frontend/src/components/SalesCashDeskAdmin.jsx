// frontend/src/components/master/SalesCashDeskAdmin.jsx
// Mapping Sales <-> Petty Cash Desk Epicor (pengganti config statis). Semua sales ditampilkan
// sekaligus; dropdown desk-nya ditarik live dari Epicor (fitur "lookup" dari tim functional),
// bukan diketik manual, biar nggak typo CashDeskID.
import { useEffect, useState } from 'react'
import { getSalesCashDeskAdmin, saveSalesCashDeskMap, searchEpicorCashDesks } from '../../api'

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

  const save = async (username) => {
    const deskId = pending[username] ?? mapOf(username)?.cash_desk_id
    if (!deskId) {
      showToast('Pilih Cash Desk dulu', { warn: true })
      return
    }
    setSaving(username)
    try {
      await saveSalesCashDeskMap({ sales_username: username, cash_desk_id: deskId })
      showToast('Mapping tersimpan')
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
              {current && (
                <div className="muted" style={{ fontSize: 10.5, marginTop: 6 }}>
                  Sekarang: {current.cash_desk_id}
                </div>
              )}
            </div>
          )
        })
      )}
    </div>
  )
}