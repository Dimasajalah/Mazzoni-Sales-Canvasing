// frontend/src/pages/ChooseActivity.jsx
// Dokumen hal. 24 (07 Choose Activity): setelah check-in ulang, sales memilih aktivitas kunjungan ini.
// Satu kartu per jenis tugas yang tersedia di tahap lead (= aksi pada tugas aktifnya).
import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { getVisit } from '../api'
import { Screen } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useUi } from '../context/UiContext'
import { canOrder } from '../lib/roles'
import '../styles/chooseactivity.css'

const ICONS = {
  tag: (<><path d="M20 12l-8 8-9-9V3h8z" /><circle cx="7.5" cy="7.5" r="1.2" /></>),
  box: (<><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" /><path d="M4 7.5l8 4.5 8-4.5M12 12v9" /></>),
  sync: (<><path d="M20 11a8 8 0 00-14.5-3.5M4 4v4h4" /><path d="M4 13a8 8 0 0014.5 3.5M20 20v-4h-4" /></>),
  doc: (<><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5M10 13h6M10 17h6" /></>),
  cart: (<><path d="M3 4h2l2.4 11h10.2l2-8H6.2" /><circle cx="9" cy="19.5" r="1.3" /><circle cx="18" cy="19.5" r="1.3" /></>),
  check: <path d="M5 12l5 5L20 7" />,
  camera: (<><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>),
  clock: (<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>),
  truck: (<><path d="M3 6h11v10H3z" /><path d="M14 10h4l3 3v3h-7z" /><circle cx="7" cy="18" r="1.6" /><circle cx="17" cy="18" r="1.6" /></>),
  layers: (<><path d="M12 3l9 5-9 5-9-5z" /><path d="M3 13l9 5 9-5" /></>),
}

function Ic({ n, size = 22 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[n]}
    </svg>
  )
}

const OPTIONS = {
  brand: { tone: 'blue', icon: 'tag', title: 'Brand Awareness', sub: "Introduce Mazzoni's brand and product range" },
  sample: { tone: 'red', icon: 'box', title: 'New Sample', sub: 'Offer a new product or quantity' },
  feedback: { tone: 'blue', icon: 'sync', title: 'Follow Up Sample', sub: 'Record the customer feedback on a sample already given' },
  quote: { tone: 'violet', icon: 'doc', title: 'Quotation', sub: 'Create or continue the quotation' },
  order: { tone: 'green', icon: 'cart', title: 'Create Order', sub: 'Turn the won quotation into a sales order' },
  conclude: { tone: 'green', icon: 'check', title: 'Complete Task', sub: 'Record the conclusion and the next task' },
  promo: { tone: 'violet', icon: 'tag', title: 'Promo for This Store', sub: 'Promos valid for this customer — apply to the order' },
}

const two = (n) => String(n).padStart(2, '0')

export default function ChooseActivity() {
  const { id } = useParams()
  const loc = useLocation()
  const nav = useNavigate()
  const { user } = useAuth()
  const { showToast } = useUi()
  // Tidak diisi dari loc.state.visit: data dari navigasi sebelumnya bisa basi (mis. task sudah
  // naik tahap sejak kunjungan terakhir ke lead yang sama), dan sempat kerender sebelum data
  // segar dari server datang -- kelihatan sebagai "kelip" konten lama lalu loncat ke yang benar.
  const [visit, setVisit] = useState(null)
  const [elapsed, setElapsed] = useState('00:00')

  useEffect(() => {
    let alive = true
      ; (async () => {
        try {
          const v = await getVisit(id)
          if (alive && v) setVisit(v)
        } catch (e) {
          if (alive) showToast(e.message || 'Gagal memuat kunjungan', { warn: true })
        }
      })()
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const startedAt = visit?.checkin_at || loc.state?.checkedInAt
  useEffect(() => {
    if (!startedAt) return undefined
    const tick = () => {
      const s = Math.max(0, Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000))
      setElapsed(`${two(Math.floor(s / 60))}:${two(s % 60)}`)
    }
    tick()
    const t = setInterval(tick, 1000)
    return () => clearInterval(t)
  }, [startedAt])

  const lead = visit?.lead || null
  const customer = visit?.customer || null
  const task = lead?.current_task || null
  const name = lead?.business_name || customer?.name || 'Customer'
  const address = lead?.address || customer?.address || ''
  const distance = visit?.checkin_distance != null ? `${Math.round(Number(visit.checkin_distance))} m dari lokasi terdaftar` : ''
  const visitId = visit?.id || id

  const STAGE_LABEL = {
    PROSPEK: 'Prospect', LEAD: 'Prospect', BRAND_AWARENESS: 'Brand Awareness',
    SAMPLING: 'Sample', QUOTATION: 'Quotation', WIN: 'Win', DISTRIBUTION: 'Distribution', LOSE: 'Lose',
  }
  const stageLabel = lead ? STAGE_LABEL[lead.status_customer] : null
  const subLine = lead
    ? [stageLabel ? `${stageLabel} Pipeline` : null, lead.customer_code].filter(Boolean).join(' · ')
    : ['Checked in', distance].filter(Boolean).join(' · ')

  const ordering = canOrder(user)
  const actions = (task?.actions || []).filter((a) => OPTIONS[a] && (a !== 'order' || ordering))
  const keys = task ? (actions.length ? actions : ['conclude']) : []
  const stageKey = !lead?.status_customer || lead.status_customer === 'LEAD' ? 'PROSPEK' : lead.status_customer
  const isProspect = Boolean(lead && task) && stageKey === 'PROSPEK'
  // Kartu Brand Awareness untuk Prospect: membuka task Brand Awareness (/visit/:id/brand).
  const isProspectLead = Boolean(lead) && stageKey === 'PROSPEK'
  const hasBrandTask = Boolean(task?.actions?.includes('brand'))

  const hubState = { visitId, visit, customer, lead, distance: visit?.checkin_distance, checkedInAt: visit?.checkin_at }
  const toState =
    lead && task
      ? {
        leadId: lead.id,
        leadTaskId: task.id,
        customerId: lead.customer_id ?? customer?.id ?? null,
        customerName: lead.business_name,
        taskSetId: lead.task_set_id ?? null,
        taskSeq: task.seq ?? null,
        taskClosing: task.is_closing ?? false,
        task: {
          name: task.name,
          task_type: task.task_type,
          stage: task.stage,
          status: task.status,
          remark: task.remark ?? null,
          assignee: task.assignee ? { id: task.assignee.id, name: task.assignee.name } : null,
        },
      }
      : null

  const openBrand = () => {
    if (!hasBrandTask) {
      showToast('Prospect ini belum punya task Brand Awareness aktif', { warn: true })
      return
    }
    nav(`/visit/${visitId}/brand`, { state: { visit } })
  }

  const brandCard = (
    <button type="button" className="ca-opt slim" onClick={openBrand}>
      <span className="ca-ic blue">
        <Ic n="tag" />
      </span>
      <span>
        <div className="ca-t">Brand Awareness</div>
      </span>
      <span className="ca-chev">›</span>
    </button>
  )

  const go = async (key) => {
    if (key === 'promo') return nav(`/visit/${visitId}/promo`, { state: { visit } })
    if (!toState) return
    if (key === 'brand') {
      nav(`/visit/${visitId}/brand`, { state: { visit } })
      return
    }
    if (key === 'conclude') {
      nav(`/visit/${visitId}/complete`, { state: { visit } })
      return
    }
    if (key === 'sample') return nav(`/visit/${visitId}/sample`, { state: { visit } })
    if (key === 'feedback') return nav(`/visit/${visitId}/followup`, { state: { visit } })
    if (key === 'order') return nav(`/visit/${visitId}/order`, { state: { visit } })
    if (key === 'quote') return nav(`/visit/${visitId}/quote`, { state: { visit } })
    return undefined
  }

  return (
    <Screen noNav>
      <div className="topbar ca-top">
        <button type="button" className="back" aria-label="Kembali" onClick={() => nav(-1)}>
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="#16222B" strokeWidth="1.67" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12.5 5l-5 5 5 5" />
          </svg>
        </button>
        <div className="tt" style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: '#16222B', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{name}</div>
          <div className="tt-sub" style={{ fontSize: 11, fontWeight: 400, color: '#9C9487' }}>{subLine}</div>
        </div>
        <span className="ca-chip">
          <Ic n="clock" size={12} />
          {elapsed}
        </span>
      </div>

      {!visit ? (
        <div className="loading-center">Memuat…</div>
      ) : (
        <>
          <div className={`ca-checkin-banner${isProspectLead ? ' tpl' : ''}`}>
            <span className="ca-checkin-ic">
              <Ic n="check" size={16} />
            </span>
            <div>
              <div className="ca-checkin-t">Check-in Berhasil</div>
              <div className="ca-checkin-s">
                {[distance, visit.checkin_photo_url ? 'foto toko tersimpan' : null].filter(Boolean).join(' · ')}
              </div>
            </div>
          </div>

          {isProspectLead || (lead && task) ? (
            <div className="ca-journey-note">
              <span className="ca-journey-note-t">Mau ngapain di kunjungan ini?</span>
              <p>
                Customer ini punya <strong>Journey yang masih jalan</strong> ({isProspect ? 'Prospect' : task?.name || stageLabel || 'Prospect'}) pilih lanjutin
                Journey, atau tetep bisa kunjungan biasa kalau tujuannya cuma order/bayar/retur.
              </p>
            </div>
          ) : null}

          {isProspectLead ? (
            <>
              <button type="button" className="ca-opt slim" onClick={() => nav(`/canvassing/${visitId}`)}>
                <span className="ca-ic blue">
                  <Ic n="cart" size={19} />
                </span>
                <span>
                  <div className="ca-t">Canvassing</div>
                </span>
              </button>
              <button type="button" className="ca-opt slim hot" onClick={() => nav(`/leads/${lead.id}/task`)}>
                <span className="ca-ic violet">
                  <Ic n="box" size={19} />
                </span>
                <span>
                  <div className="ca-t">Continue Sales Journey</div>
                </span>
                <span className="ca-chev">
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#9C9487" strokeWidth="1.47" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M6 4l4 4-4 4" />
                  </svg>
                </span>
              </button>
            </>
          ) : (
            <>
              {keys.length === 0 ? (
                <>
                  <div className="ca-empty">Tidak ada tugas aktif untuk kunjungan ini.</div>
                  {isProspectLead ? brandCard : null}
                </>
              ) : (
                <>
                  {keys.map((k, i) => {
                    const o = OPTIONS[k]
                    return (
                      <button key={k} type="button" className={`ca-opt${i === 0 ? ' hot' : ''}`} onClick={() => go(k)}>
                        <span className={`ca-ic ${o.tone}`}>
                          <Ic n={o.icon} />
                        </span>
                        <span>
                          <div className="ca-t">{o.title}</div>
                          <div className="ca-s">{k === 'conclude' && task?.name ? `${task.name} — ${o.sub}` : o.sub}</div>
                        </span>
                        <span className="ca-chev">›</span>
                      </button>
                    )
                  })}
                </>
              )}

              {lead ? (
                <button type="button" className="ca-opt" onClick={() => go('promo')}>
                  <span className={`ca-ic ${OPTIONS.promo.tone}`}>
                    <Ic n={OPTIONS.promo.icon} />
                  </span>
                  <span>
                    <div className="ca-t">{OPTIONS.promo.title}</div>
                    <div className="ca-s">{OPTIONS.promo.sub}</div>
                  </span>
                  <span className="ca-chev">›</span>
                </button>
              ) : null}

              <button type="button" className="ca-end" onClick={() => nav(`/canvassing/${visitId}`)}>
                Selesaikan Kunjungan (Checkout)
              </button>
            </>
          )}

          <div className="ca-note-bar">
            <p className="ca-note">Tap salah satu kartu di atas untuk lanjut</p>
          </div>
        </>
      )}
    </Screen>
  )
}
