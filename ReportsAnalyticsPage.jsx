import { useEffect, useState } from 'react'
import { RefreshCw, Search } from 'lucide-react'
import { api } from '../api/client'
import { AlertBanner } from '../components/AlertBanner'
import { BarChartCard } from '../components/BarChartCard'
import { formatInr, formatMt, formatNum } from '../utils/formatters'

export function ReportsAnalyticsPage({ initialFilters = null }) {
  const [filters, setFilters] = useState(() => ({
    date_from: '',
    date_to: '',
    ...(initialFilters || {}),
  }))
  const [report, setReport] = useState(null)
  const [dailySummary, setDailySummary] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function loadReports(active = filters) {
    setLoading(true)
    setError('')
    try {
      const [rep, daily] = await Promise.all([
        api.getAnalyticsReport(active),
        api.getDailySummary(active),
      ])
      setReport(rep)
      setDailySummary(daily)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    const init = initialFilters || {}
    Promise.all([api.getAnalyticsReport(init), api.getDailySummary(init)])
      .then(([rep, daily]) => {
        if (!active) return
        setReport(rep)
        setDailySummary(daily)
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
  }, [])

  const prodBars = (report?.production_by_grade || []).map((g) => ({
    label: g.product_grade,
    value: g.quantity_mt,
    sub: `${g.share_pct}%`,
  }))

  const salesGradeBars = (report?.sales_by_grade || []).map((g) => ({
    label: g.product_grade,
    value: g.sales_revenue_inr,
    sub: formatMt(g.net_wt_mt),
    color: '#25579b',
  }))

  const eff = report?.crusher_efficiency

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {error && <AlertBanner type="error" message={error} onClose={() => setError('')} />}

      <div className="card">
        <div className="filter-bar" style={{ borderBottom: 'none' }}>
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
          <button type="button" className="btn btn-primary btn-sm" onClick={() => loadReports(filters)} disabled={loading}>
            <Search size={14} /> Apply Date Range
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              const reset = { date_from: '', date_to: '' }
              setFilters(reset)
              loadReports(reset)
            }}
          >
            <RefreshCw size={14} /> All Dates
          </button>
        </div>
      </div>

      {loading && !report ? (
        <div className="card card-body empty-state">Calculating analytics from CSV records...</div>
      ) : (
        report && (
          <>
            <div className="kpi-grid">
              <div className="kpi-card">
                <div className="kpi-label">Crusher Recovery</div>
                <div className="kpi-value">{formatNum(eff?.recovery_pct, 2)}%</div>
                <div className="kpi-meta">
                  Produced {formatMt(eff?.total_produced_mt)} / Fed {formatMt(eff?.raw_fed_mt)}
                </div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">Average Crusher Output</div>
                <div className="kpi-value">{formatNum(eff?.avg_tph, 2)} TPH</div>
                <div className="kpi-meta">
                  Run {formatNum(eff?.running_hours)}h | Down {formatNum(eff?.downtime_hours)}h
                </div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">Sales Revenue (Excl. AGC)</div>
                <div className="kpi-value">{formatInr(report.summary?.sales_revenue_inr)}</div>
                <div className="kpi-meta">
                  Billable {formatMt(report.summary?.dispatch_billable_mt)} | Excess {formatMt(report.summary?.dispatch_excess_mt)}
                </div>
              </div>
              <div className="kpi-card accent-tax">
                <div className="kpi-label">AGC Tax Total</div>
                <div className="kpi-value">{formatInr(report.summary?.agc_tax_inr)}</div>
                <div className="kpi-meta">Tracked separately from revenue</div>
              </div>
              <div className="kpi-card accent-expense">
                <div className="kpi-label">Total Expenses</div>
                <div className="kpi-value">{formatInr(report.expenses_breakdown?.total_expenses_inr)}</div>
                <div className="kpi-meta">
                  Trans: {formatInr(report.expenses_breakdown?.site_transport?.total_inr)} | Prod: {formatInr(report.expenses_breakdown?.production?.total_inr)} | Disp: {formatInr(report.expenses_breakdown?.dispatch?.total_inr)}
                </div>
              </div>
            </div>

            <div className="grid-2">
              <BarChartCard
                title="Production Mix by Product Size (MT)"
                items={prodBars}
                formatValue={(v) => formatMt(v)}
                emptyText="No production data in selected range."
              />
              <BarChartCard
                title="Sales Revenue by Product Grade (INR)"
                items={salesGradeBars}
                formatValue={(v) => formatInr(v)}
                emptyText="No dispatch sales in selected range."
              />
            </div>

            <div className="card">
              <div className="card-header">
                <h3 className="card-title">Calculated Daily Summary ({dailySummary.length} days)</h3>
                <span className="badge">Computed directly from operational CSVs</span>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th className="num">Inward (MT)</th>
                      <th className="num">Raw Fed (MT)</th>
                      <th className="num">Produced (MT)</th>
                      <th className="num">Dispatch Net (MT)</th>
                      <th className="num">Sales (INR)</th>
                      <th className="num">AGC Tax (INR)</th>
                      <th className="num">Expenses (INR)</th>
                      <th className="num">Margin (INR)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dailySummary.length === 0 ? (
                      <tr><td colSpan={9} className="empty-state">No operational records in this date range.</td></tr>
                    ) : (
                      dailySummary.map((d) => (
                        <tr key={d.date}>
                          <td><strong>{d.date}</strong></td>
                          <td className="num">{formatNum(d.inward_net_mt, 3)}</td>
                          <td className="num">{formatNum(d.raw_fed_mt, 3)}</td>
                          <td className="num">{formatNum(d.production_mt, 3)}</td>
                          <td className="num">{formatNum(d.dispatch_net_mt, 3)}</td>
                          <td className="num">{formatInr(d.sales_revenue_inr)}</td>
                          <td className="num">{formatInr(d.agc_tax_inr)}</td>
                          <td className="num">{formatInr(d.expenses?.total_expenses_inr)}</td>
                          <td className="num"><strong>{formatInr(d.operating_margin_inr)}</strong></td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="grid-2">
              <div className="card">
                <div className="card-header">
                  <h3 className="card-title">Sales by Customer</h3>
                </div>
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Customer</th>
                        <th className="num">Trips</th>
                        <th className="num">Billable (MT)</th>
                        <th className="num">Sales (INR)</th>
                        <th className="num">AGC Tax (INR)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(report.sales_by_customer || []).length === 0 ? (
                        <tr><td colSpan={5} className="empty-state">No customer dispatches yet.</td></tr>
                      ) : (
                        report.sales_by_customer.map((c) => (
                          <tr key={c.customer_name}>
                            <td><strong>{c.customer_name}</strong></td>
                            <td className="num">{c.trips}</td>
                            <td className="num">{formatNum(c.billable_wt_mt, 3)}</td>
                            <td className="num">{formatInr(c.sales_revenue_inr)}</td>
                            <td className="num">{formatInr(c.agc_tax_inr)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="card">
                <div className="card-header">
                  <h3 className="card-title">Vehicle Activity &amp; Fuel Summary</h3>
                </div>
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Vehicle</th>
                        <th className="num">Inward (MT)</th>
                        <th className="num">Dispatch (MT)</th>
                        <th className="num">Fuel (L)</th>
                        <th className="num">Transport Exp (INR)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(report.vehicle_summary || []).length === 0 ? (
                        <tr><td colSpan={5} className="empty-state">No vehicle activity yet.</td></tr>
                      ) : (
                        report.vehicle_summary.map((v) => (
                          <tr key={v.vehicle_no}>
                            <td><strong>{v.vehicle_no}</strong></td>
                            <td className="num">{formatNum(v.inward_mt, 3)}</td>
                            <td className="num">{formatNum(v.dispatch_net_mt, 3)}</td>
                            <td className="num">{formatNum(v.fuel_liters, 2)}</td>
                            <td className="num">{formatInr(v.site_transport_expense_inr)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </>
        )
      )}
    </div>
  )
}
