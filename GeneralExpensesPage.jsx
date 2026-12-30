import { useCallback, useEffect, useState } from 'react'
import {
  CheckCircle2,
  Edit2,
  Eye,
  Phone,
  Plus,
  RotateCcw,
  ScanLine,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { api } from '../api/client'
import { AlertBanner } from '../components/AlertBanner'
import { DynamicChartCard } from '../components/AnalyticsCharts'
import { ReceiptScannerModal } from '../components/ReceiptScannerModal'
import { formatInr, todayIso } from '../utils/formatters'

const PAYMENT_MODE_OPTIONS = ['Cash', 'UPI', 'Card']
const GRANULARITIES = [
  { key: 'daily', label: 'Daily' },
  { key: 'weekly', label: 'Weekly' },
  { key: 'monthly', label: 'Monthly' },
  { key: 'yearly', label: 'Yearly' },
]

function emptyGeneralForm(defaultEmployee) {
  return {
    date: todayIso(),
    time: '',
    expense_type: '',
    amount_inr: '',
    employee_name: defaultEmployee || '',
    receipt_id: '',
    payment_mode: 'Cash',
    upi_transaction_id: '',
    upi_screenshot_id: '',
    shopkeeper_phone: '',
    bill_verified: 'Pending',
  }
}

function VerificationBadge({ status }) {
  const s = status === 'Yes' || status === 'Verified' ? 'Verified' : status === 'No' || status === 'Not Verified' ? 'Not Verified' : 'Pending'
  const cls = s === 'Verified' ? 'exp-ver-yes' : s === 'Not Verified' ? 'exp-ver-no' : 'exp-ver-pending'
  return <span className={`exp-ver-badge ${cls}`}>{s}</span>
}

export function GeneralExpensesPage({ currentUser, initialFilters = null }) {
  const defaultEmp = currentUser?.full_name || currentUser?.username || ''
  const [rows, setRows] = useState([])
  const [form, setForm] = useState(() => emptyGeneralForm(defaultEmp))
  const [editingId, setEditingId] = useState(null)
  const [filters, setFilters] = useState(() => ({
    date_from: '',
    date_to: '',
    bill_verified: '',
    search: '',
    ...(initialFilters || {}),
  }))
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState(null)
  const [balanceInfo, setBalanceInfo] = useState(null)
  const [employees, setEmployees] = useState([])

  // Expense Dashboard state
  const [granularity, setGranularity] = useState('daily')
  const [dashboard, setDashboard] = useState(null)

  // Receipt & UPI screenshot state
  const [scannerOpen, setScannerOpen] = useState(false)
  const [attachedPreviewUrl, setAttachedPreviewUrl] = useState('')
  const [upiPreviewUrl, setUpiPreviewUrl] = useState('')
  const [uploadingUpi, setUploadingUpi] = useState(false)
  const [viewingReceiptUrl, setViewingReceiptUrl] = useState('')

  // Bill Verification modal state
  const [verifyTarget, setVerifyTarget] = useState(null)
  const [verifyStatus, setVerifyStatus] = useState('Pending')
  const [verifyNote, setVerifyNote] = useState('')
  const [verifying, setVerifying] = useState(false)

  const loadAll = useCallback(async (activeFilters = filters, activeGran = granularity) => {
    setLoading(true)
    try {
      const [data, bal, dash] = await Promise.all([
        api.listTable('/api/expenses/general', activeFilters),
        api.getExpenseBalance().catch(() => null),
        api.getGeneralExpenseDashboard(activeGran).catch(() => null),
      ])
      setRows(data)
      if (bal?.balance) setBalanceInfo(bal.balance)
      if (bal?.employee?.available_employees) setEmployees(bal.employee.available_employees)
      if (dash) setDashboard(dash)
    } catch (err) {
      setNotice({ type: 'error', text: err.message })
    } finally {
      setLoading(false)
    }
  }, [filters, granularity])

  useEffect(() => {
    let active = true
    Promise.all([
      api.listTable('/api/expenses/general', initialFilters || {}),
      api.getExpenseBalance().catch(() => null),
      api.getGeneralExpenseDashboard('daily').catch(() => null),
    ])
      .then(([data, bal, dash]) => {
        if (!active) return
        setRows(data)
        if (bal?.balance) setBalanceInfo(bal.balance)
        if (bal?.employee?.available_employees) setEmployees(bal.employee.available_employees)
        if (dash) setDashboard(dash)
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

  useEffect(() => {
    return () => {
      if (attachedPreviewUrl) URL.revokeObjectURL(attachedPreviewUrl)
      if (upiPreviewUrl) URL.revokeObjectURL(upiPreviewUrl)
    }
  }, [attachedPreviewUrl, upiPreviewUrl])

  async function handleGranularityChange(nextGran) {
    setGranularity(nextGran)
    try {
      const dash = await api.getGeneralExpenseDashboard(nextGran)
      setDashboard(dash)
    } catch (err) {
      setNotice({ type: 'error', text: err.message })
    }
  }

  async function loadAttachedPreview(receiptId, setter, currentUrl) {
    if (currentUrl) URL.revokeObjectURL(currentUrl)
    if (!receiptId) {
      setter('')
      return
    }
    try {
      const url = await api.fetchReceiptBlobUrl(receiptId)
      setter(url)
    } catch {
      setter('')
    }
  }

  async function handleUpiScreenshotSelect(file) {
    if (!file) return
    if (file.size > 10 * 1024 * 1024) {
      setNotice({ type: 'error', text: 'Transaction screenshot exceeds 10 MB limit.' })
      return
    }
    setUploadingUpi(true)
    setNotice(null)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const res = await api.uploadUpiScreenshot(fd)
      setForm((prev) => ({ ...prev, upi_screenshot_id: res.screenshot_id }))
      await loadAttachedPreview(res.screenshot_id, setUpiPreviewUrl, upiPreviewUrl)
      setNotice({ type: 'success', text: `Uploaded UPI screenshot (${res.screenshot_id}).` })
    } catch (err) {
      setNotice({ type: 'error', text: err.message })
    } finally {
      setUploadingUpi(false)
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (form.payment_mode === 'UPI' && !form.upi_transaction_id.trim()) {
      setNotice({ type: 'error', text: 'UPI Transaction ID is required when Payment Mode is UPI.' })
      return
    }
    setSaving(true)
    setNotice(null)
    try {
      const payload = {
        date: form.date,
        time: form.time || '',
        expense_type: form.expense_type.trim(),
        amount_inr: Number(form.amount_inr || 0),
        employee_name: form.employee_name.trim(),
        receipt_id: form.receipt_id || '',
        payment_mode: form.payment_mode || 'Cash',
        upi_transaction_id: form.payment_mode === 'UPI' ? form.upi_transaction_id.trim() : '',
        upi_screenshot_id: form.payment_mode === 'UPI' ? form.upi_screenshot_id : '',
        shopkeeper_phone: form.shopkeeper_phone.trim(),
        bill_verified: form.bill_verified || 'Pending',
      }

      if (editingId) {
        await api.updateRow('/api/expenses/general', editingId, payload)
        setNotice({ type: 'success', text: `Updated expense ${editingId}.` })
      } else {
        const created = await api.createRow('/api/expenses/general', payload)
        setNotice({ type: 'success', text: `Saved expense ${created.id}.` })
      }
      setForm(emptyGeneralForm(defaultEmp))
      setEditingId(null)
      if (attachedPreviewUrl) URL.revokeObjectURL(attachedPreviewUrl)
      if (upiPreviewUrl) URL.revokeObjectURL(upiPreviewUrl)
      setAttachedPreviewUrl('')
      setUpiPreviewUrl('')
      await loadAll(filters, granularity)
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
      time: row.time || '',
      expense_type: row.expense_type || '',
      amount_inr: row.amount_inr || '',
      employee_name: row.employee_name || defaultEmp,
      receipt_id: row.receipt_id || '',
      payment_mode: PAYMENT_MODE_OPTIONS.includes(row.payment_mode) ? row.payment_mode : 'Cash',
      upi_transaction_id: row.upi_transaction_id || '',
      upi_screenshot_id: row.upi_screenshot_id || '',
      shopkeeper_phone: row.shopkeeper_phone || '',
      bill_verified: row.bill_verified === 'Yes' || row.bill_verified === 'No' ? row.bill_verified : 'Pending',
    })
    loadAttachedPreview(row.receipt_id || '', setAttachedPreviewUrl, attachedPreviewUrl)
    loadAttachedPreview(row.upi_screenshot_id || '', setUpiPreviewUrl, upiPreviewUrl)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function handleDelete(id) {
    if (!window.confirm(`Delete expense ${id}?`)) return
    try {
      await api.deleteRow('/api/expenses/general', id)
      setNotice({ type: 'success', text: `Deleted ${id}.` })
      await loadAll(filters, granularity)
    } catch (err) {
      setNotice({ type: 'error', text: err.message })
    }
  }

  async function handleSaveVerification(e) {
    e.preventDefault()
    if (!verifyTarget) return
    setVerifying(true)
    try {
      await api.verifyGeneralExpense(verifyTarget.id, {
        bill_verified: verifyStatus,
        verification_note: verifyNote.trim(),
      })
      setNotice({
        type: 'success',
        text: `Updated bill verification for ${verifyTarget.id} to ${verifyStatus}.`,
      })
      setVerifyTarget(null)
      await loadAll(filters, granularity)
    } catch (err) {
      setNotice({ type: 'error', text: err.message })
    } finally {
      setVerifying(false)
    }
  }

  const totalAmount = rows.reduce((s, r) => s + Number(r.amount_inr || 0), 0)
  const availableBal = balanceInfo?.available_balance_inr
  const dashTotals = dashboard?.totals

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {notice && (
        <AlertBanner type={notice.type} message={notice.text} onClose={() => setNotice(null)} />
      )}

      {/* FEATURE 1: EXPENSE DASHBOARD */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div className="kpi-grid">
          <div className="kpi-card">
            <div className="kpi-label">Today Spend (IST)</div>
            <div className="kpi-value">{formatInr(dashTotals?.today_inr || 0)}</div>
            <div className="kpi-meta">{dashboard?.ist_date || todayIso()}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">This Week (Mon Start)</div>
            <div className="kpi-value">{formatInr(dashTotals?.week_inr || 0)}</div>
            <div className="kpi-meta">From {dashboard?.week_start || 'Monday'}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">This Month</div>
            <div className="kpi-value">{formatInr(dashTotals?.month_inr || 0)}</div>
            <div className="kpi-meta">Current IST month</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">This Year</div>
            <div className="kpi-value">{formatInr(dashTotals?.year_inr || 0)}</div>
            <div className="kpi-meta">{dashTotals?.count || 0} total saved record(s)</div>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Expense Trend &amp; Breakdowns</h3>
            <div className="tabs" role="group" aria-label="Expense chart granularity">
              {GRANULARITIES.map((g) => (
                <button
                  key={g.key}
                  type="button"
                  className={`tab-btn ${granularity === g.key ? 'active' : ''}`}
                  onClick={() => handleGranularityChange(g.key)}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {dashboard?.chart && (
              <DynamicChartCard config={dashboard.chart} allowTypeSwitch />
            )}

            <div className="grid-2">
              <div className="exp-breakdown-box">
                <div className="exp-breakdown-title">Breakdown by Payment Mode</div>
                {(dashboard?.by_payment_mode || []).length === 0 ? (
                  <div className="empty-state">No saved expenses yet.</div>
                ) : (
                  dashboard.by_payment_mode.map((pm) => (
                    <div key={pm.mode} className="exp-breakdown-row">
                      <span>{pm.mode} ({pm.count})</span>
                      <strong className="tabular">{formatInr(pm.amount_inr)}</strong>
                    </div>
                  ))
                )}
              </div>

              <div className="exp-breakdown-box">
                <div className="exp-breakdown-title">Breakdown by Verification Status</div>
                {(dashboard?.by_verification_status || []).map((vs) => (
                  <div key={vs.status} className="exp-breakdown-row">
                    <span>
                      <VerificationBadge status={vs.status} /> ({vs.count})
                    </span>
                    <strong className="tabular">{formatInr(vs.amount_inr)}</strong>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* NEW / EDIT EXPENSE FORM */}
      <div className="card">
        <div className="card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <h3 className="card-title">
              {editingId ? `Edit Expense (${editingId})` : 'New Expense Entry'}
            </h3>
            {availableBal !== undefined && (
              <span className="badge">Available Balance: {formatInr(availableBal)}</span>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              style={{ background: 'var(--accent)', borderColor: 'var(--accent)' }}
              onClick={() => setScannerOpen(true)}
            >
              <ScanLine size={14} /> Add / Scan Receipt (AI OCR)
            </button>
            {editingId && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setEditingId(null)
                  setForm(emptyGeneralForm(defaultEmp))
                  loadAttachedPreview('', setAttachedPreviewUrl, attachedPreviewUrl)
                  loadAttachedPreview('', setUpiPreviewUrl, upiPreviewUrl)
                }}
              >
                <RotateCcw size={14} /> Cancel Edit
              </button>
            )}
          </div>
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
              <label>Time (Optional)</label>
              <input
                type="time"
                value={form.time}
                onChange={(e) => setForm({ ...form, time: e.target.value })}
              />
            </div>

            <div className="field">
              <label>Amount (INR) *</label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                placeholder="0.00"
                value={form.amount_inr}
                onChange={(e) => setForm({ ...form, amount_inr: e.target.value })}
              />
            </div>

            <div className="field">
              <label>Expense Done By *</label>
              <input
                required
                list="general-employees"
                placeholder="Select or enter employee name"
                value={form.employee_name}
                onChange={(e) => setForm({ ...form, employee_name: e.target.value })}
              />
              <datalist id="general-employees">
                {employees.map((emp) => (
                  <option key={emp.username} value={emp.full_name} />
                ))}
              </datalist>
            </div>

            <div className="field">
              <label>Available Balance (Auto-Calculated)</label>
              <input
                readOnly
                className="field-computed tabular"
                value={availableBal !== undefined ? formatInr(availableBal) : 'Calculating...'}
              />
            </div>

            {/* FEATURE 2: PAYMENT DETAILS */}
            <div className="field">
              <label>Payment Mode *</label>
              <select
                required
                value={form.payment_mode}
                onChange={(e) => setForm({ ...form, payment_mode: e.target.value })}
              >
                {PAYMENT_MODE_OPTIONS.map((mode) => (
                  <option key={mode} value={mode}>{mode}</option>
                ))}
              </select>
            </div>

            {form.payment_mode === 'UPI' && (
              <>
                <div className="field">
                  <label>UPI Transaction ID *</label>
                  <input
                    required
                    placeholder="Enter unique UPI / UTR reference"
                    value={form.upi_transaction_id}
                    onChange={(e) => setForm({ ...form, upi_transaction_id: e.target.value })}
                  />
                </div>

                <div className="field">
                  <label>Transaction Screenshot (Optional)</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                      <Upload size={14} /> {uploadingUpi ? 'Uploading...' : form.upi_screenshot_id ? 'Replace Screenshot' : 'Upload Screenshot'}
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                        style={{ display: 'none' }}
                        disabled={uploadingUpi}
                        onChange={(e) => handleUpiScreenshotSelect(e.target.files?.[0])}
                      />
                    </label>
                    {form.upi_screenshot_id && (
                      <>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => upiPreviewUrl && setViewingReceiptUrl(upiPreviewUrl)}
                        >
                          <Eye size={13} /> View
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setForm((prev) => ({ ...prev, upi_screenshot_id: '' }))
                            loadAttachedPreview('', setUpiPreviewUrl, upiPreviewUrl)
                          }}
                        >
                          Remove
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </>
            )}

            <div className="field">
              <label>Shopkeeper Phone (Optional)</label>
              <input
                type="tel"
                placeholder="Phone number for verification call"
                value={form.shopkeeper_phone}
                onChange={(e) => setForm({ ...form, shopkeeper_phone: e.target.value })}
              />
            </div>

            <div className="field">
              <label>Bill Status</label>
              <select
                value={form.bill_verified}
                onChange={(e) => setForm({ ...form, bill_verified: e.target.value })}
              >
                <option value="Pending">Pending</option>
                <option value="Yes">Verified</option>
                <option value="No">Not Verified</option>
              </select>
            </div>

            <div className="field span-2" style={{ gridColumn: '1 / -1' }}>
              <label>Type of Expense *</label>
              <textarea
                rows={2}
                required
                placeholder="Enter expense description (e.g., fuel bill, repair work, material purchase, site supplies...)"
                value={form.expense_type}
                onChange={(e) => setForm({ ...form, expense_type: e.target.value })}
              />
            </div>
          </div>

          {/* Add Receipt Preview Strip */}
          <div className="gen-receipt-strip">
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setScannerOpen(true)}
              >
                <ScanLine size={14} /> {form.receipt_id ? 'Replace / Re-Scan Receipt' : 'Add Receipt Image'}
              </button>
              {form.receipt_id ? (
                <>
                  <span className="badge">Attached: {form.receipt_id}</span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setForm((prev) => ({ ...prev, receipt_id: '' }))
                      loadAttachedPreview('', setAttachedPreviewUrl, attachedPreviewUrl)
                    }}
                  >
                    Remove Receipt
                  </button>
                </>
              ) : (
                <span style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>
                  Optional: upload a JPG, PNG, or WEBP receipt to auto-extract Date, Time, Description, and Amount.
                </span>
              )}
            </div>

            {attachedPreviewUrl && (
              <div className="gen-receipt-thumb-wrap">
                <img
                  src={attachedPreviewUrl}
                  alt="Attached receipt preview"
                  className="gen-receipt-thumb"
                  onClick={() => setViewingReceiptUrl(attachedPreviewUrl)}
                />
              </div>
            )}
          </div>

          <div className="btn-row">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Plus size={16} /> {saving ? 'Saving...' : editingId ? 'Update Expense' : 'Save Expense'}
            </button>
          </div>
        </form>
      </div>

      {/* SAVED EXPENSE RECORDS TABLE */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">Expense Records ({rows.length})</h3>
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
            <label>Bill Status</label>
            <select
              value={filters.bill_verified}
              onChange={(e) => setFilters({ ...filters, bill_verified: e.target.value })}
            >
              <option value="">All Statuses</option>
              <option value="Pending">Pending</option>
              <option value="Yes">Verified</option>
              <option value="No">Not Verified</option>
            </select>
          </div>
          <div className="field">
            <label>Search</label>
            <input
              placeholder="Expense type, employee..."
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
            />
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => loadAll(filters, granularity)}>
            <Search size={14} /> Apply
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              const reset = { date_from: '', date_to: '', bill_verified: '', search: '' }
              setFilters(reset)
              loadAll(reset, granularity)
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
                <th>Time</th>
                <th>Expense Type</th>
                <th className="num">Amount (INR)</th>
                <th>Payment Mode</th>
                <th>Employee Name</th>
                <th className="num">Available Balance</th>
                <th>Bill Status</th>
                <th>Receipt</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={10} className="empty-state">Loading expense records...</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={10} className="empty-state">No expenses recorded yet.</td></tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id}>
                    <td>{r.date}</td>
                    <td>{r.time || '—'}</td>
                    <td>{r.expense_type}</td>
                    <td className="num"><strong>{formatInr(r.amount_inr)}</strong></td>
                    <td>
                      <div>{r.payment_mode || '—'}</div>
                      {r.payment_mode === 'UPI' && r.upi_transaction_id && (
                        <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                          UTR: {r.upi_transaction_id}
                        </div>
                      )}
                      {r.upi_screenshot_id && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ marginTop: '4px' }}
                          onClick={async () => {
                            try {
                              const url = await api.fetchReceiptBlobUrl(r.upi_screenshot_id)
                              setViewingReceiptUrl(url)
                            } catch (err) {
                              setNotice({ type: 'error', text: err.message })
                            }
                          }}
                        >
                          <Eye size={12} /> UPI Img
                        </button>
                      )}
                    </td>
                    <td>{r.employee_name}</td>
                    <td className="num tabular">{formatInr(r.available_balance_inr)}</td>
                    <td>
                      <VerificationBadge status={r.bill_verified} />
                      {r.verified_by && (
                        <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '3px' }}>
                          by {r.verified_by}
                        </div>
                      )}
                    </td>
                    <td>
                      {r.receipt_id ? (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          title={`View receipt ${r.receipt_id}`}
                          onClick={async () => {
                            try {
                              const url = await api.fetchReceiptBlobUrl(r.receipt_id)
                              setViewingReceiptUrl(url)
                            } catch (err) {
                              setNotice({ type: 'error', text: err.message })
                            }
                          }}
                        >
                          <Eye size={13} /> View
                        </button>
                      ) : (
                        <span style={{ color: 'var(--text-muted)' }}>—</span>
                      )}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          title="Verify Bill with Shopkeeper"
                          onClick={() => {
                            setVerifyTarget(r)
                            setVerifyStatus(
                              r.bill_verified === 'Yes' || r.bill_verified === 'No'
                                ? r.bill_verified
                                : 'Pending'
                            )
                            setVerifyNote(r.verification_note || '')
                          }}
                        >
                          <ShieldCheck size={13} />
                        </button>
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

      {/* RECEIPT OCR & QR/BARCODE SCANNER */}
      <ReceiptScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        kind="general"
        categories={['General Expense']}
        currentUser={currentUser}
        onApply={(verified) => {
          setForm((prev) => ({
            ...prev,
            date: verified.date || prev.date,
            time: verified.time || prev.time,
            expense_type: verified.description || prev.expense_type,
            amount_inr: verified.amount_inr || prev.amount_inr,
            employee_name: verified.employee_name || prev.employee_name,
            receipt_id: verified.receipt_id || '',
          }))
          loadAttachedPreview(verified.receipt_id || '', setAttachedPreviewUrl, attachedPreviewUrl)
          setNotice({
            type: 'info',
            text: `Receipt ${verified.receipt_id} extracted. Please verify all fields and click "Save Expense" to confirm.`,
          })
        }}
      />

      {/* BILL VERIFICATION MODAL */}
      {verifyTarget && (
        <div className="modal-backdrop" onClick={() => setVerifyTarget(null)}>
          <div className="modal-card" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
            <div className="card-header">
              <h3 className="card-title">
                <ShieldCheck size={17} color="#48A0FF" />
                Bill Verification ({verifyTarget.id})
              </h3>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setVerifyTarget(null)}>
                <X size={14} />
              </button>
            </div>
            <form className="card-body" onSubmit={handleSaveVerification} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="exp-breakdown-box">
                <div className="exp-breakdown-row">
                  <span>Shopkeeper Phone</span>
                  {verifyTarget.shopkeeper_phone ? (
                    <a href={`tel:${verifyTarget.shopkeeper_phone}`} style={{ color: '#48A0FF', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Phone size={13} /> {verifyTarget.shopkeeper_phone}
                    </a>
                  ) : (
                    <span>Not provided</span>
                  )}
                </div>
                <div className="exp-breakdown-row">
                  <span>Amount</span>
                  <strong className="tabular">{formatInr(verifyTarget.amount_inr)}</strong>
                </div>
                <div className="exp-breakdown-row">
                  <span>Expense Type</span>
                  <strong>{verifyTarget.expense_type}</strong>
                </div>
              </div>

              <div className="field">
                <label>Bill Status *</label>
                <select value={verifyStatus} onChange={(e) => setVerifyStatus(e.target.value)}>
                  <option value="Pending">Pending</option>
                  <option value="Yes">Verified</option>
                  <option value="No">Not Verified</option>
                </select>
              </div>

              <div className="field">
                <label>Call Note</label>
                <textarea
                  rows={2}
                  placeholder="Optional note from shopkeeper confirmation call..."
                  value={verifyNote}
                  onChange={(e) => setVerifyNote(e.target.value)}
                />
              </div>

              {verifyTarget.verified_by && (
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  Last updated by <strong>{verifyTarget.verified_by}</strong> at {verifyTarget.verified_at}
                </div>
              )}

              <div className="btn-row" style={{ justifyContent: 'flex-end', marginTop: '4px' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setVerifyTarget(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={verifying}>
                  <CheckCircle2 size={14} /> {verifying ? 'Saving...' : 'Save Verification'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RECEIPT / UPI SCREENSHOT IMAGE MODAL */}
      {viewingReceiptUrl && (
        <div
          className="modal-backdrop"
          onClick={() => {
            if (viewingReceiptUrl !== attachedPreviewUrl && viewingReceiptUrl !== upiPreviewUrl) {
              URL.revokeObjectURL(viewingReceiptUrl)
            }
            setViewingReceiptUrl('')
          }}
        >
          <div className="modal-card" style={{ maxWidth: '640px' }} onClick={(e) => e.stopPropagation()}>
            <div className="card-header">
              <h3 className="card-title">Image Preview</h3>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  if (viewingReceiptUrl !== attachedPreviewUrl && viewingReceiptUrl !== upiPreviewUrl) {
                    URL.revokeObjectURL(viewingReceiptUrl)
                  }
                  setViewingReceiptUrl('')
                }}
              >
                <X size={14} />
              </button>
            </div>
            <div className="card-body" style={{ textAlign: 'center' }}>
              <img
                src={viewingReceiptUrl}
                alt="Expense attachment"
                style={{ maxWidth: '100%', maxHeight: '72vh', borderRadius: '8px' }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
