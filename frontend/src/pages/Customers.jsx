// frontend/src/pages/Customers.jsx
// Mengikuti template Figma "03 Customers" murni: topbar standar, search selalu tampil,
// tombol Filter (sheet multi-pilih status) + Sort (sheet urutan), bagian "Recently Added",
// grouping berdasarkan huruf awal nama, badge status berwarna per kartu, FAB tambah.
import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { getCustomerActivityDates, getCustomers, getLeads, getVisits, openLeadProfile } from '../api'
import { Screen } from '../components/ui'
import { Sidebar } from '../components/Sidebar'
import { useAuth } from '../context/AuthContext'
import { useUi } from '../context/UiContext'
import { listOf } from '../lib/format'
import '../styles/customers.css'

const STAGES = [
  ['PROSPEK', 'Prospect'],
  ['BRAND_AWARENESS', 'Brand Awareness'],
  ['SAMPLING', 'Sampling'],
  ['QUOTATION', 'Quotation'],
  ['WIN', 'Win'],
  ['LOSE', 'Lose'],
  ['DISTRIBUTION', 'Distribution'],
]

const STATUS_BADGE = {
  PROSPEK: { label: 'Prospect', bg: '#F1ECDF', color: '#6B5E4C' },
  BRAND_AWARENESS: { label: 'Brand Awareness', bg: '#FFF3E0', color: '#C9560F' },
  SAMPLING: { label: 'Sampling', bg: '#FFF7E0', color: '#8A6D1A' },
  QUOTATION: { label: 'Quotation', bg: '#EEF2FF', color: '#1E4FD6' },
  WIN: { label: 'Win', bg: '#EAF7EF', color: '#1F8A4C' },
  DISTRIBUTION: { label: 'Distribution', bg: '#0D9488', color: '#FFFFFF' },
  LOSE: { label: 'Lose', bg: '#FBE0E4', color: '#A81B30' },
}

function Chevron() {
  return (
    <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="#D6CFC0" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 6l6 6-6 6" />
    </svg>
  )
}

export default function Customers() {
  const nav = useNavigate()
  const loc = useLocation()
  const { user, logout } = useAuth()
  const { showToast, openSheet, closeSheet } = useUi()
  const [leads, setLeads] = useState([])
  const [customers, setCustomers] = useState([])
  const [visits, setVisits] = useState([])
  const [loading, setLoading] = useState(true)
  const [q, setQ] = useState(() => { try { return sessionStorage.getItem('cu_q') || '' } catch { return '' } })
  const FILTER_KEY = 'cu_filter_v1'
  const loadSavedFilter = () => {
    try {
      const raw = localStorage.getItem(FILTER_KEY)
      return raw ? JSON.parse(raw) : {}
    } catch {
      return {}
    }
  }
  const saved = loadSavedFilter()
  const [filterStages, setFilterStages] = useState(saved.filterStages || [])
  const [filterGroups, setFilterGroups] = useState(saved.filterGroups || [])
  const [myCustomersOnly, setMyCustomersOnly] = useState(saved.myCustomersOnly ?? true)
  const [sortMode, setSortMode] = useState(() => { try { return sessionStorage.getItem('cu_sort') || 'name' } catch { return 'name' } })
  const [activityDates, setActivityDates] = useState({ quotes_by_customer: {}, quotes_by_lead: {}, orders_by_customer: {} })
  const [sidebarOpen, setSidebarOpen] = useState(false)

  const load = () => {
    setLoading(true)
    const safe = (p) => p.catch((e) => { showToast(e.message || 'Gagal memuat data', { warn: true }); return null })
    Promise.all([safe(getLeads({ per_page: 100 })), safe(getCustomers({ per_page: 500 }))])
      .then(([l, c]) => {
        setLeads(listOf(l))
        setCustomers(listOf(c))
        setLoading(false)
        return Promise.all([getVisits({ per_page: 100 }), safe(getCustomerActivityDates())])
      })
      .then(([v, ad]) => {
        if (v) setVisits(listOf(v))
        if (ad) setActivityDates(ad)
      })
      .catch(() => setLoading(false))
  }

  useEffect(() => { load() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    try {
      localStorage.setItem(FILTER_KEY, JSON.stringify({ filterStages, filterGroups, myCustomersOnly }))
    } catch { /* abaikan kalau storage penuh/diblokir */ }
  }, [filterStages, filterGroups, myCustomersOnly])


  useEffect(() => {
    try { sessionStorage.setItem('cu_q', q); sessionStorage.setItem('cu_sort', sortMode) } catch { /* abaikan */ }
  }, [q, sortMode])

  const [pendingOpenFilter, setPendingOpenFilter] = useState(false)

  useEffect(() => {
    if (loc.state?.filterStages !== undefined) {
      setFilterStages(loc.state.filterStages)
      if (loc.state.filterGroups !== undefined) setFilterGroups(loc.state.filterGroups)
      if (loc.state.openFilter) setPendingOpenFilter(true)
      nav(loc.pathname, { replace: true, state: {} })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loc.state])

  useEffect(() => {
    if (pendingOpenFilter) {
      openFilterSheet()
      setPendingOpenFilter(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingOpenFilter, filterStages, filterGroups])

  const lastVisit = useMemo(() => {
    const m = {}
    visits.forEach((v) => {
      if (v.lead_id && !m[`l${v.lead_id}`]) m[`l${v.lead_id}`] = v.checkin_at
      if (v.customer_id && !m[`c${v.customer_id}`]) m[`c${v.customer_id}`] = v.checkin_at
    })
    return m
  }, [visits])

  const items = useMemo(() => {
    const linked = new Set(leads.map((l) => l.customer_id).filter(Boolean))
    const latest = (a, b) => (a && b ? (new Date(a) > new Date(b) ? a : b) : a || b || null)
    const fromLeads = leads.map((l) => ({
      key: `l${l.id}`,
      kind: 'lead',
      id: l.id,
      customerId: l.customer_id || null,
      code: l.customer_code || null,
      name: l.business_name || '',
      meta: [[l.city, l.province].filter(Boolean).join(', '), l.business_type].filter(Boolean).join(' · '),
      rawGroup: l.business_type || null,
      rawCity: l.city || null,
      rawState: l.province || null,
      rawPostal: null,
      rawQuoteDate: activityDates.quotes_by_lead?.[l.id] || (l.customer_id ? activityDates.quotes_by_customer?.[l.customer_id] : null) || null,
      rawOrderDate: l.customer_id ? (activityDates.orders_by_customer?.[l.customer_id] || null) : null,
      stage: !l.status_customer || l.status_customer === 'LEAD' ? 'PROSPEK' : l.status_customer,
      registered: l.register_date || null,
      lastVisit: latest(lastVisit[`l${l.id}`], l.customer_id ? lastVisit[`c${l.customer_id}`] : null),
    }))
    const customerOnly = customers
      .filter((c) => !linked.has(c.id))
      .map((c) => ({
        key: `c${c.id}`,
        kind: 'customer',
        id: c.id,
        customerId: c.id,
        code: c.customer_code || null,
        name: c.name || '',
        meta: [[c.city, c.province].filter(Boolean).join(', '), c.customer_group || c.grade].filter(Boolean).join(' · '),
        rawGroup: c.customer_group || c.grade || null,
        rawCity: c.city || null,
        rawState: c.province || null,
        rawPostal: c.postal_code || null,
        rawQuoteDate: activityDates.quotes_by_customer?.[c.id] || null,
        rawOrderDate: activityDates.orders_by_customer?.[c.id] || null,
        stage: 'DISTRIBUTION',
        registered: null,
        lastVisit: lastVisit[`c${c.id}`] || null,
      }))
    return [...fromLeads, ...customerOnly]
  }, [leads, customers, lastVisit, activityDates])

  const customerGroups = useMemo(
    () => [...new Set(items.map((i) => i.rawGroup).filter(Boolean))].sort(),
    [items],
  )

  const needle = q.trim().toLowerCase()
  const filtered = items
    .filter((i) => !needle || i.name.toLowerCase().includes(needle))
    .filter((i) => !filterStages.length || filterStages.includes(i.stage))
    .filter((i) => !filterGroups.length || filterGroups.includes(i.rawGroup))

  const isRecent = (it) => {
    if (!it.registered) return false
    const hours = (Date.now() - new Date(it.registered).getTime()) / 3600000
    return hours >= 0 && hours <= 48
  }

  // Dugaan: template tidak menunjukkan berapa banyak maksimal item di "Recently Added" —
  // dibatasi 5 terbaru di sini supaya tidak menelan seluruh daftar saat banyak data baru sekaligus.
  const recentItems = sortMode === 'name'
    ? [...filtered].filter(isRecent).sort((a, b) => (b.registered || '').localeCompare(a.registered || '')).slice(0, 5)
    : []
  const recentKeys = new Set(recentItems.map((i) => i.key))
  const restItems = sortMode === 'name' ? filtered.filter((i) => !recentKeys.has(i.key)) : filtered

  const alphaGroups = useMemo(() => {
    if (sortMode !== 'name') return []
    const byLetter = {}
    restItems.forEach((it) => {
      const letter = (it.name.trim()[0] || '#').toUpperCase()
      byLetter[letter] = byLetter[letter] || []
      byLetter[letter].push(it)
    })
    return Object.keys(byLetter).sort().map((letter) => ({
      letter,
      rows: byLetter[letter].sort((a, b) => a.name.localeCompare(b.name)),
    }))
  }, [restItems, sortMode])

  const cmpText = (a, b, field) => (a[field] || '').localeCompare(b[field] || '', 'id', { sensitivity: 'base' }) || a.name.localeCompare(b.name)

  const flatSorted = ['id', 'city', 'state', 'postal', 'quote_date', 'order_date'].includes(sortMode)
    ? [...filtered].sort((a, b) => {
      if (sortMode === 'id') return cmpText(a, b, 'code')
      if (sortMode === 'city') return cmpText(a, b, 'rawCity')
      if (sortMode === 'state') return cmpText(a, b, 'rawState')
      if (sortMode === 'postal') return cmpText(a, b, 'rawPostal')
      if (sortMode === 'quote_date') return (b.rawQuoteDate || '').localeCompare(a.rawQuoteDate || '') || a.name.localeCompare(b.name)
      if (sortMode === 'order_date') return (b.rawOrderDate || '').localeCompare(a.rawOrderDate || '') || a.name.localeCompare(b.name)
      return 0
    })
    : []

  const openCard = (it) => nav('/checkin', { state: it.kind === 'lead' ? { leadId: it.id } : { customerId: it.id } })

  const toggleFilterStage = (k) => setFilterStages((prev) => prev.includes(k) ? prev.filter((s) => s !== k) : [...prev, k])

  const toggleFilterGroup = (g) => setFilterGroups((prev) => prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g])

  const STAGE_DOT = {
    PROSPEK: '#9C9487', BRAND_AWARENESS: '#C9560F', SAMPLING: '#8A6D1A',
    QUOTATION: '#1E4FD6', WIN: '#1F8A4C', LOSE: '#D1283F', DISTRIBUTION: '#0D9488',
  }
  const STAGE_DISPLAY = { DISTRIBUTION: 'Customer' }
  const STAGE_SUB = { DISTRIBUTION: 'Sudah Win, aktif repeat order (Distribution)' }

  const openFilterSheet = () => {
    const journeySummary = filterStages.length
      ? `${filterStages.length} dipilih: ${filterStages.map((k) => STAGES.find(([sk]) => sk === k)?.[1]).join(', ')}`
      : 'Semua tahap'
    const groupSummary = filterGroups.length ? `${filterGroups.length} dipilih: ${filterGroups.join(', ')}` : 'Semua kategori'

    openSheet('Filter Customer', (
      <div className="cu-filter-sheet-wrap">
        <button type="button" className="cu-filter-close" aria-label="Tutup" onClick={closeSheet}>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#6B7280" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
        </button>
        <div className="cu-filter-sheet">
          <label className="cu-filter-toggle-row">
            <span>My Customers</span>
            <span className={`cu-switch${myCustomersOnly ? ' on' : ''}`} onClick={() => setMyCustomersOnly((v) => !v)}>
              <i />
            </span>
          </label>

          <div className={`cu-filter-row${filterStages.length ? ' has-selection' : ''}`} onClick={() => { closeSheet(); nav('/customers/filter/journey', { state: { filterStages } }) }} role="button" tabIndex={0}>
            <div>
              <div className="cu-filter-row-t">Journey</div>
              <div className={`cu-filter-row-s${filterStages.length ? ' active' : ''}`}>{journeySummary}</div>
            </div>
            <Chevron />
          </div>
          <div className={`cu-filter-row${filterGroups.length ? ' has-selection' : ''}`} onClick={() => { closeSheet(); nav('/customers/filter/group', { state: { filterGroups } }) }} role="button" tabIndex={0}>
            <div>
              <div className="cu-filter-row-t">Customer Group</div>
              <div className={`cu-filter-row-s${filterGroups.length ? ' active' : ''}`}>{groupSummary}</div>
            </div>
            <Chevron />
          </div>
          <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
            <button type="button" className="cu-filter-reset" onClick={() => { setFilterStages([]); setFilterGroups([]) }}>Reset</button>
            <button type="button" className="btn" style={{ flex: 2 }} onClick={closeSheet}>Terapkan Filter</button>
          </div>
        </div>
      </div>
    ))
  }

  const SORT_OPTIONS = [
    ['name', 'Name', true],
    ['id', 'ID', true],
    ['city', 'City', true],
    ['state', 'State', true],
    ['postal', 'Postal Code', true],
    ['quote_date', 'Last Quote Date', true],
    ['order_date', 'Last Order Date', true],
  ]

  const openSortSheet = () => {
    openSheet('', (
      <div className="cu-sort-sheet">
        <div className="cu-sort-head">
          <div className="cu-sort-h">Urutkan Berdasarkan</div>
          <button type="button" className="cu-filter-close" aria-label="Tutup" onClick={closeSheet}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#6B7280" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
          </button>
        </div>
        {SORT_OPTIONS.map(([k, label, available]) => (
          <button
            key={k}
            type="button"
            className="cu-sort-item"
            disabled={!available}
            onClick={() => {
              if (!available) { showToast('Fitur ini segera hadir', { warn: true }); return }
              setSortMode(k)
              closeSheet()
            }}
          >
            <span>{label}</span>
            {sortMode === k && (
              <svg width="13" height="9" viewBox="0 0 24 24" fill="none" stroke="#D1283F" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12l5 5L20 6" /></svg>
            )}
          </button>
        ))}
      </div>
    ))
  }

  const renderRow = (it) => {
    const badge = STATUS_BADGE[it.stage] || STATUS_BADGE.PROSPEK
    const hasDetail = !!it.customerId
    const onRowClick = async () => {
      if (hasDetail) {
        nav(`/customers/${it.customerId}`)
        return
      }
      try {
        const r = await openLeadProfile(it.id)
        if (r?.customer_id) nav(`/customers/${r.customer_id}`)
      } catch (e) {
        showToast(e.message || 'Gagal membuka profil prospek', { warn: true })
      }
    }
    return (
      <div key={it.key} className="cu-row" onClick={onRowClick} role="button" tabIndex={0}>
        <div className="cu-row-main">
          <span className="cu-name">{it.name}</span>
          <span className="cu-meta">{it.meta || '—'}</span>
        </div>
        <div className="cu-row-side">
          {it.code && <span className="cu-code">{it.code}</span>}
          <span className="cu-badge-pill" style={{ background: badge.bg, color: badge.color }}>
            {badge.label}
          </span>
        </div>
        <Chevron />
      </div>
    )
  }

  const renderGroupCard = (rows) => (
    <div className="cu-card">
      {rows.map(renderRow)}
    </div>
  )

  return (
    <Screen className="home-screen">
      <div className="home-page">
        <div className="home-topbar">
          <button type="button" className="dots" aria-label="Menu" onClick={() => setSidebarOpen((v) => !v)}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
          </button>
          <div className="ab-spacer" aria-hidden="true" />
          <div className="ab-title">Customer</div>
          <div className="ab-actions">
            <button type="button" className="ab-icon ab-icon-accent" aria-label="Notifications" onClick={() => nav('/notifications')}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 8a6 6 0 1112 0c0 7 3 8 3 8H3s3-1 3-8M10 21h4" /></svg>
            </button>
            <button type="button" className="ab-icon" aria-label="Bantuan" onClick={() => showToast('Bantuan segera hadir', { warn: true })}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><path d="M9.5 9a2.5 2.5 0 014.8 1c0 1.6-2.3 2-2.3 3.5M12 17h.01" /></svg>
            </button>
            <button type="button" className="ab-icon" aria-label="Muat ulang" onClick={load}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12a9 9 0 0115-6.7M21 12a9 9 0 01-15 6.7" /><path d="M18 3v4h-4M6 21v-4h4" /></svg>
            </button>
          </div>
        </div>

        <div className="cu-panel">
          <div className="cu-search">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#9C9487" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="7" /><path d="M21 21l-4-4" /></svg>
            <input placeholder="Search by [Name]" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="cu-toolbar">
            <button type="button" className="cu-tool-btn" onClick={openFilterSheet}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#4B3F2F" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 5h16l-6 8v6l-4-2v-4z" /></svg>
              Filter
              {(filterStages.length + filterGroups.length) > 0 && <span className="cu-tool-badge">{filterStages.length + filterGroups.length}</span>}
            </button>
            <button type="button" className="cu-tool-btn" onClick={openSortSheet}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#4B3F2F" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17V5M3 9l4-4 4 4M17 7v12M21 15l-4 4-4-4" /></svg>
              Sort
            </button>
            <span className="cu-results">{filtered.length} Results</span>
          </div>
        </div>

        {loading ? (
          <div className="loading-center">Memuat…</div>
        ) : filtered.length === 0 ? (
          <div className="muted" style={{ fontSize: 13, padding: '8px 2px' }}>Tidak ada customer ditemukan.</div>
        ) : flatSorted.length > 0 ? (
          renderGroupCard(flatSorted)
        ) : (
          <>
            {recentItems.length > 0 && (
              <>
                <div className="cu-section-cap">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#C9560F" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /></svg>
                  Recently Added
                </div>
                {renderGroupCard(recentItems)}
              </>
            )}
            {alphaGroups.map((g) => (
              <div key={g.letter}>
                <div className="cu-letter-cap">{g.letter}</div>
                {renderGroupCard(g.rows)}
              </div>
            ))}
          </>
        )}
        <div style={{ height: 80 }} />
      </div>

      <div className="cu-fab-wrap">
        <button type="button" className="cu-fab" aria-label="Tambah customer" onClick={() => nav('/leads/new')}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14M5 12h14" /></svg>
        </button>
      </div>

      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onLogout={async () => {
          if (!confirm('Keluar dari aplikasi?')) return
          await logout()
          nav('/login', { replace: true })
        }}
      />
    </Screen>
  )
}