import { useEffect, useState } from 'react'
import { Edit2, Plus, RotateCcw, Search, Trash2 } from 'lucide-react'
import { api } from '../api/client'
import { AlertBanner } from '../components/AlertBanner'
import { formatMt, formatNum, SHIFTS, STANDARD_GRADES, todayIso } from '../utils/formatters'

const DEFAULT_BATCH = () => ({
  date: todayIso(),
  shift: 'Day',
  crusher_unit: 'Main Crusher',
  raw_fed_mt: '',
  running_hours: '',
  downtime_hours: '0',
  downtime_reason: '',
  items: [{ product_grade: '20mm', quantity_mt: '', remarks: '' }],
})

export function ProductionPage({ masterData, initialFilters = null }) {
  const [rows, setRows] = useState([])
  const [batch, setBatch] = useState(DEFAULT_BATCH)
  const [editingRow, setEditingRow] = useState(null)
  const [filters, setFilters] = useState(() => ({
    date_from: '',
    date_to: '',
    product_grade: '',
    search: '',
    ...(initialFilters || {}),
  }))
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState(null)

  const gradeOptions = Array.from(
    new Set([
      ...STANDARD_GRADES,
      ...(masterData.materials || [])
        .filter((m) => m.category === 'finished_aggregate')
        .map((m) => m.name),
    ])
  )

  async function loadRows(activeFilters = filters) {
    setLoading(true)
    try {
      const data = await api.listTable('/api/production', activeFilters)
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
      .listTable('/api/production', initialFilters || {})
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

  function updateItem(idx, key, val) {
    setBatch((prev) => {
      const next = [...prev.items]
      next[idx] = { ...next[idx], [key]: val }
      return { ...prev, items: next }
    })
  }

  function addItemRow() {
    setBatch((prev) => ({
      ...prev,
      items: [...prev.items, { product_grade: '10mm', quantity_mt: '', remarks: '' }],
    }))
  }

  function removeItemRow(idx) {
    setBatch((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== idx),
    }))
  }

  const batchTotalMt = batch.items.reduce((sum, it) => sum + Number(it.quantity_mt || 0), 0)
  const batchFedMt = Number(batch.raw_fed_mt || 0)
  const batchRecovery = batchFedMt > 0 ? ((batchTotalMt / batchFedMt) * 100).toFixed(1) : '0.0'

  async function handleBatchSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setNotice(null)
    try {
      const payload = {
        date: batch.date,
        shift: batch.shift,
        crusher_unit: batch.crusher_unit,
        raw_fed_mt: Number(batch.raw_fed_mt || 0),
        running_hours: Number(batch.running_hours || 0),
        downtime_hours: Number(batch.downtime_hours || 0),
        downtime_reason: batch.downtime_reason,
        items: batch.items.map((it) => ({
          product_grade: it.product_grade,
          quantity_mt: Number(it.quantity_mt || 0),
          remarks: it.remarks,
        })),
      }
      const created = await api.createProductionBatch(payload)
      setNotice({
        type: 'success',
        text: `Saved ${created.length} product-size production record(s) without duplicate shift hours/feed.`,
      })
      setBatch(DEFAULT_BATCH())
      await loadRows()
    } catch (err) {
      setNotice({ type: 'error', text: err.message })
    } finally {
      setSaving(false)
    }
  }

  async function handleEditSave(e) {
    e.preventDefault()
    setSaving(true)
    setNotice(null)
    try {
      await api.updateRow('/api/production', editingRow.id, {
        date: editingRow.date,
        shift: editingRow.shift,
        crusher_unit: editingRow.crusher_unit,
        raw_fed_mt: Number(editingRow.raw_fed_mt || 0),
        product_grade: editingRow.product_grade,
        quantity_mt: Number(editingRow.quantity_mt || 0),
        running_hours: Number(editingRow.running_hours || 0),
        downtime_hours: Number(editingRow.downtime_hours || 0),
        downtime_reason: editingRow.downtime_reason,
        remarks: editingRow.remarks,
      })
      setNotice({ type: 'success', text: `Updated production record ${editingRow.id}.` })
      setEditingRow(null)
      await loadRows()
    } catch (err) {
      setNotice({ type: 'error', text: err.message })
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(id) {
    if (!window.confirm(`Delete production record ${id}?`)) return
    try {
      await api.deleteRow('/api/production', id)
      setNotice({ type: 'success', text: `Deleted ${id}.` })
      await loadRows()
    } catch (err) {
      setNotice({ type: 'error', text: err.message })
    }
  }

  const totalProduced = rows.reduce((sum, r) => sum + Number(r.quantity_mt || 0), 0)
  const totalFed = rows.reduce((sum, r) => sum + Number(r.raw_fed_mt || 0), 0)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {notice && (
        <AlertBanner type={notice.type} message={notice.text} onClose={() => setNotice(null)} />
      )}

      {editingRow ? (
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Edit Production Record ({editingRow.id})</h3>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditingRow(null)}>
              <RotateCcw size={14} /> Cancel Edit
            </button>
          </div>
          <form className="card-body" onSubmit={handleEditSave}>
            <div className="form-grid">
              <div className="field">
                <label>Date *</label>
                <input
                  type="date"
                  required
                  value={editingRow.date}
                  onChange={(e) => setEditingRow({ ...editingRow, date: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Shift *</label>
                <select
                  value={editingRow.shift}
                  onChange={(e) => setEditingRow({ ...editingRow, shift: e.target.value })}
                >
                  {SHIFTS.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Crusher Unit *</label>
                <input
                  required
                  value={editingRow.crusher_unit}
                  onChange={(e) => setEditingRow({ ...editingRow, crusher_unit: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Product Size / Grade *</label>
                <input
                  required
                  list="prod-grades"
                  value={editingRow.product_grade}
                  onChange={(e) => setEditingRow({ ...editingRow, product_grade: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Quantity Produced (MT) *</label>
                <input
                  type="number"
                  min="0"
                  step="0.001"
                  required
                  value={editingRow.quantity_mt}
                  onChange={(e) => setEditingRow({ ...editingRow, quantity_mt: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Raw Fed (MT)</label>
                <input
                  type="number"
                  min="0"
                  step="0.001"
                  value={editingRow.raw_fed_mt}
                  onChange={(e) => setEditingRow({ ...editingRow, raw_fed_mt: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Running Hours</label>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={editingRow.running_hours}
                  onChange={(e) => setEditingRow({ ...editingRow, running_hours: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Downtime Hours</label>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={editingRow.downtime_hours}
                  onChange={(e) => setEditingRow({ ...editingRow, downtime_hours: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Downtime Reason</label>
                <input
                  value={editingRow.downtime_reason}
                  onChange={(e) => setEditingRow({ ...editingRow, downtime_reason: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Remarks</label>
                <input
                  value={editingRow.remarks}
                  onChange={(e) => setEditingRow({ ...editingRow, remarks: e.target.value })}
                />
              </div>
            </div>
            <div className="btn-row">
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Updating...' : 'Update Production Row'}
              </button>
            </div>
          </form>
        </div>
      ) : (
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Daily Production Entry (By Product Size)</h3>
            <span className="badge">Shift feed &amp; hours saved once per shift to prevent duplicate counting</span>
          </div>
          <form className="card-body" onSubmit={handleBatchSubmit}>
            <div className="form-grid">
              <div className="field">
                <label>Date *</label>
                <input
                  type="date"
                  required
                  value={batch.date}
                  onChange={(e) => setBatch({ ...batch, date: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Shift *</label>
                <select value={batch.shift} onChange={(e) => setBatch({ ...batch, shift: e.target.value })}>
                  {SHIFTS.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Crusher Unit *</label>
                <input
                  required
                  value={batch.crusher_unit}
                  onChange={(e) => setBatch({ ...batch, crusher_unit: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Total Raw Fed (MT)</label>
                <input
                  type="number"
                  min="0"
                  step="0.001"
                  value={batch.raw_fed_mt}
                  onChange={(e) => setBatch({ ...batch, raw_fed_mt: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Running Hours</label>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={batch.running_hours}
                  onChange={(e) => setBatch({ ...batch, running_hours: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Downtime Hours</label>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={batch.downtime_hours}
                  onChange={(e) => setBatch({ ...batch, downtime_hours: e.target.value })}
                />
              </div>
              <div className="field span-2">
                <label>Downtime Reason</label>
                <input
                  placeholder="Optional reason if downtime > 0"
                  value={batch.downtime_reason}
                  onChange={(e) => setBatch({ ...batch, downtime_reason: e.target.value })}
                />
              </div>
            </div>

            <div style={{ marginTop: '16px', borderTop: '1px solid var(--border)', paddingTop: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <strong style={{ fontSize: '13.5px' }}>Output Quantities by Product Size</strong>
                <button type="button" className="btn btn-secondary btn-sm" onClick={addItemRow}>
                  <Plus size={14} /> Add Product Size
                </button>
              </div>

              <datalist id="prod-grades">
                {gradeOptions.map((g) => (
                  <option key={g} value={g} />
                ))}
              </datalist>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {batch.items.map((item, idx) => (
                  <div key={idx} className="form-grid" style={{ alignItems: 'end', background: 'var(--bg-subtle)', padding: '10px', borderRadius: '6px' }}>
                    <div className="field">
                      <label>Product Size / Grade *</label>
                      <input
                        required
                        list="prod-grades"
                        placeholder="e.g. 10mm, 20mm, 40mm, 60mm, Stone Dust"
                        value={item.product_grade}
                        onChange={(e) => updateItem(idx, 'product_grade', e.target.value)}
                      />
                    </div>
                    <div className="field">
                      <label>Produced Quantity (MT) *</label>
                      <input
                        type="number"
                        min="0"
                        step="0.001"
                        required
                        value={item.quantity_mt}
                        onChange={(e) => updateItem(idx, 'quantity_mt', e.target.value)}
                      />
                    </div>
                    <div className="field">
                      <label>Remarks</label>
                      <input
                        value={item.remarks}
                        onChange={(e) => updateItem(idx, 'remarks', e.target.value)}
                      />
                    </div>
                    <div>
                      {batch.items.length > 1 && (
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => removeItemRow(idx)}
                        >
                          <Trash2 size={14} /> Remove
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="calc-strip">
              <div className="calc-item">
                <span>Total Output</span>
                <strong>{formatMt(batchTotalMt)}</strong>
              </div>
              <div className="calc-item">
                <span>Recovery %</span>
                <strong>{batchRecovery}%</strong>
              </div>
            </div>

            <div className="btn-row">
              <button type="submit" className="btn btn-primary" disabled={saving}>
                <Plus size={16} /> {saving ? 'Saving...' : 'Save Production Shift'}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">Daily Production Log ({rows.length})</h3>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <span className="badge">Total Fed: {formatMt(totalFed)}</span>
            <span className="badge">Total Produced: {formatMt(totalProduced)}</span>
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
            <label>Grade</label>
            <input
              list="prod-grades"
              placeholder="All grades"
              value={filters.product_grade}
              onChange={(e) => setFilters({ ...filters, product_grade: e.target.value })}
            />
          </div>
          <div className="field">
            <label>Search</label>
            <input
              placeholder="Crusher, remarks..."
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
              const reset = { date_from: '', date_to: '', product_grade: '', search: '' }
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
                <th>Crusher</th>
                <th>Product Size</th>
                <th className="num">Produced (MT)</th>
                <th className="num">Raw Fed (MT)</th>
                <th className="num">Run (Hrs)</th>
                <th className="num">Down (Hrs)</th>
                <th>Reason / Remarks</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={10} className="empty-state">Loading records...</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={10} className="empty-state">No production records yet.</td></tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id}>
                    <td>{r.date}</td>
                    <td>{r.shift}</td>
                    <td>{r.crusher_unit}</td>
                    <td><span className="badge">{r.product_grade}</span></td>
                    <td className="num"><strong>{formatNum(r.quantity_mt, 3)}</strong></td>
                    <td className="num">{formatNum(r.raw_fed_mt, 3)}</td>
                    <td className="num">{formatNum(r.running_hours, 2)}</td>
                    <td className="num">{formatNum(r.downtime_hours, 2)}</td>
                    <td>{r.downtime_reason || r.remarks || '-'}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditingRow({ ...r })}>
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
