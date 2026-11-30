// frontend/src/pages/LeadTaskRoute.jsx
// Memilih halaman untuk /leads/:id/task: task Sample yang memakai kartu form (lihat lib/sampleTask.js) membuka LeadTaskLine,
// selain itu halaman task biasa (LeadTaskStart).
import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { getLead } from '../api'
import { isLineTask } from '../lib/sampleTask'
import LeadTaskLine from './LeadTaskLine'
import LeadTaskStart from './LeadTaskStart'

export default function LeadTaskRoute() {
  const { id } = useParams()
  const [mode, setMode] = useState(null) // null = masih memeriksa

  useEffect(() => {
    let alive = true
    setMode(null)
    getLead(id)
    .then((l) => { if (alive) setMode(!['WIN', 'LOSE'].includes(l?.win_loss) && isLineTask(l?.current_task || l?.currentTask) ? 'line' : 'task') })
      .catch(() => { if (alive) setMode('task') })
    return () => { alive = false }
  }, [id])

  if (mode === null) return null
  return mode === 'line' ? <LeadTaskLine /> : <LeadTaskStart />
}