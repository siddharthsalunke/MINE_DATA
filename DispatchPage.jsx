import { useEffect, useState } from 'react'
import { Edit2, FileText, Plus, Printer, RotateCcw, Search, Trash2, X } from 'lucide-react'
import { api } from '../api/client'
import { AlertBanner } from '../components/AlertBanner'
import { formatInr, formatMt, formatNum, STANDARD_GRADES, todayIso } from '../utils/formatters'

const EMPTY_FORM = () => ({
  date: todayIso(),
  challan_no: '',
  customer_name: '',
  vehicle_no: '',
  driver_name: '',
  product_grade: '20mm',
  gross_wt_mt: '',
  tare_wt_mt: '0',
  permitted_wt_mt: '0',
  billable_wt_mt: '',
  billable_manual: false,
  rate_per_mt_inr: '',
  agc_tax_amount_inr: '0',
  royalty_permit_no: '',
  crusher_arrival_time: '',
  crusher_departure_time: '',
  destination: '',
  destination_arrival_time: '',
  remarks: '',
})

export function DispatchPage({ masterData, initialFilters = null }) {
  const [rows, setRows] = useState([])
  const [form, setForm] = useState(EMPTY_FORM)
  const [editingId, setEditingId] = useState(null)
  const [filters, setFilters] = useState(() => ({
    date_from: '',
    date_to: '',
    customer_name: '',
    product_grade: '',
    search: '',
    ...(initialFilters || {}),
  }))
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState(null)
  const [lastSavedDispatch, setLastSavedDispatch] = useState(null)
  const [downloadingKey, setDownloadingKey] = useState('')

  async function loadRows(activeFilters = filters) {
    setLoading(true)
    try {
      const data = await api.listTable('/api/dispatch', activeFilters)
      setRows(data)
    } catch (err) {
      setNotice({ type: 'error', text: err.message })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    api
      .listTable('/api/dispatch', initialFilters || {})
      .then((data) => {
        if (active) setRows(data)
      })
      .catch((err) => {
        if (active) setNotice({ type: 'error', text: err.message })
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  function handleVehicleChange(val) {
    const upper = val.toUpperCase()
    const match = (masterData.vehicles || []).find(
      (v) => v.vehicle_no.toUpperCase() === upper.trim()
    )
    setForm((prev) => ({
      ...prev,
      vehicle_no: upper,
      tare_wt_mt: match ? String(match.tare_wt_mt || 0) : prev.tare_wt_mt,
      permitted_wt_mt: match ? String(match.permitted_wt_mt || 0) : prev.permitted_wt_mt,
      driver_name: match && !prev.driver_name ? match.default_driver_name || '' : prev.driver_name,
    }))
  }

  function handleGradeChange(val) {
    const match = (masterData.materials || []).find(
      (m) => m.name.toLowerCase() === val.trim().toLowerCase()
    )
    setForm((prev) => ({
      ...prev,
      product_grade: val,
      rate_per_mt_inr:
        match && Number(match.default_rate_inr || 0) > 0 && !prev.rate_per_mt_inr
          ? String(match.default_rate_inr)
          : prev.rate_per_mt_inr,
    }))
  }

  const gross = Number(form.gross_wt_mt || 0)
  const tare = Number(form.tare_wt_mt || 0)
  const permitted = Number(form.permitted_wt_mt || 0)
  const netWt = Math.max(0, Number((gross - tare).toFixed(3)))
  const excessWt = Math.max(0, Number((netWt - permitted).toFixed(3)))
  const billableWt = form.billable_manual ? Number(form.billable_wt_mt || 0) : netWt
  const rate = Number(form.rate_per_mt_inr || 0)
  const salesRevenue = Number((billableWt * rate).toFixed(2))
  const agcTax = Number(form.agc_tax_amount_inr || 0)

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setNotice(null)
    try {
      const payload = {
        date: form.date,
        challan_no: form.challan_no,
        customer_name: form.customer_name,
        vehicle_no: form.vehicle_no,
        driver_name: form.driver_name,
        product_grade: form.product_grade,
        gross_wt_mt: Number(form.gross_wt_mt || 0),
        tare_wt_mt: Number(form.tare_wt_mt || 0),
        permitted_wt_mt: Number(form.permitted_wt_mt || 0),
        billable_wt_mt: form.billable_manual ? Number(form.billable_wt_mt || 0) : null,
        rate_per_mt_inr: Number(form.rate_per_mt_inr || 0),
        agc_tax_amount_inr: Number(form.agc_tax_amount_inr || 0),
        royalty_permit_no: form.royalty_permit_no,
        crusher_arrival_time: form.crusher_arrival_time,
        crusher_departure_time: form.crusher_departure_time,
        destination: form.destination,
        destination_arrival_time: form.destination_arrival_time,
        remarks: form.remarks,
      }

      if (editingId) {
        const updated = await api.updateRow('/api/dispatch', editingId, payload)
        setLastSavedDispatch(updated)
        setNotice({ type: 'success', text: `Updated dispatch challan ${updated.challan_no || editingId}.` })
      } else {
        const created = await api.createRow('/api/dispatch', payload)
        setLastSavedDispatch(created)
        setNotice({ type: 'success', text: `Saved dispatch challan ${created.challan_no} (${created.id}).` })
      }
      setForm(EMPTY_FORM())
      setEditingId(null)
      await loadRows()
    } catch (err) {
      setNotice({ type: 'error', text: err.message })
    } finally {
      setSaving(false)
    }
  }

  function startEdit(row) {
    const manualDiffers = Number(row.billable_wt_mt || 0) !== Number(row.net_wt_mt || 0)
    setEditingId(row.id)
    setForm({
      date: row.date || todayIso(),
      challan_no: row.challan_no || '',
      customer_name: row.customer_name || '',
      vehicle_no: row.vehicle_no || '',
      driver_name: row.driver_name || '',
      product_grade: row.product_grade || '',
      gross_wt_mt: row.gross_wt_mt || '0',
      tare_wt_mt: row.tare_wt_mt || '0',
      permitted_wt_mt: row.permitted_wt_mt || '0',
      billable_wt_mt: row.billable_wt_mt || '',
      billable_manual: manualDiffers,
      rate_per_mt_inr: row.rate_per_mt_inr || '0',
      agc_tax_amount_inr: row.agc_tax_amount_inr || '0',
      royalty_permit_no: row.royalty_permit_no || '',
      crusher_arrival_time: row.crusher_arrival_time || '',
      crusher_departure_time: row.crusher_departure_time || '',
      destination: row.destination || '',
      destination_arrival_time: row.destination_arrival_time || '',
      remarks: row.remarks || '',
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function handleDownloadPdf(record, docType) {
    const key = `${record.id}:${docType}`
    setDownloadingKey(key)
    try {
      await api.downloadDispatchPdf(record.id, docType, record.challan_no)
    } catch (err) {
      setNotice({ type: 'error', text: err.message })
    } finally {
      setDownloadingKey('')
    }
  }

  async function handleDelete(id) {
    if (!window.confirm(`Delete dispatch record ${id}?`)) return
    try {
      await api.deleteRow('/api/dispatch', id)
      setNotice({ type: 'success', text: `Deleted ${id}.` })
      await loadRows()
    } catch (err) {
      setNotice({ type: 'error', text: err.message })
    }
  }

  const gradeOptions = Array.from(
    new Set([
      ...STANDARD_GRADES,
      ...(masterData.materials || [])
        .filter((m) => m.category === 'finished_aggregate')
        .map((m) => m.name),
    ])
  )

  const totalSales = rows.reduce((s, r) => s + Number(r.total_sales_inr || 0), 0)
  const totalAgc = rows.reduce((s, r) => s + Number(r.agc_tax_amount_inr || 0), 0)
  const totalNet = rows.reduce((s, r) => s + Number(r.net_wt_mt || 0), 0)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {notice && (
        <AlertBanner type={notice.type} message={notice.text} onClose={() => setNotice(null)} />
      )}

      {lastSavedDispatch && (
        <div
          className="alert alert-info"
          style={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}
        >
          <div>
            <strong>Ready to Print (.pdf):</strong> Challan{' '}
            <strong>{lastSavedDispatch.challan_no}</strong> ({lastSavedDispatch.vehicle_no} &bull;{' '}
            {lastSavedDispatch.customer_name})
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={downloadingKey === `${lastSavedDispatch.id}:destination_receipt`}
              onClick={() => handleDownloadPdf(lastSavedDispatch, 'destination_receipt')}
            >
              <FileText size={14} />{' '}
              {downloadingKey === `${lastSavedDispatch.id}:destination_receipt`
                ? 'Generating...'
                : 'Destination Receipt (.pdf)'}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={downloadingKey === `${lastSavedDispatch.id}:gate_pass`}
              onClick={() => handleDownloadPdf(lastSavedDispatch, 'gate_pass')}
            >
              <Printer size={14} />{' '}
              {downloadingKey === `${lastSavedDispatch.id}:gate_pass`
                ? 'Generating...'
                : 'Gate Pass (.pdf)'}
            </button>
            <button
              type="button"
              onClick={() => setLastSavedDispatch(null)}
              aria-label="Dismiss print options"
              style={{
                background: 'transparent',
                border: 'none',
                cursor: 'pointer',
                color: 'inherit',
                padding: '2px',
              }}
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">
            {editingId ? `Edit Sales & Dispatch (${editingId})` : 'New Sales & Dispatch Challan'}
          </h3>
          {editingId && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setEditingId(null)
                setForm(EMPTY_FORM())
              }}
            >
              <RotateCcw size={14} /> Cancel Edit
            </button>
          )}
        </div>
        <form className="card-body" onSubmit={handleSubmit}>
          <div className="form-grid">
            <div className="field">
              <label>Date *</label>
              <input
                type="date"
                required
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Challan No *</label>
              <input
                required
                placeholder="e.g. CH-001"
                value={form.challan_no}
                onChange={(e) => setForm({ ...form, challan_no: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Customer Name *</label>
              <input
                required
                list="dispatch-customers"
                value={form.customer_name}
                onChange={(e) => setForm({ ...form, customer_name: e.target.value })}
              />
              <datalist id="dispatch-customers">
                {(masterData.customers || []).map((c) => (
                  <option key={c.id} value={c.name} />
                ))}
              </datalist>
            </div>
            <div className="field">
              <label>Vehicle No *</label>
              <input
                required
                list="dispatch-vehicles"
                placeholder="e.g. KA01AB1234"
                value={form.vehicle_no}
                onChange={(e) => handleVehicleChange(e.target.value)}
              />
              <datalist id="dispatch-vehicles">
                {(masterData.vehicles || []).map((v) => (
                  <option key={v.id} value={v.vehicle_no} />
                ))}
              </datalist>
            </div>
            <div className="field">
              <label>Driver Name</label>
              <input
                value={form.driver_name}
                onChange={(e) => setForm({ ...form, driver_name: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Product Grade *</label>
              <input
                required
                list="dispatch-grades"
                value={form.product_grade}
                onChange={(e) => handleGradeChange(e.target.value)}
              />
              <datalist id="dispatch-grades">
                {gradeOptions.map((g) => (
                  <option key={g} value={g} />
                ))}
              </datalist>
            </div>
            <div className="field">
              <label>Gross Weight (MT) *</label>
              <input
                type="number"
                min="0"
                step="0.001"
                required
                value={form.gross_wt_mt}
                onChange={(e) => setForm({ ...form, gross_wt_mt: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Tare Weight (MT)</label>
              <input
                type="number"
                min="0"
                step="0.001"
                value={form.tare_wt_mt}
                onChange={(e) => setForm({ ...form, tare_wt_mt: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Permitted Weight (MT)</label>
              <input
                type="number"
                min="0"
                step="0.001"
                value={form.permitted_wt_mt}
                onChange={(e) => setForm({ ...form, permitted_wt_mt: e.target.value })}
              />
            </div>
            <div className="field">
              <label>
                Billable Weight (MT){' '}
                <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>
                  (Default = Net Wt)
                </span>
              </label>
              <input
                type="number"
                min="0"
                step="0.001"
                value={form.billable_manual ? form.billable_wt_mt : netWt}
                onChange={(e) =>
                  setForm({
                    ...form,
                    billable_manual: e.target.value !== '',
                    billable_wt_mt: e.target.value,
                  })
                }
              />
            </div>
            <div className="field">
              <label>Rate per MT (INR) *</label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={form.rate_per_mt_inr}
                onChange={(e) => setForm({ ...form, rate_per_mt_inr: e.target.value })}
              />
            </div>
            <div className="field">
              <label>AGC Tax Amount (INR, Separate)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.agc_tax_amount_inr}
                onChange={(e) => setForm({ ...form, agc_tax_amount_inr: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Royalty / Permit No (Optional)</label>
              <input
                value={form.royalty_permit_no}
                onChange={(e) => setForm({ ...form, royalty_permit_no: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Destination</label>
              <input
                value={form.destination}
                onChange={(e) => setForm({ ...form, destination: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Crusher Arrival (HH:MM)</label>
              <input
                type="time"
                value={form.crusher_arrival_time}
                onChange={(e) => setForm({ ...form, crusher_arrival_time: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Crusher Departure (HH:MM)</label>
              <input
                type="time"
                value={form.crusher_departure_time}
                onChange={(e) => setForm({ ...form, crusher_departure_time: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Destination Arrival (HH:MM)</label>
              <input
                type="time"
                value={form.destination_arrival_time}
                onChange={(e) => setForm({ ...form, destination_arrival_time: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Remarks</label>
              <input
                value={form.remarks}
                onChange={(e) => setForm({ ...form, remarks: e.target.value })}
              />
            </div>
          </div>

          <div className="calc-strip">
            <div className="calc-item">
              <span>Net Weight</span>
              <strong>{formatMt(netWt)}</strong>
            </div>
            <div className="calc-item">
              <span>Excess Weight</span>
              <strong>{formatMt(excessWt)}</strong>
            </div>
            <div className="calc-item">
              <span>Billable Weight</span>
              <strong>{formatMt(billableWt)}</strong>
            </div>
            <div className="calc-item">
              <span>Sales Revenue (Excl. AGC)</span>
              <strong>{formatInr(salesRevenue)}</strong>
            </div>
            <div className="calc-item">
              <span>AGC Tax (Separate)</span>
              <strong>{formatInr(agcTax)}</strong>
            </div>
          </div>

          <div className="btn-row">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Plus size={16} /> {saving ? 'Saving...' : editingId ? 'Update Challan' : 'Save Dispatch Challan'}
            </button>
            {form.billable_manual && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setForm({ ...form, billable_manual: false, billable_wt_mt: '' })}
              >
                Reset Billable to Net Wt
              </button>
            )}
          </div>
        </form>
      </div>

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">Sales &amp; Dispatch Register ({rows.length})</h3>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <span className="badge">Net: {formatMt(totalNet)}</span>
            <span className="badge">Sales Revenue: {formatInr(totalSales)}</span>
            <span className="badge badge-tax">AGC Tax: {formatInr(totalAgc)}</span>
          </div>
        </div>
        <div className="filter-bar">
          <div className="field">
            <label>From Date</label>
            <input
              type="date"
              value={filters.date_from}
              onChange={(e) => setFilters({ ...filters, date_from: e.target.value })}
            />
          </div>
          <div className="field">
            <label>To Date</label>
            <input
              type="date"
              value={filters.date_to}
              onChange={(e) => setFilters({ ...filters, date_to: e.target.value })}
            />
          </div>
          <div className="field">
            <label>Customer</label>
            <input
              placeholder="Customer name"
              value={filters.customer_name}
              onChange={(e) => setFilters({ ...filters, customer_name: e.target.value })}
            />
          </div>
          <div className="field">
            <label>Grade</label>
            <input
              list="dispatch-grades"
              placeholder="Grade"
              value={filters.product_grade}
              onChange={(e) => setFilters({ ...filters, product_grade: e.target.value })}
            />
          </div>
          <div className="field">
            <label>Search</label>
            <input
              placeholder="Challan, vehicle, permit..."
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
            />
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => loadRows(filters)}>
            <Search size={14} /> Apply
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              const reset = { date_from: '', date_to: '', customer_name: '', product_grade: '', search: '' }
              setFilters(reset)
              loadRows(reset)
            }}
          >
            Reset
          </button>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Challan</th>
                <th>Customer</th>
                <th>Vehicle</th>
                <th>Grade</th>
                <th className="num">Net (MT)</th>
                <th className="num">Excess (MT)</th>
                <th className="num">Billable (MT)</th>
                <th className="num">Rate (INR)</th>
                <th className="num">Sales (INR)</th>
                <th className="num">AGC Tax (INR)</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={12} className="empty-state">Loading records...</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={12} className="empty-state">No dispatch challans yet.</td></tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id}>
                    <td>{r.date}</td>
                    <td><strong>{r.challan_no}</strong></td>
                    <td>{r.customer_name}</td>
                    <td>{r.vehicle_no}</td>
                    <td><span className="badge">{r.product_grade}</span></td>
                    <td className="num">{formatNum(r.net_wt_mt, 3)}</td>
                    <td className="num">{formatNum(r.excess_wt_mt, 3)}</td>
                    <td className="num">{formatNum(r.billable_wt_mt, 3)}</td>
                    <td className="num">{formatNum(r.rate_per_mt_inr, 2)}</td>
                    <td className="num"><strong>{formatInr(r.total_sales_inr)}</strong></td>
                    <td className="num">{formatInr(r.agc_tax_amount_inr)}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          title="Print Destination Receipt (.pdf)"
                          disabled={downloadingKey === `${r.id}:destination_receipt`}
                          onClick={() => handleDownloadPdf(r, 'destination_receipt')}
                        >
                          <FileText size={13} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          title="Print Gate Pass (.pdf)"
                          disabled={downloadingKey === `${r.id}:gate_pass`}
                          onClick={() => handleDownloadPdf(r, 'gate_pass')}
                        >
                          <Printer size={13} />
                        </button>
                        <button type="button" className="btn btn-secondary btn-sm" title="Edit" onClick={() => startEdit(r)}>
                          <Edit2 size={13} />
                        </button>
                        <button type="button" className="btn btn-danger btn-sm" title="Delete" onClick={() => handleDelete(r.id)}>
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
