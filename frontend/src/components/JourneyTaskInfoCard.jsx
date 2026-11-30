// frontend/src/components/JourneyTaskInfoCard.jsx
// Dokumen hal. 35 (Task Journey): tanggal, bar pipeline 7 tahap, dan kartu info task untuk Lead
// yang dibuat lewat Create Opportunity. Terpisah dari TaskCard.jsx (dipakai TaskBrand.jsx dkk)
// supaya tidak mengubah tampilan yang sudah ada.
import { fmtStamp } from './ActivityTimeline'
import '../styles/journeytaskinfo.css'

const PIPE = ['PROSPEK', 'BRAND_AWARENESS', 'SAMPLING', 'QUOTATION', 'WIN', 'LOSE', 'DISTRIBUTION']
const PIPE_LABEL = { PROSPEK: 'Prospect', BRAND_AWARENESS: 'Brand Aw.', SAMPLING: 'Sampling', QUOTATION: 'Quotation', WIN: 'Win', LOSE: 'Lose', DISTRIBUTION: 'Distribution' }
const PIPE_LABEL_COLOR = { PROSPEK: '#9C9487', BRAND_AWARENESS: '#9C9487', SAMPLING: '#9C9487', QUOTATION: '#9C9487', WIN: '#1F8A4C', LOSE: '#D1283F', DISTRIBUTION: '#0D9488' }

function pipeIndex(statusCustomer) {
  if (!statusCustomer || statusCustomer === 'LEAD') return 0
  const i = PIPE.indexOf(statusCustomer)
  return i < 0 ? 0 : i
}

// "LEAD" -> "Lead" (Figma hal. 35: Current Stage tampil "Lead", bukan huruf kapital semua)
const stageLabel = (s) => (s ? s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, ' ') : '—')

export function JourneyTaskInfoCard({ lead, task }) {
  if (!task) return null
  const idx = pipeIndex(lead?.status_customer)

  return (
    <>
      <div className="jti-dates">
        <div>
          <small>Create Date</small>
          <b>{task.created_at ? fmtStamp(task.created_at).replace(', ', ' · ') : '- · -'}</b>
        </div>
        <div>
          <small>End Date</small>
          <b>{task.due_date || (['DISTRIBUTION', 'LOSE'].includes(lead?.status_customer) && task.completed_at) ? fmtStamp(task.due_date || task.completed_at).replace(', ', ' · ') : '- · -'}</b>
        </div>
      </div>

      <div className="jti-pipe">
      {PIPE.map((k, i) => <i key={k} style={{ background: k === 'LOSE' && lead?.status_customer === 'LOSE' ? '#D1283F' : i <= idx && k !== 'LOSE' ? '#1F8A4C' : '#E9E2D3' }} />)}
      </div>
      <div className="jti-pipe-l">
        {PIPE.map((k) => <span key={k} style={{ color: PIPE_LABEL_COLOR[k] }}>{PIPE_LABEL[k]}</span>)}
      </div>

      <div className="jti-card">
        <div className="jti-title">Task</div>
        <div className="jti-rows">
          <div><small>Seq</small><b>{task.seq ?? '—'}</b></div>
          <div><small>Task</small><b>{task.name || '—'}</b></div>
          <div><small>Task Type</small><b>{task.task_type || '—'}</b></div>
          <div><small>Current Stage</small><b>{stageLabel(task.stage)}</b></div>
          <div><small>Required Role</small><b>{task.required_role || '—'}</b></div>
        </div>
      </div>
    </>
  )
}