// frontend/src/pages/LeadTaskLine.jsx
// Figma hal. 49-63: halaman task dengan kartu form (Product Group ... Qty Given, Comment Quote/Order), "+ Add Line",
// Task Completion (dengan Assigned to dan Create Order), lalu bar Save. Save mencatat semua line (POST /samples), lalu
// menyelesaikan task sesuai Task Completion (alur yang sama dengan SampleGivingForm).
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { concludeLeadTask, createSample, getLead, getProductGroups, updateLeadTask } from '../api'
import { Field } from '../components/Field'
import { JourneyTaskInfoCard } from '../components/JourneyTaskInfoCard'
import { TaskCompletion, useTaskCompletion } from '../components/TaskCompletion'
import { Screen } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useUi } from '../context/UiContext'
import { useShortScrollThumb } from '../hooks/useShortScrollThumb'
import { listOf } from '../lib/format'
import { isLineTask } from '../lib/sampleTask'
import '../styles/customerdetail.css'
import '../styles/taskpage.css'
import '../styles/journeytaskinfo.css'

const emptyLine = () => ({ productGroup: '', part: '', rev: '', description: '', packageSize: '0', qtyGiven: '0', notes: '' }) // Figma 53: Package Size dan Qty Given mulai dari 0

// Win hanya di task paling akhir (QRSLT), jadi task Sample hanya Next atau Lose. Kode alasan memakai bawaan.
const TC_CONFIG = {
  conclusions: ['NEXT', 'LOSE'],
  emptyStart: true,
  reasonLabel: 'Reason *',
  commentRows: 3,
  commentPlaceholder: "What was introduced, prospect's initial reaction, etc.",
  templateLabel: (t) => t.name,
}

const lineOk = (l) => Boolean(l.productGroup && l.part.trim() && Number.isInteger(Number(l.packageSize)) && Number(l.packageSize) >= 1)

export default function LeadTaskLine() {
  const { id } = useParams()
  const nav = useNavigate()
  const { showToast } = useUi()
  const { user } = useAuth()
  const [lead, setLead] = useState(null)
  const [loading, setLoading] = useState(true)
  const [groups, setGroups] = useState([])
  const [lines, setLines] = useState([emptyLine()])
  const [savedCount, setSavedCount] = useState(0) // line yang sudah tersimpan: percobaan ulang tidak membuat sample ganda
  const [busy, setBusy] = useState(false)
  const task = lead?.current_task || lead?.currentTask || null
  const tc = useTaskCompletion(task, lead, TC_CONFIG)
  const { scrollRef, trackRef, thumbRef } = useShortScrollThumb(`${loading}:${lead?.id}:${lines.length}`)

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const l = await getLead(id)
        if (alive) setLead(l)
      } catch (e) {
        if (alive) showToast(e.message || 'Gagal memuat Opportunity', { warn: true })
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => { alive = false }
  }, [id, showToast])

  useEffect(() => {
    let alive = true
    getProductGroups()
      .then((rows) => { if (alive) setGroups(listOf(rows)) })
      .catch((e) => {
        if (alive) {
          setGroups([])
          showToast(e.message || 'Gagal memuat Product Group', { warn: true })
        }
      })
    return () => { alive = false }
  }, [showToast])

  const isSample = Boolean(task?.code?.startsWith('GIVESMPL'))
  const setLine = (i, patch) => setLines((ls) => ls.map((l, k) => (k === i ? { ...l, ...patch } : l)))

  // Kembali ke halaman task TANPA menambah riwayat baru. Task yang memakai halaman ini sebagai halaman task-nya
  // (Sample 2 dst, Pengiriman) tidak punya halaman /task terpisah, jadi kalau dibuka langsung lewat alamat, kembali ke Journey.
  const toTask = () => {
    if (window.history.state?.idx > 0) nav(-1)
    else nav(isLineTask(task) ? '/journey' : `/leads/${id}/task`, { replace: true })
  }

  const linesValid = lines.every(lineOk)
  const canSave = linesValid && (!tc.complete || tc.valid())
  const assignee = tc.complete && tc.conclusion === 'NEXT' ? user?.name || 'Auto' : 'Auto'

  const save = async () => {
    if (!canSave || busy || !task) return
    setBusy(true)
    let n = savedCount
    try {
      for (; n < lines.length; n += 1) {
        const l = lines[n]
        await createSample({
          customer_id: lead.customer_id ?? null,
          lead_id: lead.id,
          lead_task_id: task.id,
          product_group: l.productGroup,
          part: l.part.trim(),
          rev: l.rev.trim() || null,
          description: l.description.trim() || null,
          qty: Number(l.packageSize), // Package Size (gram)
          qty_given: l.qtyGiven.trim() || null,
          notes: l.notes.trim() || null, // Comment Quote/Order
        })
        setSavedCount(n + 1)
      }

      if (!tc.complete) {
        const remark = tc.comment.trim() || null
        if (remark !== (task.remark || null)) await updateLeadTask(task.id, { remark })
        showToast('Sample tersimpan')
        toTask()
        return
      }

      const res = await concludeLeadTask(task.id, tc.toPayload())
      showToast(
        tc.conclusion === 'NEXT'
          ? `Sample dicatat · berikutnya: ${res?.next_task?.name || '—'}`
          : 'Prospek ditandai KALAH',
      )
      if (tc.conclusion === 'NEXT' && res?.next_task) toTask()
      else nav('/journey', { replace: true })
    } catch (e) {
      showToast(
        n >= lines.length
          ? `Sample sudah tersimpan, tetapi tugas belum selesai: ${e?.message || 'gagal'}`
          : e?.message || 'Gagal menyimpan sample',
        { error: true },
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen noNav className="cd-page lts-page">
      <div className="topbar cd-top">
        <button type="button" className="back" aria-label="Kembali" onClick={toTask}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>
        <div className="tt" style={{ flex: 1, minWidth: 0 }}>
          <div>{task?.name || ''}</div>
          <div className="tt-sub">{lead?.business_name || ''}</div>
        </div>
        {lead?.id && <div style={{ color: '#1F8A4C', fontSize: 14, fontWeight: 700 }}>{lead.id}</div>}
      </div>

      <div className="cd-scroll" ref={scrollRef}>
        {loading ? (
          <div className="loading-center">Memuat…</div>
        ) : !lead ? (
          <div className="muted">Opportunity tidak ditemukan</div>
        ) : !task ? (
          <div className="muted">Belum ada tugas aktif untuk Opportunity ini.</div>
        ) : !isSample ? (
          <div className="muted">Halaman ini hanya untuk task Sample.</div>
        ) : (
          <>
            <JourneyTaskInfoCard lead={lead} task={task} />

            {lines.map((l, i) => (
              <div className="tc tc-fig lts-line" key={i}>
                <Field label="Product Group" style={{ margin: 0 }}>
                  <select className={l.productGroup ? '' : 'ph'} value={l.productGroup} onChange={(e) => setLine(i, { productGroup: e.target.value })}>
                    <option value="">Select</option>
                    {groups.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </Field>
                <div className="tc-grid" style={{ marginTop: 10 }}>
                  <Field label="Part" style={{ margin: 0 }}>
                    <input value={l.part} onChange={(e) => setLine(i, { part: e.target.value })} />
                  </Field>
                  <Field label="Rev" style={{ margin: 0 }}>
                    <input value={l.rev} onChange={(e) => setLine(i, { rev: e.target.value })} />
                  </Field>
                </div>
                <Field label="Description" style={{ margin: '10px 0 0' }}>
                  <input value={l.description} placeholder="-" onChange={(e) => setLine(i, { description: e.target.value })} />
                </Field>
                <div className="tc-grid" style={{ marginTop: 10 }}>
                  <Field label="Package Size (gram) *" style={{ margin: 0 }}>
                    <input type="number" min="1" inputMode="numeric" value={l.packageSize} onFocus={(e) => e.target.select()} onChange={(e) => setLine(i, { packageSize: e.target.value })} />
                  </Field>
                  <Field label="Qty Given" style={{ margin: 0 }}>
                    <input value={l.qtyGiven} onFocus={(e) => e.target.select()} onChange={(e) => setLine(i, { qtyGiven: e.target.value })} />
                  </Field>
                </div>
                <Field label="Comment Quote/Order" style={{ margin: '10px 0 0' }}>
                  <textarea
                    rows={3}
                    maxLength={500}
                    value={l.notes}
                    placeholder="What was introduced, prospect's initial reaction, etc."
                    onChange={(e) => setLine(i, { notes: e.target.value })}
                  />
                </Field>
              </div>
            ))}

            <button type="button" className="lts-add-line" style={{ margin: '0 0 12px' }} onClick={() => setLines((ls) => [...ls, emptyLine()])}>
              + Add Line
            </button>

            <TaskCompletion
              tc={tc}
              footer={
                <>
                  <div style={{ marginTop: 10 }}>
                    <Field label="Assigned to" style={{ margin: 0 }}>
                      <select className={assignee === 'Auto' ? 'ph' : ''} value={assignee} disabled>
                        <option value={assignee}>{assignee}</option>
                      </select>
                    </Field>
                  </div>
                  <button type="button" className="lts-create-order" disabled={tc.conclusion !== 'WIN'}>
                    <span className="lts-co-box" aria-hidden="true" />
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                      <path d="M12 5v14M5 12h14" />
                    </svg>
                    Create Order
                  </button>
                </>
              }
            />
          </>
        )}
      </div>

      <div className="lts-track" ref={trackRef} aria-hidden="true"><i className="lts-thumb" ref={thumbRef} /></div>
      <div className="lts-foot">
        <div className="lts-savebar">
          <button type="button" className="btn ok" disabled={!canSave || busy} onClick={save}>
            {busy ? 'Menyimpan…' : 'Save'}
          </button>
        </div>
      </div>
    </Screen>
  )
}