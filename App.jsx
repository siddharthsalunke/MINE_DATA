import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Archive,
  Banknote,
  BarChart3,
  Database,
  Factory,
  FileSpreadsheet,
  FolderSearch,
  Fuel,
  History,
  Clock3,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  PackageCheck,
  Receipt,
  Sparkles,
  Truck,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react'
import { api, getAuthToken, setAuthToken, setUnauthorizedHandler } from './api/client'
import brandLogo from './assets/o2bizz-mine-data-logo.png'
import { SidebarMountainGraphic } from './components/IndustrialGraphics'
import { EntranceLoader } from './components/EntranceLoader'
import { ChangePasswordModal } from './components/ChangePasswordModal'
import { MasterDataModal } from './components/MasterDataModal'
import { AuditTrailPage } from './pages/AuditTrailPage'
import { DashboardPage } from './pages/DashboardPage'
import { DispatchPage } from './pages/DispatchPage'
import { ExpensesPage } from './pages/ExpensesPage'
import { GeneralExpensesPage } from './pages/GeneralExpensesPage'
import { ImportExportPage } from './pages/ImportExportPage'
import { InwardPage } from './pages/InwardPage'
import { LoginPage } from './pages/LoginPage'
import { MyRecordsPage } from './pages/MyRecordsPage'
import { ProductionPage } from './pages/ProductionPage'
import { ReportsAnalyticsPage } from './pages/ReportsAnalyticsPage'
import { SalaryPage } from './pages/SalaryPage'
import { AiAnalyticsPage } from './pages/AiAnalyticsPage'
import { StaffUsersPage } from './pages/StaffUsersPage'
import { WorkSessionsPage } from './pages/WorkSessionsPage'
import { StockPage } from './pages/StockPage'

const NAV_ITEMS = [
  { key: 'dashboard', label: 'Dashboard', section: 'Overview', icon: LayoutDashboard },
  { key: 'inward', label: 'Raw Material Inward', section: 'Site Operations', icon: Truck },
  { key: 'production', label: 'Daily Production', section: 'Site Operations', icon: Factory },
  { key: 'dispatch', label: 'Sales & Dispatch', section: 'Site Operations', icon: Receipt },
  { key: 'stock', label: 'Stock & Adjustments', section: 'Site Operations', icon: PackageCheck },
  { key: 'expenses', label: 'Expenses', section: 'Expenses', icon: Wallet },
  { key: 'exp_transport', label: 'Site Transport Expenses', section: 'Expenses', icon: Fuel },
  { key: 'exp_production', label: 'Production Expenses', section: 'Expenses', icon: Wrench },
  { key: 'exp_dispatch', label: 'Dispatch Expenses', section: 'Expenses', icon: Receipt },
  { key: 'salary', label: 'Salary Management', section: 'Expenses', icon: Banknote },
  { key: 'records', label: 'My Records', section: 'Data & Analytics', icon: FolderSearch },
  { key: 'reports', label: 'Reports & Analytics', section: 'Data & Analytics', icon: BarChart3 },
  { key: 'ai_analytics', label: 'AI Analytics', section: 'Data & Analytics', icon: Sparkles },
  { key: 'import_export', label: 'Import & Export', section: 'Data & Analytics', icon: FileSpreadsheet },
  { key: 'staff_users', label: 'Staff Accounts', section: 'Administration', icon: Users, adminOnly: true },
  { key: 'audit_trail', label: 'Audit Trail', section: 'Administration', icon: History, adminOnly: true },
  { key: 'work_sessions', label: 'Work Sessions', section: 'Administration', icon: Clock3, adminOnly: true },
]

const PAGE_DESCRIPTIONS = {
  dashboard: 'Live KPIs, daily totals, raw & finished stock by grade and location',
  inward: 'Quarry boulder trips & weighbridge inward entries into Main Yard (MT)',
  production: 'Main Crusher shift output by product size without duplicate counting',
  dispatch: 'Customer sales challans, Option A billable weight & separate AGC tax',
  stock: 'Raw & finished stock, opening balances, return requests & Admin approvals',
  expenses: 'General site expenses with receipt OCR scanning, employee tracking & live balance',
  exp_transport: 'Diesel, repairs, and site transport expenses (INR)',
  exp_production: 'Electricity, crusher spares, and production expenses (INR)',
  exp_dispatch: 'Weighbridge, permit, and dispatch expenses (INR)',
  salary: 'Office Staff biometric Excel attendance & Labour daily hajeri salary management',
  records: 'Search and filter across all local CSV registers with entered-by & entry time',
  reports: 'Crusher efficiency, daily summary, customer sales & vehicle summary',
  ai_analytics: 'Automatic AI-generated charts, natural-language chart builder & business insights',
  import_export: 'Excel/CSV import, export, blank templates, and local ZIP backups',
  staff_users: 'Create and manage individual staff login accounts',
  audit_trail: 'Full change log showing who created, edited, or deleted records with before/after values',
  work_sessions: 'Staff sign-in and sign-out times, session duration, and automatic idle closures',
}

export default function App() {
  const [user, setUser] = useState(null)
  const [authChecked, setAuthChecked] = useState(() => !getAuthToken())
  const [initialDataReady, setInitialDataReady] = useState(() => !getAuthToken())
  const [minSplashDone, setMinSplashDone] = useState(false)
  const [entranceProgress, setEntranceProgress] = useState(14)
  const [entranceExiting, setEntranceExiting] = useState(false)
  const [showEntrance, setShowEntrance] = useState(true)
  const [activeKey, setActiveKey] = useState('dashboard')
  const [navState, setNavState] = useState(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [masterOpen, setMasterOpen] = useState(false)
  const [pwdOpen, setPwdOpen] = useState(false)
  const [backendOnline, setBackendOnline] = useState(null)
  const [masterData, setMasterData] = useState({
    materials: [],
    vehicles: [],
    customers: [],
  })
  const [backupToast, setBackupToast] = useState('')
  const lastActivityAt = useRef(Date.now())

  const handleLogout = useCallback(() => {
    setAuthToken('')
    setUser(null)
    setActiveKey('dashboard')
    setNavState(null)
  }, [])

  function handleNavigate(key, filters = null) {
    setActiveKey(key)
    setNavState(filters ? { key, filters, nonce: Date.now() } : null)
  }

  useEffect(() => {
    setUnauthorizedHandler(handleLogout)
    return () => setUnauthorizedHandler(null)
  }, [handleLogout])

  useEffect(() => {
    const token = getAuthToken()
    if (!token) return
    let active = true
    api
      .me()
      .then((me) => {
        if (active) setUser(me)
      })
      .catch(() => {
        if (active) {
          setAuthToken('')
          setUser(null)
          setInitialDataReady(true)
        }
      })
      .finally(() => {
        if (active) setAuthChecked(true)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!user) return undefined
    lastActivityAt.current = Date.now()
    const markActivity = () => { lastActivityAt.current = Date.now() }
    const activityEvents = ['pointerdown', 'keydown', 'touchstart', 'mousemove']
    activityEvents.forEach((name) => window.addEventListener(name, markActivity, { passive: true }))
    const heartbeat = window.setInterval(() => {
      const recentlyActive = Date.now() - lastActivityAt.current < 5 * 60 * 1000
      if (document.visibilityState === 'visible' && recentlyActive) {
        api.sessionHeartbeat().catch(() => {})
      }
    }, 60 * 1000)
    return () => {
      window.clearInterval(heartbeat)
      activityEvents.forEach((name) => window.removeEventListener(name, markActivity))
    }
  }, [user])

  async function handleManualLogout() {
    try {
      await api.logout()
    } catch {
      // Clear the local login even when the server is already unavailable.
    }
    handleLogout()
  }

  async function refreshMasterAndHealth() {
    try {
      const [health, materials, vehicles, customers] = await Promise.all([
        api.health(),
        api.listTable('/api/materials'),
        api.listTable('/api/vehicles'),
        api.listTable('/api/customers'),
      ])
      setBackendOnline(health?.status === 'ok')
      setMasterData({ materials, vehicles, customers })
    } catch {
      setBackendOnline(false)
    }
  }

  useEffect(() => {
    if (!user) return
    let active = true
    Promise.all([
      api.health(),
      api.listTable('/api/materials'),
      api.listTable('/api/vehicles'),
      api.listTable('/api/customers'),
    ])
      .then(([health, materials, vehicles, customers]) => {
        if (!active) return
        setBackendOnline(health?.status === 'ok')
        setMasterData({ materials, vehicles, customers })
      })
      .catch(() => {
        if (active) setBackendOnline(false)
      })
      .finally(() => {
        if (active) setInitialDataReady(true)
      })
    return () => {
      active = false
    }
  }, [user])

  useEffect(() => {
    const minTimer = window.setTimeout(() => setMinSplashDone(true), 2200)
    const safetyTimer = window.setTimeout(() => {
      setMinSplashDone(true)
      setInitialDataReady(true)
      setAuthChecked(true)
    }, 5000)

    const progressTimer = window.setInterval(() => {
      setEntranceProgress((prev) => {
        if (prev >= 88) return prev
        return Math.min(88, prev + (prev < 55 ? 11 : 5))
      })
    }, 160)

    return () => {
      window.clearTimeout(minTimer)
      window.clearTimeout(safetyTimer)
      window.clearInterval(progressTimer)
    }
  }, [])

  useEffect(() => {
    if (!showEntrance) return undefined
    if (!(authChecked && initialDataReady && minSplashDone)) return undefined

    const exitTimer = window.setTimeout(() => setEntranceExiting(true), 200)
    const hideTimer = window.setTimeout(() => setShowEntrance(false), 580)
    return () => {
      window.clearTimeout(exitTimer)
      window.clearTimeout(hideTimer)
    }
  }, [authChecked, initialDataReady, minSplashDone, showEntrance])

  async function handleQuickBackup() {
    try {
      const res = await api.createBackup()
      setBackupToast(`Backup saved: ${res.filename}`)
      setTimeout(() => setBackupToast(''), 4000)
    } catch (err) {
      setBackupToast(`Backup failed: ${err.message}`)
    }
  }

  const visibleNavItems = user
    ? NAV_ITEMS.filter((item) => !item.adminOnly || user.role === 'admin')
    : []
  const currentNav = visibleNavItems.find((n) => n.key === activeKey) || visibleNavItems[0]
  const sections = ['Overview', 'Site Operations', 'Expenses', 'Data & Analytics', 'Administration']

  const mainView = !authChecked ? null : !user ? (
    <LoginPage onAuthenticated={(loggedInUser) => setUser(loggedInUser)} />
  ) : (
    <div className="app-shell">
      <div
        className={`sidebar-backdrop ${menuOpen ? 'open' : ''}`}
        onClick={() => setMenuOpen(false)}
      />

      <aside className={`sidebar ${menuOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <div
            style={{
              background: '#ffffff',
              borderRadius: '10px',
              padding: '6px 10px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <img
              src={brandLogo}
              alt="O2BIZZ Mine Data"
              style={{ width: '100%', maxHeight: '76px', objectFit: 'contain', display: 'block' }}
            />
          </div>
          <div className="brand-subtitle" style={{ color: 'var(--text-secondary)', marginTop: '8px', textAlign: 'center' }}>
            Single-Site Quarry &amp; Crusher Management
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="Main navigation">
          {sections.map((section) => {
            const sectionItems = visibleNavItems.filter((item) => item.section === section)
            if (sectionItems.length === 0) return null
            return (
              <div key={section}>
                <div className="nav-section-label">{section}</div>
                {sectionItems.map((item) => {
                  const Icon = item.icon
                  return (
                    <button
                      key={item.key}
                      type="button"
                      className={`nav-item ${activeKey === item.key ? 'active' : ''}`}
                      onClick={() => {
                        setActiveKey(item.key)
                        setNavState(null)
                        setMenuOpen(false)
                      }}
                    >
                      <Icon size={17} />
                      <span>{item.label}</span>
                    </button>
                  )
                })}
              </div>
            )
          })}
        </nav>

        <div className="sidebar-footer">
          <div style={{ fontWeight: 600, color: 'var(--text-primary)', marginBottom: '4px' }}>
            {user.full_name} ({user.username})
          </div>
          <div style={{ marginBottom: '6px' }}>
            <span className="badge">
              Role: {user.role}
            </span>
          </div>
          <div>
            <span className={`status-dot ${backendOnline ? 'online' : 'offline'}`} />
            {backendOnline === null
              ? 'Checking server...'
              : backendOnline
                ? 'Local Server Online'
                : 'Backend Offline (Start Port 8000)'}
          </div>
        </div>

        <SidebarMountainGraphic />
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label="Toggle menu"
            >
              <Menu size={18} />
            </button>
            <div>
              <h1 className="page-title">{currentNav.label}</h1>
              <div className="page-subtitle">{PAGE_DESCRIPTIONS[currentNav.key]}</div>
            </div>
          </div>

          <div className="topbar-actions">
            {backupToast && <span className="badge">{backupToast}</span>}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setMasterOpen(true)}
            >
              <Database size={14} /> Master Data
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleQuickBackup}
            >
              <Archive size={14} /> Backup Now
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setPwdOpen(true)}
              title="Change My Password"
            >
              <KeyRound size={14} /> Password
            </button>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={handleManualLogout}
              title="Sign Out"
            >
              <LogOut size={14} /> Sign Out
            </button>
          </div>
        </header>

        <main className="content-body">
          {activeKey === 'dashboard' && (
            <DashboardPage onNavigate={handleNavigate} />
          )}
          {activeKey === 'inward' && (
            <InwardPage
              key={navState?.key === 'inward' ? `inward-${navState.nonce}` : 'inward'}
              masterData={masterData}
              initialFilters={navState?.key === 'inward' ? navState.filters : null}
            />
          )}
          {activeKey === 'production' && (
            <ProductionPage
              key={navState?.key === 'production' ? `production-${navState.nonce}` : 'production'}
              masterData={masterData}
              initialFilters={navState?.key === 'production' ? navState.filters : null}
            />
          )}
          {activeKey === 'dispatch' && (
            <DispatchPage
              key={navState?.key === 'dispatch' ? `dispatch-${navState.nonce}` : 'dispatch'}
              masterData={masterData}
              initialFilters={navState?.key === 'dispatch' ? navState.filters : null}
            />
          )}
          {activeKey === 'stock' && <StockPage currentUser={user} masterData={masterData} />}
          {activeKey === 'expenses' && (
            <GeneralExpensesPage
              key={navState?.key === 'expenses' ? `expenses-${navState.nonce}` : 'expenses'}
              currentUser={user}
              initialFilters={navState?.key === 'expenses' ? navState.filters : null}
            />
          )}
          {activeKey === 'exp_transport' && (
            <ExpensesPage
              key={navState?.key === 'exp_transport' ? `site_transport-${navState.nonce}` : 'site_transport'}
              kind="site_transport"
              masterData={masterData}
              currentUser={user}
              initialFilters={navState?.key === 'exp_transport' ? navState.filters : null}
            />
          )}
          {activeKey === 'exp_production' && (
            <ExpensesPage
              key={navState?.key === 'exp_production' ? `production-${navState.nonce}` : 'production'}
              kind="production"
              masterData={masterData}
              currentUser={user}
              initialFilters={navState?.key === 'exp_production' ? navState.filters : null}
            />
          )}
          {activeKey === 'exp_dispatch' && (
            <ExpensesPage
              key={navState?.key === 'exp_dispatch' ? `dispatch-${navState.nonce}` : 'dispatch'}
              kind="dispatch"
              masterData={masterData}
              currentUser={user}
              initialFilters={navState?.key === 'exp_dispatch' ? navState.filters : null}
            />
          )}
          {activeKey === 'salary' && <SalaryPage />}
          {activeKey === 'records' && <MyRecordsPage />}
          {activeKey === 'reports' && (
            <ReportsAnalyticsPage
              key={navState?.key === 'reports' ? `reports-${navState.nonce}` : 'reports'}
              initialFilters={navState?.key === 'reports' ? navState.filters : null}
            />
          )}
          {activeKey === 'ai_analytics' && <AiAnalyticsPage />}
          {activeKey === 'import_export' && (
            <ImportExportPage onMasterUpdated={refreshMasterAndHealth} currentUser={user} />
          )}
          {activeKey === 'staff_users' && user.role === 'admin' && <StaffUsersPage />}
          {activeKey === 'audit_trail' && user.role === 'admin' && <AuditTrailPage />}
          {activeKey === 'work_sessions' && user.role === 'admin' && <WorkSessionsPage />}
        </main>
      </div>

      <MasterDataModal
        open={masterOpen}
        onClose={() => setMasterOpen(false)}
        masterData={masterData}
        onRefresh={refreshMasterAndHealth}
      />
      <ChangePasswordModal
        open={pwdOpen}
        onClose={() => setPwdOpen(false)}
        username={user?.username}
      />
    </div>
  )

  const displayedProgress =
    authChecked && initialDataReady && minSplashDone ? 100 : entranceProgress

  return (
    <>
      {mainView}
      {showEntrance && (
        <EntranceLoader progress={displayedProgress} exiting={entranceExiting} />
      )}
    </>
  )
}
