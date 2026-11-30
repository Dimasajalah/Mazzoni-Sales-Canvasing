//frontend/src/lib/format.js
export function money(n) {
  const v = Number(n) || 0
  return 'Rp ' + v.toLocaleString('id-ID')
}

export function fmtRp(n) {
  const v = Number(n) || 0
  if (v >= 1e9)
    return (
      'Rp ' +
      (v / 1e9).toLocaleString('id-ID', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }) +
      ' M'
    )
  if (v >= 1e7) return 'Rp ' + Math.round(v / 1e6) + 'jt'
  if (v >= 1e6)
    return (
      'Rp ' +
      (v / 1e6).toLocaleString('id-ID', {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      }) +
      'jt'
    )
  return 'Rp ' + Math.round(v).toLocaleString('id-ID')
}

export function fmtShort(n) {
  const v = Number(n) || 0
  if (!v) return '0'
  if (v >= 1e9) return (v / 1e9).toFixed(1) + 'M'
  if (v >= 1e6) return Math.round(v / 1e6) + 'jt'
  return Math.round(v / 1e3) + 'rb'
}

export function initials(name = '') {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('')
}

export function bucketOf(days) {
  const d = Number(days) || 0
  if (d <= 0) return 0
  if (d <= 30) return 1
  if (d <= 60) return 2
  return 3
}

/** Label & warna aging piutang (TOP 10 Outstanding, Home). 31-60 hari tampil sebagai chip; sisanya teks polos. */
export function agingMeta(days) {
  const b = bucketOf(days)
  if (b === 0) return { label: 'Lancar', color: '#1F8A4C', chip: false }
  if (b === 1) return { label: '1-30 hari', color: '#8A6D1A', chip: false }
  if (b === 2) return { label: '31-60 hari', color: '#B34F1E', bg: '#FDEEE4', chip: true }
  return { label: '60+ hari', color: '#D1283F', chip: false }
}

export const STAGE_LABEL = { LEAD: 'Lead', OPPORTUNITY: 'Opportunity', QUOTE: 'Quote' }

// Warna berupa hex (bukan var()) supaya bisa disambung akhiran transparansi, mis. `${warna}22`.
export function stageColor(stage) {
  const s = String(stage || '').toUpperCase()
  if (s === 'LEAD') return '#4C566A'
  if (s === 'OPPORTUNITY') return '#1F4FBF'
  if (s === 'QUOTE') return '#8A5A00'
  return '#4C566A'
}

export function winLossMeta(winLoss) {
  const s = String(winLoss || 'OPEN').toUpperCase()
  if (s === 'WIN') return { label: 'Win', color: '#146338' }
  if (s === 'LOSE') return { label: 'Lose', color: '#A81B30' }
  return { label: 'Open', color: '#556070' }
}

/**
 * Pipeline Customer (hasil meeting Okt 2026, poin 6): 8 status linear, menggantikan Stage+Status
 * lama sebagai acuan utama. Warna & label persis sama dengan LeadTaskService::STATUS_CUSTOMER_STEPS
 * di backend, supaya badge di sini dan bar dashboard konsisten.
 */
export const STATUS_CUSTOMER_STEPS = [
  ['LEAD', 'Lead', '#8A95A8', '#4C566A'],
  ['PROSPEK', 'Prospek', '#8A95A8', '#4C566A'],
  ['BRAND_AWARENESS', 'Brand Awareness', '#2F6FED', '#1F4FBF'],
  ['SAMPLING', 'Sampling', '#E3A008', '#8A5A00'],
  ['QUOTATION', 'Quotation', '#7B5BD6', '#5B3FB0'],
  ['WIN', 'Win', '#1B7F46', '#146338'],
  ['LOSE', 'Lose', '#D64550', '#A81B30'],
  ['DISTRIBUTION', 'Distribution', '#17202B', '#17202B'],
]

export const STATUS_CUSTOMER_LABEL = Object.fromEntries(STATUS_CUSTOMER_STEPS.map(([k, label]) => [k, label]))

export function statusCustomerMeta(status) {
  const s = String(status || 'PROSPEK').toUpperCase()
  const found = STATUS_CUSTOMER_STEPS.find(([k]) => k === s)
  return {
    label: found ? found[1] : s,
    color: found ? found[2] : '#8A95A8',
    ink: found ? found[3] : '#4C566A',
  }
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

export function fmtDate(iso) {
  if (!iso) return '—'
  const [y, m, d] = String(iso).slice(0, 10).split('-')
  if (!y || !m || !d) return String(iso)
  return `${Number(d)} ${MONTHS[Number(m) - 1]} ${y}`
}

/** Selisih hari dari hari ini (lokal) ke tanggal YYYY-MM-DD. Negatif = sudah lewat. */
export function daysFromToday(iso) {
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number)
  const target = new Date(y, m - 1, d)
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((target - today) / 86400000)
}

/** Label jadwal tugas: Belum dijadwalkan / Jadwal: dd Mmm / Terlambat n hari */
export function dueMeta(iso) {
  if (!iso) return { label: 'Belum dijadwalkan', color: '#556070' }
  const d = daysFromToday(iso)
  if (d < 0) return { label: `Terlambat ${-d} hari`, color: '#A81B30' }
  if (d === 0) return { label: 'Jadwal hari ini', color: '#8A5A00' }
  if (d === 1) return { label: 'Jadwal besok', color: '#146338' }
  return { label: `Jadwal: ${fmtDate(iso)}`, color: '#146338' }
}

export function listOf(data) {
  if (!data) return []
  if (Array.isArray(data)) return data
  if (Array.isArray(data.data)) return data.data
  if (Array.isArray(data.items)) return data.items
  return []
}

/** Samakan shape inventory/product agar UI tidak tampil undefined */
export function normalizeProduct(row = {}) {
  const nested = row.product || {}
  const part = row.part_num || row.sku || nested.part_num || ''
  const desc = row.description || row.name || nested.description || nested.name || ''
  const productId = row.product_id || nested.id || (row.part_num || row.sku ? row.id : null) || row.id
  return {
    ...row,
    id: productId,
    inventory_id: row.id,
    product_id: productId,
    part_num: part,
    sku: part,
    description: desc,
    name: desc,
    uom: row.uom || nested.uom || 'DUS',
    price: Number(row.price ?? nested.price ?? 0),
    warehouse: row.warehouse || '',
    bin: row.bin || '',
    loc: row.loc || [row.warehouse, row.bin ? `Bin ${row.bin}` : ''].filter(Boolean).join(' · '),
    on_hand_qty: Number(row.on_hand_qty ?? 0),
    available_qty: Number(row.available_qty ?? row.on_hand_qty ?? row.q ?? 0),
    q: Number(row.available_qty ?? row.on_hand_qty ?? row.q ?? 0),
  }
}

export function listProducts(data) {
  return listOf(data).map(normalizeProduct)
}

export function pad2(n) {
  return String(n).padStart(2, '0')
}

export function hhmm(d = new Date()) {
  return pad2(d.getHours()) + ':' + pad2(d.getMinutes())
}

export function haversineMeters(a, b) {
  const R = 6371000
  const r = (x) => (x * Math.PI) / 180
  const dLat = r(b.lat - a.lat)
  const dLng = r(b.lng - a.lng)
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(s))
}
