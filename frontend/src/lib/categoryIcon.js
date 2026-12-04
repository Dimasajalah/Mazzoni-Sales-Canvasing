import { createElement } from 'react'
import { icons } from 'lucide-react'

const AUTO_COLORS = ['#0E7490', '#9333EA', '#BE185D', '#B45309', '#15803D', '#4338CA', '#0F766E', '#B91C1C']

// Mengingat override ikon dari backend per kode Operation Type, supaya halaman detail (yang tidak menerima icon_name) tetap sama dengan daftar.
const ICON_STORE_KEY = 'ca_icon_names'
const iconNameStore = (() => {
    try {
        return new Map(Object.entries(JSON.parse(sessionStorage.getItem(ICON_STORE_KEY) || '{}')))
    } catch {
        return new Map()
    }
})()

function rememberIconName(key, iconName) {
    if (!key || !iconName || iconNameStore.get(key) === iconName) return
    iconNameStore.set(key, iconName)
    try {
        sessionStorage.setItem(ICON_STORE_KEY, JSON.stringify(Object.fromEntries(iconNameStore)))
    } catch {
        /* abaikan */
    }
}

// Lapis 2. Kata kunci (huruf kecil) pada nama atau kode Operation Type -> NAMA ikon lucide-react.
// Urutan = prioritas. Nama ikon yang tidak ada di library dilewati tanpa error.
const KEYWORD_ICONS = [
    { words: ['sewa', 'kendaraan', 'mobil', 'motor', 'rental'], icon: 'Car' },
    { words: ['servis', 'service', 'bengkel', 'perbaikan', 'maintenance'], icon: 'Wrench' },
    { words: ['pesawat', 'flight', 'perjalanan', 'travel'], icon: 'Plane' },
    { words: ['kereta'], icon: 'Train' },
    { words: ['pulsa', 'telepon', 'telpon', 'internet', 'kuota'], icon: 'Smartphone' },
    { words: ['kirim', 'ongkir', 'paket', 'ekspedisi', 'kurir'], icon: 'Package' },
    { words: ['atk', 'alat tulis', 'fotokopi', 'cetak', 'dokumen'], icon: 'FileText' },
    { words: ['laundry', 'cuci', 'seragam'], icon: 'Shirt' },
    { words: ['obat', 'kesehatan', 'medis'], icon: 'Pill' },
    { words: ['entertain', 'hiburan', 'jamuan', 'tiket'], icon: 'Ticket' },
    { words: ['hadiah', 'gift', 'bingkisan', 'souvenir'], icon: 'Gift' },
    { words: ['rapat', 'meeting'], icon: 'Users' },
    { words: ['training', 'pelatihan'], icon: 'GraduationCap' },
    { words: ['listrik'], icon: 'Zap' },
    { words: ['promosi', 'iklan', 'sponsor'], icon: 'Megaphone' },
    { words: ['belanja', 'pembelian'], icon: 'ShoppingBag' },
    { words: ['foto', 'dokumentasi'], icon: 'Camera' },
    { words: ['dinas', 'operasional'], icon: 'Briefcase' },
    // Pemasukan / Cash Receipt
    { words: ['pengembalian', 'refund', 'kembalian', 'setoran', 'pelunasan'], icon: 'Undo2' },
    { words: ['pendapatan', 'pemasukan', 'penerimaan', 'terima', 'income'], icon: 'HandCoins' },
    { words: ['pembayaran', 'bayar', 'piutang', 'cicilan'], icon: 'Banknote' },
    { words: ['penjualan', 'omzet'], icon: 'TrendingUp' },
    { words: ['bunga', 'komisi', 'bonus'], icon: 'BadgePercent' },
    { words: ['transfer', 'mutasi'], icon: 'ArrowLeftRight' },
]

// Lapis 3. Indeks nama ikon lucide (huruf kecil -> nama asli), dibuat sekali.
const NAME_INDEX = (() => {
    const m = new Map()
    for (const k of Object.keys(icons)) {
        if (/Icon$|^Lucide/.test(k)) continue // lewati alias
        m.set(k.toLowerCase(), k)
    }
    return m
})()

function iconByWordInName(text) {
    for (const t of text.split(/[^a-z]+/)) {
        if (t.length >= 4 && NAME_INDEX.has(t)) return icons[NAME_INDEX.get(t)]
    }
    return null
}

/**
 * key = kode Operation Type, name = nama tampilan,
 * iconName = override dari backend (opsional), direction = 'CI' | 'CR' (opsional).
 */
export function autoCategoryIcon(key, name, iconName, direction) {
    let h = 0
    for (const ch of String(key || name || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0
    const bg = AUTO_COLORS[h % AUTO_COLORS.length]

    rememberIconName(key, iconName)
    const override = iconName || iconNameStore.get(key)
    const text = `${name || ''} ${key || ''}`.toLowerCase()

    const hit = KEYWORD_ICONS.find((k) => icons[k.icon] && k.words.some((w) => text.includes(w)))
    const fallback = direction === 'CR' ? icons.HandCoins || icons.Wallet : icons.Receipt

    const Icon =
        (override && icons[override]) || // 1. override backend
        (hit && icons[hit.icon]) || //      2. kata kunci
        iconByWordInName(text) || //        3. kata = nama ikon
        fallback //                          4. default arah

    if (!Icon) {
        const letter = (String(name || key || '?').trim()[0] || '?').toUpperCase()
        return { bg, letter }
    }

    return { bg, path: createElement(Icon, { color: 'white', size: 24, strokeWidth: 1.6 }) }
}