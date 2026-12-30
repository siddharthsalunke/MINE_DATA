import { useEffect, useState } from 'react'
import { Edit2, Plus, RotateCcw, Search, Trash2 } from 'lucide-react'
import { api } from '../api/client'
import { AlertBanner } from '../components/AlertBanner'
import { formatMt, formatNum, SHIFTS, todayIso } from '../utils/formatters'

const EMPTY_FORM = () => ({
  date: todayIso(),
  shift: 'Day',
  vehicle_no: '',
  driver_name: '',
  driver_phone: '',
  source_location: '',
  material_name: 'Boulders',
  trips_count: '1',
  gross_wt_mt: '',
  tare_wt_mt: '0',
  net_wt_mt: '',
  departure_time: '',
  crusher_arrival_time: '',
  royalty_permit_no: '',
  remarks: '',
})

export function InwardPage({ masterData, initialFilters = null }) {
  const [rows, setRows] = useState([])
  const [form, setForm] = useState(EMPTY_FORM)
  const [editingId, setEditingId] = useState(null)
  const [filters, setFilters] = useState(() => ({
    date_from: '',
    date_to: '',
    search: '',
    ...(initialFilters || {}),
  }))
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState(null)

  async function loadRows(activeFilters = filters) {
    setLoading(true)
    try {
      const data = await api.listTable('/api/inward', activeFilters)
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
      .listTable('/api/inward', initialFilters || {})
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
      driver_name: match && !prev.driver_name ? match.default_driver_name || '' : prev.driver_name,
      driver_phone: match && !prev.driver_phone ? match.default_driver_phone || '' : prev.driver_phone,
    }))
  }

  const gross = Number(form.gross_wt_mt || 0)
  const tare = Number(form.tare_wt_mt || 0)
  const computedNet =
    gross > 0 ? Math.max(0, Number((gross - tare).toFixed(3))) : Number(form.net_wt_mt || 0)

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setNotice(null)
    try {
      const payload = {
        date: form.date,
        shift: form.shift,
        vehicle_no: form.vehicle_no,
        driver_name: form.driver_name,
        driver_phone: form.driver_phone,
        source_location: form.source_location,
        material_name: form.material_name,
        trips_count: Number(form.trips_count || 0),
        gross_wt_mt: Number(form.gross_wt_mt || 0),
        tare_wt_mt: Number(form.tare_wt_mt || 0),
        net_wt_mt: gross > 0 ? null : Number(form.net_wt_mt || 0),
        departure_time: form.departure_time,
        crusher_arrival_time: form.crusher_arrival_time,
        royalty_permit_no: form.royalty_permit_no,
        remarks: form.remarks,
      }

      if (editingId) {
        await api.updateRow('/api/inward', editingId, payload)
        setNotice({ type: 'success', text: `Updated inward record ${editingId}.` })
      } else {
        const created = await api.createRow('/api/inward', payload)
        setNotice({ type: 'success', text: `Saved inward record ${created.id}.` })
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
    setEditingId(row.id)
    setForm({
      date: row.date || todayIso(),
      shift: row.shift || 'Day',
      vehicle_no: row.vehicle_no || '',
      driver_name: row.driver_name || '',
      driver_phone: row.driver_phone || '',
      source_location: row.source_location || '',
      material_name: row.material_name || 'Boulders',
      trips_count: row.trips_count || '1',
      gross_wt_mt: row.gross_wt_mt || '0',
      tare_wt_mt: row.tare_wt_mt || '0',
      net_wt_mt: row.net_wt_mt || '0',
      departure_time: row.departure_time || '',
      crusher_arrival_time: row.crusher_arrival_time || '',
      royalty_permit_no: row.royalty_permit_no || '',
      remarks: row.remarks || '',
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function handleDelete(id) {
    if (!window.confirm(`Delete inward entry ${id}?`)) return
    try {
      await api.deleteRow('/api/inward', id)
      setNotice({ type: 'success', text: `Deleted ${id}.` })
      await loadRows()
    } catch (err) {
      setNotice({ type: 'error', text: err.message })
    }
  }

  const totalNet = rows.reduce((sum, r) => sum + Number(r.net_wt_mt || 0), 0)
  const totalTrips = rows.reduce((sum, r) => sum + Number(r.trips_count || 0), 0)

  const rawMaterials = (masterData.materials || []).filter((m) => m.category === 'raw')

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {notice && (
        <AlertBanner type={notice.type} message={notice.text} onClose={() => setNotice(null)} />
      )}

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">
            {editingId ? `Edit Raw Material Inward (${editingId})` : 'New Raw Material Inward Entry'}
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
              <label>Shift *</label>
              <select value={form.shift} onChange={(e) => setForm({ ...form, shift: e.target.value })}>
                {SHIFTS.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Vehicle No *</label>
              <input
                required
                list="inward-vehicles"
                placeholder="e.g. KA01AB1234"
                value={form.vehicle_no}
                onChange={(e) => handleVehicleChange(e.target.value)}
              />
              <datalist id="inward-vehicles">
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
              <label>Driver Phone</label>
              <input
                value={form.driver_phone}
                onChange={(e) => setForm({ ...form, driver_phone: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Material Name *</label>
              <input
                required
                list="inward-materials"
                value={form.material_name}
                onChange={(e) => setForm({ ...form, material_name: e.target.value })}
              />
              <datalist id="inward-materials">
                <option value="Boulders" />
                {rawMaterials.map((m) => (
                  <option key={m.id} value={m.name} />
                ))}
              </datalist>
            </div>
            <div className="field">
              <label>Source Location / Pit</label>
              <input
                placeholder="e.g. Quarry Face 1"
                value={form.source_location}
                onChange={(e) => setForm({ ...form, source_location: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Trips Count</label>
              <input
                type="number"
                min="0"
                step="1"
                value={form.trips_count}
                onChange={(e) => setForm({ ...form, trips_count: e.target.value })}
              />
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
              <label>Net Weight (MT)</label>
              <input
                type="number"
                min="0"
                step="0.001"
                readOnly={gross > 0}
                value={gross > 0 ? computedNet : form.net_wt_mt}
                onChange={(e) => setForm({ ...form, net_wt_mt: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Departure Time (HH:MM)</label>
              <input
                type="time"
                value={form.departure_time}
                onChange={(e) => setForm({ ...form, departure_time: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Crusher Arrival Time (HH:MM)</label>
              <input
                type="time"
                value={form.crusher_arrival_time}
                onChange={(e) => setForm({ ...form, crusher_arrival_time: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Royalty / Permit No (Optional)</label>
              <input
                value={form.royalty_permit_no}
                onChange={(e) => setForm({ ...form, royalty_permit_no: e.target.value })}
              />
            </div>
            <div className="field span-2">
              <label>Remarks</label>
              <input
                value={form.remarks}
                onChange={(e) => setForm({ ...form, remarks: e.target.value })}
              />
            </div>
          </div>

          <div className="calc-strip">
            <div className="calc-item">
              <span>Calculated Net Weight</span>
              <strong>{formatMt(computedNet)}</strong>
            </div>
          </div>

          <div className="btn-row">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Plus size={16} /> {saving ? 'Saving...' : editingId ? 'Update Entry' : 'Save Inward Entry'}
            </button>
          </div>
        </form>
      </div>

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">Raw Material Inward Register ({rows.length})</h3>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <span className="badge">Total Trips: {totalTrips}</span>
            <span className="badge">Total Net: {formatMt(totalNet)}</span>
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
            <label>Search</label>
            <input
              placeholder="Vehicle, driver, permit..."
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
              const reset = { date_from: '', date_to: '', search: '' }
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
                <th>Shift</th>
                <th>Vehicle</th>
                <th>Driver</th>
                <th>Material</th>
                <th className="num">Trips</th>
                <th className="num">Gross (MT)</th>
                <th className="num">Tare (MT)</th>
                <th className="num">Net (MT)</th>
                <th>Times</th>
                <th>Permit No</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={12} className="empty-state">Loading records...</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={12} className="empty-state">No raw material inward entries yet.</td></tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id}>
                    <td>{r.date}</td>
                    <td>{r.shift}</td>
                    <td><strong>{r.vehicle_no}</strong></td>
                    <td>{r.driver_name || '-'}</td>
                    <td>{r.material_name}</td>
                    <td className="num">{r.trips_count}</td>
                    <td className="num">{formatNum(r.gross_wt_mt, 3)}</td>
                    <td className="num">{formatNum(r.tare_wt_mt, 3)}</td>
                    <td className="num"><strong>{formatNum(r.net_wt_mt, 3)}</strong></td>
                    <td>{r.departure_time || '-'} → {r.crusher_arrival_time || '-'}</td>
                    <td>{r.royalty_permit_no || '-'}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => startEdit(r)}>
                          <Edit2 size={13} />
                        </button>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDelete(r.id)}>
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
