// frontend/src/pages/CashAdvance.jsx
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { getCashAdvanceCategories, getCashAdvanceDocuments, getCashAdvanceReceiptNotifications, getCashAdvanceSummary, markCashAdvanceReceiptsViewed } from '../api'
import { Screen } from '../components/ui'
import { Sidebar } from '../components/Sidebar'
import { useAuth } from '../context/AuthContext'
import { useUi } from '../context/UiContext'
import { canOrder } from '../lib/roles'
import { fmtIdr } from '../lib/money'
import { autoCategoryIcon } from '../lib/categoryIcon'
import '../styles/cashadvance.css'

const CATEGORY_ICON = {
  hotel: { bg: '#C9A227', path: <path d="M3 18v-7a2 2 0 012-2h5a2 2 0 012 2v2M3 18v2M3 18h18v2M14 11h5a2 2 0 012 2v5" /> },
  fuel: { bg: '#E2672A', path: <path d="M4 21V6a1 1 0 011-1h5a1 1 0 011 1v15M4 21h8M15 10h2.5a1.5 1.5 0 011.5 1.5V17a1.5 1.5 0 003 0v-5l-2-2" /> },
  food: { bg: '#1F8A4C', path: <path d="M6 3v6a2 2 0 002 2 2 2 0 002-2V3M8 11v10M17 3c-1.5 0-3 1.5-3 4v3h2v8" /> },
  toll: { bg: '#1E4FD6', path: (<><path d="M3 13l1.5-5h11L17 13M3 13h14M3 13v5h14v-5" /><circle cx="6.5" cy="18" r="1.2" /><circle cx="14.5" cy="18" r="1.2" /></>) },
  parking: { bg: '#7C3AED', path: (<><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 16V7h3a2.5 2.5 0 010 5H9" /></>) },
  other: { bg: '#6B7280', path: (<><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="1.3" fill="white" /></>) },
}

function monthOptions() {
  const now = new Date()
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    return {
      value: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
      label: d.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' }),
    }
  })
}

export default function CashAdvance() {
  const nav = useNavigate()
  const { user, logout } = useAuth()
  const { showToast } = useUi()
  const months = monthOptions()
  const [searchParams, setSearchParams] = useSearchParams()
  const monthFromUrl = searchParams.get('month')
  const [month, setMonth] = useState(
    monthFromUrl && months.some((m) => m.value === monthFromUrl) ? monthFromUrl : months[0].value
  )
  const [tab, setTab] = useState(searchParams.get('tab') === 'receipt' ? 'receipt' : 'issue')

  function updateParams(changes) {
    const next = new URLSearchParams(searchParams)
    Object.entries(changes).forEach(([k, v]) => next.set(k, v))
    setSearchParams(next)
  }
  const [summary, setSummary] = useState(null)
  const [categories, setCategories] = useState([])
  const [receipts, setReceipts] = useState(null)
  const [unread, setUnread] = useState(0)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [state, setState] = useState('loading') // loading | ready | error-missing-desk | error

  const loadCore = useCallback(async () => {
    setState('loading')
    setReloadTick((t) => t + 1)
    try {
      const [s, c, n] = await Promise.all([
        getCashAdvanceSummary(month),
        getCashAdvanceCategories(month),
        getCashAdvanceReceiptNotifications(),
      ])
      setSummary(s)
      setCategories(c)
      setUnread(n?.unread_count || 0)
      setState('ready')
    } catch (e) {
      setState(e?.data?.errors?.code === 'E-01' ? 'error-missing-desk' : 'error')
    }
  }, [month])

  useEffect(() => { loadCore() }, [loadCore])

  const [reloadTick, setReloadTick] = useState(0)

  useEffect(() => {
    if (tab !== 'receipt' || state !== 'ready') return
    getCashAdvanceDocuments(month, 'receipt').then(setReceipts).catch(() => setReceipts([]))
    // Badge (B05) & titik oranye (B09) hilang setelah tab Pemasukan dibuka -- ditandai "dilihat"
    // beneran di server (per Sales ID + Cash Document, FDD 4.4-B05), bukan cuma disembunyikan di layar.
    markCashAdvanceReceiptsViewed().catch(() => { })
    setUnread(0)
  }, [tab, month, state, reloadTick])

  const ordering = canOrder(user)

  const issueCats = categories.filter((c) => c.direction !== 'CR')
  const receiptCats = categories.filter((c) => c.direction === 'CR')

  const topbarEl = (
    <div className="home-topbar">
      <button type="button" className="dots" aria-label="Menu" onClick={() => setSidebarOpen((v) => !v)}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      </button>
      <div className="ab-spacer" aria-hidden="true" />
      <div className="ab-title">Cash Advance</div>
      <div className="ab-actions">
        <button type="button" className="ab-icon ab-icon-accent" aria-label="Notifications" style={{ position: 'relative' }} onClick={() => nav('/notifications')}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 8a6 6 0 1112 0c0 7 3 8 3 8H3s3-1 3-8M10 21h4" />
          </svg>
          {unread > 0 && (
            <span style={{ position: 'absolute', top: 4, right: 4, width: 8, height: 8, borderRadius: '50%', background: '#E2672A', border: '1px solid #FFFFFF' }} />
          )}
        </button>
        <button type="button" className="ab-icon" aria-label="Bantuan" onClick={() => showToast('Bantuan segera hadir', { warn: true })}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" /><path d="M9.5 9a2.5 2.5 0 014.8 1c0 1.6-2.3 2-2.3 3.5M12 17h.01" />
          </svg>
        </button>
        <button type="button" className="ab-icon" aria-label="Muat ulang" onClick={loadCore}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 12a9 9 0 0115-6.7M21 12a9 9 0 01-15 6.7" /><path d="M18 3v4h-4M6 21v-4h4" />
          </svg>
        </button>
      </div>
    </div>
  )

  const sidebarEl = (
    <Sidebar
      open={sidebarOpen}
      onClose={() => setSidebarOpen(false)}
      canOrder={ordering}
      onLogout={async () => {
        if (!confirm('Keluar dari aplikasi?')) return
        await logout()
        nav('/login', { replace: true })
      }}
    />
  )

  if (state === 'error-missing-desk') {
    return (
      <Screen className="ca-page">
        {topbarEl}
        <div className="tp-empty">Akun Cash Advance Anda belum disiapkan. Hubungi Finance.</div>
        {sidebarEl}
      </Screen>
    )
  }
  if (state === 'error') {
    return (
      <Screen className="ca-page">
        {topbarEl}
        <div className="tp-empty">Data tidak dapat dimuat. Periksa koneksi lalu coba lagi.</div>
        {sidebarEl}
      </Screen>
    )
  }

  return (
    <>
      <Screen className="ca-page">
        {topbarEl}

        {summary?.cash_desk_name && <div className="ca-desk-label">{summary.cash_desk_name}</div>}

        <div className="ca-balance-card">
          <span>Saldo Cash Advance</span>
          <h2>{state === 'loading' ? '…' : fmtIdr(summary?.balance)}</h2>
          <div className="ca-balance-row">
            <div><span>Pengeluaran</span><strong>- {fmtIdr(summary?.total_issue)}</strong></div>
            <div><span>Pemasukan</span><strong>+ {fmtIdr(summary?.total_receipt)}</strong></div>
          </div>
        </div>

        <div className="ca-tabs">
          <button className={tab === 'issue' ? 'active' : ''} onClick={() => { setTab('issue'); updateParams({ tab: 'issue' }) }}>Pengeluaran</button>
          <button className={tab === 'receipt' ? 'active' : ''} onClick={() => { setTab('receipt'); updateParams({ tab: 'receipt' }) }}>
            Pemasukan {unread > 0 && <span className="ca-badge">{unread}</span>}
          </button>
        </div>

        <div className="ca-section-label">
          <span>{tab === 'receipt' ? 'Receipt' : 'Issue'}</span>
        </div>

        <div className="ca-month-wrap">
          <svg className="ca-month-ic" width="15" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" />
          </svg>
          <select className="ca-month" value={month} onChange={(e) => { setMonth(e.target.value); updateParams({ month: e.target.value }) }}>
            {months.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
          <svg className="ca-month-chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </div>

        {tab === 'issue' ? (
          <div className="ca-category-list">
            {issueCats.length > 0 && (
              <div className="ca-category-header">
                <span>Kategori</span>
                <span>Total</span>
              </div>
            )}
            {issueCats.map((c) => {
              const iconDef = c.icon === 'auto' ? autoCategoryIcon(c.operation_type, c.display_name, c.icon_name) : (CATEGORY_ICON[c.icon] || CATEGORY_ICON.other)
              return (
                <button key={c.operation_type} className="ca-category-row"
                  onClick={() => nav(`/cash-advance/category/${encodeURIComponent(c.operation_type)}`, { state: { month, displayName: c.display_name } })}>
                  <span className="ca-icon" style={{ background: iconDef.bg }}>
                    {iconDef.letter ? (
                      <b style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', height: '100%', color: '#fff', fontSize: 14, fontWeight: 700 }}>{iconDef.letter}</b>
                    ) : (
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                        {iconDef.path}
                      </svg>
                    )}
                  </span>
                  <span className="ca-category-info">
                    <strong>{c.display_name}</strong>
                    <small>{c.doc_count > 0 ? `${c.doc_count} pengeluaran` : 'Belum ada pengeluaran'}</small>
                  </span>
                  <span className={c.doc_count > 0 ? 'ca-amount-neg' : 'ca-amount-muted'}>
                    {c.doc_count > 0 ? `- ${fmtIdr(c.total)}` : 'Rp 0'}
                  </span>
                  <svg className="ca-category-chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M9 6l6 6-6 6" />
                  </svg>
                </button>
              )
            })}
            {issueCats.length > 0 && (
              <div className="ca-category-foot">
                <span>Total Issue Created</span>
                <strong>{Number(summary?.total_issue_all) > 0 ? '- ' : ''}{fmtIdr(summary?.total_issue_all)}</strong>
              </div>
            )}
          </div>
        ) : (
          <>
            {receiptCats.length > 0 && (
              <div className="ca-category-list" style={{ marginBottom: 12 }}>
                <div className="ca-category-header">
                  <span>Kategori</span>
                  <span>Total</span>
                </div>
                {receiptCats.map((c) => {
                  const iconDef = autoCategoryIcon(c.operation_type, c.display_name, c.icon_name)
                  return (
                    <button type="button" key={c.operation_type} className="ca-category-row" style={{ cursor: 'default' }}>
                      <span className="ca-icon" style={{ background: iconDef.bg }}>
                        {iconDef.letter ? (
                          <b style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', height: '100%', color: '#fff', fontSize: 14, fontWeight: 700 }}>{iconDef.letter}</b>
                        ) : (
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                            {iconDef.path}
                          </svg>
                        )}
                      </span>
                      <span className="ca-category-info">
                        <strong>{c.display_name}</strong>
                        <small>{c.doc_count > 0 ? `${c.doc_count} pemasukan` : 'Belum ada pemasukan'}</small>
                      </span>
                      <span className={c.doc_count > 0 ? 'ca-amount-pos' : 'ca-amount-muted'}>
                        {c.doc_count > 0 ? `+ ${fmtIdr(c.total)}` : 'Rp 0'}
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
            <div className="ca-doc-list">
              {receipts === null && <div className="loading-center">Memuat…</div>}
              {receipts?.length === 0 && receiptCats.length === 0 && <div className="tp-empty">Belum ada pemasukan bulan ini.</div>}
              {receipts?.length > 0 && (
                <div className="ca-doc-header">
                  <span>Tanggal</span>
                  <span>Cash Document</span>
                  <span className="ca-doc-head-amount">Nominal</span>
                </div>
              )}
              {receipts?.map((r) => (
                <div key={r.cash_document} className="ca-doc-row">
                  <span>{fmtDate(r.creation_date)}</span>
                  <span><strong>{r.cash_document}</strong><small className="ca-legal">✓ Posted</small></span>
                  <span className="ca-amount-pos">+ {fmtIdr(r.amount)}</span>
                </div>
              ))}
            </div>
          </>
        )}

        {tab === 'issue' && (
          <div className="ca-bottom-bar">
            <button className="ca-fab-save" onClick={() => nav('/cash-advance/new')}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 5v14M5 12h14" />
              </svg>
              Catat Pengeluaran
            </button>
          </div>
        )}

        {sidebarEl}
      </Screen >
    </>
  )
}

function fmtDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '')
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : ''
}