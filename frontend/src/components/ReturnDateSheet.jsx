//frontend/src/components/ReturnDateSheet.jsx
import { useState } from 'react'

const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
// Urutan sesuai template: Minggu, Senin, Selasa, Rabu, Kamis, Jumat, Sabtu
const WEEKDAYS = ['M', 'S', 'S', 'R', 'K', 'J', 'S']

const pad = (n) => String(n).padStart(2, '0')
export const toYmd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

// value: 'YYYY-MM-DD' atau ''. onApply(value) dipanggil saat Terapkan; onClose menutup sheet.
export default function ReturnDateSheet({ value, onApply, onClose }) {
  const start = value ? new Date(`${value}T00:00:00`) : new Date()
  const [view, setView] = useState(new Date(start.getFullYear(), start.getMonth(), 1))
  const [sel, setSel] = useState(value || '')

  const y = view.getFullYear()
  const m = view.getMonth()
  const lead = view.getDay()
  const total = Math.ceil((lead + new Date(y, m + 1, 0).getDate()) / 7) * 7
  const cells = Array.from({ length: total }, (_, i) => new Date(y, m, 1 - lead + i))

  const move = (delta) => setView(new Date(y, m + delta, 1))

  return (
    <div className="rtd">
      <div className="rtd-head">
        <span className="rtd-title">Pilih Tanggal</span>
        <button type="button" className="rtd-x" aria-label="Tutup" onClick={onClose}>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>

      <div className="rtd-nav">
        <button type="button" className="rtd-arrow" aria-label="Bulan sebelumnya" onClick={() => move(-1)}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>
        <span className="rtd-month">{MONTHS[m]} {y}</span>
        <button type="button" className="rtd-arrow" aria-label="Bulan berikutnya" onClick={() => move(1)}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 6l6 6-6 6" />
          </svg>
        </button>
      </div>

      <div className="rtd-grid">
        {WEEKDAYS.map((w, i) => (
          <span key={`w${i}`} className="rtd-wd">{w}</span>
        ))}
        {cells.map((d) => {
          const key = toYmd(d)
          const other = d.getMonth() !== m
          const on = key === sel
          return (
            <button
              key={key}
              type="button"
              disabled={other}
              className={`rtd-day${other ? ' other' : ''}${on ? ' on' : ''}`}
              onClick={() => setSel(key)}
            >
              {d.getDate()}
            </button>
          )
        })}
      </div>

      <div className="rtd-actions">
        <button type="button" className="rtd-reset" onClick={() => setSel('')}>Reset</button>
        <button type="button" className="rtd-apply" onClick={() => onApply(sel)}>Terapkan</button>
      </div>
    </div>
  )
}