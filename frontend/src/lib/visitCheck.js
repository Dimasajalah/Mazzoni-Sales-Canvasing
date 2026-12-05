// frontend/src/lib/visitCheck.js
// Syarat "Check-in required" di Task Journey: sudah ada check-in HARI INI di lokasi Opportunity (Lead) ini.
// Check-in lewat Sales Visit bisa tercatat ke Lead lain atau langsung ke Customer yang sama, jadi kunjungan
// di customer yang sama (customer_id, atau lead lain milik customer itu) juga dihitung sah.
export function hasCheckinToday(visits, lead, now = new Date()) {
  if (!lead?.id) return false
  const today = now.toDateString()
  const customerId = lead.customer_id ? String(lead.customer_id) : null
  return (visits || []).some((v) => {
    if (!v?.checkin_at || new Date(v.checkin_at).toDateString() !== today) return false
    if (String(v.lead_id) === String(lead.id)) return true
    if (!customerId) return false
    return String(v.customer_id) === customerId || String(v.lead?.customer_id) === customerId
  })
}