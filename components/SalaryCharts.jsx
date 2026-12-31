import { useState } from 'react'

function formatInr(val) {
  return `₹${Number(val || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`
}

function compactInr(val) {
  const num = Number(val || 0)
  if (Math.abs(num) >= 100000) return `₹${(num / 100000).toFixed(1)}L`
  if (Math.abs(num) >= 1000) return `₹${(num / 1000).toFixed(1)}k`
  return `₹${Math.round(num)}`
}

function useTooltip() {
  const [tip, setTip] = useState(null)

  function show(e, title, rows, activeIdx = null) {
    const wrap = e.currentTarget.closest('.sal-chart-wrap')
    if (!wrap) return
    const rect = wrap.getBoundingClientRect()
    const x = Math.min(Math.max(10, e.clientX - rect.left + 12), Math.max(10, rect.width - 210))
    const y = Math.max(8, e.clientY - rect.top - 18)
    setTip({ x, y, title, rows, activeIdx })
  }

  function hide() {
    setTip(null)
  }

  return { tip, show, hide }
}

function ChartTooltip({ tip }) {
  if (!tip) return null
  return (
    <div className="sal-tooltip" style={{ left: tip.x, top: tip.y }}>
      <div className="sal-tooltip-title">{tip.title}</div>
      {tip.rows.map((r) => (
        <div key={r.label} className="sal-tooltip-row">
          <span className="sal-dot" style={{ background: r.color }} />
          <span>{r.label}</span>
          <strong>{r.value}</strong>
        </div>
      ))}
    </div>
  )
}

export function SalaryDonutChart({ title, subtitle, items = [], unit = 'count', centerLabel = 'TOTAL', emptyText = 'No records yet.' }) {
  const { tip, show, hide } = useTooltip()
  const slices = items.map((i) => ({ ...i, value: Math.max(0, Number(i.value || 0)) })).filter((i) => i.value > 0)
  const total = slices.reduce((acc, s) => acc + s.value, 0)

  const cx = 96
  const cy = 96
  const outerR = 76
  const innerR = 46

  const { arcs } = slices.reduce(
    (acc, s) => {
      const frac = total > 0 ? s.value / total : 0
      const sweep = frac * Math.PI * 2
      const startAngle = acc.angle
      const endAngle = startAngle + sweep
      if (slices.length === 1) {
        acc.arcs.push({ ...s, frac, isFull: true })
        acc.angle = endAngle
        return acc
      }
      const x1 = cx + outerR * Math.cos(startAngle)
      const y1 = cy + outerR * Math.sin(startAngle)
      const x2 = cx + outerR * Math.cos(endAngle)
      const y2 = cy + outerR * Math.sin(endAngle)
      const ix1 = cx + innerR * Math.cos(endAngle)
      const iy1 = cy + innerR * Math.sin(endAngle)
      const ix2 = cx + innerR * Math.cos(startAngle)
      const iy2 = cy + innerR * Math.sin(startAngle)
      const largeArc = sweep > Math.PI ? 1 : 0
      acc.arcs.push({
        ...s,
        frac,
        isFull: false,
        d: `M ${x1} ${y1} A ${outerR} ${outerR} 0 ${largeArc} 1 ${x2} ${y2} L ${ix1} ${iy1} A ${innerR} ${innerR} 0 ${largeArc} 0 ${ix2} ${iy2} Z`,
      })
      acc.angle = endAngle
      return acc
    },
    { angle: -Math.PI / 2, arcs: [] }
  )

  const fmt = (v) => (unit === 'INR' ? formatInr(v) : `${v}`)

  return (
    <div className="salary-card">
      <div className="salary-card-head">
        <div>
          <h3 className="salary-card-title">{title}</h3>
          {subtitle && <div className="sal-sub">{subtitle}</div>}
        </div>
      </div>
      <div className="salary-card-body">
        {total <= 0 ? (
          <div className="sal-empty">{emptyText}</div>
        ) : (
          <div className="sal-chart-wrap sal-donut-layout" onMouseLeave={hide}>
            <svg viewBox="0 0 192 192" style={{ width: '172px', height: '172px', flexShrink: 0 }}>
              {arcs.map((a) =>
                a.isFull ? (
                  <circle
                    key={a.label}
                    cx={cx}
                    cy={cy}
                    r={(outerR + innerR) / 2}
                    fill="none"
                    stroke={a.color}
                    strokeWidth={outerR - innerR}
                    style={{ cursor: 'pointer' }}
                    onMouseMove={(e) => show(e, a.label, [{ label: '100%', value: fmt(a.value), color: a.color }])}
                  />
                ) : (
                  <path
                    key={a.label}
                    d={a.d}
                    fill={a.color}
                    stroke="#0B1933"
                    strokeWidth="2.5"
                    style={{ cursor: 'pointer', transition: 'opacity 150ms' }}
                    onMouseMove={(e) =>
                      show(e, a.label, [
                        { label: `${(a.frac * 100).toFixed(1)}%`, value: fmt(a.value), color: a.color },
                      ])
                    }
                  />
                )
              )}
              <text x={cx} y={cy - 5} textAnchor="middle" fill="#93C5FD" fontSize="10" fontWeight="700">
                {centerLabel}
              </text>
              <text x={cx} y={cy + 14} textAnchor="middle" fill="#FFFFFF" fontSize="14" fontWeight="800">
                {unit === 'INR' ? compactInr(total) : total}
              </text>
            </svg>

            <div className="sal-legend-list">
              {arcs.map((a) => (
                <div key={a.label} className="sal-legend-item">
                  <span className="sal-dot" style={{ background: a.color }} />
                  <span className="sal-legend-name">{a.label}</span>
                  <strong className="sal-legend-val">
                    {fmt(a.value)} ({(a.frac * 100).toFixed(0)}%)
                  </strong>
                </div>
              ))}
            </div>
            <ChartTooltip tip={tip} />
          </div>
        )}
      </div>
    </div>
  )
}

export function SalaryOverviewBarChart({ title, subtitle, data = [], xKey = 'label', series = [], emptyText = 'No salary data yet.' }) {
  const { tip, show, hide } = useTooltip()
  const width = 560
  const height = 230
  const pad = { left: 56, right: 16, top: 18, bottom: 42 }
  const plotW = width - pad.left - pad.right
  const plotH = height - pad.top - pad.bottom

  const hasData = data.length > 0 && data.some((d) => series.some((s) => Number(d[s.key] || 0) > 0))
  const maxVal = Math.max(1, ...data.flatMap((d) => series.map((s) => Number(d[s.key] || 0))))
  const ticks = [0, 0.25, 0.5, 0.75, 1]
  const groupW = data.length > 0 ? Math.min(72, (plotW / data.length) * 0.72) : 32

  return (
    <div className="salary-card">
      <div className="salary-card-head">
        <div>
          <h3 className="salary-card-title">{title}</h3>
          {subtitle && <div className="sal-sub">{subtitle}</div>}
        </div>
      </div>
      <div className="salary-card-body">
        {!hasData ? (
          <div className="sal-empty">{emptyText}</div>
        ) : (
          <div className="sal-chart-wrap" onMouseLeave={hide}>
            <div className="sal-inline-legend">
              {series.map((s) => (
                <span key={s.key} className="sal-inline-legend-item">
                  <span className="sal-dot" style={{ background: s.color }} />
                  {s.label}
                </span>
              ))}
            </div>
            <div style={{ width: '100%', overflowX: 'auto' }}>
              <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', minWidth: 380, height: 'auto', display: 'block' }}>
                {ticks.map((r) => {
                  const y = pad.top + plotH - r * plotH
                  return (
                    <g key={r}>
                      <line x1={pad.left} y1={y} x2={width - pad.right} y2={y} stroke="rgba(77,141,255,0.16)" strokeDasharray="4 4" />
                      <text x={pad.left - 8} y={y + 4} textAnchor="end" fontSize="10.5" fill="#94A3B8">
                        {compactInr(r * maxVal)}
                      </text>
                    </g>
                  )
                })}

                {data.map((d, idx) => {
                  const cx = pad.left + ((idx + 0.5) / data.length) * plotW
                  const singleW = Math.max(10, (groupW - 5 * (series.length - 1)) / Math.max(1, series.length))
                  const startX = cx - (singleW * series.length + 5 * (series.length - 1)) / 2
                  return (
                    <g
                      key={String(d[xKey]) + idx}
                      style={{ cursor: 'pointer' }}
                      onMouseMove={(e) =>
                        show(
                          e,
                          String(d[xKey]),
                          series.map((s) => ({ label: s.label, value: formatInr(d[s.key]), color: s.color })),
                          idx
                        )
                      }
                    >
                      {series.map((s, sIdx) => {
                        const val = Number(d[s.key] || 0)
                        const barH = Math.max(3, (val / maxVal) * plotH)
                        return (
                          <rect
                            key={s.key}
                            x={startX + sIdx * (singleW + 5)}
                            y={pad.top + plotH - barH}
                            width={singleW}
                            height={barH}
                            rx="4"
                            fill={s.color}
                            opacity={tip?.activeIdx === idx ? 1 : 0.88}
                          />
                        )
                      })}
                      <text x={cx} y={pad.top + plotH + 18} textAnchor="middle" fontSize="10.5" fill="#CBD5E1">
                        {String(d[xKey]).slice(0, 12)}
                      </text>
                    </g>
                  )
                })}
              </svg>
            </div>
            <ChartTooltip tip={tip} />
          </div>
        )}
      </div>
    </div>
  )
}

export function LabourStackedBarChart({ title, subtitle, data = [], emptyText = 'No labour wage records for this period.' }) {
  const { tip, show, hide } = useTooltip()
  const width = 560
  const height = 230
  const pad = { left: 56, right: 16, top: 18, bottom: 42 }
  const plotW = width - pad.left - pad.right
  const plotH = height - pad.top - pad.bottom

  const hasData = data.length > 0 && data.some((d) => Number(d.earned_inr || 0) > 0 || Number(d.paid_inr || 0) > 0)
  const maxVal = Math.max(1, ...data.map((d) => Math.max(Number(d.earned_inr || 0), Number(d.paid_inr || 0) + Number(d.pending_inr || 0))))
  const ticks = [0, 0.25, 0.5, 0.75, 1]
  const barW = data.length > 0 ? Math.min(44, (plotW / data.length) * 0.55) : 28

  return (
    <div className="salary-card">
      <div className="salary-card-head">
        <div>
          <h3 className="salary-card-title">{title}</h3>
          {subtitle && <div className="sal-sub">{subtitle}</div>}
        </div>
      </div>
      <div className="salary-card-body">
        {!hasData ? (
          <div className="sal-empty">{emptyText}</div>
        ) : (
          <div className="sal-chart-wrap" onMouseLeave={hide}>
            <div className="sal-inline-legend">
              <span className="sal-inline-legend-item"><span className="sal-dot" style={{ background: '#10B981' }} />Paid</span>
              <span className="sal-inline-legend-item"><span className="sal-dot" style={{ background: '#F59E0B' }} />Pending</span>
            </div>
            <div style={{ width: '100%', overflowX: 'auto' }}>
              <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', minWidth: 380, height: 'auto', display: 'block' }}>
                {ticks.map((r) => {
                  const y = pad.top + plotH - r * plotH
                  return (
                    <g key={r}>
                      <line x1={pad.left} y1={y} x2={width - pad.right} y2={y} stroke="rgba(77,141,255,0.16)" strokeDasharray="4 4" />
                      <text x={pad.left - 8} y={y + 4} textAnchor="end" fontSize="10.5" fill="#94A3B8">
                        {compactInr(r * maxVal)}
                      </text>
                    </g>
                  )
                })}

                {data.map((d, idx) => {
                  const cx = pad.left + ((idx + 0.5) / data.length) * plotW
                  const paid = Math.max(0, Number(d.paid_inr || 0))
                  const pending = Math.max(0, Number(d.pending_inr || 0))
                  const paidH = (paid / maxVal) * plotH
                  const pendH = (pending / maxVal) * plotH
                  const paidY = pad.top + plotH - paidH
                  const pendY = paidY - pendH

                  return (
                    <g
                      key={d.employee_id || idx}
                      style={{ cursor: 'pointer' }}
                      onMouseMove={(e) =>
                        show(
                          e,
                          `${d.labour_name} (${d.working_days}d)`,
                          [
                            { label: 'Total Earned', value: formatInr(d.earned_inr), color: '#60A5FA' },
                            { label: 'Paid', value: formatInr(paid), color: '#10B981' },
                            { label: 'Pending', value: formatInr(pending), color: '#F59E0B' },
                          ],
                          idx
                        )
                      }
                    >
                      {paid > 0 && (
                        <rect x={cx - barW / 2} y={paidY} width={barW} height={Math.max(2, paidH)} rx="3" fill="#10B981" />
                      )}
                      {pending > 0 && (
                        <rect x={cx - barW / 2} y={pendY} width={barW} height={Math.max(2, pendH)} rx="3" fill="#F59E0B" />
                      )}
                      <text x={cx} y={pad.top + plotH + 18} textAnchor="middle" fontSize="10.5" fill="#CBD5E1">
                        {String(d.labour_name || '').slice(0, 11)}
                      </text>
                    </g>
                  )
                })}
              </svg>
            </div>
            <ChartTooltip tip={tip} />
          </div>
        )}
      </div>
    </div>
  )
}

export function MonthlyTrendLineChart({ title, subtitle, data = [], xKey = 'label', series = [], emptyText = 'No trend data available.' }) {
  const { tip, show, hide } = useTooltip()
  const width = 620
  const height = 225
  const pad = { left: 56, right: 20, top: 18, bottom: 38 }
  const plotW = width - pad.left - pad.right
  const plotH = height - pad.top - pad.bottom

  const hasData = data.length > 0 && data.some((d) => series.some((s) => Number(d[s.key] || 0) > 0))
  const maxVal = Math.max(1, ...data.flatMap((d) => series.map((s) => Number(d[s.key] || 0))))
  const getX = (i) => (data.length <= 1 ? pad.left + plotW / 2 : pad.left + (i / (data.length - 1)) * plotW)
  const getY = (val) => pad.top + plotH - (val / maxVal) * plotH
  const ticks = [0, 0.25, 0.5, 0.75, 1]

  return (
    <div className="salary-card">
      <div className="salary-card-head">
        <div>
          <h3 className="salary-card-title">{title}</h3>
          {subtitle && <div className="sal-sub">{subtitle}</div>}
        </div>
      </div>
      <div className="salary-card-body">
        {!hasData ? (
          <div className="sal-empty">{emptyText}</div>
        ) : (
          <div className="sal-chart-wrap" onMouseLeave={hide}>
            <div className="sal-inline-legend">
              {series.map((s) => (
                <span key={s.key} className="sal-inline-legend-item">
                  <span className="sal-dot" style={{ background: s.color }} />
                  {s.label}
                </span>
              ))}
            </div>
            <div style={{ width: '100%', overflowX: 'auto' }}>
              <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', minWidth: 400, height: 'auto', display: 'block' }}>
                {ticks.map((r) => {
                  const y = pad.top + plotH - r * plotH
                  return (
                    <g key={r}>
                      <line x1={pad.left} y1={y} x2={width - pad.right} y2={y} stroke="rgba(77,141,255,0.16)" strokeDasharray="4 4" />
                      <text x={pad.left - 8} y={y + 4} textAnchor="end" fontSize="10.5" fill="#94A3B8">
                        {compactInr(r * maxVal)}
                      </text>
                    </g>
                  )
                })}

                {series.map((s) => {
                  const pts = data.map((d, i) => `${getX(i)},${getY(Number(d[s.key] || 0))}`).join(' ')
                  return (
                    <polyline
                      key={s.key}
                      fill="none"
                      stroke={s.color}
                      strokeWidth="2.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={pts}
                    />
                  )
                })}

                {data.map((d, i) => {
                  const x = getX(i)
                  return (
                    <g key={String(d[xKey]) + i}>
                      {series.map((s) => (
                        <circle
                          key={s.key}
                          cx={x}
                          cy={getY(Number(d[s.key] || 0))}
                          r={tip?.activeIdx === i ? 5.5 : 3.8}
                          fill={s.color}
                          stroke="#0B1933"
                          strokeWidth="1.5"
                        />
                      ))}
                      <rect
                        x={x - 16}
                        y={pad.top}
                        width={32}
                        height={plotH}
                        fill="transparent"
                        style={{ cursor: 'pointer' }}
                        onMouseMove={(e) =>
                          show(
                            e,
                            String(d[xKey]),
                            series.map((s) => ({ label: s.label, value: formatInr(d[s.key]), color: s.color })),
                            i
                          )
                        }
                      />
                      <text x={x} y={pad.top + plotH + 18} textAnchor="middle" fontSize="10.5" fill="#CBD5E1">
                        {String(d[xKey])}
                      </text>
                    </g>
                  )
                })}
              </svg>
            </div>
            <ChartTooltip tip={tip} />
          </div>
        )}
      </div>
    </div>
  )
}

export function WorkingHoursProgressCard({ items = [] }) {
  return (
    <div className="salary-card">
      <div className="salary-card-head">
        <div>
          <h3 className="salary-card-title">8-Hour Working Hours Progress (Office Staff)</h3>
          <div className="sal-sub">Average daily hours vs 8.0 hr standard + Overtime indicator</div>
        </div>
      </div>
      <div className="salary-card-body">
        {items.length === 0 ? (
          <div className="sal-empty">No Office Staff attendance records for this month.</div>
        ) : (
          <div className="sal-hours-list">
            {items.map((emp) => {
              const std = Number(emp.standard_hours || 8)
              const avg = Number(emp.avg_daily_hours || 0)
              const regPct = Math.min(100, (Math.min(avg, std) / std) * 100)
              const otPct = avg > std ? Math.min(40, ((avg - std) / std) * 100) : 0
              const isShort = avg > 0 && avg < std
              return (
                <div
                  key={emp.employee_id}
                  className="sal-hours-row"
                  title={`${emp.employee_name}: Avg ${avg}h/day | Total ${emp.total_worked_hours}h | Short ${emp.short_hours}h | OT +${emp.overtime_hours}h`}
                >
                  <div className="sal-hours-meta">
                    <span className="sal-hours-name">{emp.employee_name}</span>
                    <span className="sal-hours-stat">
                      <strong>{avg}h</strong> / {std}h avg
                      {emp.overtime_hours > 0 && <span className="salary-pill ok" style={{ marginLeft: 6 }}>+{emp.overtime_hours}h OT</span>}
                      {isShort && <span className="salary-pill warn" style={{ marginLeft: 6 }}>-{emp.short_hours}h Short</span>}
                    </span>
                  </div>
                  <div className="sal-hours-track">
                    <div
                      className="sal-hours-fill"
                      style={{
                        width: `${regPct}%`,
                        background: isShort ? '#F59E0B' : '#3978F6',
                      }}
                    />
                    {otPct > 0 && (
                      <div className="sal-hours-ot" style={{ width: `${otPct}%` }} />
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

export function GraphicalAttendanceCalendar({ month, days = [] }) {
  const { tip, show, hide } = useTooltip()

  return (
    <div className="salary-card">
      <div className="salary-card-head">
        <div>
          <h3 className="salary-card-title">Graphical Attendance Calendar ({month})</h3>
          <div className="sal-sub">Daily colour-coded Office Staff &amp; Labour attendance status</div>
        </div>
        <div className="sal-inline-legend" style={{ marginBottom: 0 }}>
          <span className="sal-inline-legend-item"><span className="sal-dot" style={{ background: '#10B981' }} />Present</span>
          <span className="sal-inline-legend-item"><span className="sal-dot" style={{ background: '#F59E0B' }} />Half Day</span>
          <span className="sal-inline-legend-item"><span className="sal-dot" style={{ background: '#EF4444' }} />Absent</span>
          <span className="sal-inline-legend-item"><span className="sal-dot" style={{ background: '#38BDF8' }} />Overtime</span>
        </div>
      </div>
      <div className="salary-card-body">
        <div className="sal-chart-wrap" onMouseLeave={hide}>
          <div className="sal-cal-grid">
            {days.map((d) => {
              const totalPresent = d.office_present + d.labour_full
              const totalHalf = d.office_half + d.labour_half
              const totalAbsent = d.office_absent + d.labour_absent
              const hasAny = totalPresent + totalHalf + totalAbsent > 0

              let tone = 'empty'
              if (hasAny) {
                if (totalAbsent > totalPresent && totalAbsent > totalHalf) tone = 'absent'
                else if (totalHalf > 0 && totalPresent === 0) tone = 'half'
                else if (totalHalf > 0 || totalAbsent > 0) tone = 'mixed'
                else tone = 'present'
              }

              return (
                <div
                  key={d.date}
                  className={`sal-cal-cell ${tone} ${d.office_overtime > 0 ? 'has-ot' : ''}`}
                  onMouseMove={(e) =>
                    show(e, d.date, [
                      { label: 'Office Present', value: String(d.office_present), color: '#10B981' },
                      { label: 'Office Half / Abs', value: `${d.office_half} / ${d.office_absent}`, color: '#F59E0B' },
                      { label: 'Office Overtime', value: String(d.office_overtime), color: '#38BDF8' },
                      { label: 'Labour Full / Half / Abs', value: `${d.labour_full} / ${d.labour_half} / ${d.labour_absent}`, color: '#60A5FA' },
                    ])
                  }
                >
                  <span className="sal-cal-day">{d.day}</span>
                  {hasAny && (
                    <span className="sal-cal-badge">
                      {totalPresent > 0 ? `${totalPresent}P` : ''}
                      {totalHalf > 0 ? ` ${totalHalf}H` : ''}
                      {totalAbsent > 0 ? ` ${totalAbsent}A` : ''}
                    </span>
                  )}
                </div>
              )
            })}
          </div>
          <ChartTooltip tip={tip} />
        </div>
      </div>
    </div>
  )
}
