// frontend/src/pages/LeadTaskStart.jsx
// Dokumen hal. 35 (Task Journey): halaman task pertama untuk Lead yang dibuat lewat
// "Create Opportunity" dari Customer Detail -- belum ada visit, jadi datanya diambil
// langsung dari Lead (bukan dari getVisit seperti TaskBrand.jsx).
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { getLead, getLeadTasksOf, getTaskSets, getVisits } from '../api'
import { hasCheckinToday } from '../lib/visitCheck'
import BrandAwarenessForm from '../components/BrandAwarenessForm'
import { JourneyTaskInfoCard } from '../components/JourneyTaskInfoCard'
import JourneyQuoteCard from '../components/JourneyQuoteCard'
import CheckinRequiredCard from '../components/CheckinRequiredCard'
import QuoteResultCompletion from '../components/QuoteResultCompletion'
import '../styles/winquote.css'
import { Screen } from '../components/ui'
import { useUi } from '../context/UiContext'
import { listOf } from '../lib/format'
import '../styles/customerdetail.css'

export default function LeadTaskStart() {
  const { id } = useParams()
  const nav = useNavigate()
  const { showToast } = useUi()
  const [lead, setLead] = useState(null)
  const [loading, setLoading] = useState(true)
  const [taskSets, setTaskSets] = useState([])
  const [footEl, setFootEl] = useState(null)
  const [winTask, setWinTask] = useState(undefined) // undefined = memuat, null = tidak ada
  const [checkedIn, setCheckedIn] = useState(undefined) // undefined = memuat, true/false = hasil cek kunjungan hari ini

  useEffect(() => {
    let alive = true
      ; (async () => {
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

  // Setelah Save: tetap di halaman Task Journey, muat ulang Lead supaya task berikutnya tampil (Figma hal. 40).
  const reload = async () => {
    try {
      setLead(await getLead(id))
      document.querySelector('.lts-page .cd-scroll')?.scrollTo(0, 0)
    } catch (e) {
      showToast(e.message || 'Gagal memuat Opportunity', { warn: true })
    }
  }

  useEffect(() => {
    let alive = true
    getTaskSets()
      .then((r) => { if (alive) setTaskSets(listOf(r)) })
      .catch(() => { })
    return () => { alive = false }
  }, [])

  // Lead Win tidak punya task aktif: tampilkan task Quote Result (QRSLT) yang sudah selesai.
  useEffect(() => {
    if (!lead) return undefined
    if (!['WIN', 'LOSE'].includes(lead.win_loss)) { setWinTask(null); return undefined }
    setWinTask(undefined)
    let alive = true
    getLeadTasksOf(lead.id)
      .then((r) => {
        if (!alive) return
        const found = listOf(r)
          .filter((t) => ['QRSLT', 'QWIN'].includes(t.code) || Number(t.seq) === 150)
          .sort((a, b) => b.id - a.id)[0]
        setWinTask(found || null)
      })
      .catch(() => { if (alive) setWinTask(null) })
    return () => { alive = false }
  }, [lead?.id, lead?.win_loss])

  const isWin = ['WIN', 'LOSE'].includes(lead?.win_loss)
  const task = isWin ? winTask || null : lead?.current_task || lead?.currentTask || null
  const taskSet = taskSets.find((t) => t.id === lead?.task_set_id)
  // Task Journey B2B baru bisa diselesaikan setelah check-in di lokasi (Figma: "Check-in required to complete this task").
  const needCheckin = !isWin && ['JRNB2B', 'JB2C'].includes(task?.code)
  const locked = needCheckin && checkedIn !== true

  useEffect(() => {
    if (!lead?.id || !needCheckin) { setCheckedIn(undefined); return undefined }
    let alive = true
    Promise.all([
      getVisits({ lead_id: lead.id }),
      lead.customer_id ? getVisits({ customer_id: lead.customer_id }) : Promise.resolve(null),
    ])
      .then(([a, b]) => {
        if (!alive) return
        setCheckedIn(hasCheckinToday([...listOf(a), ...listOf(b)], lead))
      })
      .catch(() => { if (alive) setCheckedIn(false) })
    return () => { alive = false }
  }, [lead?.id, lead?.customer_id, needCheckin])

  // Thumb scroll bar buatan sendiri (Figma 48: 4 x 202,12 px, jalur 4px di antara header dan bar Save). Scroll bar bawaan disembunyikan di journeytaskinfo.css.
  const scrollRef = useRef(null)
  const trackRef = useRef(null)
  const thumbRef = useRef(null)
  useEffect(() => {
    const el = scrollRef.current
    const track = trackRef.current
    const thumb = thumbRef.current
    if (!el || !track || !thumb) return undefined
    const update = () => {
      const max = el.scrollHeight - el.clientHeight
      if (max <= 4) { track.style.display = 'none'; return }
      const trackH = el.clientHeight - 8
      const h = Math.min(202.12, trackH - 10)
      track.style.display = 'block'
      track.style.top = `${el.offsetTop + 4}px`
      track.style.height = `${trackH}px`
      thumb.style.height = `${h}px`
      thumb.style.top = `${4.91 + (el.scrollTop / max) * (trackH - h - 9.82)}px`
    }
    update()
    el.addEventListener('scroll', update, { passive: true })
    const ro = new ResizeObserver(update)
    ro.observe(el)
    Array.from(el.children).forEach((c) => ro.observe(c))
    return () => { el.removeEventListener('scroll', update); ro.disconnect() }
  }, [loading, lead, task?.id])

  return (
    <Screen noNav className="cd-page lts-page">
      <div className="topbar cd-top">
        <button type="button" className="back" aria-label="Kembali" onClick={() => nav(-1)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>
        <div className="tt" style={{ flex: 1, minWidth: 0 }}>
          <div>{task?.name || ''}</div>
          <div className="tt-sub">{lead?.business_name || ''}</div>
        </div>
        {(lead?.epicor_quote_num ?? lead?.id) && <div style={{ color: '#1F8A4C', fontSize: 14, fontWeight: 700 }}>{lead.epicor_quote_num ?? lead.id}</div>}
      </div>

      <div className="cd-scroll" ref={scrollRef}>
        {loading || (['WIN', 'LOSE'].includes(lead?.win_loss) && winTask === undefined) || (lead && winTask === undefined && !lead.current_task && !lead.currentTask) ? (
          <div className="loading-center">Memuat…</div>
        ) : !lead ? (
          <div className="muted">Opportunity tidak ditemukan</div>
        ) : !task ? (
          <div className="muted">{isWin ? 'Belum ada task Quote Result untuk Opportunity ini.' : 'Belum ada tugas aktif untuk Opportunity ini.'}</div>
        ) : isWin ? (
          <>
            <JourneyTaskInfoCard lead={lead} task={task} />
            <JourneyQuoteCard lead={lead} winMode />
            <QuoteResultCompletion task={task} lead={lead} onCreateOrder={() => showToast('Create Order segera hadir', { warn: true })} />
          </>
        ) : (
          <>
            <JourneyTaskInfoCard lead={lead} task={task} />
            {needCheckin && checkedIn === false && (
              <CheckinRequiredCard lead={lead} onCheckin={() => nav('/checkin', { state: { leadId: lead.id, lead } })} />
            )}
            <div className={locked ? 'lts-locked' : undefined}>
              <BrandAwarenessForm
                key={task.id}
                lead={lead}
                task={task}
                taskSet={taskSet}
                showToast={showToast}
                onDone={(res) => (res?.next_task ? reload() : nav('/journey'))}
                journey
                onAddLine={() => nav(`/leads/${lead.id}/task/line`)}
                footerEl={footEl}
              />
            </div>
          </>
        )}
      </div>
      <div className="lts-track" ref={trackRef} aria-hidden="true"><i className="lts-thumb" ref={thumbRef} /></div>
      <div className={`lts-foot${locked ? ' locked' : ''}`} ref={setFootEl}>
        {isWin && (
          <div className="lts-savebar">
            <button type="button" className="wq-save" onClick={() => showToast('Task Quote Result sudah selesai, tidak ada perubahan yang disimpan', { warn: true })}>Save</button>
          </div>
        )}
      </div>
    </Screen>
  )
}