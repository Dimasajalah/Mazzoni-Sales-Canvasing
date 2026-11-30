// frontend/src/components/OrderBlockedDialog.jsx
// FDD 4.9 B08-B10: dialog "Order Belum Bisa Dibuat" bila ada Quote Line dengan Part yang belum terdaftar.
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { quoteCode } from '../lib/leadCode'

export default function OrderBlockedDialog({ lead, blocked, onClose }) {
  const nav = useNavigate()
  const q = blocked.quote
  const code = q.epicor_quote_num ? 'QUO-' + q.epicor_quote_num : quoteCode({ id: lead.id })

  return createPortal(
    <div className="wq-ov" role="dialog" aria-label="Order belum bisa dibuat" onClick={onClose}>
      <div className="wq-stack" onClick={(e) => e.stopPropagation()}>
        <div className="wq-modal">
          <div className="wq-mic">
            <i aria-hidden="true">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M12 9v4M12 17h.01" /><path d="M10.3 3.9L2.4 17.6A2 2 0 004.1 20.6h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" /></svg>
            </i>
          </div>
          <div className="wq-mt">Order Belum Bisa Dibuat</div>
          <div className="wq-ms">{lead?.business_name}</div>
          <div className="wq-ms">Dari Quotation {code} · Conclusion: Win</div>
          {blocked.lines.map((l) => (
            <div className="wq-warn" key={l.id}>
              <div className="wq-wl">Part is Required</div>
              <div className="wq-wr">
                <span className="wq-wp">{l.product?.part_num || l.description}</span>
                <span className="wq-wb">Belum dipilih</span>
              </div>
              <div className="wq-wd">
                {[l.product?.revision ? 'Ver ' + l.product.revision : null, l.product?.product_group ? String(l.product.product_group).toUpperCase() : null].filter(Boolean).join(' - ')}
              </div>
              <div className="wq-wd">{Number(l.qty_kg || 0).toLocaleString('id-ID')} Kg</div>
            </div>
          ))}
          <div className="wq-mh">Part Custom B2B ini belum terdaftar</div>
        </div>
        <button
          type="button"
          className="wq-mgo"
          onClick={() => { onClose(); nav('/quotes/' + q.id + '/resolve') }}
        >
          Pilih Part Sekarang
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
        </button>
      </div>
    </div>,
    document.querySelector('.lts-page') || document.body,
  )
}