// frontend/src/components/JourneyQuoteCard.jsx
// Figma hal. 35: kartu "Quotation" di halaman task Create Quotation: nomor (10000 + id lead, sama dengan kode QUO di PDF),
// chip status, dan jumlah line. Mengetuk baris membuka Quotation. Belum ada Quotation: tombol buat Draft.
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { createQuote, getQuotes } from '../api'
import { useUi } from '../context/UiContext'
import { listOf } from '../lib/format'
import '../styles/journeytaskinfo.css'
import '../styles/jqfig.css'

const CHIP = {
  DRAFT: { bg: '#FFF7E0', fg: '#8A6D1A' },
  QUOTED: { bg: '#EEF2FF', fg: '#1E4FD6' },
  WON: { bg: '#EAF7EF', fg: '#1F8A4C' },
  LOST: { bg: '#FEECEE', fg: '#D1283F' },
}

const DocIcon = ({ size }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="#1E4FD6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z" />
    <path d="M14 3v5h5M9 13h6M9 17h6" />
  </svg>
)

export default function JourneyQuoteCard({ lead, onCreated, sendMode = false, winMode = false }) {
  const nav = useNavigate()
  const { showToast } = useUi()
  const [quote, setQuote] = useState(undefined) // undefined = memuat, null = belum ada
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const list = listOf(await getQuotes({ lead_id: lead.id }))
      setQuote(list[0] || null)
    } catch (e) {
      setQuote(null)
      showToast(e.message || 'Gagal memuat Quotation', { warn: true })
    }
  }, [lead.id, showToast])

  useEffect(() => { load() }, [load])

  const create = async () => {
    setBusy(true)
    try {
        setQuote(await createQuote({ lead_id: lead.id, customer_id: lead.customer_id ?? null }))
        showToast('Quotation dibuat')
        onCreated?.()
    } catch (e) {
      showToast(e?.message || 'Gagal membuat Quotation', { error: true })
    } finally {
      setBusy(false)
    }
  }

  // Tujuan sementara: halaman Quotation lama. Diganti ke halaman baru (Figma 33) setelah QuoteHeaderForm dikerjakan.
  const open = () => nav(`/quotes/${quote.id}`, { state: { leadId: lead.id, customerName: lead.business_name } })

  if (quote === undefined || (winMode && !quote)) return null
  const n = Number(quote?.lines_count ?? quote?.lines?.length ?? 0)
  const chip = CHIP[quote?.status] || CHIP.DRAFT

  return (
    <div className={`jq-card${sendMode || winMode ? ' jq-fig' : ''}`}>
      <div className="jq-title"><DocIcon size={14} />Quotation</div>
      {quote ? (
        <button type="button" className="jq-row" onClick={open}>
          <span className="jq-ico"><DocIcon size={17} /></span>
          <span className="jq-main">
            <span className="jq-no">
            {quote.epicor_quote_num ?? 10000 + Number(lead.id)}
              <span className="jq-chip" style={winMode ? (quote.status === 'LOST' ? { background: '#FFD9DE', color: '#D1283F' } : { background: '#BFE3CC', color: '#1F8A4C' }) : { background: chip.bg, color: chip.fg }}>{winMode ? (quote.status === 'LOST' ? 'Lose' : 'Win') : sendMode ? 'Send' : quote.status || 'DRAFT'}</span>
            </span>
            <span className="jq-sub">{n} Line{n === 1 ? '' : 's'}</span>
          </span>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#9FB3E0" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6" /></svg>
        </button>
      ) : (
        <button type="button" className="jq-row jq-empty" onClick={create} disabled={busy}>
          {busy ? 'Membuat…' : '+ Create Quotation'}
        </button>
      )}
    </div>
  )
}