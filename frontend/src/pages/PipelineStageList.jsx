// frontend/src/pages/PipelineStageList.jsx
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { getLeads } from '../api'
import { Screen, TopBar } from '../components/ui'
import { useUi } from '../context/UiContext'
import { initials, listOf } from '../lib/format'
import '../styles/pipelineStageList.css'

// 4 tab di atas -- cuma tahap sebelum ditutup (sama seperti STAGES di Customers.jsx, dipersempit).
const TOP_STAGES = [
  ['PROSPEK', 'Prospect'],
  ['BRAND_AWARENESS', 'Brand Aw.'],
  ['SAMPLING', 'Sampling'],
  ['QUOTATION', 'Quotation'],
]
const LABELS = { PROSPEK: 'Prospect', BRAND_AWARENESS: 'Brand Awareness', SAMPLING: 'Sampling', QUOTATION: 'Quotation' }
const TASK_CODE = { PROSPEK: 'LEAD', BRAND_AWARENESS: 'BRANDAW · LEAD', SAMPLING: 'OPPO', QUOTATION: 'QUOT' }

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const fmtDay = (iso) => {
  const d = new Date(iso)
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`
}

export default function PipelineStageList() {
  const { stage: stageParam } = useParams()
  const stage = (stageParam || 'prospek').toUpperCase()
  const nav = useNavigate()
  const { showToast } = useUi()
  const [leads, setLeads] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    getLeads({ per_page: 100 })
      .then((l) => { if (alive) { setLeads(listOf(l)); setLoading(false) } })
      .catch((e) => { if (alive) { showToast(e.message || 'Gagal memuat data', { warn: true }); setLoading(false) } })
    return () => { alive = false }
  }, [])

  // Derivasi stage sama persis dengan Customers.jsx, supaya jumlah di sini selalu cocok dengan Journey/Customers.
  const withStage = useMemo(() => leads.map((l) => ({
    ...l,
    derivedStage: !l.status_customer || l.status_customer === 'LEAD' ? 'PROSPEK' : l.status_customer,
  })), [leads])

  const counts = useMemo(() => {
    const m = {}
    withStage.forEach((l) => { m[l.derivedStage] = (m[l.derivedStage] || 0) + 1 })
    return m
  }, [withStage])

  const rows = withStage.filter((l) => l.derivedStage === stage)

  return (
    <Screen className="pl-page">
      <TopBar title={`Pipeline — ${LABELS[stage] || stage}`} />
      <div className="pl-sub">{loading ? '…' : rows.length} customers in this stage</div>

      <div className="pl-tabs">
        {TOP_STAGES.map(([k, label]) => (
          <button
            key={k}
            type="button"
            className={`pl-tab${stage === k ? ' active' : ''}`}
            onClick={() => nav(`/journey/${k.toLowerCase()}`, { replace: true })}
          >
            {label} <b>{loading ? '…' : counts[k] || 0}</b>
          </button>
        ))}
      </div>

      {stage === 'PROSPEK' && (
        <div className="pl-banner">
          <span className="pl-banner-muted">Registered leads — the journey hasn&apos;t started for any of them yet. Tap</span>
          {' '}
          <span className="pl-banner-strong">Start Journey</span>
          {' '}
          <span className="pl-banner-muted">to create the Opportunity and begin at Brand Awareness.</span>
        </div>
      )}

      {loading ? (
        <div className="loading-center">Memuat…</div>
      ) : rows.length === 0 ? (
        <div className="tp-empty">Belum ada lead pada tahap ini.</div>
      ) : (
        <>
          {rows.map((l) => (
            <div key={l.id} className="pl-card">
              <span className="pl-card-bar" />
              <div className="pl-card-head">
                <span className="pl-avatar">{initials(l.business_name)}</span>
                <div className="pl-card-info">
                  <div className="pl-card-name">{l.business_name}</div>
                  <div className="pl-card-meta">{[l.business_type, [l.city, l.province].filter(Boolean).join(', ')].filter(Boolean).join(' · ')}</div>
                </div>
              </div>

              <div className="pl-steps">
                <span className="pl-step-dot filled" />
                {[0, 1, 2, 3].map((i) => (
                  <span key={i} className="pl-step-seg">
                    <span className="pl-step-line" />
                    <span className="pl-step-dot" />
                  </span>
                ))}
              </div>

              <div className="pl-badges">
                <span className="pl-badge">Lead #L-{String(l.id).padStart(4, '0')}</span>
                {l.register_date && <span className="pl-badge">Registered {fmtDay(l.register_date)}</span>}
              </div>

              <button type="button" className="pl-cta" onClick={() => nav(`/choose-activity/${l.id}`)}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12h14M13 5l7 7-7 7" />
                </svg>
                Start Journey — Create Opportunity
              </button>
            </div>
          ))}
          {rows.length > 3 && (
            <div className="pl-scroll-hint">+{rows.length - 3} more {LABELS[stage]}-stage leads below (scroll).</div>
          )}
        </>
      )}
    </Screen>
  )
}