// frontend/src/components/CreateOpportunitySheet.jsx
// Dokumen hal. 33-34 (Panel Create Opportunity): bikin Lead baru dari Customer yang sudah ada
// (bukan prospek baru dari nol). Dipakai lewat openSheet() dari Customer Detail.
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { createLead, getNextLeadNumber, getTaskSets } from '../api'
import { listOf } from '../lib/format'
import '../styles/createopportunity.css'

export default function CreateOpportunitySheet({ customer, showToast, onClose }) {
    const [taskSets, setTaskSets] = useState([])
    const [taskSetId, setTaskSetId] = useState(null)
    const [busy, setBusy] = useState(false)
    const [nextNumber, setNextNumber] = useState(null)
    const nav = useNavigate()

    useEffect(() => {
        let alive = true
        getNextLeadNumber()
            .then((r) => { if (alive) setNextNumber(r?.number ?? null) })
            .catch(() => { })
        return () => { alive = false }
    }, [])

    useEffect(() => {
        let alive = true
        getTaskSets()
            .then((r) => {
                const sets = listOf(r)
                if (!alive) return
                setTaskSets(sets)
                // default: ikuti is_b2b customer kalau Task Set-nya ketemu
                const guess = sets.find((s) => s.name?.toUpperCase() === (customer.is_b2b ? 'B2B' : 'B2C'))
                setTaskSetId(guess?.id ?? sets[0]?.id ?? null)
            })
            .catch((e) => showToast(e.message || 'Gagal memuat Task Set', { warn: true }))
        return () => { alive = false }
    }, [customer.is_b2b, showToast])

    const confirm = async () => {
        if (!taskSetId) return
        setBusy(true)
        try {
            const lead = await createLead({ customer_id: customer.id, task_set_id: taskSetId })
            showToast(lead?.epicor_quote_num ? `Opportunity ${lead.epicor_quote_num} dibuat` : 'Opportunity dibuat')
            onClose?.()
            nav('/journey')
        } catch (e) {
            showToast(e.message || 'Gagal membuat Opportunity', { error: true })
        } finally {
            setBusy(false)
        }
    }

    return (
        <div>
            <div className="co-head">
                <div className="co-title">Create Opportunity</div>
                <button type="button" className="co-x" aria-label="Tutup" onClick={() => onClose?.()}>
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
                </button>
            </div>
            <p className="co-sub">Create Opportunity for start journey</p>

            <div className="co-cust">
                <span className="co-cust-ic">{customer.name?.slice(0, 2).toUpperCase() || '—'}</span>
                <div>
                    <small>Customer</small>
                    <b>{customer.name}</b>
                    <span>{[customer.customer_group, customer.city].filter(Boolean).join(' · ')}</span>
                </div>
            </div>

            <div className="co-field">
                <label>Opportunity</label>
                <div className="co-opp-box">
                    <span>{nextNumber ?? '—'}</span>
                    <span className="co-opp-auto">Auto</span>
                </div>
            </div>

            <div className="co-field">
                <label>Task Set *</label>
                <div className="co-taskset-row">
                    {taskSets.map((t) => {
                        const isB2B = t.name?.toUpperCase() === 'B2B'
                        return (
                            <button
                                key={t.id}
                                type="button"
                                className={`co-taskset-btn${taskSetId === t.id ? ' on' : ''}`}
                                onClick={() => setTaskSetId(t.id)}
                            >
                                {isB2B ? (
                                    <svg
                                        width="22"
                                        height="22"
                                        viewBox="0 0 24 24"
                                        fill="none"
                                        stroke="#1E4FD6"
                                        strokeWidth="1.8"
                                        strokeLinecap="square"
                                        strokeLinejoin="miter"
                                    >
                                        <path d="M5 20V5L13 2V20" />
                                        <path d="M13 10H19L22 13V20" />
                                        <path d="M3 20H22" strokeWidth="2.2" />
                                    </svg>
                                ) : (
                                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="9" cy="20" r="1.2" /><circle cx="17" cy="20" r="1.2" /><path d="M3 3h2l2.6 12.4a2 2 0 002 1.6h8a2 2 0 002-1.8L21 7H6" /></svg>
                                )}
                                <span>{t.name}</span>
                            </button>
                        )
                    })}
                </div>
            </div>

            <div className="co-foot">
                <button type="button" className="co-cancel" onClick={() => onClose?.()}>
                    Cancel
                </button>
                <button type="button" className="co-create" disabled={!taskSetId || busy} onClick={confirm}>
                    {!busy && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14M5 12h14" /></svg>}
                    {busy ? 'Membuat…' : 'Create Opportunity'}
                </button>
            </div>
        </div>
    )
}