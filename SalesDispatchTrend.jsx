import { useEffect, useState } from 'react'
import { api } from '../api/client'
import { formatInr, formatMt } from '../utils/formatters'

const WIDTH = 900
const HEIGHT = 300
const PLOT = { left: 74, right: 826, top: 28, bottom: 222 }

function isoDate(date) {
  return date.toISOString().slice(0, 10)
}

function shortDate(date) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

function compact(value, isCurrency) {
  if (isCurrency) {
    if (value >= 1_000_000) return `₹${(value / 1_000_000).toFixed(1)}L`
    if (value >= 1_000) return `₹${(value / 1_000).toFixed(0)}k`
    return `₹${Math.round(value)}`
  }
  return `${Number(value.toFixed(1))} MT`
}

export function SalesDispatchTrend({ targetDate }) {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const end = new Date(`${targetDate}T00:00:00Z`)
    const start = new Date(end)
    start.setDate(start.getDate() - 29)
    setLoading(true)
    api.getDailySummary({ date_from: isoDate(start), date_to: targetDate })
      .then((data) => { if (active) { setRows(data); setError('') } })
      .catch((err) => { if (active) setError(err.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [targetDate])

  const byDate = new Map(rows.map((row) => [row.date, row]))
  const end = new Date(`${targetDate}T00:00:00Z`)
  const points = Array.from({ length: 30 }, (_, index) => {
    const date = new Date(end)
    date.setDate(date.getDate() - (29 - index))
    const key = isoDate(date)
    const row = byDate.get(key)
    return {
      date: key,
      dispatch: Number(row?.dispatch_net_mt || 0),
      revenue: Number(row?.sales_revenue_inr || 0),
    }
  })

  const maxDispatch = Math.max(...points.map((p) => p.dispatch), 0)
  const maxRevenue = Math.max(...points.map((p) => p.revenue), 0)
  const hasActivity = rows.length > 0
  const x = (index) => PLOT.left + (index / (points.length - 1)) * (PLOT.right - PLOT.left)
  const y = (value, max) => PLOT.bottom - (value / (max || 1)) * (PLOT.bottom - PLOT.top)
  const dispatchPath = points.map((point, i) => `${i ? 'L' : 'M'} ${x(i)} ${y(point.dispatch, maxDispatch)}`).join(' ')
  const revenuePath = points.map((point, i) => `${i ? 'L' : 'M'} ${x(i)} ${y(point.revenue, maxRevenue)}`).join(' ')
  const tickIndexes = [0, 7, 14, 21, 29]

  const revenueAreaPath = `${revenuePath} L ${x(points.length - 1)} ${PLOT.bottom} L ${x(0)} ${PLOT.bottom} Z`

  return (
    <div className="card">
      <div className="card-header">
        <h3 className="card-title">Sales &amp; Dispatch Trend — Last 30 Days</h3>
        <span className="badge">Through {shortDate(targetDate)}</span>
      </div>

      <div className="card-body">
        {loading ? (
          <div className="empty-state">Loading sales and dispatch trend...</div>
        ) : error ? (
          <div className="empty-state">Could not load chart: {error}</div>
        ) : !hasActivity ? (
          <div className="empty-state">No activity recorded in this 30-day period.</div>
        ) : (
          <>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, marginBottom: 10, fontSize: 13, color: 'var(--text-secondary)' }}>
              <span>
                <i style={{ display: 'inline-block', width: 18, height: 3, borderRadius: 99, background: '#172B4D', marginRight: 7, verticalAlign: 'middle' }} />
                Net dispatch (MT)
              </span>

              <span>
                <i style={{ display: 'inline-block', width: 18, height: 3, borderRadius: 99, background: '#3978F6', marginRight: 7, verticalAlign: 'middle' }} />
                Sales revenue (AGC excluded)
              </span>
            </div>

            <div style={{ width: '100%', overflowX: 'auto', background: '#FFFFFF', borderRadius: 10 }}>
              <svg
                viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
                role="img"
                aria-label="Daily net dispatch and sales revenue for the last 30 days"
                style={{ display: 'block', width: '100%', minWidth: 560, height: 'auto' }}
              >
                <defs>
                  <linearGradient id="salesBlueAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#4D8DFF" stopOpacity="0.26" />
                    <stop offset="100%" stopColor="#3978F6" stopOpacity="0.02" />
                  </linearGradient>
                </defs>

                {[0, 1, 2, 3, 4].map((tick) => {
                  const ratio = tick / 4
                  const gy = PLOT.bottom - ratio * (PLOT.bottom - PLOT.top)

                  return (
                    <g key={tick}>
                      <line x1={PLOT.left} y1={gy} x2={PLOT.right} y2={gy} stroke="#E5ECF5" strokeDasharray="4 5" />
                      <text x={PLOT.left - 8} y={gy + 4} textAnchor="end" fontSize="11" fill="#718096">
                        {compact(maxDispatch * ratio, false)}
                      </text>
                      <text x={PLOT.right + 8} y={gy + 4} fontSize="11" fill="#3978F6" fontWeight="600">
                        {compact(maxRevenue * ratio, true)}
                      </text>
                    </g>
                  )
                })}

                <path
                  d={revenueAreaPath}
                  fill="url(#salesBlueAreaGrad)"
                />

                <path
                  d={dispatchPath}
                  fill="none"
                  stroke="#172B4D"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  opacity="0.75"
                />

                <path
                  d={revenuePath}
                  fill="none"
                  stroke="#3978F6"
                  strokeWidth="3"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />

                {points.map((point, index) => (
                  point.dispatch || point.revenue ? (
                    <g key={point.date}>
                      {point.dispatch > 0 && (
                        <circle
                          cx={x(index)}
                          cy={y(point.dispatch, maxDispatch)}
                          r="3.5"
                          fill="#172B4D"
                        >
                          <title>{`${point.date}: ${formatMt(point.dispatch)} dispatched`}</title>
                        </circle>
                      )}

                      {point.revenue > 0 && (
                        <circle
                          cx={x(index)}
                          cy={y(point.revenue, maxRevenue)}
                          r="4.5"
                          fill="#3978F6"
                          stroke="#FFFFFF"
                          strokeWidth="1.5"
                        >
                          <title>{`${point.date}: ${formatInr(point.revenue)} sales revenue`}</title>
                        </circle>
                      )}
                    </g>
                  ) : null
                ))}

                {tickIndexes.map((index) => (
                  <text
                    key={points[index].date}
                    x={x(index)}
                    y={PLOT.bottom + 24}
                    textAnchor="middle"
                    fontSize="12"
                    fill="#718096"
                  >
                    {shortDate(points[index].date)}
                  </text>
                ))}

                <text x={WIDTH / 2} y={HEIGHT - 8} textAnchor="middle" fontSize="12" fill="#718096">
                  Date
                </text>
              </svg>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, color: 'var(--text-secondary)', fontSize: 12 }}>
              <span>Peak daily dispatch: {formatMt(maxDispatch)}</span>
              <span>Peak daily sales revenue: {formatInr(maxRevenue)}</span>
              <span>AGC tax is excluded from revenue.</span>
            </div>
          </>
        )}
      </div>
    </div>
  )
}