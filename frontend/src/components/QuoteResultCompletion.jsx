// frontend/src/components/QuoteResultCompletion.jsx
// Figma (Quote Result, status Win): Task Completion terisi, Assigned to kosong, dan tombol Create Order.
// Semua pilihan hanya tampilan; tidak ada yang disimpan (task sudah selesai dan lead sudah Win).
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useUi } from '../context/UiContext'
import { quoteCode } from '../lib/leadCode'
import { Field } from './Field'
import { REASON_CODES } from './ConclusionFields'
import { getAssignableUsers, getQuote, getQuotes, getTaskTemplates } from '../api'
import { listOf } from '../lib/format'

const CONCLUSIONS = [['NEXT', 'Next'], ['WIN', 'Win'], ['LOSE', 'Lose']]
const STATUSES = ['DONE', 'DISTRIB', 'Process', 'WaitCust', 'Hold']

export default function QuoteResultCompletion({ task, lead, onCreateOrder }) {
  const dist = lead?.status_customer === 'DISTRIBUTION'
  const lost = lead?.win_loss === 'LOSE'
  const { user } = useAuth()
  const { showToast } = useUi()
  const [done, setDone] = useState(true)
  const [conclusion, setConclusion] = useState(lost ? 'LOSE' : 'WIN')
  const [reason, setReason] = useState(task.reason_code || (lost ? 'COMPETITOR' : 'BRAND'))
  const [status, setStatus] = useState(dist ? 'DISTRIB' : 'DONE')
  const [nextTask, setNextTask] = useState('')
  const [assignee, setAssignee] = useState((dist || lost) && task.assigned_to ? String(task.assigned_to) : '')
  const [templates, setTemplates] = useState([])
  const [users, setUsers] = useState([])
  const nav = useNavigate()
  const [blocked, setBlocked] = useState(null)

  useEffect(() => {
    let alive = true
    if (lead?.task_set_id) {
      getTaskTemplates({ task_set_id: lead.task_set_id })
        .then((r) => { if (alive) setTemplates(listOf(r)) })
        .catch(() => {})
    }
    getAssignableUsers()
      .then((r) => { if (alive) setUsers(listOf(r)) })
      .catch(() => {})
    return () => { alive = false }
  }, [lead?.task_set_id])
  const ph = (v) => (v ? '' : 'ph')
  const reasonList = Array.from(new Set([...(conclusion === 'WIN' ? ['BRAND'] : conclusion === 'LOSE' ? ['COMPETITOR'] : []), ...(REASON_CODES?.[conclusion] || []), task.reason_code].filter(Boolean)))

  const tryOrder = async () => {
    try {
      const list = listOf(await getQuotes({ lead_id: lead.id }))
      const q = list[0] ? await getQuote(list[0].id) : null
      if (q?.order?.id) {
        nav(`/orders/${q.order.id}`)
        return
      }
      const bad = (q?.lines || []).filter((l) => l.product && !l.product.epicor_part_num)
      if (bad.length) {
        setBlocked({ quote: q, lines: bad })
        return
      }
      if (q) {
        nav(`/quotes/${q.id}/resolve`)
        return
      }
    } catch {
      /* lanjut ke aksi bawaan */
    }
    onCreateOrder?.()
  }

  const toggle = (v) => {
    setDone(v)
    setConclusion(v ? (lost ? 'LOSE' : 'WIN') : '')
    setReason(v ? (task.reason_code || (lost ? 'COMPETITOR' : 'BRAND')) : '')
    setStatus(v ? (dist ? 'DISTRIB' : 'DONE') : '')
  }

  return (
    <div className="tc tc-fig wq-tc">
      <div className="tc-h">Task Completion</div>

      <label className={`tc-complete${done ? ' on' : ''}`}>
        <input type="checkbox" checked={done} onChange={(e) => toggle(e.target.checked)} />
        <span>Complete</span>
      </label>

      <div className="tc-grid">
        <Field label="Conclusion *" style={{ margin: 0 }}>
        <select className={ph(conclusion)} value={conclusion} onChange={(e) => { setConclusion(e.target.value); setReason('') }}>
            <option value="">Select</option>
            {CONCLUSIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        <Field label="Reason *" style={{ margin: 0 }}>
          <select className={ph(reason)} value={reason} onChange={(e) => setReason(e.target.value)}>
            <option value="">{done ? '-' : 'Select'}</option>
            {reasonList.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </Field>
      </div>

      <div style={{ marginTop: 10 }}>
        <Field label="Next Task" style={{ margin: 0 }}>
        <select className={ph(nextTask)} value={nextTask} onChange={(e) => setNextTask(e.target.value)}>
            <option value="">{done ? '-' : 'Select'}</option>
            {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </Field>
      </div>

      <div className="tc-grid" style={{ marginTop: 10 }}>
        <Field label="Next Stage" style={{ margin: 0 }}>
          <input readOnly value={done ? '-' : 'Auto'} />
        </Field>
        <Field label="Status *" style={{ margin: 0 }}>
          <select className={ph(status)} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Select</option>
            {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </Field>
      </div>

      <div className="tc-comment" style={{ marginTop: 10 }}>
        <Field label="Comment" style={{ margin: 0 }}>
          <textarea readOnly rows={3} value={task.remark || ''} placeholder="What was introduced, prospect's initial reaction, etc." />
        </Field>
      </div>

      <div style={{ marginTop: 10 }}>
        <Field label="Assigned to" style={{ margin: 0 }}>
        <select className={ph(assignee)} value={assignee} onChange={(e) => setAssignee(e.target.value)}>
            <option value="" />
            {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            {assignee && !users.some((u) => String(u.id) === assignee) ? <option value={assignee}>{String(user?.id) === assignee ? user?.name : `User ${assignee}`}</option> : null}
          </select>
        </Field>
      </div>

      <button type="button" className="wq-order" disabled={!done} onClick={lost ? () => showToast('Prospek Lose tidak bisa dibuat order', { warn: true }) : tryOrder}>
      <i aria-hidden="true">
          <b>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg>
          </b>
        </i>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        Create Order
      </button>
      {blocked && createPortal(
        <div className="wq-ov" role="dialog" aria-label="Order belum bisa dibuat" onClick={() => setBlocked(null)}>
          <div className="wq-stack" onClick={(e) => e.stopPropagation()}>
            <div className="wq-modal">
              <div className="wq-mic">
                <i aria-hidden="true">
                  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M12 9v4M12 17h.01" /><path d="M10.3 3.9L2.4 17.6A2 2 0 004.1 20.6h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" /></svg>
                </i>
              </div>
              <div className="wq-mt">Order Belum Bisa Dibuat</div>
              <div className="wq-ms">{lead?.business_name}</div>
              <div className="wq-ms">Dari Quotation {blocked.quote.epicor_quote_num ? 'QUO-' + blocked.quote.epicor_quote_num : quoteCode({ id: lead.id })} · Conclusion: Win</div>
              {blocked.lines.map((l) => (
                <div className="wq-warn" key={l.id}>
                  <div className="wq-wl">Part is Required</div>
                  <div className="wq-wr">
                    <span className="wq-wp">{l.product?.part_num || l.description}</span>
                    <span className="wq-wb">Belum dipilih</span>
                  </div>
                  <div className="wq-wd">
                    {[l.product?.revision ? `Ver ${l.product.revision}` : null, l.product?.product_group ? String(l.product.product_group).toUpperCase() : null].filter(Boolean).join(' - ')}
                  </div>
                  <div className="wq-wd">{Number(l.qty_kg || 0).toLocaleString('id-ID')} Kg</div>
                </div>
              ))}
              <div className="wq-mh">Part Custom B2B ini belum terdaftar</div>
            </div>
            <button
              type="button"
              className="wq-mgo"
              onClick={() => { const id = blocked.quote.id; setBlocked(null); nav(`/quotes/${id}/resolve`) }}
            >
              Pilih Part Sekarang
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
            </button>
          </div>
        </div>,
        document.querySelector('.lts-page') || document.body,
      )}
    </div>
  )
}