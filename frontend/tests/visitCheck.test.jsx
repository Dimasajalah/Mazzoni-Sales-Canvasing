import { describe, expect, it } from 'vitest'
import { hasCheckinToday } from '../src/lib/visitCheck.js'

const now = new Date('2026-12-05T10:00:00')
const today = '2026-12-05T08:00:00'
const yesterday = '2026-12-04T08:00:00'
const lead = { id: 148, customer_id: 56 }

describe('hasCheckinToday', () => {
  it('true bila ada check-in hari ini ke lead yang sama', () => {
    expect(hasCheckinToday([{ lead_id: 148, checkin_at: today }], lead, now)).toBe(true)
  })
  it('true bila check-in hari ini tercatat ke customer yang sama', () => {
    expect(hasCheckinToday([{ lead_id: null, customer_id: 56, checkin_at: today }], lead, now)).toBe(true)
  })
  it('true bila check-in hari ini tercatat ke lead lain milik customer yang sama', () => {
    expect(hasCheckinToday([{ lead_id: 90, customer_id: null, lead: { customer_id: 56 }, checkin_at: today }], lead, now)).toBe(true)
  })
  it('false bila check-in kemarin', () => {
    expect(hasCheckinToday([{ lead_id: 148, checkin_at: yesterday }], lead, now)).toBe(false)
  })
  it('false bila check-in hari ini milik customer lain', () => {
    expect(hasCheckinToday([{ lead_id: 91, customer_id: 77, lead: { customer_id: 77 }, checkin_at: today }], lead, now)).toBe(false)
  })
  it('lead tanpa customer hanya cocok lewat lead_id', () => {
    const solo = { id: 5, customer_id: null }
    expect(hasCheckinToday([{ lead_id: 6, customer_id: null, checkin_at: today }], solo, now)).toBe(false)
    expect(hasCheckinToday([{ lead_id: 5, checkin_at: today }], solo, now)).toBe(true)
  })
  it('false untuk daftar kosong atau lead kosong', () => {
    expect(hasCheckinToday([], lead, now)).toBe(false)
    expect(hasCheckinToday(null, lead, now)).toBe(false)
    expect(hasCheckinToday([{ lead_id: 148, checkin_at: today }], null, now)).toBe(false)
  })
})