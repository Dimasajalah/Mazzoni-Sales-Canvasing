// frontend/src/pages/PartResolveList.jsx
// Figma 09o (Part Resolve List 1 dan 4): daftar Line Quote dengan status Part, lalu Create Order bila semua line terdaftar.
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate, useParams } from 'react-router-dom'
import { createEpicorOrder, getQuote } from '../api'
import { Screen } from '../components/ui'
import { useUi } from '../context/UiContext'
import { useShortScrollThumb } from '../hooks/useShortScrollThumb'
import { quoteNo } from '../lib/leadCode'
import { fmtIdr } from '../lib/money'
import { useHideBottomNav } from '../lib/useHideBottomNav'
import '../styles/customerdetail.css'
import '../styles/taskpage.css'
import '../styles/quotedetail.css'
import '../styles/partresolve.css'

const subOf = (l) => {
  const p = l.product || {}
  return [p.revision ? `Ver ${p.revision}` : null, p.product_group ? String(p.product_group).toUpperCase() : null]
    .filter(Boolean)
    .join(' - ')
}

const orderNoOf = (o) => o?.order_number ?? o?.so_number ?? o?.number ?? '—'

const Tick = ({ c = '#1F8A4C', s = 13, w = 2.6 }) => (
  <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6L9 17l-5-5" /></svg>
)

export default function PartResolveList() {
  useHideBottomNav()
  const { id } = useParams()
  const nav = useNavigate()
  const { showToast } = useUi()
  const [quote, setQuote] = useState(null)
  const [state, setState] = useState('loading') // loading | ready | missing
  const [ordering, setOrdering] = useState(false)
  const [done, setDone] = useState(null)
  const { scrollRef, trackRef, thumbRef } = useShortScrollThumb(`${state}:${quote?.id}`)

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const q = await getQuote(id)
        if (!alive) return
        setQuote(q)
        setState(q ? 'ready' : 'missing')
      } catch (e) {
        if (alive) {
          showToast(e.message || 'Gagal memuat Quotation', { warn: true })
          setState('missing')
        }
      }
    })()
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const lines = quote?.lines || []
  const unreg = lines.filter((l) => l.product && !l.product.epicor_part_num).length
  const allOk = lines.length > 0 && unreg === 0
  const code = quote ? quoteNo(quote) : ''
  const who = quote?.customer?.name || quote?.lead?.business_name || ''

  const createOrder = async () => {
    if (quote.order?.id) {
      nav(`/orders/${quote.order.id}`, { replace: true })
      return
    }
    setOrdering(true)
    try {
      const res = await createEpicorOrder(quote.id)
      const order = res?.order ?? res
      setDone({ order, total: Number(order?.total ?? 0) })
    } catch (e) {
      showToast(e?.message || 'Gagal membuat Sales Order', { error: true })
    } finally {
      setOrdering(false)
    }
  }

  const orderNo = orderNoOf(done?.order)

  return (
    <Screen noNav className="cd-page lts-page qd-page prl-page">
      <div className="topbar cd-top qd-top">
        <button type="button" className="back" aria-label="Kembali" onClick={() => nav(-1)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
        </button>
        <div className="tt" style={{ flex: 1, minWidth: 0 }}>
          <div>Select Part</div>
          <div className="tt-sub">{quote ? [code, who].filter(Boolean).join(' · ') : ''}</div>
        </div>
      </div>

      <div className="cd-scroll" ref={scrollRef}>
        {state === 'loading' ? (
          <div className="loading-center">Memuat…</div>
        ) : state === 'missing' ? (
          <div className="muted">Quotation tidak ditemukan</div>
        ) : (
          <>
            {unreg > 0 && (
              <div className="qd-reg">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#8A6D1A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 9v4M12 17h.01" /><path d="M10.3 3.9L2.4 17.6A2 2 0 004.1 20.6h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" /></svg>
                You Must Register the Part in Quote Line
              </div>
            )}
            {allOk && (
              <div className="qd-reg ok">
                <Tick s={13} />
                GREAT! Create Order Now...
              </div>
            )}
            <div className="prl-lb">Lines ({lines.length})</div>
            <div className="prl-card">
              {lines.map((l, i) => {
                const ok = Boolean(l.product?.epicor_part_num)
                return (
                  <button
                    key={l.id ?? i}
                    type="button"
                    className="prl-row"
                    onClick={() => nav(`/quotes/${id}/resolve/${l.id}`)}
                  >
                    <span className="prl-no">{i + 1}</span>
                    <span className="prl-main">
                      <span className="prl-part">{l.product?.part_num || l.description}</span>
                      <span className="prl-sub">{subOf(l)}</span>
                    </span>
                    {ok ? (
                      <span className="prl-okq"><Tick /></span>
                    ) : (
                      <span className="prl-chip">Belum dipilih</span>
                    )}
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#D6CFC0" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6" /></svg>
                  </button>
                )
              })}
            </div>
          </>
        )}
      </div>

      <div className="lts-track" ref={trackRef} aria-hidden="true"><i className="lts-thumb" ref={thumbRef} /></div>
      <div className="qld-savebar">
        <button type="button" className="prl-order" disabled={!allOk || ordering} onClick={createOrder}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
          {ordering ? 'Membuat Order…' : 'Create Order'}
        </button>
      </div>

      {done && createPortal(
        <div className="prl-ov" role="dialog" aria-label="Sales Order berhasil dibuat">
          <div className="prl-modal">
            <div className="prl-okc"><i><Tick c="#fff" s={27} w={3.4} /></i></div>
            <div className="prl-mt">Sales Order Berhasil Dibuat</div>
            <div className="prl-ms">{who}</div>
            <div className="prl-ms">Dari Quotation {code} · Conclusion: Win</div>
            <div className="prl-nobox">
              <span>Nomor Sales Order</span>
              <b>{orderNo}</b>
            </div>
            <div className="prl-tot">
              <span>Total Sales Order</span>
              <span>{fmtIdr(done.total)}</span>
            </div>
          </div>
          <button
            type="button"
            className="prl-view"
            onClick={() => (done.order?.id
              ? nav(`/orders/${done.order.id}`, { replace: true })
              : done.order?.order_number
                ? nav(`/orders/epicor/${done.order.order_number}`, { replace: true })
                : showToast('Detail Sales Order tidak ditemukan', { warn: true }))}
          >
            Lihat Sales Order {orderNo}
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
          </button>
          <button type="button" className="prl-home" onClick={() => nav('/journey', { state: { chip: 'DISTRIBUTION' }, replace: true })}>Kembali ke Home</button>
        </div>,
        document.querySelector('.lts-page') || document.body,
      )}
    </Screen>
  )
}