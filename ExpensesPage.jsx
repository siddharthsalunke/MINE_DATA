import { useEffect, useState } from 'react'
import { Edit2, Eye, Plus, RotateCcw, ScanLine, Search, Trash2, X } from 'lucide-react'
import { api } from '../api/client'
import { AlertBanner } from '../components/AlertBanner'
import { ReceiptScannerModal } from '../components/ReceiptScannerModal'
import { formatInr, formatNum, PAYMENT_MODES, todayIso } from '../utils/formatters'

const EXPENSE_CONFIGS = {
  site_transport: {
    title: 'Site Transport Expenses',
    endpoint: '/api/expenses/site-transport',
    categories: ['Diesel', 'Repair & Spares', 'Tyre', 'Driver Allowance', 'Toll / Permit', 'Other'],
  },
  production: {
    title: 'Production Expenses',
    endpoint: '/api/expenses/production',
    categories: ['Electricity', 'Jaw / Cone Spares', 'Grease & Lubricants', 'Operator / Labor', 'Crusher Maintenance', 'Other'],
  },
  dispatch: {
    title: 'Dispatch Expenses',
    endpoint: '/api/expenses/dispatch',
    categories: ['Weighbridge Fee', 'Royalty / Permit Fee', 'Loading Charges', 'Road / Escort Expense', 'Other'],
  },
}

function emptyExpenseForm(kind) {
  return {
    date: todayIso(),
    vehicle_no: '',
    crusher_unit: 'Main Crusher',
    challan_no: '',
    expense_category: EXPENSE_CONFIGS[kind].categories[0],
    description: '',
    fuel_liters: '0',
    quantity: '0',
    unit: '',
    amount_inr: '',
    payment_mode: 'Cash',
    related_entry_id: '',
    royalty_permit_no: '',
    remarks: '',
  }
}

export function ExpensesPage({ kind, masterData, currentUser, initialFilters = null }) {
  const cfg = EXPENSE_CONFIGS[kind]
  const [rows, setRows] = useState([])
  const [form, setForm] = useState(() => emptyExpenseForm(kind))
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
  const [scannerOpen, setScannerOpen] = useState(false)
  const [pendingReceiptId, setPendingReceiptId] = useState('')
  const [receiptLinks, setReceiptLinks] = useState({})
  const [balanceInfo, setBalanceInfo] = useState(null)
  const [employeeName, setEmployeeName] = useState(currentUser?.full_name || currentUser?.username || '')
  const [viewingReceiptUrl, setViewingReceiptUrl] = useState('')

  async function loadRows(activeFilters = filters) {
    setLoading(true)
    try {
      const [data, links, bal] = await Promise.all([
        api.listTable(cfg.endpoint, activeFilters),
        api.getReceiptLinks(kind).catch(() => ({})),
        api.getExpenseBalance().catch(() => null),
      ])
      setRows(data)
      setReceiptLinks(links || {})
      if (bal?.balance) setBalanceInfo(bal.balance)
    } catch (err) {
      setNotice({ type: 'error', text: err.message })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    Promise.all([
      api.listTable(cfg.endpoint, initialFilters || {}),
      api.getReceiptLinks(kind).catch(() => ({})),
      api.getExpenseBalance().catch(() => null),
    ])
      .then(([data, links, bal]) => {
        if (!active) return
        setRows(data)
        setReceiptLinks(links || {})
        if (bal?.balance) setBalanceInfo(bal.balance)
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
  }, [cfg.endpoint, kind])

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setNotice(null)
    try {
      let payload
      if (kind === 'site_transport') {
        payload = {
          date: form.date,
          vehicle_no: form.vehicle_no,
          expense_category: form.expense_category,
          description: form.description,
          fuel_liters: Number(form.fuel_liters || 0),
          amount_inr: Number(form.amount_inr || 0),
          payment_mode: form.payment_mode,
          related_entry_id: form.related_entry_id,
          royalty_permit_no: form.royalty_permit_no,
          remarks: form.remarks,
        }
      } else if (kind === 'production') {
        payload = {
          date: form.date,
          crusher_unit: form.crusher_unit,
          expense_category: form.expense_category,
          description: form.description,
          quantity: Number(form.quantity || 0),
          unit: form.unit,
          amount_inr: Number(form.amount_inr || 0),
          payment_mode: form.payment_mode,
          related_entry_id: form.related_entry_id,
          remarks: form.remarks,
        }
      } else {
        payload = {
          date: form.date,
          challan_no: form.challan_no,
          vehicle_no: form.vehicle_no,
          expense_category: form.expense_category,
          description: form.description,
          amount_inr: Number(form.amount_inr || 0),
          payment_mode: form.payment_mode,
          related_entry_id: form.related_entry_id,
          remarks: form.remarks,
        }
      }

      if (editingId) {
        await api.updateRow(cfg.endpoint, editingId, payload)
        if (pendingReceiptId) {
          await api.linkExpenseReceipt({
            receipt_id: pendingReceiptId,
            expense_kind: kind,
            expense_id: editingId,
          })
        }
        setNotice({ type: 'success', text: `Updated expense ${editingId}.` })
      } else {
        const created = await api.createRow(cfg.endpoint, payload)
        if (pendingReceiptId) {
          await api.linkExpenseReceipt({
            receipt_id: pendingReceiptId,
            expense_kind: kind,
            expense_id: created.id,
          })
        }
        setNotice({
          type: 'success',
          text: pendingReceiptId
            ? `Saved expense ${created.id} with linked receipt ${pendingReceiptId}.`
            : `Saved expense ${created.id}.`,
        })
      }
      setForm(emptyExpenseForm(kind))
      setEditingId(null)
      setPendingReceiptId('')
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
      vehicle_no: row.vehicle_no || '',
      crusher_unit: row.crusher_unit || 'Main Crusher',
      challan_no: row.challan_no || '',
      expense_category: row.expense_category || cfg.categories[0],
      description: row.description || '',
      fuel_liters: row.fuel_liters || '0',
      quantity: row.quantity || '0',
      unit: row.unit || '',
      amount_inr: row.amount_inr || '0',
      payment_mode: row.payment_mode || 'Cash',
      related_entry_id: row.related_entry_id || '',
      royalty_permit_no: row.royalty_permit_no || '',
      remarks: row.remarks || '',
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function handleDelete(id) {
    if (!window.confirm(`Delete expense ${id}?`)) return
    try {
      await api.deleteRow(cfg.endpoint, id)
      setNotice({ type: 'success', text: `Deleted ${id}.` })
      await loadRows()
    } catch (err) {
      setNotice({ type: 'error', text: err.message })
    }
  }

  const totalAmount = rows.reduce((s, r) => s + Number(r.amount_inr || 0), 0)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {notice && (
        <AlertBanner type={notice.type} message={notice.text} onClose={() => setNotice(null)} />
      )}

      <div className="card">
        <div className="card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <h3 className="card-title">
              {editingId ? `Edit ${cfg.title} (${editingId})` : `New ${cfg.title.slice(0, -1)}`}
            </h3>
            {balanceInfo && (
              <span className="badge">
                Available Balance: {formatInr(balanceInfo.available_balance_inr)}
              </span>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              style={{ background: 'var(--accent)', borderColor: 'var(--accent)' }}
              onClick={() => setScannerOpen(true)}
            >
              <ScanLine size={14} /> Upload / Scan Receipt (AI OCR)
            </button>
            {editingId && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setEditingId(null)
                  setPendingReceiptId('')
                  setForm(emptyExpenseForm(kind))
                }}
              >
                <RotateCcw size={14} /> Cancel Edit
              </button>
            )}
          </div>
        </div>
        <form className="card-body" onSubmit={handleSubmit}>
          {pendingReceiptId && (
            <div className="alert alert-info" style={{ marginBottom: '14px' }}>
              <span>
                Scanned receipt <strong>{pendingReceiptId}</strong> is attached and will be linked when you save.
                {employeeName ? ` | Employee: ${employeeName}` : ''}
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setPendingReceiptId('')}
              >
                Detach
              </button>
            </div>
          )}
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

            {kind === 'site_transport' && (
              <div className="field">
                <label>Vehicle No *</label>
                <input
                  required
                  list="exp-vehicles"
                  value={form.vehicle_no}
                  onChange={(e) => setForm({ ...form, vehicle_no: e.target.value.toUpperCase() })}
                />
              </div>
            )}

            {kind === 'production' && (
              <div className="field">
                <label>Crusher Unit *</label>
                <input
                  required
                  value={form.crusher_unit}
                  onChange={(e) => setForm({ ...form, crusher_unit: e.target.value })}
                />
              </div>
            )}

            {kind === 'dispatch' && (
              <>
                <div className="field">
                  <label>Challan No</label>
                  <input
                    value={form.challan_no}
                    onChange={(e) => setForm({ ...form, challan_no: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Vehicle No</label>
                  <input
                    list="exp-vehicles"
                    value={form.vehicle_no}
                    onChange={(e) => setForm({ ...form, vehicle_no: e.target.value.toUpperCase() })}
                  />
                </div>
              </>
            )}

            <datalist id="exp-vehicles">
              {(masterData.vehicles || []).map((v) => (
                <option key={v.id} value={v.vehicle_no} />
              ))}
            </datalist>

            <div className="field">
              <label>Expense Category *</label>
              <input
                required
                list="exp-categories"
                value={form.expense_category}
                onChange={(e) => setForm({ ...form, expense_category: e.target.value })}
              />
              <datalist id="exp-categories">
                {cfg.categories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>

            {kind === 'site_transport' && (
              <div className="field">
                <label>Fuel Liters</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.fuel_liters}
                  onChange={(e) => setForm({ ...form, fuel_liters: e.target.value })}
                />
              </div>
            )}

            {kind === 'production' && (
              <>
                <div className="field">
                  <label>Quantity</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.quantity}
                    onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Unit</label>
                  <input
                    placeholder="kWh, kg, nos..."
                    value={form.unit}
                    onChange={(e) => setForm({ ...form, unit: e.target.value })}
                  />
                </div>
              </>
            )}

            <div className="field">
              <label>Amount (INR) *</label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={form.amount_inr}
                onChange={(e) => setForm({ ...form, amount_inr: e.target.value })}
              />
            </div>

            <div className="field">
              <label>Payment Mode *</label>
              <select
                value={form.payment_mode}
                onChange={(e) => setForm({ ...form, payment_mode: e.target.value })}
              >
                {PAYMENT_MODES.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>

            <div className="field">
              <label>Related Entry ID (Optional)</label>
              <input
                placeholder="e.g. INW-... / PRD-... / DSP-..."
                value={form.related_entry_id}
                onChange={(e) => setForm({ ...form, related_entry_id: e.target.value })}
              />
            </div>

            {kind === 'site_transport' && (
              <div className="field">
                <label>Royalty / Permit No (Optional)</label>
                <input
                  value={form.royalty_permit_no}
                  onChange={(e) => setForm({ ...form, royalty_permit_no: e.target.value })}
                />
              </div>
            )}

            <div className="field">
              <label>Description</label>
              <input
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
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

          <div className="btn-row">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Plus size={16} /> {saving ? 'Saving...' : editingId ? 'Update Expense' : 'Save Expense'}
            </button>
          </div>
        </form>
      </div>

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">{cfg.title} Register ({rows.length})</h3>
          <span className="badge">Total: {formatInr(totalAmount)}</span>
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
              placeholder="Category, vehicle, description..."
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
                {kind === 'site_transport' && <th>Vehicle</th>}
                {kind === 'production' && <th>Crusher</th>}
                {kind === 'dispatch' && (
                  <>
                    <th>Challan</th>
                    <th>Vehicle</th>
                  </>
                )}
                <th>Category</th>
                <th>Description</th>
                {kind === 'site_transport' && <th className="num">Fuel (L)</th>}
                {kind === 'production' && <th className="num">Qty</th>}
                <th className="num">Amount (INR)</th>
                <th>Payment</th>
                <th>Ref ID</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={10} className="empty-state">Loading records...</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={10} className="empty-state">No expenses recorded yet.</td></tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id}>
                    <td>{r.date}</td>
                    {kind === 'site_transport' && <td><strong>{r.vehicle_no}</strong></td>}
                    {kind === 'production' && <td><strong>{r.crusher_unit}</strong></td>}
                    {kind === 'dispatch' && (
                      <>
                        <td>{r.challan_no || '-'}</td>
                        <td>{r.vehicle_no || '-'}</td>
                      </>
                    )}
                    <td><span className="badge">{r.expense_category}</span></td>
                    <td>{r.description || r.remarks || '-'}</td>
                    {kind === 'site_transport' && <td className="num">{formatNum(r.fuel_liters, 2)}</td>}
                    {kind === 'production' && (
                      <td className="num">
                        {formatNum(r.quantity, 2)} {r.unit}
                      </td>
                    )}
                    <td className="num"><strong>{formatInr(r.amount_inr)}</strong></td>
                    <td>{r.payment_mode}</td>
                    <td>{r.related_entry_id || '-'}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        {receiptLinks[r.id] && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            title={`View linked receipt (${receiptLinks[r.id]})`}
                            onClick={async () => {
                              try {
                                const url = await api.fetchReceiptBlobUrl(receiptLinks[r.id])
                                setViewingReceiptUrl(url)
                              } catch (err) {
                                setNotice({ type: 'error', text: err.message })
                              }
                            }}
                          >
                            <Eye size={13} />
                          </button>
                        )}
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

      <ReceiptScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        kind={kind}
        categories={cfg.categories}
        currentUser={currentUser}
        onApply={(verified) => {
          const timeNote = verified.time ? `Receipt Time: ${verified.time}` : ''
          const empNote = verified.employee_name ? `Employee: ${verified.employee_name}` : ''
          const combinedRemarks = [empNote, timeNote].filter(Boolean).join(' | ')
          setForm((prev) => ({
            ...prev,
            date: verified.date || prev.date,
            expense_category: verified.expense_category || prev.expense_category,
            description: verified.description || prev.description,
            amount_inr: verified.amount_inr || prev.amount_inr,
            fuel_liters: verified.fuel_liters || prev.fuel_liters,
            vehicle_no: verified.vehicle_no || prev.vehicle_no,
            remarks: combinedRemarks || prev.remarks,
          }))
          setPendingReceiptId(verified.receipt_id || '')
          setEmployeeName(verified.employee_name || '')
          setNotice({
            type: 'info',
            text: `Receipt ${verified.receipt_id} populated into the form. Review all fields and click "Save Expense" to confirm.`,
          })
        }}
      />

      {viewingReceiptUrl && (
        <div
          className="modal-backdrop"
          onClick={() => {
            URL.revokeObjectURL(viewingReceiptUrl)
            setViewingReceiptUrl('')
          }}
        >
          <div className="modal-card" style={{ maxWidth: '640px' }} onClick={(e) => e.stopPropagation()}>
            <div className="card-header">
              <h3 className="card-title">Attached Receipt Image</h3>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  URL.revokeObjectURL(viewingReceiptUrl)
                  setViewingReceiptUrl('')
                }}
              >
                <X size={14} />
              </button>
            </div>
            <div className="card-body" style={{ textAlign: 'center' }}>
              <img
                src={viewingReceiptUrl}
                alt="Saved expense receipt"
                style={{ maxWidth: '100%', maxHeight: '72vh', borderRadius: '8px' }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
