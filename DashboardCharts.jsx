import { useState } from 'react'
import { formatInr, formatMt, formatNum } from '../utils/formatters'

function formatVal(val, unit) {
  const num = Number(val || 0)
  if (unit === 'INR') return formatInr(num)
  if (unit === 'MT') return formatMt(num)
  return formatNum(num, 2)
}

function compactVal(val, unit) {
  const num = Number(val || 0)
  const abs = Math.abs(num)
  const prefix = unit === 'INR' ? '₹' : ''
  const suffix = unit === 'MT' ? ' MT' : ''
  if (abs >= 10_000_000) return `${prefix}${(num / 10_000_000).toFixed(1)}Cr${suffix}`
  if (abs >= 100_000) return `${prefix}${(num / 100_000).toFixed(1)}L${suffix}`
  if (abs >= 1_000) return `${prefix}${(num / 1_000).toFixed(1)}k${suffix}`
  return `${prefix}${Math.round(num)}${suffix}`
}

function useChartTooltip() {
  const [tip, setTip] = useState(null)

  function showTip(e, title, rows, activeIdx = null) {
    const rect = e.currentTarget.closest('.bi-chart-wrap')?.getBoundingClientRect()
    if (!rect) return
    const x = Math.min(Math.max(12, e.clientX - rect.left + 12), Math.max(12, rect.width - 200))
    const y = Math.max(8, e.clientY - rect.top - 16)
    setTip({ x, y, title, rows, activeIdx })
  }

  function hideTip() {
    setTip(null)
  }

  return { tip, showTip, hideTip }
}

function TooltipBox({ tip }) {
  if (!tip) return null
  return (
    <div className="bi-tooltip" style={{ left: tip.x, top: tip.y }}>
      <div className="bi-tooltip-title">{tip.title}</div>
      {tip.rows.map((r) => (
        <div key={r.label} className="bi-tooltip-row">
          <span className="ai-legend-dot" style={{ background: r.color }} />
          <span>{r.label}</span>
          <strong className="tabular">{r.value}</strong>
        </div>
      ))}
    </div>
  )
}

export function InteractiveTrendChart({
  title,
  subtitle = '',
  badge = '',
  data = [],
  xKey = 'label',
  series = [],
  unit = 'MT',
  emptyText = 'No data available for this period.',
}) {
  const { tip, showTip, hideTip } = useChartTooltip()

  const width = 760
  const height = 250
  const pad = { left: 66, right: 24, top: 20, bottom: 42 }
  const plotW = width - pad.left - pad.right
  const plotH = height - pad.top - pad.bottom

  const hasData = data.length > 0 && data.some((d) => series.some((s) => Number(d[s.key] || 0) !== 0))

  const allVals = data.flatMap((d) => series.map((s) => Number(d[s.key] || 0)))
  const minVal = Math.min(0, ...allVals)
  const maxVal = Math.max(1, ...allVals)
  const span = maxVal - minVal || 1

  const getX = (i) => (data.length <= 1 ? pad.left + plotW / 2 : pad.left + (i / (data.length - 1)) * plotW)
  const getY = (val) => pad.top + plotH - ((val - minVal) / span) * plotH
  const ticks = [0, 0.25, 0.5, 0.75, 1]
  const labelStep = Math.max(1, Math.ceil(data.length / 7))

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h3 className="card-title">{title}</h3>
          {subtitle && <div className="ai-chart-subtitle">{subtitle}</div>}
        </div>
        {badge && <span className="badge">{badge}</span>}
      </div>
      <div className="card-body">
        {!hasData ? (
          <div className="empty-state">{emptyText}</div>
        ) : (
          <div className="bi-chart-wrap" onMouseLeave={hideTip}>
            <div className="ai-series-legend">
              {series.map((s) => (
                <span key={s.key} className="ai-series-legend-item">
                  <span className="ai-legend-dot" style={{ background: s.color }} />
                  {s.label}
                </span>
              ))}
            </div>

            <div style={{ width: '100%', overflowX: 'auto' }}>
              <svg viewBox={`0 0 ${width} ${height}`} style={{ display: 'block', width: '100%', minWidth: 460, height: 'auto' }}>
                <defs>
                  {series.map((s) => (
                    <linearGradient key={s.key} id={`bi-area-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={s.color} stopOpacity="0.24" />
                      <stop offset="100%" stopColor={s.color} stopOpacity="0.02" />
                    </linearGradient>
                  ))}
                </defs>

                {ticks.map((ratio) => {
                  const yPos = pad.top + plotH - ratio * plotH
                  const val = minVal + ratio * span
                  return (
                    <g key={ratio}>
                      <line x1={pad.left} y1={yPos} x2={width - pad.right} y2={yPos} stroke="#E5ECF5" strokeDasharray="4 4" />
                      <text x={pad.left - 8} y={yPos + 4} textAnchor="end" fontSize="11" fill="#718096">
                        {compactVal(val, unit)}
                      </text>
                    </g>
                  )
                })}

                {minVal < 0 && (
                  <line x1={pad.left} y1={getY(0)} x2={width - pad.right} y2={getY(0)} stroke="#CBD5E1" strokeWidth="1.2" />
                )}

                {series.map((s, sIdx) => {
                  const pts = data.map((d, i) => `${i === 0 ? 'M' : 'L'} ${getX(i)} ${getY(Number(d[s.key] || 0))}`).join(' ')
                  const areaPts = `${pts} L ${getX(data.length - 1)} ${getY(0)} L ${getX(0)} ${getY(0)} Z`
                  return (
                    <g key={s.key}>
                      {sIdx === 0 && <path d={areaPts} fill={`url(#bi-area-${s.key})`} />}
                      <path
                        d={pts}
                        fill="none"
                        stroke={s.color}
                        strokeWidth={sIdx === 0 ? 3 : 2.2}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                    </g>
                  )
                })}

                {tip?.activeIdx !== null && tip?.activeIdx !== undefined && data[tip.activeIdx] && (
                  <line
                    x1={getX(tip.activeIdx)}
                    y1={pad.top}
                    x2={getX(tip.activeIdx)}
                    y2={pad.top + plotH}
                    stroke="#3978F6"
                    strokeDasharray="3 3"
                    opacity="0.55"
                  />
                )}

                {data.map((d, i) => {
                  const xPos = getX(i)
                  const isActive = tip?.activeIdx === i
                  return (
                    <g key={String(d[xKey]) + i}>
                      {series.map((s) => {
                        const val = Number(d[s.key] || 0)
                        return (
                          <circle
                            key={s.key}
                            cx={xPos}
                            cy={getY(val)}
                            r={isActive ? 5.5 : 3.2}
                            fill={s.color}
                            stroke="#FFFFFF"
                            strokeWidth="1.5"
                          />
                        )
                      })}
                      <rect
                        x={xPos - Math.max(10, plotW / Math.max(2, data.length * 2))}
                        y={pad.top}
                        width={Math.max(20, plotW / Math.max(1, data.length))}
                        height={plotH}
                        fill="transparent"
                        style={{ cursor: 'pointer' }}
                        onMouseMove={(e) =>
                          showTip(
                            e,
                            String(d.fullLabel || d[xKey]),
                            series.map((s) => ({
                              label: s.label,
                              value: formatVal(d[s.key], s.unit || unit),
                              color: s.color,
                            })),
                            i
                          )
                        }
                      />
                    </g>
                  )
                })}

                {data.map((d, i) =>
                  i % labelStep === 0 || i === data.length - 1 ? (
                    <text key={String(d[xKey]) + i} x={getX(i)} y={pad.top + plotH + 20} textAnchor="middle" fontSize="11" fill="#718096">
                      {String(d[xKey])}
                    </text>
                  ) : null
                )}
              </svg>
            </div>
            <TooltipBox tip={tip} />
          </div>
        )}
      </div>
    </div>
  )
}

export function InteractiveBarChart({
  title,
  subtitle = '',
  badge = '',
  data = [],
  xKey = 'label',
  series = [],
  unit = 'MT',
  emptyText = 'No data available for this period.',
}) {
  const { tip, showTip, hideTip } = useChartTooltip()

  const width = 760
  const height = 250
  const pad = { left: 66, right: 24, top: 20, bottom: 44 }
  const plotW = width - pad.left - pad.right
  const plotH = height - pad.top - pad.bottom

  const hasData = data.length > 0 && data.some((d) => series.some((s) => Number(d[s.key] || 0) !== 0))
  const allVals = data.flatMap((d) => series.map((s) => Number(d[s.key] || 0)))
  const minVal = Math.min(0, ...allVals)
  const maxVal = Math.max(1, ...allVals)
  const span = maxVal - minVal || 1
  const getY = (val) => pad.top + plotH - ((val - minVal) / span) * plotH
  const zeroY = getY(0)
  const ticks = [0, 0.25, 0.5, 0.75, 1]
  const groupW = data.length > 0 ? Math.min(72, (plotW / data.length) * 0.72) : 28

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h3 className="card-title">{title}</h3>
          {subtitle && <div className="ai-chart-subtitle">{subtitle}</div>}
        </div>
        {badge && <span className="badge">{badge}</span>}
      </div>
      <div className="card-body">
        {!hasData ? (
          <div className="empty-state">{emptyText}</div>
        ) : (
          <div className="bi-chart-wrap" onMouseLeave={hideTip}>
            <div className="ai-series-legend">
              {series.map((s) => (
                <span key={s.key} className="ai-series-legend-item">
                  <span className="ai-legend-dot" style={{ background: s.color }} />
                  {s.label}
                </span>
              ))}
            </div>

            <div style={{ width: '100%', overflowX: 'auto' }}>
              <svg viewBox={`0 0 ${width} ${height}`} style={{ display: 'block', width: '100%', minWidth: 420, height: 'auto' }}>
                {ticks.map((ratio) => {
                  const yPos = pad.top + plotH - ratio * plotH
                  const val = minVal + ratio * span
                  return (
                    <g key={ratio}>
                      <line x1={pad.left} y1={yPos} x2={width - pad.right} y2={yPos} stroke="#E5ECF5" strokeDasharray="4 4" />
                      <text x={pad.left - 8} y={yPos + 4} textAnchor="end" fontSize="11" fill="#718096">
                        {compactVal(val, unit)}
                      </text>
                    </g>
                  )
                })}

                {minVal < 0 && (
                  <line x1={pad.left} y1={zeroY} x2={width - pad.right} y2={zeroY} stroke="#CBD5E1" strokeWidth="1.2" />
                )}

                {data.map((d, idx) => {
                  const centerX = pad.left + ((idx + 0.5) / data.length) * plotW
                  const singleW = Math.max(10, (groupW - 6 * (series.length - 1)) / Math.max(1, series.length))
                  const startX = centerX - (singleW * series.length + 6 * (series.length - 1)) / 2
                  const isActive = tip?.activeIdx === idx

                  return (
                    <g
                      key={String(d[xKey]) + idx}
                      style={{ cursor: 'pointer' }}
                      onMouseMove={(e) =>
                        showTip(
                          e,
                          String(d.fullLabel || d[xKey]),
                          series.map((s) => ({
                            label: s.label,
                            value: formatVal(d[s.key], s.unit || unit),
                            color: s.color,
                          })),
                          idx
                        )
                      }
                    >
                      {series.map((s, sIdx) => {
                        const val = Number(d[s.key] || 0)
                        const yVal = getY(val)
                        const barH = Math.max(3, Math.abs(zeroY - yVal))
                        const barY = val >= 0 ? yVal : zeroY
                        return (
                          <rect
                            key={s.key}
                            x={startX + sIdx * (singleW + 6)}
                            y={barY}
                            width={singleW}
                            height={barH}
                            rx="5"
                            fill={s.color}
                            opacity={isActive ? 1 : 0.88}
                          />
                        )
                      })}
                      <text x={centerX} y={pad.top + plotH + 20} textAnchor="middle" fontSize="11" fill="#718096">
                        {String(d[xKey]).slice(0, 14)}
                      </text>
                    </g>
                  )
                })}
              </svg>
            </div>
            <TooltipBox tip={tip} />
          </div>
        )}
      </div>
    </div>
  )
}

const DONUT_COLORS = ['#3978F6', '#4D8DFF', '#172B4D', '#10B981', '#60A5FA', '#64748B']

export function InteractiveDonutChart({
  title,
  subtitle = '',
  items = [],
  unit = 'MT',
  emptyText = 'No data available for this period.',
  onItemClick,
}) {
  const { tip, showTip, hideTip } = useChartTooltip()
  const slices = items
    .map((item, idx) => ({
      ...item,
      value: Math.max(0, Number(item.value || 0)),
      color: item.color || DONUT_COLORS[idx % DONUT_COLORS.length],
    }))
    .filter((s) => s.value > 0)

  const total = slices.reduce((acc, s) => acc + s.value, 0)
  const cx = 120
  const cy = 110
  const outerR = 88
  const innerR = 52

  const { arcs } = slices.reduce(
    (acc, slice) => {
      const frac = total > 0 ? slice.value / total : 0
      const sweep = frac * Math.PI * 2
      const startAngle = acc.angle
      const endAngle = startAngle + sweep

      if (slices.length === 1) {
        acc.arcs.push({ ...slice, frac, isFullCircle: true })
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
        ...slice,
        frac,
        isFullCircle: false,
        d: `M ${x1} ${y1} A ${outerR} ${outerR} 0 ${largeArc} 1 ${x2} ${y2} L ${ix1} ${iy1} A ${innerR} ${innerR} 0 ${largeArc} 0 ${ix2} ${iy2} Z`,
      })
      acc.angle = endAngle
      return acc
    },
    { angle: -Math.PI / 2, arcs: [] }
  )

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h3 className="card-title">{title}</h3>
          {subtitle && <div className="ai-chart-subtitle">{subtitle}</div>}
        </div>
      </div>
      <div className="card-body">
        {total <= 0 ? (
          <div className="empty-state">{emptyText}</div>
        ) : (
          <div className="bi-chart-wrap" onMouseLeave={hideTip}>
            <div className="ai-pie-layout">
              <svg viewBox="0 0 240 220" style={{ width: '210px', height: '195px', flexShrink: 0 }}>
                {arcs.map((arc) =>
                  arc.isFullCircle ? (
                    <circle
                      key={arc.label}
                      cx={cx}
                      cy={cy}
                      r={(outerR + innerR) / 2}
                      fill="none"
                      stroke={arc.color}
                      strokeWidth={outerR - innerR}
                      className="ai-chart-clickable"
                      onMouseMove={(e) =>
                        showTip(e, arc.label, [{ label: 'Value (100%)', value: formatVal(arc.value, unit), color: arc.color }])
                      }
                      onClick={() => onItemClick?.(arc)}
                    />
                  ) : (
                    <path
                      key={arc.label}
                      d={arc.d}
                      fill={arc.color}
                      stroke="#FFFFFF"
                      strokeWidth="2"
                      className="ai-chart-clickable"
                      onMouseMove={(e) =>
                        showTip(e, arc.label, [
                          {
                            label: `${(arc.frac * 100).toFixed(1)}%`,
                            value: formatVal(arc.value, unit),
                            color: arc.color,
                          },
                        ])
                      }
                      onClick={() => onItemClick?.(arc)}
                    />
                  )
                )}
                <text x={cx} y={cy - 4} textAnchor="middle" fill="#718096" fontSize="11" fontWeight="600">
                  TOTAL
                </text>
                <text x={cx} y={cy + 15} textAnchor="middle" fill="#172B4D" fontSize="13.5" fontWeight="700">
                  {compactVal(total, unit)}
                </text>
              </svg>

              <div className="ai-pie-legend">
                {arcs.map((arc) => (
                  <button
                    key={arc.label}
                    type="button"
                    className="ai-pie-legend-row"
                    onClick={() => onItemClick?.(arc)}
                  >
                    <span className="ai-legend-dot" style={{ background: arc.color }} />
                    <span className="ai-pie-legend-label">{arc.label}</span>
                    <span className="ai-pie-legend-val tabular">
                      {formatVal(arc.value, unit)} ({(arc.frac * 100).toFixed(1)}%)
                    </span>
                  </button>
                ))}
              </div>
            </div>
            <TooltipBox tip={tip} />
          </div>
        )}
      </div>
    </div>
  )
}
