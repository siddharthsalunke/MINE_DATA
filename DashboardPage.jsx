import { useEffect, useState } from 'react'
import { ArrowDownRight, ArrowUpRight, BarChart3, ChevronDown, ChevronRight, Factory, GitBranch, Layers, PackageCheck, Receipt, RefreshCw, ShieldCheck, TrendingUp, Truck, Wallet, X } from 'lucide-react'
import { api } from '../api/client'
import quarryHeroImg from '../assets/quarry-excavator-hero.jpg'
import { AlertBanner } from '../components/AlertBanner'
import { BarChartCard } from '../components/BarChartCard'
import { InteractiveBarChart, InteractiveDonutChart, InteractiveTrendChart } from '../components/DashboardCharts'
import { SalesDispatchTrend } from '../components/SalesDispatchTrend'
import { StockTraceModal } from '../components/StockTraceModal'
import { formatInr, formatMt, formatNum, todayIso } from '../utils/formatters'

function shortDayLabel(iso) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

function monthLabel(ym) {
  const [y, m] = ym.split('-')
  return new Date(Number(y), Number(m) - 1, 1).toLocaleDateString(undefined, { month: 'short', year: '2-digit' })
}

function calcGrowthPct(current, previous) {
  const cur = Number(current || 0)
  const prev = Number(previous || 0)
  if (prev <= 0) return null
  return ((cur - prev) / prev) * 100
}

const KPI_META = {
  inward: { title: 'Raw Material Inward Breakdown' },
  production: { title: 'Crusher Production by Grade' },
  dispatch: { title: 'Sales & Dispatch Breakdown' },
  agc_tax: { title: 'AGC Tax Dispatch Records' },
  expenses: { title: 'Total Expenses by Module' },
  margin: { title: 'Operating Margin Breakdown' },
}

export function DashboardPage({ onNavigate }) {
  const [targetDate, setTargetDate] = useState(todayIso())
  const [periodKey, setPeriodKey] = useState('today')
  const [data, setData] = useState(null)
  const [dailyRows, setDailyRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [traceTarget, setTraceTarget] = useState(null)
  const [selectedKpi, setSelectedKpi] = useState(null)
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 768px)').matches : false
  )

  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    const mql = window.matchMedia('(max-width: 768px)')
    const onChange = (e) => setIsMobile(e.matches)
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [])

  async function loadDashboard(dateVal = targetDate) {
    setLoading(true)
    setError('')
    try {
      const [res, daily] = await Promise.all([
        api.getDashboard(dateVal),
        api.getDailySummary({ date_to: dateVal }).catch(() => []),
      ])
      setData(res)
      setDailyRows(Array.isArray(daily) ? daily : [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    Promise.all([
      api.getDashboard(targetDate),
      api.getDailySummary({ date_to: targetDate }).catch(() => []),
    ])
      .then(([res, daily]) => {
        if (!active) return
        setData(res)
        setDailyRows(Array.isArray(daily) ? daily : [])
        setError('')
      })
      .catch((err) => {
        if (active) setError(err.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [targetDate])

  const period = data?.[periodKey]
  const stock = data?.stock

  function getPeriodDateRange() {
    if (periodKey === 'today') {
      return { date_from: targetDate, date_to: targetDate }
    }
    if (periodKey === 'month_to_date') {
      return { date_from: `${targetDate.slice(0, 7)}-01`, date_to: targetDate }
    }
    return { date_from: '', date_to: '' }
  }

  function getPeriodLabel() {
    if (periodKey === 'today') return `Selected Day (${targetDate})`
    if (periodKey === 'month_to_date') return `Month to Date (${targetDate.slice(0, 7)}-01 to ${targetDate})`
    return 'All Time'
  }

  function toggleKpi(key) {
    setSelectedKpi((prev) => (prev === key ? null : key))
  }

  function navigateWithRange(pageKey, extraFilters = {}) {
    const range = getPeriodDateRange()
    onNavigate(pageKey, { ...range, ...extraFilters })
  }

  const productionBars = period
    ? Object.entries(period.production_by_grade || {}).map(([grade, qty]) => ({
        label: grade,
        value: qty,
      }))
    : []

  const expenseBars = period
    ? [
        {
          label: 'Site Transport Expenses',
          value: period.expenses?.site_transport_inr || 0,
          color: '#3978F6',
          navKey: 'exp_transport',
        },
        {
          label: 'Production Expenses',
          value: period.expenses?.production_inr || 0,
          color: '#4D8DFF',
          navKey: 'exp_production',
        },
        {
          label: 'Dispatch Expenses',
          value: period.expenses?.dispatch_inr || 0,
          color: '#2C4E84',
          navKey: 'exp_dispatch',
        },
        {
          label: 'General Expenses',
          value: period.expenses?.general_inr || 0,
          color: '#172B4D',
          navKey: 'expenses',
        },
      ]
    : []

  // ---- BI Analytics Derived Data (100% Real API Data) ----
  const dailyByDate = new Map(dailyRows.map((r) => [r.date, r]))
  const endObj = new Date(`${targetDate}T00:00:00Z`)
  const hasDailyActivity = dailyRows.length > 0

  const trend30 = hasDailyActivity
    ? Array.from({ length: 30 }, (_, idx) => {
        const d = new Date(endObj)
        d.setDate(d.getDate() - (29 - idx))
        const iso = d.toISOString().slice(0, 10)
        const r = dailyByDate.get(iso)
        const inwardMt = Number(r?.inward_net_mt || 0)
        const fedMt = Number(r?.raw_fed_mt || 0)
        const prodMt = Number(r?.production_mt || 0)
        const dispMt = Number(r?.dispatch_net_mt || 0)
        const rev = Number(r?.sales_revenue_inr || 0)
        const exp = Number(r?.expenses?.total_expenses_inr || 0)
        return {
          date: iso,
          label: shortDayLabel(iso),
          fullLabel: `${shortDayLabel(iso)} (${iso})`,
          inward_net_mt: inwardMt,
          production_mt: prodMt,
          dispatch_net_mt: dispMt,
          raw_delta_mt: Number((inwardMt - fedMt).toFixed(3)),
          fin_delta_mt: Number((prodMt - dispMt).toFixed(3)),
          sales_revenue_inr: rev,
          module_expenses_inr: exp,
          margin_inr: Number((rev - exp).toFixed(2)),
        }
      })
    : []

  const monthlyMap = new Map()
  dailyRows.forEach((r) => {
    const ym = (r.date || '').slice(0, 7)
    if (!ym) return
    const cur = monthlyMap.get(ym) || { ym, inward_net_mt: 0, production_mt: 0, dispatch_net_mt: 0, sales_revenue_inr: 0 }
    cur.inward_net_mt += Number(r.inward_net_mt || 0)
    cur.production_mt += Number(r.production_mt || 0)
    cur.dispatch_net_mt += Number(r.dispatch_net_mt || 0)
    cur.sales_revenue_inr += Number(r.sales_revenue_inr || 0)
    monthlyMap.set(ym, cur)
  })
  const monthlySeries = Array.from(monthlyMap.values())
    .sort((a, b) => a.ym.localeCompare(b.ym))
    .slice(-6)
    .map((m) => ({
      ...m,
      label: monthLabel(m.ym),
      fullLabel: m.ym,
      inward_net_mt: Number(m.inward_net_mt.toFixed(3)),
      production_mt: Number(m.production_mt.toFixed(3)),
      dispatch_net_mt: Number(m.dispatch_net_mt.toFixed(3)),
      sales_revenue_inr: Number(m.sales_revenue_inr.toFixed(2)),
    }))

  const prevDayRow = dailyRows.find((r) => r.date < targetDate) || null
  const prodGrowth = calcGrowthPct(data?.today?.production_mt, prevDayRow?.production_mt)
  const salesGrowth = calcGrowthPct(data?.today?.sales_revenue_inr, prevDayRow?.sales_revenue_inr)
  const recoveryPct =
    period && Number(period.raw_fed_mt || 0) > 0
      ? (Number(period.production_mt || 0) / Number(period.raw_fed_mt || 1)) * 100
      : null
  const crusherTph =
    period && Number(period.running_hours || 0) > 0
      ? Number(period.production_mt || 0) / Number(period.running_hours || 1)
      : null
  const marginPct =
    period && Number(period.sales_revenue_inr || 0) > 0
      ? (Number(period.operating_margin_inr || 0) / Number(period.sales_revenue_inr || 1)) * 100
      : null

  const periodCompareData = data
    ? [
        {
          label: 'Selected Day',
          inward_net_mt: Number(data.today?.inward_net_mt || 0),
          production_mt: Number(data.today?.production_mt || 0),
          dispatch_billable_mt: Number(data.today?.dispatch_billable_mt || 0),
          dispatch_net_mt: Number(data.today?.dispatch_net_mt || 0),
          dispatch_excess_mt: Number(data.today?.dispatch_excess_mt || 0),
          sales_revenue_inr: Number(data.today?.sales_revenue_inr || 0),
          total_expenses_inr: Number(data.today?.expenses?.total_expenses_inr || 0),
          operating_margin_inr: Number(data.today?.operating_margin_inr || 0),
        },
        {
          label: 'Month to Date',
          inward_net_mt: Number(data.month_to_date?.inward_net_mt || 0),
          production_mt: Number(data.month_to_date?.production_mt || 0),
          dispatch_billable_mt: Number(data.month_to_date?.dispatch_billable_mt || 0),
          dispatch_net_mt: Number(data.month_to_date?.dispatch_net_mt || 0),
          dispatch_excess_mt: Number(data.month_to_date?.dispatch_excess_mt || 0),
          sales_revenue_inr: Number(data.month_to_date?.sales_revenue_inr || 0),
          total_expenses_inr: Number(data.month_to_date?.expenses?.total_expenses_inr || 0),
          operating_margin_inr: Number(data.month_to_date?.operating_margin_inr || 0),
        },
        {
          label: 'All Time',
          inward_net_mt: Number(data.overall?.inward_net_mt || 0),
          production_mt: Number(data.overall?.production_mt || 0),
          dispatch_billable_mt: Number(data.overall?.dispatch_billable_mt || 0),
          dispatch_net_mt: Number(data.overall?.dispatch_net_mt || 0),
          dispatch_excess_mt: Number(data.overall?.dispatch_excess_mt || 0),
          sales_revenue_inr: Number(data.overall?.sales_revenue_inr || 0),
          total_expenses_inr: Number(data.overall?.expenses?.total_expenses_inr || 0),
          operating_margin_inr: Number(data.overall?.operating_margin_inr || 0),
        },
      ]
    : []

  const crusherTotals = new Map()
  ;(stock?.by_crusher || []).forEach((c) => {
    const name = c.crusher_unit || 'Main Crusher'
    crusherTotals.set(name, (crusherTotals.get(name) || 0) + Number(c.produced_mt || 0))
  })
  const crusherBarData = Array.from(crusherTotals.entries()).map(([name, qty]) => ({
    label: name,
    produced_mt: Number(qty.toFixed(3)),
  }))

  const stockGradeDonut = (stock?.grades || []).map((g) => ({
    label: g.product_grade,
    value: Number(g.available_stock_mt || 0),
  }))

  const stockLocationMap = new Map()
  ;(stock?.raw_material?.by_location || []).forEach((l) => {
    const cur = stockLocationMap.get(l.stock_location) || { label: l.stock_location, raw_mt: 0, finished_mt: 0 }
    cur.raw_mt += Number(l.raw_stock_mt || 0)
    stockLocationMap.set(l.stock_location, cur)
  })
  ;(stock?.by_location || []).forEach((l) => {
    const cur = stockLocationMap.get(l.stock_location) || { label: l.stock_location, raw_mt: 0, finished_mt: 0 }
    cur.finished_mt += Number(l.available_stock_mt || 0)
    stockLocationMap.set(l.stock_location, cur)
  })
  const stockLocationBars = Array.from(stockLocationMap.values())

  const stockInOutBars = stock
    ? [
        {
          label: 'Raw Boulders',
          inward_mt: Number(stock.raw_material?.raw_inward_mt || 0),
          outward_mt: Number(stock.raw_material?.raw_fed_mt || 0),
        },
        {
          label: 'Finished Aggregates',
          inward_mt: Number(stock.total_produced_mt || 0),
          outward_mt: Number(stock.total_dispatched_net_mt || 0),
        },
      ]
    : []

  const totalRawStock = Number(stock?.raw_material?.raw_stock_mt || 0)
  const totalFinishedStock = Number(stock?.total_available_stock_mt || 0)

  function renderBreakdownBody() {
    if (!period || !selectedKpi) return null

    if (selectedKpi === 'inward') {
      const rows = period.inward_breakdown || []
      return rows.length === 0 ? (
        <div className="empty-state">No raw material inward entries for this period.</div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Material</th>
                <th>Source Location</th>
                <th className="num">Trips</th>
                <th className="num">Entries</th>
                <th className="num">Net Weight (MT)</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={`${r.material_name}-${r.source_location}`}
                  className="breakdown-row-clickable"
                  onClick={() => navigateWithRange('inward')}
                >
                  <td><strong>{r.material_name}</strong></td>
                  <td>{r.source_location}</td>
                  <td className="num">{r.trips}</td>
                  <td className="num">{r.entries}</td>
                  <td className="num"><strong>{formatMt(r.net_wt_mt)}</strong></td>
                </tr>
              ))}
              <tr>
                <td colSpan={2}><strong>Total</strong></td>
                <td className="num"><strong>{period.inward_trips}</strong></td>
                <td className="num"><strong>{period.inward_entries}</strong></td>
                <td className="num"><strong>{formatMt(period.inward_net_mt)}</strong></td>
              </tr>
            </tbody>
          </table>
        </div>
      )
    }

    if (selectedKpi === 'production') {
      const entries = Object.entries(period.production_by_grade || {})
      const total = Number(period.production_mt || 0)
      return entries.length === 0 ? (
        <div className="empty-state">No crusher production entries for this period.</div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Product Grade</th>
                <th className="num">Share</th>
                <th className="num">Produced (MT)</th>
              </tr>
            </thead>
            <tbody>
              {entries.map(([grade, qty]) => {
                const share = total > 0 ? ((Number(qty || 0) / total) * 100).toFixed(1) : '0.0'
                return (
                  <tr
                    key={grade}
                    className="breakdown-row-clickable"
                    onClick={() => navigateWithRange('production', { product_grade: grade })}
                  >
                    <td><strong>{grade}</strong></td>
                    <td className="num">{share}%</td>
                    <td className="num"><strong>{formatMt(qty)}</strong></td>
                  </tr>
                )
              })}
              <tr>
                <td><strong>Total</strong></td>
                <td className="num"><strong>100.0%</strong></td>
                <td className="num"><strong>{formatMt(period.production_mt)}</strong></td>
              </tr>
            </tbody>
          </table>
        </div>
      )
    }

    if (selectedKpi === 'dispatch') {
      const rows = period.dispatch_breakdown || []
      return rows.length === 0 ? (
        <div className="empty-state">No sales &amp; dispatch records for this period.</div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Product Grade</th>
                <th>Customer</th>
                <th className="num">Trips</th>
                <th className="num">Net (MT)</th>
                <th className="num">Billable (MT)</th>
                <th className="num">Amount (INR)</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={`${r.product_grade}-${r.customer_name}`}
                  className="breakdown-row-clickable"
                  onClick={() =>
                    navigateWithRange('dispatch', {
                      product_grade: r.product_grade,
                      customer_name: r.customer_name,
                    })
                  }
                >
                  <td><strong>{r.product_grade}</strong></td>
                  <td>{r.customer_name}</td>
                  <td className="num">{r.trips}</td>
                  <td className="num">{formatMt(r.net_wt_mt)}</td>
                  <td className="num">{formatMt(r.billable_wt_mt)}</td>
                  <td className="num"><strong>{formatInr(r.sales_revenue_inr)}</strong></td>
                </tr>
              ))}
              <tr>
                <td colSpan={2}><strong>Total</strong></td>
                <td className="num"><strong>{period.dispatch_trips}</strong></td>
                <td className="num"><strong>{formatMt(period.dispatch_net_mt)}</strong></td>
                <td className="num"><strong>{formatMt(period.dispatch_billable_mt)}</strong></td>
                <td className="num"><strong>{formatInr(period.sales_revenue_inr)}</strong></td>
              </tr>
            </tbody>
          </table>
        </div>
      )
    }

    if (selectedKpi === 'agc_tax') {
      const rows = period.agc_tax_records || []
      return rows.length === 0 ? (
        <div className="empty-state">No AGC Tax dispatch records for this period.</div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Challan No</th>
                <th>Customer</th>
                <th>Product Grade</th>
                <th className="num">AGC Tax (INR)</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.id || `${r.date}-${r.challan_no}`}
                  className="breakdown-row-clickable"
                  onClick={() =>
                    navigateWithRange('dispatch', {
                      search: r.challan_no || r.customer_name || '',
                    })
                  }
                >
                  <td>{r.date}</td>
                  <td><strong>{r.challan_no || '-'}</strong></td>
                  <td>{r.customer_name}</td>
                  <td>{r.product_grade}</td>
                  <td className="num"><strong>{formatInr(r.agc_tax_amount_inr)}</strong></td>
                </tr>
              ))}
              <tr>
                <td colSpan={4}><strong>Total AGC Tax</strong></td>
                <td className="num"><strong>{formatInr(period.agc_tax_inr)}</strong></td>
              </tr>
            </tbody>
          </table>
        </div>
      )
    }

    if (selectedKpi === 'expenses') {
      const total = Number(period.expenses?.total_expenses_inr || 0)
      const rows = [
        { label: 'Site Transport Expenses', amount: period.expenses?.site_transport_inr || 0, navKey: 'exp_transport' },
        { label: 'Production Expenses', amount: period.expenses?.production_inr || 0, navKey: 'exp_production' },
        { label: 'Dispatch Expenses', amount: period.expenses?.dispatch_inr || 0, navKey: 'exp_dispatch' },
        { label: 'General Expenses', amount: period.expenses?.general_inr || 0, navKey: 'expenses' },
      ]
      return (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Expense Module</th>
                <th className="num">Share</th>
                <th className="num">Amount (INR)</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const share = total > 0 ? ((Number(r.amount) / total) * 100).toFixed(1) : '0.0'
                return (
                  <tr
                    key={r.navKey}
                    className="breakdown-row-clickable"
                    onClick={() => navigateWithRange(r.navKey)}
                  >
                    <td><strong>{r.label}</strong></td>
                    <td className="num">{share}%</td>
                    <td className="num"><strong>{formatInr(r.amount)}</strong></td>
                  </tr>
                )
              })}
              <tr>
                <td><strong>Total Expenses</strong></td>
                <td className="num"><strong>{total > 0 ? '100.0%' : '0.0%'}</strong></td>
                <td className="num"><strong>{formatInr(total)}</strong></td>
              </tr>
            </tbody>
          </table>
        </div>
      )
    }

    if (selectedKpi === 'margin') {
      const rows = [
        { label: 'Sales Revenue (+)', amount: period.sales_revenue_inr || 0, navKey: 'dispatch', sign: '+' },
        { label: 'Site Transport Expenses (-)', amount: period.expenses?.site_transport_inr || 0, navKey: 'exp_transport', sign: '-' },
        { label: 'Production Expenses (-)', amount: period.expenses?.production_inr || 0, navKey: 'exp_production', sign: '-' },
        { label: 'Dispatch Expenses (-)', amount: period.expenses?.dispatch_inr || 0, navKey: 'exp_dispatch', sign: '-' },
        { label: 'General Expenses (-)', amount: period.expenses?.general_inr || 0, navKey: 'expenses', sign: '-' },
      ]
      return (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Component</th>
                <th className="num">Amount (INR)</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.navKey}
                  className="breakdown-row-clickable"
                  onClick={() => navigateWithRange(r.navKey)}
                >
                  <td><strong>{r.label}</strong></td>
                  <td className="num">
                    <strong>
                      {r.sign === '-' ? `-${formatInr(r.amount)}` : formatInr(r.amount)}
                    </strong>
                  </td>
                </tr>
              ))}
              <tr
                className="breakdown-row-clickable"
                onClick={() => navigateWithRange('reports')}
              >
                <td><strong>Final Operating Margin (=)</strong></td>
                <td className="num"><strong>{formatInr(period.operating_margin_inr)}</strong></td>
              </tr>
            </tbody>
          </table>
        </div>
      )
    }

    return null
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {error && <AlertBanner type="error" message={error} onClose={() => setError('')} />}

      {stock?.pending_approvals_count > 0 && (
        <div className="alert alert-info">
          <span>
            <strong>{stock.pending_approvals_count}</strong> pending stock return/adjustment request(s) awaiting Admin approval (not yet included in current stock).
          </span>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate('stock')}>
            Review in Stock
          </button>
        </div>
      )}

      <div className="hero-banner">
        <div className="hero-banner-text">
          <span className="hero-banner-pill">
            <Factory size={13} /> O2BIZZ Quarry &amp; Crusher Operations
          </span>
          <h2 className="hero-banner-title">
            Site Operations &amp; Financial Overview
          </h2>
          <div className="hero-banner-sub">
            {getPeriodLabel()} &bull; Click any KPI card or chart module below to inspect breakdowns and open records.
          </div>
        </div>
        <div className="hero-banner-art">
          <img
            src={quarryHeroImg}
            alt="Yellow excavator, mining dumper truck, and stone crusher plant in quarry"
            className="hero-banner-photo"
          />
        </div>
      </div>

      <div className="card">
        <div className="card-body" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
          <div className="tabs">
            <button
              type="button"
              className={`tab-btn ${periodKey === 'today' ? 'active' : ''}`}
              onClick={() => setPeriodKey('today')}
            >
              Selected Day
            </button>
            <button
              type="button"
              className={`tab-btn ${periodKey === 'month_to_date' ? 'active' : ''}`}
              onClick={() => setPeriodKey('month_to_date')}
            >
              Month to Date
            </button>
            <button
              type="button"
              className={`tab-btn ${periodKey === 'overall' ? 'active' : ''}`}
              onClick={() => setPeriodKey('overall')}
            >
              All Time
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <label style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text-primary)' }}>Reference Date:</label>
            <input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              style={{
                padding: '7px 10px',
                borderRadius: '8px',
                border: '1px solid var(--border-strong)',
                background: '#FFFFFF',
                color: 'var(--text-primary)',
                fontFamily: 'inherit',
                fontSize: '13px',
              }}
            />
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => loadDashboard(targetDate)}
              disabled={loading}
            >
              <RefreshCw size={14} /> {loading ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>
        </div>
      </div>

      {loading && !data ? (
        <div className="card card-body empty-state">Loading live dashboard totals from CSV files...</div>
      ) : (
        period && (
          <>
            <div className="kpi-grid">
              <button
                type="button"
                className={`kpi-card ${selectedKpi === 'inward' ? 'active' : ''}`}
                onClick={() => toggleKpi('inward')}
                aria-expanded={selectedKpi === 'inward'}
              >
                <div className="kpi-head">
                  <div className="kpi-label">Raw Material Inward</div>
                  <span className="kpi-icon-pill"><Truck size={16} /></span>
                </div>
                <div className="kpi-value">{formatMt(period.inward_net_mt)}</div>
                <div className="kpi-meta">
                  {period.inward_trips} trips ({period.inward_entries} entries)
                </div>
                <div className="kpi-card-hint">
                  {selectedKpi === 'inward' ? <ChevronDown size={12} style={{ verticalAlign: 'middle' }} /> : <ChevronRight size={12} style={{ verticalAlign: 'middle' }} />} View breakdown
                </div>
              </button>

              <button
                type="button"
                className={`kpi-card ${selectedKpi === 'production' ? 'active' : ''}`}
                onClick={() => toggleKpi('production')}
                aria-expanded={selectedKpi === 'production'}
              >
                <div className="kpi-head">
                  <div className="kpi-label">Crusher Production</div>
                  <span className="kpi-icon-pill"><Factory size={16} /></span>
                </div>
                <div className="kpi-value">{formatMt(period.production_mt)}</div>
                <div className="kpi-meta">
                  Fed: {formatMt(period.raw_fed_mt)} | Run: {formatNum(period.running_hours)}h | Down: {formatNum(period.downtime_hours)}h
                </div>
                <div className="kpi-card-hint">
                  {selectedKpi === 'production' ? <ChevronDown size={12} style={{ verticalAlign: 'middle' }} /> : <ChevronRight size={12} style={{ verticalAlign: 'middle' }} />} View breakdown
                </div>
              </button>

              <button
                type="button"
                className={`kpi-card ${selectedKpi === 'dispatch' ? 'active' : ''}`}
                onClick={() => toggleKpi('dispatch')}
                aria-expanded={selectedKpi === 'dispatch'}
              >
                <div className="kpi-head">
                  <div className="kpi-label">Sales &amp; Dispatch</div>
                  <span className="kpi-icon-pill"><Receipt size={16} /></span>
                </div>
                <div className="kpi-value">{formatInr(period.sales_revenue_inr)}</div>
                <div className="kpi-meta">
                  Net: {formatMt(period.dispatch_net_mt)} | Billable: {formatMt(period.dispatch_billable_mt)} ({period.dispatch_trips} trips)
                </div>
                <div className="kpi-card-hint">
                  {selectedKpi === 'dispatch' ? <ChevronDown size={12} style={{ verticalAlign: 'middle' }} /> : <ChevronRight size={12} style={{ verticalAlign: 'middle' }} />} View breakdown
                </div>
              </button>

              <button
                type="button"
                className={`kpi-card accent-tax ${selectedKpi === 'agc_tax' ? 'active' : ''}`}
                onClick={() => toggleKpi('agc_tax')}
                aria-expanded={selectedKpi === 'agc_tax'}
              >
                <div className="kpi-head">
                  <div className="kpi-label">AGC Tax (Separate)</div>
                  <span className="kpi-icon-pill"><ShieldCheck size={16} /></span>
                </div>
                <div className="kpi-value">{formatInr(period.agc_tax_inr)}</div>
                <div className="kpi-meta">Excluded from Sales Revenue</div>
                <div className="kpi-card-hint">
                  {selectedKpi === 'agc_tax' ? <ChevronDown size={12} style={{ verticalAlign: 'middle' }} /> : <ChevronRight size={12} style={{ verticalAlign: 'middle' }} />} View breakdown
                </div>
              </button>

              <button
                type="button"
                className={`kpi-card accent-expense ${selectedKpi === 'expenses' ? 'active' : ''}`}
                onClick={() => toggleKpi('expenses')}
                aria-expanded={selectedKpi === 'expenses'}
              >
                <div className="kpi-head">
                  <div className="kpi-label">Total Expenses</div>
                  <span className="kpi-icon-pill"><Wallet size={16} /></span>
                </div>
                <div className="kpi-value">{formatInr(period.expenses?.total_expenses_inr)}</div>
                <div className="kpi-meta">
                  Transport + Production + Dispatch + General
                </div>
                <div className="kpi-card-hint">
                  {selectedKpi === 'expenses' ? <ChevronDown size={12} style={{ verticalAlign: 'middle' }} /> : <ChevronRight size={12} style={{ verticalAlign: 'middle' }} />} View breakdown
                </div>
              </button>

              <button
                type="button"
                className={`kpi-card accent-margin ${selectedKpi === 'margin' ? 'active' : ''}`}
                onClick={() => toggleKpi('margin')}
                aria-expanded={selectedKpi === 'margin'}
              >
                <div className="kpi-head">
                  <div className="kpi-label">Operating Margin</div>
                  <span className="kpi-icon-pill"><TrendingUp size={16} /></span>
                </div>
                <div className="kpi-value">{formatInr(period.operating_margin_inr)}</div>
                <div className="kpi-meta">Sales Revenue minus all 4 Expense modules</div>
                <div className="kpi-card-hint">
                  {selectedKpi === 'margin' ? <ChevronDown size={12} style={{ verticalAlign: 'middle' }} /> : <ChevronRight size={12} style={{ verticalAlign: 'middle' }} />} View breakdown
                </div>
              </button>
            </div>

            {selectedKpi && !isMobile && (
              <div className="card">
                <div className="card-header">
                  <div>
                    <h3 className="card-title">{KPI_META[selectedKpi]?.title}</h3>
                    <div className="page-subtitle">
                      {getPeriodLabel()} &bull; Click any row to open module
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setSelectedKpi(null)}
                  >
                    <X size={14} /> Close
                  </button>
                </div>
                <div className="card-body" style={{ padding: 0 }}>
                  {renderBreakdownBody()}
                </div>
              </div>
            )}

            {selectedKpi && isMobile && (
              <div className="modal-backdrop" onClick={() => setSelectedKpi(null)}>
                <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
                  <div className="card-header">
                    <div>
                      <h3 className="card-title">{KPI_META[selectedKpi]?.title}</h3>
                      <div className="page-subtitle">
                        {getPeriodLabel()} &bull; Tap any row to open module
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setSelectedKpi(null)}
                    >
                      <X size={14} /> Close
                    </button>
                  </div>
                  <div className="modal-body" style={{ padding: 0 }}>
                    {renderBreakdownBody()}
                  </div>
                </div>
              </div>
            )}

            {/* E. Performance Statistics */}
            <section className="bi-section">
              <div className="bi-section-header">
                <h3 className="bi-section-title">
                  <TrendingUp size={17} color="var(--accent)" /> Performance Statistics
                </h3>
                <span className="bi-section-sub">{getPeriodLabel()}</span>
              </div>
              <div className="stat-grid">
                <div className="stat-card">
                  <div className="stat-card-label">Production Growth (Day)</div>
                  <div className="stat-card-value">{formatMt(data?.today?.production_mt)}</div>
                  {prodGrowth === null ? (
                    <span className="stat-delta neutral">No prior day baseline</span>
                  ) : (
                    <span className={`stat-delta ${prodGrowth >= 0 ? 'pos' : 'neg'}`}>
                      {prodGrowth >= 0 ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
                      {prodGrowth >= 0 ? '+' : ''}{prodGrowth.toFixed(1)}% vs {prevDayRow?.date}
                    </span>
                  )}
                </div>

                <div className="stat-card">
                  <div className="stat-card-label">Sales Growth (Day)</div>
                  <div className="stat-card-value">{formatInr(data?.today?.sales_revenue_inr)}</div>
                  {salesGrowth === null ? (
                    <span className="stat-delta neutral">No prior day baseline</span>
                  ) : (
                    <span className={`stat-delta ${salesGrowth >= 0 ? 'pos' : 'neg'}`}>
                      {salesGrowth >= 0 ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
                      {salesGrowth >= 0 ? '+' : ''}{salesGrowth.toFixed(1)}% vs {prevDayRow?.date}
                    </span>
                  )}
                </div>

                <div className="stat-card">
                  <div className="stat-card-label">Stock Availability</div>
                  <div className="stat-card-value">{formatMt(totalRawStock + totalFinishedStock)}</div>
                  <span className="stat-delta neutral">
                    Raw: {formatMt(totalRawStock)} | Fin: {formatMt(totalFinishedStock)}
                  </span>
                </div>

                <div className="stat-card">
                  <div className="stat-card-label">Total Operating Expenses</div>
                  <div className="stat-card-value">{formatInr(period.expenses?.total_expenses_inr)}</div>
                  <span className="stat-delta neutral">All 4 Expense modules</span>
                </div>

                <div className="stat-card">
                  <div className="stat-card-label">Crusher Efficiency</div>
                  <div className="stat-card-value">
                    {recoveryPct === null ? 'N/A' : `${recoveryPct.toFixed(1)}%`}
                  </div>
                  <span className="stat-delta neutral">
                    {crusherTph === null ? 'No running hours logged' : `${crusherTph.toFixed(2)} MT/hr avg output`}
                  </span>
                </div>

                <div className="stat-card">
                  <div className="stat-card-label">Business Performance</div>
                  <div className="stat-card-value">{formatInr(period.operating_margin_inr)}</div>
                  {marginPct === null ? (
                    <span className="stat-delta neutral">No sales revenue in period</span>
                  ) : (
                    <span className={`stat-delta ${marginPct >= 0 ? 'pos' : 'neg'}`}>
                      {marginPct >= 0 ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
                      {marginPct.toFixed(1)}% operating margin
                    </span>
                  )}
                </div>
              </div>
            </section>

            {/* A. Production Analytics */}
            <section className="bi-section">
              <div className="bi-section-header">
                <h3 className="bi-section-title">
                  <Factory size={17} color="var(--accent)" /> Production Analytics
                </h3>
                <span className="bi-section-sub">Inward boulders, crusher output &amp; grade breakdown</span>
              </div>

              <div className="grid-2">
                <InteractiveTrendChart
                  title="Daily Production & Inward Trend (30 Days)"
                  subtitle="Crusher output vs raw material inward"
                  badge={`Through ${shortDayLabel(targetDate)}`}
                  data={trend30}
                  unit="MT"
                  series={[
                    { key: 'production_mt', label: 'Crusher Production (MT)', color: '#3978F6', unit: 'MT' },
                    { key: 'inward_net_mt', label: 'Raw Material Inward (MT)', color: '#172B4D', unit: 'MT' },
                  ]}
                />

                <InteractiveBarChart
                  title="Mined vs Crushed Material (Period Comparison)"
                  subtitle="Raw Material Inward vs Crusher Production"
                  data={periodCompareData}
                  unit="MT"
                  series={[
                    { key: 'inward_net_mt', label: 'Raw Inward (MT)', color: '#172B4D', unit: 'MT' },
                    { key: 'production_mt', label: 'Crushed Output (MT)', color: '#3978F6', unit: 'MT' },
                  ]}
                />
              </div>

              <div className="grid-2">
                <InteractiveBarChart
                  title="Monthly Production & Inward Comparison"
                  subtitle="Aggregated from daily records"
                  data={monthlySeries}
                  unit="MT"
                  series={[
                    { key: 'inward_net_mt', label: 'Raw Inward (MT)', color: '#172B4D', unit: 'MT' },
                    { key: 'production_mt', label: 'Crushed Output (MT)', color: '#3978F6', unit: 'MT' },
                  ]}
                  emptyText="No monthly production records available yet."
                />

                <InteractiveBarChart
                  title="Crusher-wise Production Statistics (All Time)"
                  subtitle="Cumulative output by crusher unit"
                  data={crusherBarData}
                  unit="MT"
                  series={[
                    { key: 'produced_mt', label: 'Produced (MT)', color: '#4D8DFF', unit: 'MT' },
                  ]}
                  emptyText="No crusher unit production recorded yet."
                />
              </div>

              <BarChartCard
                title={`Production by Product Grade (MT) — ${getPeriodLabel()}`}
                items={productionBars}
                formatValue={(v) => formatMt(v)}
                emptyText="No production entries recorded for this period."
              />
            </section>

            {/* B. Sales & Dispatch Analytics */}
            <section className="bi-section">
              <div className="bi-section-header">
                <h3 className="bi-section-title">
                  <BarChart3 size={17} color="var(--accent)" /> Sales &amp; Dispatch Analytics
                </h3>
                <span className="bi-section-sub">Revenue, billable vs net weight &amp; monthly sales</span>
              </div>

              <SalesDispatchTrend targetDate={targetDate} />

              <div className="grid-2">
                <InteractiveBarChart
                  title="Billable vs Net & Excess Dispatch (MT)"
                  subtitle="Selected Day, Month to Date & All Time"
                  data={periodCompareData}
                  unit="MT"
                  series={[
                    { key: 'dispatch_billable_mt', label: 'Billable (MT)', color: '#3978F6', unit: 'MT' },
                    { key: 'dispatch_net_mt', label: 'Net Dispatched (MT)', color: '#172B4D', unit: 'MT' },
                    { key: 'dispatch_excess_mt', label: 'Excess / Non-Permitted (MT)', color: '#94A3B8', unit: 'MT' },
                  ]}
                />

                <InteractiveBarChart
                  title="Monthly Sales Performance (INR)"
                  subtitle="Sales revenue (AGC tax excluded)"
                  data={monthlySeries}
                  unit="INR"
                  series={[
                    { key: 'sales_revenue_inr', label: 'Sales Revenue (INR)', color: '#3978F6', unit: 'INR' },
                  ]}
                  emptyText="No monthly sales records available yet."
                />
              </div>
            </section>

            {/* C. Stock Analytics */}
            <section className="bi-section">
              <div className="bi-section-header">
                <h3 className="bi-section-title">
                  <PackageCheck size={17} color="var(--accent)" /> Stock Analytics
                </h3>
                <span className="bi-section-sub">Grade distribution, location balance &amp; stock movement</span>
              </div>

              <div className="grid-2">
                <InteractiveDonutChart
                  title="Finished Stock Distribution by Grade (MT)"
                  subtitle="Current available stock by product grade"
                  items={stockGradeDonut}
                  unit="MT"
                  onItemClick={() => onNavigate('stock')}
                  emptyText="No finished stock available yet."
                />

                <InteractiveBarChart
                  title="Stock Distribution by Location (MT)"
                  subtitle="Raw boulders vs finished aggregates"
                  data={stockLocationBars}
                  unit="MT"
                  series={[
                    { key: 'raw_mt', label: 'Raw Stock (MT)', color: '#172B4D', unit: 'MT' },
                    { key: 'finished_mt', label: 'Finished Stock (MT)', color: '#3978F6', unit: 'MT' },
                  ]}
                  emptyText="No stock locations recorded yet."
                />
              </div>

              <div className="grid-2">
                <InteractiveBarChart
                  title="Stock Inward vs Outward (All Time)"
                  subtitle="Raw inward vs fed & Produced vs dispatched"
                  data={stockInOutBars}
                  unit="MT"
                  series={[
                    { key: 'inward_mt', label: 'Inward / Produced (MT)', color: '#3978F6', unit: 'MT' },
                    { key: 'outward_mt', label: 'Fed / Dispatched (MT)', color: '#172B4D', unit: 'MT' },
                  ]}
                />

                <InteractiveTrendChart
                  title="Stock Movement Trend (30 Days)"
                  subtitle="Net daily change (Inward − Fed, Produced − Dispatched)"
                  data={trend30}
                  unit="MT"
                  series={[
                    { key: 'fin_delta_mt', label: 'Finished Net Change (MT)', color: '#3978F6', unit: 'MT' },
                    { key: 'raw_delta_mt', label: 'Raw Net Change (MT)', color: '#172B4D', unit: 'MT' },
                  ]}
                />
              </div>
            </section>

            {/* D. Financial Analytics */}
            <section className="bi-section">
              <div className="bi-section-header">
                <h3 className="bi-section-title">
                  <Layers size={17} color="var(--accent)" /> Financial Analytics
                </h3>
                <span className="bi-section-sub">All 4 expense modules, revenue &amp; operating margin</span>
              </div>

              <div className="grid-2">
                <BarChartCard
                  title="Expense Breakdown by Module (INR)"
                  items={expenseBars}
                  formatValue={(v) => formatInr(v)}
                  onItemClick={(item) => {
                    if (item.navKey) navigateWithRange(item.navKey)
                  }}
                />

                <InteractiveDonutChart
                  title="Expense Share by Module (INR)"
                  subtitle={`${getPeriodLabel()} • Click any slice to open module`}
                  items={expenseBars}
                  unit="INR"
                  onItemClick={(item) => {
                    if (item.navKey) navigateWithRange(item.navKey)
                  }}
                  emptyText="No expenses recorded for this period."
                />
              </div>

              <div className="grid-2">
                <InteractiveBarChart
                  title="Revenue vs Total Expenses vs Margin (INR)"
                  subtitle="Selected Day, Month to Date & All Time"
                  data={periodCompareData}
                  unit="INR"
                  series={[
                    { key: 'sales_revenue_inr', label: 'Sales Revenue', color: '#3978F6', unit: 'INR' },
                    { key: 'total_expenses_inr', label: 'Total Expenses (All 4)', color: '#172B4D', unit: 'INR' },
                    { key: 'operating_margin_inr', label: 'Operating Margin', color: '#10B981', unit: 'INR' },
                  ]}
                />

                <InteractiveTrendChart
                  title="Financial Trend (30 Days)"
                  subtitle="Daily sales revenue vs module expenses"
                  data={trend30}
                  unit="INR"
                  series={[
                    { key: 'sales_revenue_inr', label: 'Sales Revenue (INR)', color: '#3978F6', unit: 'INR' },
                    { key: 'module_expenses_inr', label: 'Module Expenses (INR)', color: '#172B4D', unit: 'INR' },
                    { key: 'margin_inr', label: 'Daily Net (INR)', color: '#10B981', unit: 'INR' },
                  ]}
                />
              </div>
            </section>

            <div className="card">
              <div className="card-header">
                <h3 className="card-title">Raw Boulder Stock by Location (Main Yard / Main Crusher)</h3>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onNavigate('stock')}
                >
                  Manage Stock &amp; Adjustments
                </button>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Stock Location</th>
                      <th className="num">Opening Raw (MT)</th>
                      <th className="num">+ Inward Net (MT)</th>
                      <th className="num">- Crusher Feed (MT)</th>
                      <th className="num">+ Approved Adj (MT)</th>
                      <th className="num">Current Raw Stock (MT)</th>
                      <th>Trace</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(stock?.raw_material?.by_location || []).map((loc) => (
                      <tr key={loc.stock_location}>
                        <td><strong>{loc.stock_location}</strong></td>
                        <td className="num">{formatNum(loc.opening_raw_mt, 3)}</td>
                        <td className="num">{formatNum(loc.raw_inward_mt, 3)}</td>
                        <td className="num">{formatNum(loc.raw_fed_mt, 3)}</td>
                        <td className="num">{formatNum(loc.approved_adjustments_mt, 3)}</td>
                        <td className="num"><strong>{formatNum(loc.raw_stock_mt, 3)}</strong></td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() =>
                              setTraceTarget({
                                stock_category: 'raw',
                                stock_location: loc.stock_location,
                              })
                            }
                          >
                            <GitBranch size={13} /> Trace
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <h3 className="card-title">Current Finished Stock by Product Grade &amp; Location</h3>
                <span className="badge">
                  Total Finished Stock: {formatMt(stock?.total_available_stock_mt)}
                </span>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Product Grade</th>
                      <th>Location / Crusher</th>
                      <th className="num">Opening (MT)</th>
                      <th className="num">+ Produced (MT)</th>
                      <th className="num">- Dispatched Net (MT)</th>
                      <th className="num">+ Returns (MT)</th>
                      <th className="num">+ Adj (MT)</th>
                      <th className="num">Current Stock (MT)</th>
                      <th>Trace</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(stock?.by_location || []).length === 0 ? (
                      <tr>
                        <td colSpan={9} className="empty-state">
                          No finished stock movements yet.{' '}
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ marginLeft: '8px' }}
                            onClick={() => onNavigate('stock')}
                          >
                            Set Opening Stock / Record Production
                          </button>
                        </td>
                      </tr>
                    ) : (
                      stock.by_location.map((g) => (
                        <tr key={`${g.stock_location}-${g.product_grade}`}>
                          <td><strong>{g.product_grade}</strong></td>
                          <td>{g.stock_location} ({g.crusher_unit})</td>
                          <td className="num">{formatNum(g.opening_stock_mt, 3)}</td>
                          <td className="num">{formatNum(g.produced_mt, 3)}</td>
                          <td className="num">{formatNum(g.dispatched_net_mt, 3)}</td>
                          <td className="num">{formatNum(g.approved_returns_mt, 3)}</td>
                          <td className="num">{formatNum(g.approved_adjustments_mt, 3)}</td>
                          <td className="num">
                            <strong>{formatNum(g.available_stock_mt, 3)}</strong>
                          </td>
                          <td>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() =>
                                setTraceTarget({
                                  stock_category: 'finished',
                                  product_grade: g.product_grade,
                                  stock_location: g.stock_location,
                                })
                              }
                            >
                              <GitBranch size={13} /> Trace
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )
      )}

      <StockTraceModal
        key={traceTarget ? `${traceTarget.stock_category}-${traceTarget.product_grade || ''}-${traceTarget.stock_location || ''}` : 'closed'}
        target={traceTarget}
        onClose={() => setTraceTarget(null)}
      />
    </div>
  )
}
