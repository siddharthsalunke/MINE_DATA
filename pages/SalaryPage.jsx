import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Banknote,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Edit3,
  FileSpreadsheet,
  History,
  Plus,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import { api } from '../api/client'
import { AlertBanner } from '../components/AlertBanner'
import {
  GraphicalAttendanceCalendar,
  LabourStackedBarChart,
  MonthlyTrendLineChart,
  SalaryDonutChart,
  SalaryOverviewBarChart,
  WorkingHoursProgressCard,
} from '../components/SalaryCharts'
import './SalaryPage.css'

const TABS = [
  { key: 'office_salary', label: 'Office Staff Salary', icon: Banknote },
  { key: 'labour_salary', label: 'Labour Salary', icon: Users },
  { key: 'attendance', label: 'Attendance Records', icon: ClipboardCheck },
  { key: 'import_history', label: 'Excel Import History', icon: History },
  { key: 'reports', label: 'Monthly Salary Reports', icon: FileSpreadsheet },
]

function todayIso() {
  return new Date().toISOString().slice(0, 10)
}

function currentMonthIso() {
  return new Date().toISOString().slice(0, 7)
}

function formatInr(val) {
  const num = Number(val || 0)
  return `₹${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export function SalaryPage() {
  const [activeTab, setActiveTab] = useState('office_salary')
  const [month, setMonth] = useState(currentMonthIso)
  const [search, setSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [dashboard, setDashboard] = useState(null)
  const [employees, setEmployees] = useState([])
  const [officeSalary, setOfficeSalary] = useState({ formula: '', totals: {}, items: [] })
  const [labourSalary, setLabourSalary] = useState({ totals: {}, items: [] })
  const [attendanceRows, setAttendanceRows] = useState([])
  const [hajeriRows, setHajeriRows] = useState([])
  const [importHistory, setImportHistory] = useState([])

  // Modals & forms
  const [empModalOpen, setEmpModalOpen] = useState(false)
  const [editingEmp, setEditingEmp] = useState(null)
  const [empForm, setEmpForm] = useState({
    emp_code: '',
    full_name: '',
    category: 'office_staff',
    designation: '',
    mobile_no: '',
    monthly_salary_inr: '',
    daily_wage_inr: '',
    shift_start_time: '09:00',
    standard_hours: '8',
  })

  const [hajeriForm, setHajeriForm] = useState({
    employee_id: '',
    labour_name: '',
    mobile_no: '',
    date: todayIso(),
    attendance_type: 'full_day',
    work_performed: '',
    daily_wage_inr: '',
    amount_paid_inr: '0',
    payment_mode: 'Cash',
    remarks: '',
  })

  const [excelPreview, setExcelPreview] = useState(null)
  const [committingExcel, setCommittingExcel] = useState(false)
  const excelInputRef = useRef(null)

  const [correctionModal, setCorrectionModal] = useState(null)
  const [paymentModal, setPaymentModal] = useState(null)
  const [labourHistoryModal, setLabourHistoryModal] = useState(null)

  const loadAll = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [dash, emps, offStmt, labStmt, att, hajeri, imports] = await Promise.all([
        api.getSalaryDashboard(month),
        api.listSalaryEmployees(),
        api.getOfficeSalaryStatement({ month, search }),
        api.getLabourSalarySummary({ month, date_from: dateFrom, date_to: dateTo, search }),
        api.listOfficeAttendance({ month, date_from: dateFrom, date_to: dateTo, search }),
        api.listLabourHajeri({ month, date_from: dateFrom, date_to: dateTo, search }),
        api.listExcelImportHistory(),
      ])
      setDashboard(dash)
      setEmployees(emps)
      setOfficeSalary(offStmt)
      setLabourSalary(labStmt)
      setAttendanceRows(att)
      setHajeriRows(hajeri)
      setImportHistory(imports)
    } catch (err) {
      setError(err.message || 'Failed to load salary data')
    } finally {
      setLoading(false)
    }
  }, [month, search, dateFrom, dateTo])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  const officeEmployees = useMemo(
    () => employees.filter((e) => e.category === 'office_staff'),
    [employees]
  )
  const labourEmployees = useMemo(
    () => employees.filter((e) => e.category === 'labour'),
    [employees]
  )

  const hajeriComputedEarned = useMemo(() => {
    const wage = Number(hajeriForm.daily_wage_inr || 0)
    if (hajeriForm.attendance_type === 'full_day') return wage
    if (hajeriForm.attendance_type === 'half_day') return wage / 2
    return 0
  }, [hajeriForm.daily_wage_inr, hajeriForm.attendance_type])

  const hajeriComputedRemaining = useMemo(() => {
    return hajeriComputedEarned - Number(hajeriForm.amount_paid_inr || 0)
  }, [hajeriComputedEarned, hajeriForm.amount_paid_inr])

  function openNewEmployee(defaultCategory = 'office_staff') {
    setEditingEmp(null)
    setEmpForm({
      emp_code: '',
      full_name: '',
      category: defaultCategory,
      designation: defaultCategory === 'office_staff' ? 'Office Staff' : 'Site Labour',
      mobile_no: '',
      monthly_salary_inr: '',
      daily_wage_inr: '',
      shift_start_time: '09:00',
      standard_hours: '8',
    })
    setEmpModalOpen(true)
  }

  function openEditEmployee(emp) {
    setEditingEmp(emp)
    setEmpForm({
      emp_code: emp.emp_code || '',
      full_name: emp.full_name || '',
      category: emp.category || 'office_staff',
      designation: emp.designation || '',
      mobile_no: emp.mobile_no || '',
      monthly_salary_inr: emp.monthly_salary_inr || '0',
      daily_wage_inr: emp.daily_wage_inr || '0',
      shift_start_time: emp.shift_start_time || '09:00',
      standard_hours: emp.standard_hours || '8',
    })
    setEmpModalOpen(true)
  }

  async function handleSaveEmployee(e) {
    e.preventDefault()
    setError('')
    try {
      const payload = {
        ...empForm,
        monthly_salary_inr: Number(empForm.monthly_salary_inr || 0),
        daily_wage_inr: Number(empForm.daily_wage_inr || 0),
        standard_hours: Number(empForm.standard_hours || 8),
      }
      if (editingEmp) {
        await api.updateSalaryEmployee(editingEmp.id, payload)
        setNotice(`Updated employee ${payload.full_name}.`)
      } else {
        await api.createSalaryEmployee(payload)
        setNotice(`Registered ${payload.full_name} (${payload.emp_code}).`)
      }
      setEmpModalOpen(false)
      await loadAll()
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleExcelSelected(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setError('')
    setNotice('')
    try {
      const preview = await api.previewOfficeAttendanceExcel(file)
      setExcelPreview(preview)
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleCommitExcelImport() {
    if (!excelPreview) return
    const validRows = (excelPreview.rows || []).filter((r) => r.row_status === 'valid')
    if (validRows.length === 0) {
      setError('No valid new attendance rows to import.')
      return
    }
    setCommittingExcel(true)
    setError('')
    try {
      const res = await api.commitOfficeAttendanceImport({
        filename: excelPreview.filename,
        file_type: excelPreview.file_type,
        month_filter: month,
        total_rows: excelPreview.total_rows,
        duplicate_rows: excelPreview.duplicate_rows,
        invalid_rows: excelPreview.invalid_rows,
        rows: validRows.map((r) => ({
          employee_id: r.employee_id,
          emp_code: r.emp_code,
          employee_name: r.employee_name,
          date: r.date,
          in_time: r.in_time,
          out_time: r.out_time,
          worked_hours: r.worked_hours,
          eligible_hours: r.eligible_hours,
          late_minutes: r.late_minutes,
          short_hours: r.short_hours,
          overtime_hours: r.overtime_hours,
          status: r.status,
          remarks: '',
        })),
      })
      setExcelPreview(null)
      setNotice(`Imported ${res.imported_rows} attendance record(s) from ${excelPreview.filename}.`)
      setActiveTab('attendance')
      await loadAll()
    } catch (err) {
      setError(err.message)
    } finally {
      setCommittingExcel(false)
    }
  }

  async function handleSubmitHajeri(e) {
    e.preventDefault()
    setError('')
    setNotice('')
    try {
      await api.createLabourHajeri({
        ...hajeriForm,
        daily_wage_inr: Number(hajeriForm.daily_wage_inr || 0),
        amount_paid_inr: Number(hajeriForm.amount_paid_inr || 0),
      })
      setNotice(`Saved daily hajeri for ${hajeriForm.labour_name} (${hajeriForm.date}).`)
      setHajeriForm((prev) => ({
        ...prev,
        employee_id: '',
        labour_name: '',
        mobile_no: '',
        work_performed: '',
        daily_wage_inr: '',
        amount_paid_inr: '0',
        remarks: '',
      }))
      await loadAll()
    } catch (err) {
      setError(err.message)
    }
  }

  function handleSelectExistingLabourer(empId) {
    const found = labourEmployees.find((l) => l.id === empId)
    if (!found) {
      setHajeriForm((prev) => ({ ...prev, employee_id: '' }))
      return
    }
    setHajeriForm((prev) => ({
      ...prev,
      employee_id: found.id,
      labour_name: found.full_name,
      mobile_no: found.mobile_no || prev.mobile_no,
      daily_wage_inr: found.daily_wage_inr || prev.daily_wage_inr,
    }))
  }

  async function handleSaveCorrection(e) {
    e.preventDefault()
    if (!correctionModal) return
    setError('')
    try {
      await api.correctOfficeAttendance(correctionModal.id, {
        in_time: correctionModal.in_time,
        out_time: correctionModal.out_time,
        status: correctionModal.status,
        correction_note: correctionModal.correction_note,
        remarks: correctionModal.remarks || '',
      })
      setNotice(`Corrected attendance for ${correctionModal.employee_name} (${correctionModal.date}).`)
      setCorrectionModal(null)
      await loadAll()
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleSavePayment(e) {
    e.preventDefault()
    if (!paymentModal) return
    setError('')
    try {
      if (paymentModal.kind === 'office') {
        await api.createOfficePayment({
          employee_id: paymentModal.employee_id,
          month,
          payment_date: paymentModal.payment_date,
          amount_inr: Number(paymentModal.amount_inr),
          payment_mode: paymentModal.payment_mode,
          reference_no: paymentModal.reference_no,
          remarks: paymentModal.remarks,
        })
      } else {
        await api.createLabourPayment({
          employee_id: paymentModal.employee_id,
          payment_date: paymentModal.payment_date,
          amount_inr: Number(paymentModal.amount_inr),
          payment_mode: paymentModal.payment_mode,
          reference_no: paymentModal.reference_no,
          remarks: paymentModal.remarks,
        })
      }
      setNotice(`Recorded payment of ${formatInr(paymentModal.amount_inr)} for ${paymentModal.name}.`)
      setPaymentModal(null)
      await loadAll()
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleDeleteAttendance(id) {
    if (!window.confirm('Delete this attendance record? This action is audited.')) return
    try {
      await api.deleteOfficeAttendance(id)
      setNotice('Attendance record deleted.')
      await loadAll()
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleDeleteHajeri(id) {
    if (!window.confirm('Delete this daily hajeri entry? This action is audited.')) return
    try {
      await api.deleteLabourHajeri(id)
      setNotice('Hajeri entry deleted.')
      await loadAll()
    } catch (err) {
      setError(err.message)
    }
  }

  const kpis = dashboard?.kpis || {}
  const trendData = dashboard?.daily_labour_trend || []
  const attBreak = dashboard?.office_attendance_breakdown || {}
  const empHours = dashboard?.employee_working_hours || []
  const officeComp = dashboard?.office_salary_comparison || []
  const labourStacked = dashboard?.labour_payment_stacked || []
  const calendarDays = dashboard?.attendance_calendar || []
  const monthlyTrends = dashboard?.monthly_trends || []

  const attendanceDonutItems = [
    { label: 'Present Days', value: attBreak.present_days || 0, color: '#10B981' },
    { label: 'Half Days', value: attBreak.half_days || 0, color: '#F59E0B' },
    { label: 'Absent Days', value: attBreak.absent_days || 0, color: '#EF4444' },
    { label: 'Overtime Days', value: attBreak.overtime_days || 0, color: '#38BDF8' },
  ]

  const categorySplitItems = [
    { label: 'Office Staff Salary', value: kpis.total_monthly_salary_inr || 0, color: '#3978F6' },
    { label: 'Labour Wages', value: kpis.total_labour_wages_inr || 0, color: '#10B981' },
  ]

  const salaryOverviewData =
    officeComp.length > 0
      ? officeComp.map((c) => ({
          label: c.employee_name,
          payable_inr: c.payable_inr,
          paid_inr: c.paid_inr,
          pending_inr: c.pending_inr,
        }))
      : [
          {
            label: 'Office Staff',
            payable_inr: kpis.total_monthly_salary_inr || 0,
            paid_inr: dashboard?.office_summary?.total_paid_inr || 0,
            pending_inr: dashboard?.office_summary?.total_pending_inr || 0,
          },
          {
            label: 'Labourers',
            payable_inr: kpis.total_labour_wages_inr || 0,
            paid_inr: dashboard?.labour_summary?.total_paid_inr || 0,
            pending_inr: dashboard?.labour_summary?.total_pending_inr || 0,
          },
        ]

  return (
    <div className="salary-module">
      {/* Header */}
      <div className="salary-header-bar">
        <div>
          <h2 className="salary-header-title">Salary &amp; Workforce Management</h2>
          <div className="salary-header-sub">
            TeamOffice Biometric Excel Attendance (Office Staff) &amp; Daily Hajeri Tracking (Labourers)
          </div>
        </div>
        <div className="salary-action-group">
          <input
            ref={excelInputRef}
            type="file"
            accept=".xlsx,.xls"
            style={{ display: 'none' }}
            onChange={handleExcelSelected}
          />
          <button
            type="button"
            className="salary-btn primary"
            onClick={() => excelInputRef.current?.click()}
          >
            <Upload size={15} /> Import Biometric Excel
          </button>
          <button
            type="button"
            className="salary-btn"
            onClick={() => openNewEmployee('office_staff')}
          >
            <UserPlus size={15} /> Register Employee
          </button>
          <button
            type="button"
            className="salary-btn"
            onClick={() => setActiveTab('labour_salary')}
          >
            <Plus size={15} /> Daily Labour Hajeri
          </button>
        </div>
      </div>

      {error && <AlertBanner type="error" message={error} onClose={() => setError('')} />}
      {notice && <AlertBanner type="success" message={notice} onClose={() => setNotice('')} />}

      {/* 6 Required Dashboard KPI Cards */}
      <div className="salary-kpi-grid">
        <div className="salary-kpi-card">
          <div className="salary-kpi-label">Total Office Staff</div>
          <div className="salary-kpi-value">{kpis.total_office_staff ?? 0}</div>
          <div className="salary-kpi-sub">Active biometric employees</div>
        </div>
        <div className="salary-kpi-card">
          <div className="salary-kpi-label">Total Labourers</div>
          <div className="salary-kpi-value">{kpis.total_labourers ?? 0}</div>
          <div className="salary-kpi-sub">Registered site workers</div>
        </div>
        <div className="salary-kpi-card">
          <div className="salary-kpi-label">Total Monthly Salary</div>
          <div className="salary-kpi-value">{formatInr(kpis.total_monthly_salary_inr)}</div>
          <div className="salary-kpi-sub">Office payable ({month})</div>
        </div>
        <div className="salary-kpi-card">
          <div className="salary-kpi-label">Total Labour Wages</div>
          <div className="salary-kpi-value">{formatInr(kpis.total_labour_wages_inr)}</div>
          <div className="salary-kpi-sub">Earned hajeri ({month})</div>
        </div>
        <div className="salary-kpi-card">
          <div className="salary-kpi-label">Total Paid Amount</div>
          <div className="salary-kpi-value">{formatInr(kpis.total_paid_amount_inr)}</div>
          <div className="salary-kpi-sub">Office + Labour disbursed</div>
        </div>
        <div className="salary-kpi-card">
          <div className="salary-kpi-label">Total Pending Payments</div>
          <div className="salary-kpi-value" style={{ color: '#FCD34D' }}>
            {formatInr(kpis.total_pending_payments_inr)}
          </div>
          <div className="salary-kpi-sub">Remaining balance due</div>
        </div>
      </div>

      {/* Filters */}
      <div className="salary-filter-bar">
        <div className="salary-field" style={{ maxWidth: '170px' }}>
          <label>Month Filter</label>
          <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
        </div>
        <div className="salary-field">
          <label>Employee / Labour Search</label>
          <input
            placeholder="Search name, code, mobile, work..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="salary-field" style={{ maxWidth: '165px' }}>
          <label>Date From</label>
          <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
        </div>
        <div className="salary-field" style={{ maxWidth: '165px' }}>
          <label>Date To</label>
          <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
        </div>
        {(dateFrom || dateTo || search) && (
          <button
            type="button"
            className="salary-btn"
            onClick={() => {
              setDateFrom('')
              setDateTo('')
              setSearch('')
            }}
          >
            Reset Filters
          </button>
        )}
      </div>

      {/* Graphical Salary & Attendance Overview */}
      <div className="salary-charts-grid">
        <SalaryDonutChart
          title="Office Staff Attendance"
          subtitle={`Present, Half Day, Absent & Overtime (${month})`}
          items={attendanceDonutItems}
          centerLabel="DAYS"
          emptyText="Import TeamOffice Excel to view Office Staff attendance breakdown."
        />
        <SalaryDonutChart
          title="Office Staff vs Labour Cost"
          subtitle={`Workforce payout split (${month})`}
          items={categorySplitItems}
          unit="INR"
          centerLabel="TOTAL"
          emptyText="No salary or wage records for this month yet."
        />
        <SalaryOverviewBarChart
          title="Salary Overview (Payable vs Paid vs Pending)"
          subtitle="Employee-wise & overall payment comparison"
          data={salaryOverviewData}
          xKey="label"
          series={[
            { key: 'payable_inr', label: 'Payable', color: '#3978F6' },
            { key: 'paid_inr', label: 'Paid', color: '#10B981' },
            { key: 'pending_inr', label: 'Pending', color: '#F59E0B' },
          ]}
        />
        <LabourStackedBarChart
          title="Labour Payment Overview (Earned = Paid + Pending)"
          subtitle="Stacked comparison per labourer"
          data={labourStacked}
        />
        <WorkingHoursProgressCard items={empHours} />
        <GraphicalAttendanceCalendar month={month} days={calendarDays} />
      </div>

      {/* 5 Required Tabs */}
      <div className="salary-tabs" role="tablist">
        {TABS.map((tab) => {
          const Icon = tab.icon
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.key}
              className={`salary-tab-btn ${activeTab === tab.key ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.key)}
            >
              <Icon size={15} />
              <span>{tab.label}</span>
            </button>
          )
        })}
      </div>

      {/* TAB 1: OFFICE STAFF SALARY */}
      {activeTab === 'office_salary' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="salary-card">
            <div className="salary-card-head">
              <h3 className="salary-card-title">Office Staff Monthly Salary Statement ({month})</h3>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="salary-btn sm primary"
                  onClick={() => excelInputRef.current?.click()}
                >
                  <Upload size={14} /> Import Excel
                </button>
                <button
                  type="button"
                  className="salary-btn sm"
                  onClick={() => api.downloadOfficeSalaryCsv({ month, search })}
                >
                  <Download size={14} /> Download Statement
                </button>
              </div>
            </div>
            <div className="salary-card-body">
              <div className="salary-formula-note">
                <strong>Calculation Formula:</strong> {officeSalary.formula || 'Hourly Rate = Monthly Salary ÷ (26 × 8 hrs); Payable = Actual Eligible Working Hours × Hourly Rate'}
              </div>

              <div className="salary-table-wrap">
                <table className="salary-table">
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Employee</th>
                      <th>Configured Salary</th>
                      <th>Hourly Rate</th>
                      <th>Days (P / H / A)</th>
                      <th>Late Arrivals</th>
                      <th>Worked Hrs</th>
                      <th>Short Hrs</th>
                      <th>Overtime Hrs</th>
                      <th>Payable</th>
                      <th>Paid</th>
                      <th>Pending</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {officeSalary.items.length === 0 ? (
                      <tr>
                        <td colSpan={13} style={{ textAlign: 'center', color: '#94A3B8', padding: '20px' }}>
                          {loading ? 'Loading office salary statement...' : 'No Office Staff registered yet. Click "Register Employee" to add Office Staff.'}
                        </td>
                      </tr>
                    ) : (
                      officeSalary.items.map((row) => (
                        <tr key={row.employee_id}>
                          <td><span className="salary-pill info">{row.emp_code}</span></td>
                          <td>
                            <div style={{ fontWeight: 700, color: '#FFFFFF' }}>{row.employee_name}</div>
                            <div style={{ fontSize: '11px', color: '#94A3B8' }}>{row.designation}</div>
                          </td>
                          <td>{formatInr(row.configured_monthly_salary_inr)}</td>
                          <td>{formatInr(row.hourly_rate_inr)}/hr</td>
                          <td>{row.present_days} / {row.half_days} / {row.absent_days}</td>
                          <td>
                            {row.late_arrivals_count > 0 ? (
                              <span className="salary-pill warn">
                                {row.late_arrivals_count}x ({row.total_late_minutes}m)
                              </span>
                            ) : (
                              <span className="salary-pill ok">On Time</span>
                            )}
                          </td>
                          <td><strong>{row.total_worked_hours}h</strong></td>
                          <td>{row.short_hours > 0 ? <span className="salary-pill danger">{row.short_hours}h</span> : '0h'}</td>
                          <td>{row.overtime_hours > 0 ? <span className="salary-pill ok">+{row.overtime_hours}h</span> : '0h'}</td>
                          <td><strong>{formatInr(row.total_payable_inr)}</strong></td>
                          <td>{formatInr(row.total_paid_inr)}</td>
                          <td style={{ color: row.pending_inr > 0 ? '#FCD34D' : '#6EE7B7', fontWeight: 700 }}>
                            {formatInr(row.pending_inr)}
                          </td>
                          <td>
                            <button
                              type="button"
                              className="salary-btn sm primary"
                              onClick={() =>
                                setPaymentModal({
                                  kind: 'office',
                                  employee_id: row.employee_id,
                                  name: row.employee_name,
                                  payment_date: todayIso(),
                                  amount_inr: String(row.pending_inr > 0 ? row.pending_inr : ''),
                                  payment_mode: 'Bank Transfer',
                                  reference_no: '',
                                  remarks: '',
                                })
                              }
                            >
                              Pay
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Registered Office Staff Master */}
          <div className="salary-card">
            <div className="salary-card-head">
              <h3 className="salary-card-title">Registered Office Staff ({officeEmployees.length})</h3>
              <button
                type="button"
                className="salary-btn sm"
                onClick={() => openNewEmployee('office_staff')}
              >
                <UserPlus size={14} /> Add Office Staff
              </button>
            </div>
            <div className="salary-card-body">
              <div className="salary-table-wrap">
                <table className="salary-table">
                  <thead>
                    <tr>
                      <th>Biometric Code</th>
                      <th>Name</th>
                      <th>Designation</th>
                      <th>Mobile</th>
                      <th>Monthly Salary</th>
                      <th>Shift Start / Std Hrs</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {officeEmployees.map((emp) => (
                      <tr key={emp.id}>
                        <td><span className="salary-pill info">{emp.emp_code}</span></td>
                        <td style={{ fontWeight: 600 }}>{emp.full_name}</td>
                        <td>{emp.designation || '-'}</td>
                        <td>{emp.mobile_no || '-'}</td>
                        <td>{formatInr(emp.monthly_salary_inr)}</td>
                        <td>{emp.shift_start_time || '09:00'} ({emp.standard_hours || '8'}h)</td>
                        <td>
                          <button type="button" className="salary-btn sm" onClick={() => openEditEmployee(emp)}>
                            <Edit3 size={13} /> Edit
                          </button>
                        </td>
                      </tr>
                    ))}
                    {officeEmployees.length === 0 && (
                      <tr>
                        <td colSpan={7} style={{ textAlign: 'center', color: '#94A3B8' }}>
                          No Office Staff registered yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: LABOUR SALARY (DAILY HAJERI) */}
      {activeTab === 'labour_salary' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Daily Labour Entry Form */}
          <div className="salary-card">
            <div className="salary-card-head">
              <h3 className="salary-card-title">Daily Labour Entry (Hajeri)</h3>
              <span className="salary-pill info">Full Day / Half Day / Absent</span>
            </div>
            <form className="salary-card-body" onSubmit={handleSubmitHajeri}>
              <div className="salary-form-grid">
                <div className="salary-field">
                  <label>Quick Select Registered Labourer</label>
                  <select
                    value={hajeriForm.employee_id}
                    onChange={(e) => handleSelectExistingLabourer(e.target.value)}
                  >
                    <option value="">-- New or Manual Entry --</option>
                    {labourEmployees.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.full_name} ({l.mobile_no})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="salary-field">
                  <label>Labour Name *</label>
                  <input
                    required
                    placeholder="Full name"
                    value={hajeriForm.labour_name}
                    onChange={(e) => setHajeriForm({ ...hajeriForm, labour_name: e.target.value })}
                  />
                </div>
                <div className="salary-field">
                  <label>Mobile Number *</label>
                  <input
                    required
                    placeholder="10-digit mobile"
                    value={hajeriForm.mobile_no}
                    onChange={(e) => setHajeriForm({ ...hajeriForm, mobile_no: e.target.value })}
                  />
                </div>
                <div className="salary-field">
                  <label>Date *</label>
                  <input
                    type="date"
                    required
                    value={hajeriForm.date}
                    onChange={(e) => setHajeriForm({ ...hajeriForm, date: e.target.value })}
                  />
                </div>
                <div className="salary-field">
                  <label>Attendance Type *</label>
                  <select
                    value={hajeriForm.attendance_type}
                    onChange={(e) => setHajeriForm({ ...hajeriForm, attendance_type: e.target.value })}
                  >
                    <option value="full_day">Full Day (100%)</option>
                    <option value="half_day">Half Day (50%)</option>
                    <option value="absent">Absent (0%)</option>
                  </select>
                </div>
                <div className="salary-field">
                  <label>Work Performed Today *</label>
                  <input
                    required
                    placeholder="e.g. Crusher feeding, Loading"
                    value={hajeriForm.work_performed}
                    onChange={(e) => setHajeriForm({ ...hajeriForm, work_performed: e.target.value })}
                  />
                </div>
                <div className="salary-field">
                  <label>Daily Wage / Hajeri (₹) *</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    placeholder="e.g. 600"
                    value={hajeriForm.daily_wage_inr}
                    onChange={(e) => setHajeriForm({ ...hajeriForm, daily_wage_inr: e.target.value })}
                  />
                </div>
                <div className="salary-field">
                  <label>Amount Paid Today (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={hajeriForm.amount_paid_inr}
                    onChange={(e) => setHajeriForm({ ...hajeriForm, amount_paid_inr: e.target.value })}
                  />
                </div>
                <div className="salary-field">
                  <label>Payment Mode</label>
                  <select
                    value={hajeriForm.payment_mode}
                    onChange={(e) => setHajeriForm({ ...hajeriForm, payment_mode: e.target.value })}
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Cheque">Cheque</option>
                  </select>
                </div>
                <div className="salary-field">
                  <label>Remaining Amount (₹)</label>
                  <input readOnly value={formatInr(hajeriComputedRemaining)} />
                </div>
              </div>

              <div style={{ marginTop: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                <div style={{ fontSize: '12.5px', color: '#93C5FD' }}>
                  Earned Today: <strong>{formatInr(hajeriComputedEarned)}</strong> &bull; Remaining Balance: <strong>{formatInr(hajeriComputedRemaining)}</strong>
                </div>
                <button type="submit" className="salary-btn primary">
                  <CheckCircle2 size={15} /> Save Daily Hajeri
                </button>
              </div>
            </form>
          </div>

          {/* Labour-Wise Wage Summary */}
          <div className="salary-card">
            <div className="salary-card-head">
              <h3 className="salary-card-title">Labour-Wise Wage &amp; Payment Summary</h3>
              <button
                type="button"
                className="salary-btn sm"
                onClick={() => api.downloadLabourSalaryCsv({ month, date_from: dateFrom, date_to: dateTo, search })}
              >
                <Download size={14} /> Download Labour Statement
              </button>
            </div>
            <div className="salary-card-body">
              <div className="salary-table-wrap">
                <table className="salary-table">
                  <thead>
                    <tr>
                      <th>Labour Name</th>
                      <th>Mobile</th>
                      <th>Days (Full / Half / Abs)</th>
                      <th>Working Days</th>
                      <th>Total Earned</th>
                      <th>Total Paid</th>
                      <th>Pending Payment</th>
                      <th>Last Work</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {labourSalary.items.length === 0 ? (
                      <tr>
                        <td colSpan={9} style={{ textAlign: 'center', color: '#94A3B8', padding: '20px' }}>
                          No labour records found for the selected filter.
                        </td>
                      </tr>
                    ) : (
                      labourSalary.items.map((item) => (
                        <tr key={item.employee_id}>
                          <td style={{ fontWeight: 700, color: '#FFFFFF' }}>{item.labour_name}</td>
                          <td>{item.mobile_no}</td>
                          <td>{item.full_days} / {item.half_days} / {item.absent_days}</td>
                          <td><strong>{item.total_working_days}</strong></td>
                          <td>{formatInr(item.total_earned_inr)}</td>
                          <td>{formatInr(item.total_paid_inr)}</td>
                          <td style={{ color: item.pending_inr > 0 ? '#FCD34D' : '#6EE7B7', fontWeight: 700 }}>
                            {formatInr(item.pending_inr)}
                          </td>
                          <td>
                            <div>{item.last_work_performed || '-'}</div>
                            <div style={{ fontSize: '11px', color: '#94A3B8' }}>{item.last_work_date}</div>
                          </td>
                          <td style={{ display: 'flex', gap: '6px' }}>
                            <button
                              type="button"
                              className="salary-btn sm primary"
                              onClick={() =>
                                setPaymentModal({
                                  kind: 'labour',
                                  employee_id: item.employee_id,
                                  name: item.labour_name,
                                  payment_date: todayIso(),
                                  amount_inr: String(item.pending_inr > 0 ? item.pending_inr : ''),
                                  payment_mode: 'Cash',
                                  reference_no: '',
                                  remarks: '',
                                })
                              }
                            >
                              Pay
                            </button>
                            <button
                              type="button"
                              className="salary-btn sm"
                              onClick={() => setLabourHistoryModal(item)}
                            >
                              History
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Daily Hajeri Log */}
          <div className="salary-card">
            <div className="salary-card-head">
              <h3 className="salary-card-title">Daily Hajeri History ({hajeriRows.length})</h3>
            </div>
            <div className="salary-card-body">
              <div className="salary-table-wrap">
                <table className="salary-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Labour Name</th>
                      <th>Mobile</th>
                      <th>Type</th>
                      <th>Work Performed</th>
                      <th>Daily Wage</th>
                      <th>Earned</th>
                      <th>Paid Today</th>
                      <th>Remaining</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {hajeriRows.map((r) => (
                      <tr key={r.id}>
                        <td>{r.date}</td>
                        <td style={{ fontWeight: 600 }}>{r.labour_name}</td>
                        <td>{r.mobile_no}</td>
                        <td>
                          <span className={`salary-pill ${r.attendance_type === 'full_day' ? 'ok' : r.attendance_type === 'half_day' ? 'warn' : 'danger'}`}>
                            {r.attendance_type.replace('_', ' ')}
                          </span>
                        </td>
                        <td>{r.work_performed}</td>
                        <td>{formatInr(r.daily_wage_inr)}</td>
                        <td>{formatInr(r.earned_wage_inr)}</td>
                        <td>{formatInr(r.amount_paid_inr)}</td>
                        <td>{formatInr(r.remaining_amount_inr)}</td>
                        <td>
                          <button type="button" className="salary-btn sm danger" onClick={() => handleDeleteHajeri(r.id)}>
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </tr>
                    ))}
                    {hajeriRows.length === 0 && (
                      <tr>
                        <td colSpan={10} style={{ textAlign: 'center', color: '#94A3B8' }}>
                          No daily hajeri entries for this filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: ATTENDANCE RECORDS (OFFICE BIOMETRIC) */}
      {activeTab === 'attendance' && (
        <div className="salary-card">
          <div className="salary-card-head">
            <h3 className="salary-card-title">Office Staff Biometric Attendance Records ({attendanceRows.length})</h3>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="salary-btn sm primary"
                onClick={() => excelInputRef.current?.click()}
              >
                <Upload size={14} /> Import TeamOffice Excel
              </button>
              <button
                type="button"
                className="salary-btn sm"
                onClick={() => api.downloadSalaryAttendanceCsv({ month, date_from: dateFrom, date_to: dateTo, search })}
              >
                <Download size={14} /> Download Attendance Summary
              </button>
            </div>
          </div>
          <div className="salary-card-body">
            <div className="salary-table-wrap">
              <table className="salary-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Emp Code</th>
                    <th>Employee Name</th>
                    <th>IN</th>
                    <th>OUT</th>
                    <th>Worked Hrs</th>
                    <th>Late</th>
                    <th>Short Hrs</th>
                    <th>Overtime</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {attendanceRows.length === 0 ? (
                    <tr>
                      <td colSpan={11} style={{ textAlign: 'center', color: '#94A3B8', padding: '20px' }}>
                        No biometric attendance records found. Click &ldquo;Import TeamOffice Excel&rdquo; to upload an .xlsx or .xls report.
                      </td>
                    </tr>
                  ) : (
                    attendanceRows.map((r) => (
                      <tr key={r.id}>
                        <td>{r.date}</td>
                        <td><span className="salary-pill info">{r.emp_code}</span></td>
                        <td style={{ fontWeight: 600 }}>{r.employee_name}</td>
                        <td>{r.in_time}</td>
                        <td>{r.out_time}</td>
                        <td><strong>{r.worked_hours}h</strong></td>
                        <td>
                          {Number(r.late_minutes) > 0 ? (
                            <span className="salary-pill warn">{r.late_minutes}m</span>
                          ) : (
                            '0m'
                          )}
                        </td>
                        <td>{Number(r.short_hours) > 0 ? <span className="salary-pill danger">{r.short_hours}h</span> : '0h'}</td>
                        <td>{Number(r.overtime_hours) > 0 ? <span className="salary-pill ok">+{r.overtime_hours}h</span> : '0h'}</td>
                        <td>
                          <span className={`salary-pill ${r.status === 'present' ? 'ok' : r.status === 'absent' ? 'danger' : 'warn'}`}>
                            {r.status}
                          </span>
                          {r.is_corrected === 'true' && (
                            <span className="salary-pill info" style={{ marginLeft: '4px' }} title={r.correction_note}>
                              Corrected
                            </span>
                          )}
                        </td>
                        <td style={{ display: 'flex', gap: '6px' }}>
                          <button
                            type="button"
                            className="salary-btn sm"
                            onClick={() =>
                              setCorrectionModal({
                                id: r.id,
                                employee_name: r.employee_name,
                                date: r.date,
                                in_time: r.in_time,
                                out_time: r.out_time,
                                status: r.status === 'absent' ? 'corrected' : r.status,
                                correction_note: r.correction_note || '',
                                remarks: r.remarks || '',
                              })
                            }
                          >
                            <Edit3 size={13} /> Correct
                          </button>
                          <button
                            type="button"
                            className="salary-btn sm danger"
                            onClick={() => handleDeleteAttendance(r.id)}
                          >
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: EXCEL IMPORT HISTORY */}
      {activeTab === 'import_history' && (
        <div className="salary-card">
          <div className="salary-card-head">
            <h3 className="salary-card-title">Biometric Excel Import History ({importHistory.length})</h3>
            <button type="button" className="salary-btn sm primary" onClick={() => excelInputRef.current?.click()}>
              <Upload size={14} /> New Excel Import
            </button>
          </div>
          <div className="salary-card-body">
            <div className="salary-table-wrap">
              <table className="salary-table">
                <thead>
                  <tr>
                    <th>Import Date</th>
                    <th>Filename</th>
                    <th>Format</th>
                    <th>Month</th>
                    <th>Total Rows</th>
                    <th>Imported</th>
                    <th>Duplicates Skipped</th>
                    <th>Invalid</th>
                    <th>Status</th>
                    <th>Imported By</th>
                  </tr>
                </thead>
                <tbody>
                  {importHistory.length === 0 ? (
                    <tr>
                      <td colSpan={10} style={{ textAlign: 'center', color: '#94A3B8', padding: '20px' }}>
                        No Excel imports recorded yet.
                      </td>
                    </tr>
                  ) : (
                    importHistory.map((h) => (
                      <tr key={h.id}>
                        <td>{h.import_date}</td>
                        <td style={{ fontWeight: 600 }}>{h.filename}</td>
                        <td><span className="salary-pill info">.{h.file_type}</span></td>
                        <td>{h.month_filter || '-'}</td>
                        <td>{h.total_rows}</td>
                        <td><span className="salary-pill ok">{h.imported_rows}</span></td>
                        <td><span className="salary-pill warn">{h.duplicate_rows}</span></td>
                        <td><span className="salary-pill danger">{h.invalid_rows}</span></td>
                        <td>{h.status}</td>
                        <td>{h.entered_by}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: MONTHLY SALARY REPORTS */}
      {activeTab === 'reports' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="salary-card">
            <div className="salary-card-head">
              <h3 className="salary-card-title">Monthly Salary Reports &amp; Exports ({month})</h3>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="salary-btn sm primary"
                  onClick={() => api.downloadCombinedSalaryReportCsv(month)}
                >
                  <Download size={14} /> Combined Monthly Report (CSV)
                </button>
                <button
                  type="button"
                  className="salary-btn sm"
                  onClick={() => api.downloadOfficeSalaryCsv({ month, search })}
                >
                  <Download size={14} /> Office Staff Report
                </button>
                <button
                  type="button"
                  className="salary-btn sm"
                  onClick={() => api.downloadLabourSalaryCsv({ month, search })}
                >
                  <Download size={14} /> Labour Wage Report
                </button>
              </div>
            </div>
          </div>

          <div className="salary-charts-grid">
            <MonthlyTrendLineChart
              title="6-Month Salary &amp; Wage Performance"
              subtitle="Office Staff Salary vs Labour Wages vs Total Paid"
              data={monthlyTrends}
              xKey="label"
              series={[
                { key: 'office_payable_inr', label: 'Office Salary', color: '#3978F6' },
                { key: 'labour_wages_inr', label: 'Labour Wages', color: '#10B981' },
                { key: 'total_paid_inr', label: 'Total Paid', color: '#38BDF8' },
              ]}
            />
            <MonthlyTrendLineChart
              title={`Daily Labour Hajeri Trend (${month})`}
              subtitle="Daily wages earned vs payments made"
              data={trendData.map((d) => ({ ...d, shortDate: d.date.slice(5) }))}
              xKey="shortDate"
              series={[
                { key: 'labour_earned', label: 'Earned Wages', color: '#60A5FA' },
                { key: 'labour_paid', label: 'Paid Amount', color: '#10B981' },
              ]}
              emptyText={`No daily labour hajeri recorded for ${month}.`}
            />
          </div>
        </div>
      )}

      {/* MODAL: REGISTER / EDIT EMPLOYEE */}
      {empModalOpen && (
        <div className="salary-modal-backdrop" onClick={() => setEmpModalOpen(false)}>
          <div className="salary-modal" onClick={(e) => e.stopPropagation()}>
            <div className="salary-card-head">
              <h3 className="salary-card-title">{editingEmp ? 'Edit Employee' : 'Register Employee'}</h3>
              <button type="button" className="salary-btn sm" onClick={() => setEmpModalOpen(false)}>
                <X size={14} />
              </button>
            </div>
            <form className="salary-card-body" onSubmit={handleSaveEmployee}>
              <div className="salary-form-grid">
                <div className="salary-field">
                  <label>Category *</label>
                  <select
                    value={empForm.category}
                    disabled={Boolean(editingEmp)}
                    onChange={(e) => setEmpForm({ ...empForm, category: e.target.value })}
                  >
                    <option value="office_staff">Office Staff (Biometric)</option>
                    <option value="labour">Labourer (Daily Hajeri)</option>
                  </select>
                </div>
                <div className="salary-field">
                  <label>Biometric / Emp Code *</label>
                  <input
                    required
                    placeholder="e.g. 101 or EMP01"
                    value={empForm.emp_code}
                    onChange={(e) => setEmpForm({ ...empForm, emp_code: e.target.value })}
                  />
                </div>
                <div className="salary-field">
                  <label>Full Name *</label>
                  <input
                    required
                    placeholder="Matches Excel name"
                    value={empForm.full_name}
                    onChange={(e) => setEmpForm({ ...empForm, full_name: e.target.value })}
                  />
                </div>
                <div className="salary-field">
                  <label>Designation</label>
                  <input
                    placeholder="e.g. Weighbridge Operator"
                    value={empForm.designation}
                    onChange={(e) => setEmpForm({ ...empForm, designation: e.target.value })}
                  />
                </div>
                <div className="salary-field">
                  <label>Mobile Number</label>
                  <input
                    placeholder="10-digit mobile"
                    value={empForm.mobile_no}
                    onChange={(e) => setEmpForm({ ...empForm, mobile_no: e.target.value })}
                  />
                </div>
                {empForm.category === 'office_staff' ? (
                  <>
                    <div className="salary-field">
                      <label>Monthly Salary (₹) *</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        required
                        value={empForm.monthly_salary_inr}
                        onChange={(e) => setEmpForm({ ...empForm, monthly_salary_inr: e.target.value })}
                      />
                    </div>
                    <div className="salary-field">
                      <label>Shift Start Time</label>
                      <input
                        type="time"
                        value={empForm.shift_start_time}
                        onChange={(e) => setEmpForm({ ...empForm, shift_start_time: e.target.value })}
                      />
                    </div>
                    <div className="salary-field">
                      <label>Standard Daily Hours</label>
                      <input
                        type="number"
                        min="1"
                        max="24"
                        step="0.5"
                        value={empForm.standard_hours}
                        onChange={(e) => setEmpForm({ ...empForm, standard_hours: e.target.value })}
                      />
                    </div>
                  </>
                ) : (
                  <div className="salary-field">
                    <label>Default Daily Wage (₹) *</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={empForm.daily_wage_inr}
                      onChange={(e) => setEmpForm({ ...empForm, daily_wage_inr: e.target.value })}
                    />
                  </div>
                )}
              </div>
              <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" className="salary-btn" onClick={() => setEmpModalOpen(false)}>Cancel</button>
                <button type="submit" className="salary-btn primary">Save Employee</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: BIOMETRIC EXCEL PREVIEW */}
      {excelPreview && (
        <div className="salary-modal-backdrop" onClick={() => setExcelPreview(null)}>
          <div className="salary-modal" onClick={(e) => e.stopPropagation()}>
            <div className="salary-card-head">
              <h3 className="salary-card-title">Preview TeamOffice Excel Import: {excelPreview.filename}</h3>
              <button type="button" className="salary-btn sm" onClick={() => setExcelPreview(null)}>
                <X size={14} />
              </button>
            </div>
            <div className="salary-card-body">
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
                <span className="salary-pill info">Total: {excelPreview.total_rows}</span>
                <span className="salary-pill ok">Ready to Import: {excelPreview.valid_rows}</span>
                <span className="salary-pill warn">Duplicates (Skipped): {excelPreview.duplicate_rows}</span>
                <span className="salary-pill danger">Invalid / Unregistered: {excelPreview.invalid_rows}</span>
              </div>

              <div className="salary-table-wrap" style={{ maxHeight: '360px' }}>
                <table className="salary-table">
                  <thead>
                    <tr>
                      <th>Row</th>
                      <th>Import Status</th>
                      <th>Code</th>
                      <th>Name</th>
                      <th>Date</th>
                      <th>IN</th>
                      <th>OUT</th>
                      <th>Worked</th>
                      <th>Late</th>
                      <th>Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(excelPreview.rows || []).map((r) => (
                      <tr key={r.row_number}>
                        <td>{r.row_number}</td>
                        <td>
                          <span className={`salary-pill ${r.row_status === 'valid' ? 'ok' : r.row_status === 'duplicate' ? 'warn' : 'danger'}`}>
                            {r.row_status}
                          </span>
                        </td>
                        <td>{r.emp_code}</td>
                        <td>{r.employee_name}</td>
                        <td>{r.date}</td>
                        <td>{r.in_time}</td>
                        <td>{r.out_time}</td>
                        <td>{r.worked_hours}h</td>
                        <td>{r.late_minutes}m</td>
                        <td style={{ fontSize: '11.5px', color: '#CBD5E1' }}>{r.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div style={{ marginTop: '14px', display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" className="salary-btn" onClick={() => setExcelPreview(null)}>Cancel</button>
                <button
                  type="button"
                  className="salary-btn primary"
                  disabled={committingExcel || excelPreview.valid_rows === 0}
                  onClick={handleCommitExcelImport}
                >
                  <CheckCircle2 size={15} />
                  {committingExcel ? 'Importing...' : `Import ${excelPreview.valid_rows} Valid Row(s)`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: AUTHORIZED ATTENDANCE CORRECTION */}
      {correctionModal && (
        <div className="salary-modal-backdrop" onClick={() => setCorrectionModal(null)}>
          <div className="salary-modal" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
            <div className="salary-card-head">
              <h3 className="salary-card-title">Correct Attendance: {correctionModal.employee_name}</h3>
              <button type="button" className="salary-btn sm" onClick={() => setCorrectionModal(null)}>
                <X size={14} />
              </button>
            </div>
            <form className="salary-card-body" onSubmit={handleSaveCorrection}>
              <div style={{ marginBottom: '12px', fontSize: '12.5px', color: '#93C5FD' }}>
                <CalendarDays size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                Date: <strong>{correctionModal.date}</strong>
              </div>
              <div className="salary-form-grid">
                <div className="salary-field">
                  <label>IN Time *</label>
                  <input
                    type="time"
                    required
                    value={correctionModal.in_time}
                    onChange={(e) => setCorrectionModal({ ...correctionModal, in_time: e.target.value })}
                  />
                </div>
                <div className="salary-field">
                  <label>OUT Time *</label>
                  <input
                    type="time"
                    required
                    value={correctionModal.out_time}
                    onChange={(e) => setCorrectionModal({ ...correctionModal, out_time: e.target.value })}
                  />
                </div>
                <div className="salary-field">
                  <label>Status *</label>
                  <select
                    value={correctionModal.status}
                    onChange={(e) => setCorrectionModal({ ...correctionModal, status: e.target.value })}
                  >
                    <option value="corrected">Corrected (Present)</option>
                    <option value="present">Present</option>
                    <option value="half_day">Half Day</option>
                    <option value="absent">Absent</option>
                  </select>
                </div>
              </div>
              <div className="salary-field" style={{ marginTop: '12px' }}>
                <label>Correction Reason (Audit Trail) *</label>
                <input
                  required
                  placeholder="e.g. Missed evening biometric punch"
                  value={correctionModal.correction_note}
                  onChange={(e) => setCorrectionModal({ ...correctionModal, correction_note: e.target.value })}
                />
              </div>
              <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" className="salary-btn" onClick={() => setCorrectionModal(null)}>Cancel</button>
                <button type="submit" className="salary-btn primary">
                  <Clock size={14} /> Save Correction
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: RECORD SALARY / LABOUR PAYMENT */}
      {paymentModal && (
        <div className="salary-modal-backdrop" onClick={() => setPaymentModal(null)}>
          <div className="salary-modal" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
            <div className="salary-card-head">
              <h3 className="salary-card-title">Record Payment: {paymentModal.name}</h3>
              <button type="button" className="salary-btn sm" onClick={() => setPaymentModal(null)}>
                <X size={14} />
              </button>
            </div>
            <form className="salary-card-body" onSubmit={handleSavePayment}>
              <div className="salary-form-grid">
                <div className="salary-field">
                  <label>Payment Date *</label>
                  <input
                    type="date"
                    required
                    value={paymentModal.payment_date}
                    onChange={(e) => setPaymentModal({ ...paymentModal, payment_date: e.target.value })}
                  />
                </div>
                <div className="salary-field">
                  <label>Amount (₹) *</label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={paymentModal.amount_inr}
                    onChange={(e) => setPaymentModal({ ...paymentModal, amount_inr: e.target.value })}
                  />
                </div>
                <div className="salary-field">
                  <label>Payment Mode</label>
                  <select
                    value={paymentModal.payment_mode}
                    onChange={(e) => setPaymentModal({ ...paymentModal, payment_mode: e.target.value })}
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Cheque">Cheque</option>
                  </select>
                </div>
                <div className="salary-field">
                  <label>Reference / UTR No.</label>
                  <input
                    placeholder="Optional receipt/UTR"
                    value={paymentModal.reference_no}
                    onChange={(e) => setPaymentModal({ ...paymentModal, reference_no: e.target.value })}
                  />
                </div>
              </div>
              <div className="salary-field" style={{ marginTop: '12px' }}>
                <label>Remarks</label>
                <input
                  placeholder="Optional note"
                  value={paymentModal.remarks}
                  onChange={(e) => setPaymentModal({ ...paymentModal, remarks: e.target.value })}
                />
              </div>
              <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" className="salary-btn" onClick={() => setPaymentModal(null)}>Cancel</button>
                <button type="submit" className="salary-btn primary">Confirm Payment</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: LABOUR-WISE DAILY HISTORY */}
      {labourHistoryModal && (
        <div className="salary-modal-backdrop" onClick={() => setLabourHistoryModal(null)}>
          <div className="salary-modal" onClick={(e) => e.stopPropagation()}>
            <div className="salary-card-head">
              <h3 className="salary-card-title">
                Daily History: {labourHistoryModal.labour_name} ({labourHistoryModal.mobile_no})
              </h3>
              <button type="button" className="salary-btn sm" onClick={() => setLabourHistoryModal(null)}>
                <X size={14} />
              </button>
            </div>
            <div className="salary-card-body">
              <div className="salary-table-wrap">
                <table className="salary-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Type</th>
                      <th>Work Performed</th>
                      <th>Wage</th>
                      <th>Earned</th>
                      <th>Paid</th>
                      <th>Remaining</th>
                    </tr>
                  </thead>
                  <tbody>
                    {hajeriRows
                      .filter((r) => r.employee_id === labourHistoryModal.employee_id)
                      .map((r) => (
                        <tr key={r.id}>
                          <td>{r.date}</td>
                          <td>{r.attendance_type.replace('_', ' ')}</td>
                          <td>{r.work_performed}</td>
                          <td>{formatInr(r.daily_wage_inr)}</td>
                          <td>{formatInr(r.earned_wage_inr)}</td>
                          <td>{formatInr(r.amount_paid_inr)}</td>
                          <td>{formatInr(r.remaining_amount_inr)}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
