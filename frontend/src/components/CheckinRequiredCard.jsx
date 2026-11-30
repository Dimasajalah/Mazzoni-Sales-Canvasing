// frontend/src/components/CheckinRequiredCard.jsx
// Figma (Task Journey, prospek): kartu kuning "Check-in required to complete this task" di atas Task Completion.
import '../styles/checkinreq.css'

const Pin = ({ c, s }) => (
  <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 21s-7-6.2-7-11a7 7 0 0114 0c0 4.8-7 11-7 11z" />
    <circle cx="12" cy="10" r="2.5" />
  </svg>
)

export default function CheckinRequiredCard({ lead, onCheckin }) {
  return (
    <div className="cir">
      <div className="cir-h">
        <Pin c="#8A6D1A" s={17} />
        Check-in required to complete this task
      </div>
      <div className="cir-t">
        You need to check in at {lead?.business_name || 'the customer'} location before you can set Conclusion or complete this task. This confirms the visit actually happened on-site.
      </div>
      <button type="button" className="cir-btn" onClick={onCheckin}>
        <Pin c="#fff" s={15} />
        Check-in Sekarang
      </button>
    </div>
  )
}