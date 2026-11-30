// frontend/src/components/StockFilterSheet.jsx
// Figma "Filter Part" (bottom sheet di halaman Part On Hand): My Part, Package Size, Product Group,
// tombol Reset dan Terapkan Filter. Dibuka lewat openSheet('', <StockFilterSheet ... />).
import { useState } from 'react'
import '../styles/stock.css'

// gramasi_gr -> "10 g" / "10 Kg"
export const gramLabel = (g) => {
  const n = Number(g) || 0
  const f = (x) => x.toLocaleString('id-ID', { maximumFractionDigits: 2 })
  return n >= 1000 ? f(n / 1000) + ' Kg' : f(n) + ' g'
}

const Chev = ({ open }) => (
  <svg className={'stkf-chev' + (open ? ' open' : '')} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#D6CFC0" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M9 6l6 6-6 6" />
  </svg>
)

export default function StockFilterSheet({ value, options, onApply, onClose, onOpenSize, onOpenGroup }) {
  const [my, setMy] = useState(!!value?.my)
  const [sizes, setSizes] = useState(value?.sizes || [])
  const [groups, setGroups] = useState(value?.groups || [])
  const sizeSub = sizes.length ? sizes.length + ' dipilih: ' + [...sizes].sort((a, b) => a - b).map(gramLabel).join(', ') : 'Semua ukuran'
  const groupSub = groups.length ? groups.length + ' dipilih: ' + [...groups].sort().join(', ') : 'Semua kategori'

  return (
    <div className="stkf">
      <div className="stkf-head">
        <span className="stkf-title">Filter Part</span>
        <button type="button" className="stkf-x" aria-label="Tutup" onClick={() => onClose?.()}>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#6B7280" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M18 6L6 18M6 6l12 12" />
          </svg>
        </button>
      </div>

      <div className="stkf-row stkf-my">
        <b>My Part</b>
        <button type="button" role="switch" aria-checked={my} aria-label="My Part" className={'stkf-sw' + (my ? ' on' : '')} onClick={() => setMy((v) => !v)}>
          <i />
        </button>
      </div>

      <button type="button" className="stkf-row stkf-pick" onClick={() => onOpenSize?.({ my, sizes, groups })}>
        <span className="stkf-ic blue">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#1E4FD6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 8l-9-5-9 5 9 5z" />
            <path d="M3 8v8l9 5 9-5V8M12 13v8" />
          </svg>
        </span>
        <span className="stkf-t">
          <b>Package Size</b>
          <small className={sizes.length ? 'sel' : ''}>{sizeSub}</small>
        </span>
        <Chev open={false} />
      </button>
      <button type="button" className="stkf-row stkf-pick" onClick={() => onOpenGroup?.({ my, sizes, groups })}>
        <span className="stkf-ic orange">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#C9560F" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 3l9 5-9 5-9-5z" />
            <path d="M3 13l9 5 9-5" />
          </svg>
        </span>
        <span className="stkf-t">
          <b>Product Group</b>
          <small className={groups.length ? 'sel' : ''}>{groupSub}</small>
        </span>
        <Chev open={false} />
      </button>
      {open === 'group' ? (
        <div className="stkf-list">
          <label className="stkf-opt">
            <input type="radio" name="stkf-group" checked={group === ''} onChange={() => setGroup('')} />
            <span>Semua kategori</span>
          </label>
          {(options?.groups || []).map((g) => (
            <label key={g} className="stkf-opt">
              <input type="radio" name="stkf-group" checked={group === g} onChange={() => setGroup(g)} />
              <span>{g}</span>
            </label>
          ))}
        </div>
      ) : null}

      <div className="stkf-foot">
      <button type="button" className="stkf-reset" onClick={() => { setMy(false); setSizes([]); setGroups([]) }}>Reset</button>
        <button type="button" className="stkf-apply" onClick={() => onApply?.({ my, sizes, groups })}>Terapkan Filter</button>
      </div>
    </div>
  )
}