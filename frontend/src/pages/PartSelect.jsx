// frontend/src/pages/PartSelect.jsx
// Figma 09o (Part Resolve List 2): pilih Part terdaftar Epicor untuk satu Line Quote.
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Screen } from '../components/ui'
import { useUi } from '../context/UiContext'
import { useShortScrollThumb } from '../hooks/useShortScrollThumb'
import { useHideBottomNav } from '../lib/useHideBottomNav'
import { bindQuoteLinePart, getQuote, getQuoteEpicorParts } from '../api'
import '../styles/customerdetail.css'
import '../styles/taskpage.css'
import '../styles/quotedetail.css'
import '../styles/partresolve.css'
import '../styles/partselect.css'

const Check = ({ c = '#fff', s = 11 }) => (
  <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6L9 17l-5-5" /></svg>
)

export default function PartSelect() {
  useHideBottomNav()
  const { id, lineId } = useParams()
  const nav = useNavigate()
  const { showToast } = useUi()
  const [quote, setQuote] = useState(null)
  const [products, setProducts] = useState([])
  const [groups, setGroups] = useState([])
  const [group, setGroup] = useState('')
  const [applied, setApplied] = useState('')
  const [picked, setPicked] = useState(null)
  const [busy, setBusy] = useState(false)
  const [searching, setSearching] = useState(false)
  const [state, setState] = useState('loading') // loading | ready | missing
  const { scrollRef, trackRef, thumbRef } = useShortScrollThumb(`${state}:${applied}:${products.length}`)

  useEffect(() => {
    let alive = true
      ; (async () => {
        try {
          const [q, res] = await Promise.all([getQuote(id), getQuoteEpicorParts(id, '')])
          if (!alive) return
          setQuote(q)
          setProducts(Array.isArray(res?.parts) ? res.parts : [])
          setGroups(Array.isArray(res?.groups) ? res.groups : [])
          setState(q ? 'ready' : 'missing')
        } catch (e) {
          if (alive) {
            showToast(e.message || 'Gagal memuat data', { warn: true })
            setState('missing')
          }
        }
      })()
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])


  const search = async () => {
    setSearching(true)
    try {
      const res = await getQuoteEpicorParts(id, group)
      setProducts(Array.isArray(res?.parts) ? res.parts : [])
      setApplied(group)
      setPicked(null)
    } catch (e) {
      showToast(e?.message || 'Gagal mencari Part', { warn: true })
    } finally {
      setSearching(false)
    }
  }

  const lines = quote?.lines || []
  const idx = lines.findIndex((l) => String(l.id) === String(lineId))
  const line = idx >= 0 ? lines[idx] : null
  const shown = products
  const unreg = Boolean(line) && !line.product?.epicor_part_num

  const goBack = () => (window.history.state?.idx > 0 ? nav(-1) : nav(`/quotes/${id}/resolve`, { replace: true }))

  const choose = async () => {
    if (!picked) {
      showToast('Pilih Part dulu', { warn: true })
      return
    }
    setBusy(true)
    try {
      await bindQuoteLinePart(id, lineId, picked)
      showToast('Part dipilih')
      goBack()
    } catch (e) {
      showToast(e?.message || 'Gagal memilih Part', { error: true })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen noNav className="cd-page lts-page qd-page prl-page ps-page">
      <div className="topbar cd-top qd-top">
        <button type="button" className="back" aria-label="Kembali" onClick={goBack}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
        </button>
        <div className="tt" style={{ flex: 1, minWidth: 0 }}>
          <div>{line ? `Line ${idx + 1}` : 'Line'}</div>
          <div className="tt-sub">{line?.product?.part_num || ''}</div>
        </div>
      </div>

      <div className="cd-scroll" ref={scrollRef}>
        {state === 'loading' ? (
          <div className="loading-center">Memuat…</div>
        ) : !line ? (
          <div className="muted">Line tidak ditemukan</div>
        ) : (
          <>
            {unreg && (
              <div className="qd-reg">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#8A6D1A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 9v4M12 17h.01" /><path d="M10.3 3.9L2.4 17.6A2 2 0 004.1 20.6h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" /></svg>
                You Must Register the Part in Quote Line
              </div>
            )}

            <div className="ps-bar">
              <div className="ps-selw">
                <select className={`ps-sel${group ? '' : ' ph'}`} value={group} onChange={(e) => setGroup(e.target.value)}>
                  <option value="">Product Group</option>
                  {groups.map((g) => <option key={g.code} value={g.code}>{g.code + ' - ' + g.description}</option>)}
                </select>
                <svg width="13" height="13" viewBox="0 0 13 13" fill="none" stroke="#6B7280" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3.25 4.88L6.5 8.13L9.75 4.88" /></svg>
              </div>
              <button type="button" className="ps-go" aria-label="Cari" onClick={search} disabled={searching}>
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="#9C9487" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="6" cy="6" r="4.6" /><path d="M9.6 9.6L12.6 12.6" /></svg>
              </button>
            </div>

            <div className="ps-count">{shown.length} Results</div>

            {shown.map((p) => {
              const on = picked === p.part_num
              return (
                <button key={p.part_num} type="button" className={'ps-row' + (on ? ' on' : '')} onClick={() => setPicked(p.part_num)}>
                  <span className="ps-dot">{on && <Check />}</span>
                  <span className="ps-main">
                    <span className="ps-code">{p.part_num}</span>
                    <span className="ps-desc">{p.description}</span>
                  </span>
                  {on && <Check c="#1E4FD6" s={15} />}
                </button>
              )
            })}

            {!shown.length && <div className="ps-empty">Belum ada Part terdaftar di Epicor</div>}

            <div className="ps-foot">
              Part nggak ketemu? Minta tim Produksi/Master Data daftarin dulu part<br />
              barunya di Epicor, nggak bisa daftar baru langsung dari sini :(
            </div>
          </>
        )}
      </div>

      <div className="lts-track" ref={trackRef} aria-hidden="true"><i className="lts-thumb" ref={thumbRef} /></div>
      <div className="qld-savebar">
        <button type="button" className="ps-select" onClick={choose} disabled={busy || !line}>
          {busy ? 'Menyimpan…' : 'Select Part'}
        </button>
      </div>
    </Screen>
  )
}