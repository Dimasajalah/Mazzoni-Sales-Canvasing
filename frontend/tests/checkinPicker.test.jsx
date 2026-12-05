import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const geo = vi.hoisted(() => ({ refresh: () => Promise.resolve() }))

vi.mock('../src/api/index.js', () => ({
  checkinVisit: vi.fn(),
  getCustomer: vi.fn(),
  getCustomers: vi.fn(),
  getLead: vi.fn(),
  getLeads: vi.fn(),
  getVisits: vi.fn(),
}))
vi.mock('../src/hooks/useGeolocation.js', () => ({
  useGeolocation: () => ({ coords: null, refresh: geo.refresh, loading: false }),
}))
vi.mock('../src/components/CheckinMap.jsx', () => ({ default: () => null }))

import * as api from '../src/api/index.js'
import { UiProvider } from '../src/context/UiContext.jsx'
import { PhoneFrame } from '../src/components/PhoneFrame.jsx'
import Checkin from '../src/pages/Checkin.jsx'

const shell = (state) =>
  render(
    <MemoryRouter initialEntries={[{ pathname: '/checkin', state }]}>
      <UiProvider>
        <PhoneFrame>
          <Routes>
            <Route path="/checkin" element={<Checkin />} />
          </Routes>
        </PhoneFrame>
      </UiProvider>
    </MemoryRouter>,
  )

const now = new Date().toISOString()
const old = new Date(Date.now() - 3 * 86400000).toISOString()

beforeEach(() => {
  vi.clearAllMocks()
  api.getVisits.mockImplementation((p = {}) =>
    Promise.resolve({
      data: p.open ? [] : [
        { id: 1, lead_id: 11, customer_id: null, checkin_at: now },
        { id: 2, lead_id: null, customer_id: 21, checkin_at: now },
        { id: 3, lead_id: null, customer_id: 22, checkin_at: old },
      ],
    }))
  api.getLeads.mockResolvedValue({
    data: [
      { id: 11, business_name: 'Lead Sudah', customer_id: null },
      { id: 12, business_name: 'Lead Baru', customer_id: null, city: 'Solo', latitude: -7.5, longitude: 110.8 },
      { id: 13, business_name: 'Lead Tertaut', customer_id: 23 },
    ],
  })
  api.getCustomers.mockResolvedValue({
    data: [
      { id: 21, name: 'Cust Sudah' },
      { id: 22, name: 'Cust Kemarin' },
      { id: 23, name: 'Cust Tertaut Lead' },
      { id: 24, name: 'Cust Epicor Baru' },
    ],
  })
  api.getLead.mockResolvedValue({ id: 99, business_name: 'Lead Dari Halaman Lain' })
})

describe('Sales Visit (Checkin): pemilih customer dari daftar belum check-in', () => {
  it('tanpa target menampilkan kartu "Pilih customer" dan tombol check-in nonaktif', async () => {
    shell(undefined)
    expect(await screen.findByText('Pilih customer')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Check-in Sekarang/ })).toBeDisabled()
  })

  it('mengetuk kartu membuka daftar yang hanya berisi yang belum check-in hari ini', async () => {
    const user = userEvent.setup()
    shell(undefined)
    await user.click(await screen.findByText(/Ketuk untuk memilih \(4 belum check-in\)/))
    expect(await screen.findByText('Pilih customer · belum check-in (4)')).toBeInTheDocument()
    const list = within(document.querySelector('.sheet'))
    expect(list.getByText('Lead Baru')).toBeInTheDocument()
    expect(list.getByText('Lead Tertaut')).toBeInTheDocument()
    expect(list.getByText('Cust Kemarin')).toBeInTheDocument()
    expect(list.getByText('Cust Epicor Baru')).toBeInTheDocument()
    expect(list.queryByText('Lead Sudah')).toBeNull()
    expect(list.queryByText('Cust Sudah')).toBeNull()
    expect(list.queryByText('Cust Tertaut Lead')).toBeNull()
  })

  it('memilih lead mengisi kartu dengan nama lead itu', async () => {
    const user = userEvent.setup()
    shell(undefined)
    await user.click(await screen.findByText(/Ketuk untuk memilih/))
    await user.click(await within(document.querySelector('.sheet')).findByText('Lead Baru'))
    await screen.findByText(/Pilih customer · belum check-in/)
    expect(document.querySelector('.ck-cust-name')).toHaveTextContent('Lead Baru')
  })

  it('pencarian di daftar menyaring nama', async () => {
    const user = userEvent.setup()
    shell(undefined)
    await user.click(await screen.findByText(/Ketuk untuk memilih/))
    const sheet = within(document.querySelector('.sheet'))
    await user.type(sheet.getByPlaceholderText('Search by [Name]'), 'epicor')
    expect(sheet.getByText('Cust Epicor Baru')).toBeInTheDocument()
    expect(sheet.queryByText('Lead Baru')).toBeNull()
  })

  it('target dari halaman lain tetap: tanpa pemilih dan tanpa memuat daftar', async () => {
    shell({ leadId: 99 })
    expect(await screen.findByText('Lead Dari Halaman Lain')).toBeInTheDocument()
    expect(api.getLeads).not.toHaveBeenCalled()
    expect(screen.queryByText(/Ketuk untuk memilih/)).toBeNull()
  })
})