/**
 * API Client for MINE DATA FastAPI Backend.
 * Injects Bearer token on all authenticated requests and supports authenticated CSV downloads.
 */

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')
const TOKEN_KEY = 'mine_data_auth_token'

// Remove the token saved by earlier versions, which outlived the tab.
localStorage.removeItem(TOKEN_KEY)

let unauthorizedHandler = null

export function getAuthToken() {
  return sessionStorage.getItem(TOKEN_KEY) || ''
}

export function setAuthToken(token) {
  if (token) {
    sessionStorage.setItem(TOKEN_KEY, token)
  } else {
    sessionStorage.removeItem(TOKEN_KEY)
  }
}

export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = fn
}

function buildUrl(path, params) {
  const url = `${API_BASE}${path}`
  if (!params) return url
  const search = new URLSearchParams()
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      search.set(key, String(val))
    }
  })
  const qs = search.toString()
  return qs ? `${url}?${qs}` : url
}

function formatErrorDetail(detail) {
  if (!detail) return 'Request failed'
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    return detail
      .map((err) => {
        const loc = Array.isArray(err.loc) ? err.loc.slice(1).join('.') : ''
        return loc ? `${loc}: ${err.msg}` : err.msg
      })
      .join(' | ')
  }
  if (typeof detail === 'object') {
    if (detail.message && Array.isArray(detail.row_errors)) {
      const firstFew = detail.row_errors
        .slice(0, 5)
        .map((r) => `Row ${r.row}: ${formatErrorDetail(r.errors)}`)
        .join('; ')
      return `${detail.message} ${firstFew}`
    }
    return JSON.stringify(detail)
  }
  return String(detail)
}

async function request(path, options = {}, params = null) {
  const token = getAuthToken()
  const res = await fetch(buildUrl(path, params), {
    ...options,
    headers: {
      ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  })

  const contentType = res.headers.get('content-type') || ''
  if (!res.ok) {
    if (res.status === 401 && unauthorizedHandler && !path.startsWith('/api/auth/login')) {
      unauthorizedHandler()
    }
    let message = `HTTP ${res.status}`
    if (contentType.includes('application/json')) {
      const errData = await res.json().catch(() => null)
      if (errData?.detail) message = formatErrorDetail(errData.detail)
    } else {
      const text = await res.text().catch(() => '')
      if (text) message = text
    }
    throw new Error(message)
  }

  if (contentType.includes('application/json')) {
    return res.json()
  }
  return res.text()
}

async function downloadFile(path, params, fallbackFilename) {
  const token = getAuthToken()
  const res = await fetch(buildUrl(path, params), {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  if (!res.ok) {
    if (res.status === 401 && unauthorizedHandler) {
      unauthorizedHandler()
    }
    const errData = await res.json().catch(() => null)
    throw new Error(formatErrorDetail(errData?.detail) || `Download failed (HTTP ${res.status})`)
  }
  const blob = await res.blob()
  const blobUrl = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = blobUrl
  link.download = fallbackFilename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(blobUrl)
}

export const api = {
  health: () => request('/api/health'),
  tables: () => request('/api/system/tables'),
  createBackup: () => request('/api/system/backup', { method: 'POST' }),
  listBackups: () => request('/api/system/backups'),

  // Auth & Staff Users
  setupStatus: () => request('/api/auth/setup-status'),
  setupAdmin: (payload) =>
    request('/api/auth/setup', { method: 'POST', body: JSON.stringify(payload) }),
  login: (payload) =>
    request('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  me: () => request('/api/auth/me'),
  logout: () => request('/api/auth/logout', { method: 'POST' }),
  sessionHeartbeat: () => request('/api/auth/heartbeat', { method: 'POST' }),
  changePassword: (payload) =>
    request('/api/auth/change-password', { method: 'POST', body: JSON.stringify(payload) }),
  listUsers: () => request('/api/users'),
  listWorkSessions: (params) => request('/api/sessions', {}, params),
  createUser: (payload) =>
    request('/api/users', { method: 'POST', body: JSON.stringify(payload) }),
  updateUser: (id, payload) =>
    request(`/api/users/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // Audit Trail
  getAuditLogs: (params) => request('/api/audit-logs', {}, params),
  getRecordAuditHistory: (tableName, recordId) =>
    request(
      `/api/audit-logs/record/${encodeURIComponent(tableName)}/${encodeURIComponent(recordId)}`
    ),

  // Dashboard, Stock, Reports & Records
  getDashboard: (targetDate) =>
    request('/api/dashboard', {}, targetDate ? { target_date: targetDate } : null),
  getStock: (asOfDate) =>
    request('/api/stock', {}, asOfDate ? { as_of_date: asOfDate } : null),
  traceStock: (params) => request('/api/stock/trace', {}, params),
  listStockMovements: (params) => request('/api/stock/movements', {}, params),
  createStockMovement: (payload) =>
    request('/api/stock/movements', { method: 'POST', body: JSON.stringify(payload) }),
  approveStockMovement: (id) =>
    request(`/api/stock/movements/${encodeURIComponent(id)}/approve`, { method: 'POST' }),
  rejectStockMovement: (id, rejectionReason) =>
    request(`/api/stock/movements/${encodeURIComponent(id)}/reject`, {
      method: 'POST',
      body: JSON.stringify({ rejection_reason: rejectionReason }),
    }),
  deleteStockMovement: (id) =>
    request(`/api/stock/movements/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getDailySummary: (params) => request('/api/reports/daily-summary', {}, params),
  getAnalyticsReport: (params) => request('/api/reports/analytics', {}, params),
  getAiAnalyticsOverview: (params) => request('/api/ai-analytics/overview', {}, params),
  askAiChart: (payload) =>
    request('/api/ai-analytics/ask', { method: 'POST', body: JSON.stringify(payload) }),
  getExpenseBalance: () => request('/api/expenses/receipts/balance'),
  getGeneralExpenseDashboard: (granularity) =>
    request('/api/expenses/general/dashboard', {}, granularity ? { granularity } : null),
  uploadUpiScreenshot: (formData) =>
    request('/api/expenses/general/upi-screenshot', { method: 'POST', body: formData }),
  verifyGeneralExpense: (id, payload) =>
    request(`/api/expenses/general/${encodeURIComponent(id)}/verify`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getReceiptLinks: (expenseKind) =>
    request(`/api/expenses/receipts/by-expense/${encodeURIComponent(expenseKind)}`),
  scanExpenseReceipt: (formData) =>
    request('/api/expenses/receipts/scan', { method: 'POST', body: formData }),
  linkExpenseReceipt: (payload) =>
    request('/api/expenses/receipts/link', { method: 'POST', body: JSON.stringify(payload) }),
  fetchReceiptBlobUrl: async (receiptId) => {
    const token = getAuthToken()
    const res = await fetch(buildUrl(`/api/expenses/receipts/${encodeURIComponent(receiptId)}/image`), {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
    if (!res.ok) throw new Error(`Could not load receipt image (HTTP ${res.status})`)
    const blob = await res.blob()
    return URL.createObjectURL(blob)
  },
  getRecords: (params) => request('/api/records', {}, params),

  // Generic table CRUD
  listTable: (endpoint, params) => request(endpoint, {}, params),
  createRow: (endpoint, payload) =>
    request(endpoint, { method: 'POST', body: JSON.stringify(payload) }),
  updateRow: (endpoint, id, payload) =>
    request(`${endpoint}/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteRow: (endpoint, id) =>
    request(`${endpoint}/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // Production multi-grade shift batch
  createProductionBatch: (payload) =>
    request('/api/production/batch', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // CSV Import & Export
  downloadExportCsv: (table, params) =>
    downloadFile(`/api/csv/export/${table}`, params, `${table}.csv`),
  downloadTemplateCsv: (table) =>
    downloadFile(`/api/csv/template/${table}`, null, `${table}_template.csv`),
  downloadDispatchPdf: (id, docType, challanNo) => {
    const safeChallan = String(challanNo || id).trim().replace(/[^A-Za-z0-9._-]+/g, '_')
    return downloadFile(
      `/api/dispatch/${encodeURIComponent(id)}/pdf/${encodeURIComponent(docType)}`,
      null,
      `${docType}_${safeChallan}.pdf`
    )
  },
  importCsv: (table, file, mode = 'append') => {
    const form = new FormData()
    form.append('file', file)
    return request(`/api/csv/import/${table}`, { method: 'POST', body: form }, { mode })
  },

  // Salary Management (Office Staff Biometric Excel & Labour Daily Hajeri)
  getSalaryDashboard: (month) =>
    request('/api/salary/dashboard', {}, month ? { month } : null),
  listSalaryEmployees: (params) => request('/api/salary/employees', {}, params),
  createSalaryEmployee: (payload) =>
    request('/api/salary/employees', { method: 'POST', body: JSON.stringify(payload) }),
  updateSalaryEmployee: (id, payload) =>
    request(`/api/salary/employees/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteSalaryEmployee: (id) =>
    request(`/api/salary/employees/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  previewOfficeAttendanceExcel: (file) => {
    const form = new FormData()
    form.append('file', file)
    return request('/api/salary/office-attendance/preview', { method: 'POST', body: form })
  },
  commitOfficeAttendanceImport: (payload) =>
    request('/api/salary/office-attendance/import', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  listExcelImportHistory: () => request('/api/salary/import-history'),
  listOfficeAttendance: (params) => request('/api/salary/office-attendance', {}, params),
  correctOfficeAttendance: (id, payload) =>
    request(`/api/salary/office-attendance/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteOfficeAttendance: (id) =>
    request(`/api/salary/office-attendance/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getOfficeSalaryStatement: (params) => request('/api/salary/office-salary', {}, params),
  createOfficePayment: (payload) =>
    request('/api/salary/office-payments', { method: 'POST', body: JSON.stringify(payload) }),
  listLabourHajeri: (params) => request('/api/salary/labour-hajeri', {}, params),
  createLabourHajeri: (payload) =>
    request('/api/salary/labour-hajeri', { method: 'POST', body: JSON.stringify(payload) }),
  updateLabourHajeri: (id, payload) =>
    request(`/api/salary/labour-hajeri/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteLabourHajeri: (id) =>
    request(`/api/salary/labour-hajeri/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getLabourSalarySummary: (params) => request('/api/salary/labour-salary', {}, params),
  createLabourPayment: (payload) =>
    request('/api/salary/labour-payments', { method: 'POST', body: JSON.stringify(payload) }),
  downloadSalaryAttendanceCsv: (params) =>
    downloadFile('/api/salary/office-attendance/export', params, `office_attendance_${params?.month || 'all'}.csv`),
  downloadOfficeSalaryCsv: (params) =>
    downloadFile('/api/salary/office-salary/export', params, `office_salary_${params?.month || 'all'}.csv`),
  downloadLabourSalaryCsv: (params) =>
    downloadFile('/api/salary/labour-salary/export', params, `labour_salary_${params?.month || 'all'}.csv`),
  downloadCombinedSalaryReportCsv: (month) =>
    downloadFile('/api/salary/reports/export', month ? { month } : null, `monthly_salary_report_${month || 'all'}.csv`),
}
