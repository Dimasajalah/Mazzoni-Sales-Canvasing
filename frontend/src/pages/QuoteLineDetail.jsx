// frontend/src/pages/QuoteLineDetail.jsx
// Figma 09c (Line Detail): satu Line (QuoteDtl): identitas produk, konversi UOM, harga, diskon, tanggal, komentar, dan total.
// Juga dipakai sebagai layar peninjauan Line baru dari Add Line (/quotes/:id/lines/new?sample=… atau ?product=…).
import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { getApprovedSamples, getQuote, saveQuoteLines, searchQuoteProducts } from '../api'
import { NumInput } from '../components/NumInput'
import { Screen } from '../components/ui'
import { useUi } from '../context/UiContext'
import { useShortScrollThumb } from '../hooks/useShortScrollThumb'
import { useHideBottomNav } from '../lib/useHideBottomNav'
import { fmtIdr } from '../lib/money'
import '../styles/customerdetail.css'
import '../styles/taskpage.css'
import '../styles/journeytaskinfo.css'
import '../styles/quotedetail.css'
import '../styles/quotelinedetail.css'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const longD = (v) => {
  if (!v) return '—'
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v))
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(v)
  return Number.isNaN(d.getTime()) ? '—' : `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`
}
const nf = (v) => Number(v || 0).toLocaleString('id-ID')
const r2 = (v) => Math.round(Number(v || 0) * 100) / 100
const autoOf = (l) => {
  const g = Number(l.gramasi_gr)
  return g > 0 ? Math.round((Number(l.qty_kg) * 1000) / g) : 0
}

/** Identitas produk sebuah baris: product_id bila ada, dan tautan ke sample bila ada. */
const identityOf = (l) => ({
  ...(l.product_id ? { product_id: l.product_id } : {}),
  ...(l.product_sample_id ? { sample_id: l.product_sample_id } : {}),
})

/** Baris lain pada Quotation dikirim ulang apa adanya (termasuk Qty Converted yang pernah ditimpa dan komentarnya). */
function keepLine(l) {
  const out = {
    ...identityOf(l),
    qty_kg: Number(l.qty_kg),
    packaging_id: l.packaging_id ?? null,
    gramasi_gr: Number(l.gramasi_gr),
    unit_price: Number(l.unit_price),
    disc1_percent: Number(l.disc1_percent || 0),
    disc2_percent: Number(l.disc2_percent || 0),
    disc3_percent: Number(l.disc3_percent || 0),
    disc4_percent: Number(l.disc4_percent || 0),
    notes: l.notes ?? null,
    description: l.description || null,
    prod_code: l.prod_code || null,
  }
  if (Number(l.qty_pcs) !== autoOf(l)) out.qty_pcs = Number(l.qty_pcs)
  return out
}

const BLANK = { qty_pcs: 0, strata_percent: 0, disc1_percent: 0, disc2_percent: 0, disc3_percent: 0, disc4_percent: 0, notes: null }

function draftFromSample(s) {
  const registered = s.registered_product_id ?? null
  return {
    ...BLANK,
    id: 'new',
    product_id: registered,
    product_sample_id: s.id,
    description: s.description || s.part || '',
    qty_kg: null,
    gramasi_gr: s.package_size_gr ?? null,
    unit_price: s.registered_price === null || s.registered_price === undefined ? null : Number(s.registered_price),
    product: { part_num: s.part, revision: s.rev, product_group: s.product_group, epicor_part_num: registered ? 'REGISTERED' : null },
    source_followup: { number: s.followup_number, reason: 'Sample Cocok' },
  }
}

function draftFromProduct(p) {
  return {
    ...BLANK,
    id: 'new',
    product_id: p.id,
    product_sample_id: null,
    description: p.description || '',
    qty_kg: null,
    gramasi_gr: null,
    unit_price: p.price === null || p.price === undefined ? null : Number(p.price),
    product: { part_num: p.part_num, revision: p.revision, product_group: p.product_group, epicor_part_num: p.epicor_part_num, moq_kg: p.moq_kg },
    source_followup: null,
  }
}


/** Line Detail kosong (FDD 4.6 B09): Add membuka form tanpa produk; Part/Rev/Product Group diketik. */
function draftBlank() {
  return {
    ...BLANK,
    id: 'new',
    product_id: null,
    product_sample_id: null,
    description: '',
    qty_kg: null,
    gramasi_gr: null,
    unit_price: null,
    product: { part_num: '', revision: null, product_group: '', epicor_part_num: null },
    source_followup: null,
  }
}

/** Diskon berjenjang: strata dulu, lalu Disc 1-4; tiap kolom memotong sisa harga (sama dengan hitungan server). */
function netOf(gross, strata, discs) {
  let remaining = gross
    ;[strata, ...discs].forEach((p) => {
      if (p > 0) remaining -= (remaining * p) / 100
    })
  return r2(remaining)
}

/** Kotak harga dengan awalan Rp dan pemisah ribuan (Figma: "Rp  15.000"). */
function MoneyInput({ value, onChange, readOnly }) {
  const text = value === null || value === undefined ? '' : Number(value).toLocaleString('id-ID')
  return (
    <div className="qd-box qld-money">
      <span>Rp</span>
      <input
        inputMode="numeric"
        value={text}
        readOnly={readOnly}
        onChange={(e) => {
          const d = e.target.value.replace(/\D/g, '')
          onChange(d === '' ? null : Number(d))
        }}
      />
    </div>
  )
}

function UomSelect({ value, onChange, options, disabled }) {
  return (
    <select className="qd-box" value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  )
}

const KG_GR = [{ value: 'KG', label: 'Kg' }, { value: 'GR', label: 'Gr' }]
const GR_KG = [{ value: 'GR', label: 'Gr' }, { value: 'KG', label: 'Kg' }]
const PCS = [{ value: 'PCS', label: 'PCS' }]

function LineForm({ quote, line, index, isNew, closed, onSaved, showToast }) {
  const lines = quote.lines || []
  const product = line.product || {}
  // Part/Rev/Product Group hanya bisa diketik pada Line kosong; pada Line yang sudah punya produk, menunggu Part Resolve List (4.10).
  const typedNew = !line.product_id && !line.product_sample_id
  const idLocked = closed || !typedNew
  const gr0 = Number(line.gramasi_gr) || 0
  const kg0 = Number(line.qty_kg) || null
  const auto0 = autoOf(line)
  const pcs0 = Number(line.qty_pcs) !== auto0 ? Number(line.qty_pcs) : null
  const price0 = line.unit_price === null || line.unit_price === undefined ? null : Number(line.unit_price)
  const discs0 = [1, 2, 3, 4].map((i) => Number(line[`disc${i}_percent`]) || 0)

  const [qty, setQty] = useState(kg0)
  const [qtyUom, setQtyUom] = useState('KG')
  const [pack, setPack] = useState(gr0 || null)
  const [packUom, setPackUom] = useState('GR')
  const [pcsOverride, setPcsOverride] = useState(pcs0)
  const [price, setPrice] = useState(price0)
  const [discs, setDiscs] = useState(discs0)
  const [notes, setNotes] = useState(line.notes || '')
  // FDD 4.7 B01: Product Group = QuoteDtl.ProdCode (kode Epicor), dropdown dari daftar Product Group Epicor.
  const [group, setGroup] = useState(line.prod_code || '')
  const [groups, setGroups] = useState(line.prod_code ? [{ code: line.prod_code, description: '' }] : [])
  const [moq, setMoq] = useState(product.moq_kg != null ? Number(product.moq_kg) : null)
  const [moqUom, setMoqUom] = useState('KG')
  const [part, setPart] = useState(product.part_num || '')
  const [rev, setRev] = useState(product.revision != null ? String(product.revision) : '')
  const [desc] = useState(line.description || product.description || '')
  const [busy, setBusy] = useState(false)
  const { scrollRef, trackRef, thumbRef } = useShortScrollThumb(`line:${line.id}`)

  useEffect(() => {
    let alive = true
    searchQuoteProducts(quote.id, {})
      .then((res) => {
        if (!alive) return
        const list = Array.isArray(res?.prod_groups) ? res.prod_groups : []
        const cur = line.prod_code
        setGroups(cur && !list.some((g) => g.code === cur) ? [{ code: cur, description: '' }, ...list] : list)
      })
      .catch(() => { })
    return () => {
      alive = false
    }
  }, [quote.id, line.prod_code])

  const kg = qty === null ? null : qtyUom === 'GR' ? qty / 1000 : qty
  const grams = pack === null ? 0 : packUom === 'KG' ? pack * 1000 : pack
  const autoPcs = kg > 0 && grams > 0 ? Math.round((kg * 1000) / grams) : 0
  const pcs = pcsOverride ?? autoPcs
  const setDisc = (i, v) => setDiscs((d) => d.map((x, k) => (k === i ? v ?? 0 : x)))

  // FDD 4.7 B12: total per Line dihitung Epicor dan hanya dibaca (Ext Price, Less Discount, Total).
  const totalKg = r2(kg || 0)
  const totalGross = Number(line.epicor_ext_price || 0)
  const totalDisc = Math.abs(Number(line.epicor_less_discount || 0))
  const totalNet = Number(line.epicor_total_price || 0)
  // FDD 4.7 B13: Save aktif setelah Part dan Qty Order terisi.
  const canSave = part.trim() !== '' && kg > 0

  const save = async () => {
    // FDD 4.7 B13: hanya Part dan Qty Order yang wajib. Package Size boleh kosong; Unit Price terisi dari Price List Epicor (B08).
    if (!(kg > 0)) {
      showToast('Isi Qty Order', { warn: true })
      return
    }

    const typed = !line.product_id && !line.product_sample_id
    if (typed && !part.trim()) {
      showToast('Isi Part', { warn: true })
      return
    }

    const edited = {
      ...identityOf(line),
      ...(typed ? { part_num: part.trim(), ...(rev.trim() ? { revision: Number(rev) } : {}) } : {}),
      qty_kg: kg,
      packaging_id: grams === gr0 ? line.packaging_id ?? null : null,
      gramasi_gr: grams,
      unit_price: price ?? 0,
      disc1_percent: discs[0],
      disc2_percent: discs[1],
      disc3_percent: discs[2],
      disc4_percent: discs[3],
      notes: notes.trim() || null,
      description: desc.trim() || null,
      prod_code: group || null,
      ...(pcsOverride !== null && pcsOverride !== autoPcs ? { qty_pcs: pcsOverride } : {}),
    }
    const next = isNew ? [...lines.map(keepLine), edited] : lines.map((l, i) => (i === index ? edited : keepLine(l)))
    setBusy(true)
    try {
      await saveQuoteLines(quote.id, next)
      showToast(isNew ? 'Line ditambahkan' : 'Line tersimpan')
      onSaved()
    } catch (err) {
      showToast(err?.message || 'Gagal menyimpan Line', { error: true })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="cd-scroll" ref={scrollRef}>
        <div className="qd-card">
          <div className="qld-ct">Line Detail</div>
          <div className="qld-f">
            <span className="qd-lb">Product Group</span>
            <select className="qd-box" value={group} onChange={(e) => setGroup(e.target.value)} disabled={closed}>
              {!group ? <option value="">—</option> : null}
              {groups.map((g) => (
                <option key={g.code} value={g.code}>{g.description ? `${g.code} — ${g.description}` : g.code}</option>
              ))}
            </select>
          </div>
          <div className="qd-grid2 qld-f">
            <div><span className="qd-lb">MOQ</span><NumInput className="qd-box" value={moq} onChange={setMoq} readOnly={closed} /></div>
            <div><span className="qd-lb">UOM</span><UomSelect value={moqUom} onChange={setMoqUom} options={KG_GR} disabled={closed} /></div>
          </div>
          <div className="qd-grid2 qld-f">
            <div><span className="qd-lb">Part</span><input className="qd-box" value={part} onChange={(e) => setPart(e.target.value)} readOnly={idLocked} /></div>
            <div><span className="qd-lb">Rev</span><input className="qd-box" value={rev} onChange={(e) => setRev(e.target.value)} readOnly={idLocked} /></div>
          </div>
          <div className="qld-f">
            <span className="qd-lb">Description</span>
            <input className="qd-box" value={desc} readOnly />
          </div>
          <div className="qd-grid2 qld-f">
            <div><span className="qd-lb">Qty Order</span><NumInput className="qd-box" value={qty} onChange={setQty} readOnly={closed} /></div>
            <div><span className="qd-lb">UOM</span><UomSelect value={qtyUom} onChange={setQtyUom} options={KG_GR} disabled={closed} /></div>
          </div>
          <div className="qd-grid2 qld-f">
            <div>
              <span className="qd-lb">Qty Converted</span>
              <NumInput className="qd-box" value={pcs} onChange={(v) => setPcsOverride(v === null || v === autoPcs ? null : v)} readOnly={closed} />
            </div>
            <div><span className="qd-lb">UOM</span><UomSelect value="PCS" onChange={() => { }} options={PCS} disabled={closed} /></div>
          </div>
          <div className="qd-grid2 qld-f">
            <div><span className="qd-lb">Package Size</span><NumInput className="qd-box" value={pack} onChange={setPack} readOnly={closed} /></div>
            <div><span className="qd-lb">UOM</span><UomSelect value={packUom} onChange={setPackUom} options={GR_KG} disabled={closed} /></div>
          </div>
          <div className="qld-f">
            <span className="qd-lb">Unit Price</span>
            <MoneyInput value={price} onChange={setPrice} readOnly />
          </div>
        </div>

        <div className="qd-card">
          <div className="qd-ct">Line Discount</div>
          <div className="qld-disc">
            {discs.map((d, i) => (
              <div key={i}>
                <span className="qd-lb">{`Disc ${i + 1} (%)`}</span>
                <NumInput className="qd-box" value={d} onChange={(v) => setDisc(i, v)} readOnly={closed} />
              </div>
            ))}
          </div>
        </div>

        <div className="qd-card">
          <div className="qd-ct">Dates</div>
          <div className="qd-grid2">
            <div><span className="qd-lb">Need by</span><div className="qd-box sm ro">{longD(line.need_by_date)}</div></div>
            <div><span className="qd-lb">Ship by</span><div className="qd-box sm ro">{longD(line.ship_by_date)}</div></div>
          </div>
        </div>

        <div className="qd-cm">
          <span className="qd-lb">Comment Quote/Order</span>
          <textarea
            className="qd-text"
            rows={3}
            maxLength={2000}
            placeholder="What was introduced, prospect's initial reaction, etc."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            readOnly={closed}
          />
        </div>

        <div className="qd-tot">
          <div className="qd-tr"><span>Total Qty</span><span>{nf(totalKg)} Kg</span></div>
          <div className="qd-tr"><span>Total Gross</span><span>{fmtIdr(totalGross)}</span></div>
          <div className="qd-tr"><span>Total Disc</span><span>− {fmtIdr(totalDisc)}</span></div>
          <div className="qd-td" />
          <div className="qd-tr big"><span>Total</span><span>{fmtIdr(totalNet)}</span></div>
        </div>
      </div>

      <div className="lts-track" ref={trackRef} aria-hidden="true"><i className="lts-thumb" ref={thumbRef} /></div>
      <div className="qld-savebar">
      <button type="button" className="qld-save" onClick={save} disabled={busy || closed || !canSave}>
          {busy ? 'Menyimpan…' : 'Save'}
        </button>
      </div>
    </>
  )
}

export default function QuoteLineDetail() {
  useHideBottomNav()
  const { id, lineId } = useParams()
  const isNew = lineId === undefined
  const [params] = useSearchParams()
  const sampleParam = params.get('sample')
  const productParam = params.get('product')
  const loc = useLocation()
  const nav = useNavigate()
  const { showToast } = useUi()
  const [quote, setQuote] = useState(null)
  const [draft, setDraft] = useState(null)
  const [problem, setProblem] = useState(null)
  const [loadState, setLoadState] = useState('loading') // loading | ready | missing

  useEffect(() => {
    let alive = true
      ; (async () => {
        try {
          const q = await getQuote(id)
          let d = null
          let why = null
          if (q && isNew) {
            if (sampleParam) {
              const list = await getApprovedSamples(id)
              const s = (Array.isArray(list) ? list : list?.data || []).find((x) => String(x.id) === String(sampleParam))
              if (!s) why = 'Sample yang disetujui tidak ditemukan.'
              else if (s.used_on_line) why = `Sample ini sudah dipakai di Line ${s.used_on_line}.`
              else d = draftFromSample(s)
            } else if (productParam) {
              const res = await searchQuoteProducts(id, { id: productParam })
              const p = (res?.products || [])[0]
              if (!p) why = 'Produk tidak ditemukan.'
              else d = draftFromProduct(p)
            } else {
              d = draftBlank()
            }
          }
          if (alive) {
            setQuote(q)
            setDraft(d)
            setProblem(why)
            setLoadState(q ? 'ready' : 'missing')
          }
        } catch (e) {
          if (alive) {
            showToast(e.message || 'Gagal memuat Quotation', { warn: true })
            setLoadState('missing')
          }
        }
      })()
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, lineId, sampleParam, productParam])

  const lines = quote?.lines || []
  const existingIndex = isNew ? -1 : lines.findIndex((l) => String(l.id) === String(lineId))
  const line = isNew ? draft : existingIndex >= 0 ? lines[existingIndex] : null
  const index = isNew ? lines.length : existingIndex
  const closed = Boolean(quote) && ['WON', 'LOST'].includes(quote.status)

  const backToList = () => nav(`/quotes/${id}/lines`, { state: loc.state, replace: true })

  return (
    <Screen noNav className="cd-page lts-page qd-page qld-page">
      <div className="topbar cd-top qd-top">
        <button type="button" className="back" aria-label="Kembali" onClick={() => nav(-1)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>
        <div className="tt" style={{ flex: 1, minWidth: 0 }}>
          <div>{line ? `Line ${index + 1}` : 'Line'}</div>
        </div>
      </div>

      {loadState === 'loading' ? (
        <div className="loading-center">Memuat…</div>
      ) : !line ? (
        <div className="tp-empty">{problem || 'Line tidak ditemukan.'}</div>
      ) : (
        <LineForm
          key={isNew ? `new-${sampleParam || productParam}` : line.id}
          quote={quote}
          line={line}
          index={index}
          isNew={isNew}
          closed={closed}
          onSaved={backToList}
          showToast={showToast}
        />
      )}
    </Screen>
  )
}