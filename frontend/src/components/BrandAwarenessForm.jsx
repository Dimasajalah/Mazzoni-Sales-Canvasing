// frontend/src/components/BrandAwarenessForm.jsx
// Isi halaman 07b Task: Brand Awareness (dokumen hal. 26): header task, Visit Notes, Task Completion.
// Aturan Brand Awareness: Conclusion hanya Next atau Lose; kode alasan TRTK/TDKTRTK/NOCNTC/TKTTP.
// Prop `journey` (dokumen hal. 35, halaman Task Journey): tanpa TaskCard dan Visit Notes,
// Comment pindah ke dalam Task Completion. Tanpa prop ini tampilan lama tidak berubah.
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useAuth } from '../context/AuthContext'
import { concludeLeadTask, getQuote, getQuotes, getSalesReps, getTaskReasons, updateLead, updateLeadTask } from '../api'
import { Field } from './Field'
import { TaskCompletion, useTaskCompletion } from './TaskCompletion'
import { TaskCard } from './TaskCard'
import JourneyQuoteCard from './JourneyQuoteCard'
import OrderBlockedDialog from './OrderBlockedDialog'
import { listOf } from '../lib/format'
import '../styles/taskpage.css'

export const BRAND_CONFIG = {
  conclusions: ['NEXT', 'LOSE'],
  reasons: {
    NEXT: [{ value: 'TRTK', label: 'TRTK — Tertarik' }],
    LOSE: [
      { value: 'TDKTRTK', label: 'TDKTRTK — Tidak Tertarik' },
      { value: 'NOCNTC', label: 'NOCNTC — Prospek Tidak Bisa Dihubungi' },
      { value: 'TKTTP', label: 'TKTTP — Toko Tutup Permanen' },
    ],
  },
  statuses: ['Process', 'WaitCust', 'Hold'],
  defaultStatus: 'Process',
  defaultNextCode: 'VRFKSNOO',
  nextTaskReadOnly: true, // dokumen hal. 26: Next Task read-only, diturunkan dari Reason Code
  reasonHint:
    'Reason Code = TRTK (Tertarik) when moving forward. Lose options at this step: TDKTRTK (Tidak Tertarik), NOCNTC (Prospek Tidak Bisa Dihubungi), TKTTP (Toko Tutup Permanen) — no Win here, Win is only set at Quote Result (QRSLT).',
}

// Varian halaman Task Journey (dokumen hal. 35): Comment di dalam Task Completion, tanpa Visit Notes.
const JOURNEY_CONFIG = {
  ...BRAND_CONFIG,
  emptyStart: true,
  defaultNextCode: undefined, // Next Task bawaan = task berikutnya menurut urutan seq (Journey B2B -> Brand Awareness -> Verifikasi NOO -> ...)
  reasons: { ...BRAND_CONFIG.reasons, NEXT: [{ value: 'TRTK', label: 'TERTARIK' }] },
  statuses: ['Approve', 'Reject'],
  templateLabel: (t) => t.name,
  nextTaskReadOnly: false,
  reasonHint: null,
  reasonLabel: 'Reason *',
  commentRows: 3,
  commentPlaceholder: "What was introduced, prospect's initial reaction, etc.",
}

// Task lain di Journey (Sample, Quotation, dst.): pola Task Completion yang sama, pilihan Conclusion/Reason mengikuti bawaan.
const GENERIC_JOURNEY_CONFIG = {
  conclusions: ['NEXT', 'LOSE'],
  emptyStart: true,
  statuses: ['Approve', 'Reject'],
  commentRows: 3,
  reasonLabel: 'Reason *',
  commentPlaceholder: "What was introduced, prospect's initial reaction, etc.",
  templateLabel: (t) => t.name,
}

export default function BrandAwarenessForm({ lead, task, taskSet, showToast, onDone, journey = false, footerEl = null, onAddLine = null }) {
  const [busy, setBusy] = useState(false)
  const [contact, setContact] = useState(lead.owner_name || '')
  const brandish = Boolean(task?.actions?.some((a) => ['brand', 'journey'].includes(a)))
  // Task penutup (Quote Result): Reason Win/Lose dibaca dari Epicor (FDD 4.9 B03), bukan daftar bawaan.
  const closing = journey && Boolean(task?.is_closing)
  const [epicorReasons, setEpicorReasons] = useState({ WIN: [], LOSE: [] })
  useEffect(() => {
    if (!closing) return undefined
    let alive = true
    const rows = (r) => (Array.isArray(r) ? r : r?.data || [])
    Promise.all([getTaskReasons('WIN'), getTaskReasons('LOSE')])
      .then(([w, l]) => alive && setEpicorReasons({ WIN: rows(w), LOSE: rows(l) }))
      .catch(() => alive && showToast('Gagal memuat Reason Code dari Epicor', { error: true }))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closing])
  const journeyConfig = brandish
    ? JOURNEY_CONFIG
    : closing
    ? { ...GENERIC_JOURNEY_CONFIG, conclusions: ['WIN', 'LOSE'], reasons: epicorReasons }
      : GENERIC_JOURNEY_CONFIG
  const tc = useTaskCompletion(task, lead, journey ? journeyConfig : BRAND_CONFIG)
  const { user } = useAuth()
  const assignee = tc.complete && tc.conclusion === 'NEXT' ? user?.name || 'Auto' : 'Auto'
  const [createOrder, setCreateOrder] = useState(false) // FDD 4.9 B06: hanya bisa dicentang bila Conclusion Win
  const orderOn = tc.conclusion === 'WIN' && createOrder
  const [done, setDone] = useState(null) // Task Journey (Figma hal. 39): hasil Save untuk popup "Task Berhasil Diselesaikan"
  const [blocked, setBlocked] = useState(null) // FDD 4.9 B08: Quote Line dengan Part belum terdaftar
  const [salesRep, setSalesRep] = useState('') // FDD 4.9 B05: Task.SalesRepCode, tidak wajib
  const [salesReps, setSalesReps] = useState([])
  useEffect(() => {
    if (!closing) return undefined
    let alive = true
    getSalesReps()
      .then((r) => alive && setSalesReps(listOf(r)))
      .catch(() => alive && showToast('Gagal memuat Sales Rep dari Epicor', { error: true }))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closing])
  useEffect(() => {
    if (!done) return undefined
    const t = setTimeout(() => onDone?.(done), 2500)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done])

  const submit = async (e) => {
    e.preventDefault()
    if (!task?.id) {
      showToast('Tidak ada tugas aktif untuk diselesaikan', { warn: true })
      return
    }
    if (!tc.valid()) {
      showToast('Pilih tugas berikutnya', { warn: true })
      return
    }
    setBusy(true)
    try {
      if (!journey && contact.trim() !== (lead.owner_name || '')) {
        await updateLead(lead.id, { owner_name: contact.trim() || null })
      }
      if (!tc.complete) {
        await updateLeadTask(task.id, { remark: tc.comment.trim() || null })
        showToast('Comment tersimpan')
        onDone?.()
        return
      }
      // FDD 4.9 B07/B08: bila Create Order dicentang, Part tiap Quote Line harus sudah terdaftar sebelum Epicor dipanggil.
      if (orderOn) {
        const list = listOf(await getQuotes({ lead_id: lead.id }))
        const q = list[0] ? await getQuote(list[0].id) : null
        const bad = (q?.lines || []).filter((l) => l.product && !l.product.epicor_part_num)
        if (bad.length) {
          setBlocked({ quote: q, lines: bad })
          return
        }
      }
      const res = await concludeLeadTask(task.id, { ...tc.toPayload(), create_order: orderOn, sales_rep_code: closing && salesRep ? salesRep : null })
      if (journey && tc.conclusion === 'NEXT' && res?.next_task) {
        setDone(res)
        return
      }
      showToast(
        tc.conclusion === 'NEXT'
          ? `Task selesai · berikutnya: ${res?.next_task?.name || '—'}`
          : tc.conclusion === 'WIN'
            ? 'Prospek ditandai MENANG'
            : 'Prospek ditandai KALAH',
      )
      onDone?.(res)
    } catch (err) {
      showToast(err?.message || 'Gagal menyimpan', { error: true })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form id="lts-journey-form" onSubmit={submit} className="tp-form">
      {!journey && <TaskCard task={task} taskSet={taskSet} />}
      {!journey && (
        <div className="th">
          <div className="tc-h">Visit Notes</div>
          <Field label="Contact Person" style={{ margin: 0 }}>
            <input value={contact} onChange={(e) => setContact(e.target.value)} />
          </Field>
          {/* Comment ada di Visit Notes (dokumen hal. 26); nilainya sama dengan remark tugas. */}
          <Field label="Comment" style={{ margin: '10px 0 0' }}>
            <textarea
              rows={4}
              maxLength={500}
              value={tc.comment}
              onChange={(e) => tc.setComment(e.target.value)}
              placeholder="What was introduced, prospect's initial reaction"
            />
          </Field>
        </div>
      )}
      {journey && task?.code?.startsWith('GIVESMPL') && (
        <button type="button" className="lts-add-line" onClick={() => (onAddLine ? onAddLine() : showToast('Add Line segera hadir', { warn: true }))}>
          + Add Line
        </button>
      )}
      {journey && (task?.code === 'CREATEQ' || task?.code === 'SENDQ') && <JourneyQuoteCard lead={lead} sendMode={task.code === 'SENDQ'} />}
      <TaskCompletion
        tc={tc}
        hideComment={!journey}
        footer={
          journey ? (
            <>
              <div style={{ marginTop: 10 }}>
                <Field label="Assigned to" style={{ margin: 0 }}>
                  {closing ? (
                    <select className={salesRep ? '' : 'ph'} value={salesRep} onChange={(e) => setSalesRep(e.target.value)}>
                      <option value="" />
                      {salesReps.map((r) => (
                        <option key={r.code} value={r.code}>{r.name || r.code}</option>
                      ))}
                    </select>
                  ) : (
                    <select className={assignee === 'Auto' ? 'ph' : ''} value={assignee} disabled>
                      <option value={assignee}>{assignee}</option>
                    </select>
                  )}
                </Field>
              </div>
              <button
                type="button"
                className={`lts-create-order${orderOn ? ' on' : ''}`}
                disabled={tc.conclusion !== 'WIN'}
                aria-pressed={orderOn}
                onClick={() => setCreateOrder((v) => !v)}
              >
                <span className="lts-co-box" aria-hidden="true">{orderOn ? '✓' : null}</span>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                  <path d="M12 5v14M5 12h14" />
                </svg>
                Create Order
              </button>
            </>
          ) : null
        }
      />
      {journey ? (
        footerEl &&
        createPortal(
          <div className="lts-savebar">
            <button className="btn ok" type="submit" form="lts-journey-form" disabled={busy || !tc.valid()}>
              {busy ? 'Menyimpan…' : 'Save'}
            </button>
          </div>,
          footerEl,
        )
      ) : (
        <button className="btn ok" type="submit" disabled={busy}>
          {busy ? 'Menyimpan…' : 'Save'}
        </button>
      )}
      <p className="tc-foot">
        Checking Complete applies Conclusion/Reason and routes to the Next Task automatically — no separate
        Submit/Draft step.
      </p>
      {journey && done && footerEl?.parentElement &&
        createPortal(
          <div className="lts-overlay" role="dialog" aria-label="Task berhasil diselesaikan" onClick={() => onDone?.(done)}>
            <div className="lts-done">
              <div className="lts-done-ic">
                <span>
                  <svg width="27" height="27" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M20 6L9 17l-5-5" />
                  </svg>
                </span>
              </div>
              <div className="lts-done-t">Task Berhasil Diselesaikan</div>
              <div className="lts-done-s">Journey {taskSet?.name || ''}</div>
              <div className="lts-done-s">{lead.business_name}</div>
              <div className="lts-done-next">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#1E4FD6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
                <div>
                  <b className="h">Next Journey</b>
                  <b className="n">{done.next_task?.name || '—'}</b>
                  <small>Task ID: {done.next_task?.code || '—'} · Stage: {done.next_task?.stage || '—'}</small>
                </div>
                <span className="lts-done-badge">NEXT</span>
              </div>
            </div>
          </div>,
          footerEl.parentElement,
        )}
      {blocked && <OrderBlockedDialog lead={lead} blocked={blocked} onClose={() => setBlocked(null)} />}
    </form>
  )
}