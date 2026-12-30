import { useRef, useState } from 'react'
import { Download, FileSpreadsheet, Info } from 'lucide-react'
import { formatInr, formatMt, formatNum } from '../utils/formatters'

const CHART_TYPES = [
  { key: 'line', label: 'Line' },
  { key: 'bar', label: 'Bar' },
  { key: 'area', label: 'Area' },
  { key: 'pie', label: 'Donut' },
]

const PIE_COLORS = ['#3978F6', '#4D8DFF', '#172B4D', '#10B981', '#60A5FA', '#64748B']

function formatMetric(value, unit) {
  const num = Number(value || 0)
  if (unit === 'INR') return formatInr(num)
  if (unit === 'MT') return formatMt(num)
  return formatNum(num, 2)
}

function compactMetric(value, unit) {
  const num = Number(value || 0)
  const abs = Math.abs(num)
  const prefix = unit === 'INR' ? '₹' : ''
  const suffix = unit === 'MT' ? ' MT' : ''
  if (abs >= 10_000_000) return `${prefix}${(num / 10_000_000).toFixed(1)}Cr${suffix}`
  if (abs >= 100_000) return `${prefix}${(num / 100_000).toFixed(1)}L${suffix}`
  if (abs >= 1_000) return `${prefix}${(num / 1_000).toFixed(1)}k${suffix}`
  return `${prefix}${Math.round(num)}${suffix}`
}

function downloadChartCsv(config) {
  if (!config?.data?.length) return
  const headers = [config.xKey, ...config.series.map((s) => s.key)]
  const lines = [
    headers.join(','),
    ...config.data.map((row) =>
      headers
        .map((h) => {
          const val = String(row[h] ?? '')
          return val.includes(',') ? `"${val.replace(/"/g, '""')}"` : val
        })
        .join(',')
    ),
  ]
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${config.id || 'chart'}.csv`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

function downloadChartSvg(svgRef, filename) {
  if (!svgRef.current) return
  const serializer = new XMLSerializer()
  const source = serializer.serializeToString(svgRef.current)
  const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${filename || 'chart'}.svg`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

function PieDonutChart({ config, svgRef, onHover, onLeave, onPointClick }) {
  const primary = config.series[0]
  if (!primary) return null
  const slices = config.data
    .map((row, i) => ({
      label: String(row[config.xKey] || `Item ${i + 1}`),
      value: Math.max(0, Number(row[primary.key] || 0)),
      color: PIE_COLORS[i % PIE_COLORS.length],
      row,
    }))
    .filter((s) => s.value > 0)

  const total = slices.reduce((acc, s) => acc + s.value, 0)
  if (total <= 0) {
    return <div className="empty-state">{config.emptyReason}</div>
  }

  const cx = 170
  const cy = 140
  const outerR = 102
  const innerR = 58

  const { arcs } = slices.reduce(
    (acc, slice) => {
      const frac = slice.value / total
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

      const d = [
        `M ${x1} ${y1}`,
        `A ${outerR} ${outerR} 0 ${largeArc} 1 ${x2} ${y2}`,
        `L ${ix1} ${iy1}`,
        `A ${innerR} ${innerR} 0 ${largeArc} 0 ${ix2} ${iy2}`,
        'Z',
      ].join(' ')

      acc.arcs.push({ ...slice, frac, d, isFullCircle: false })
      acc.angle = endAngle
      return acc
    },
    { angle: -Math.PI / 2, arcs: [] }
  )

  return (
    <div className="ai-pie-layout">
      <svg
        ref={svgRef}
        viewBox="0 0 340 280"
        className="ai-pie-svg"
        role="img"
        aria-label={config.title}
      >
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
                onHover(e, arc.label, [{ label: primary.label, value: formatMetric(arc.value, primary.unit || config.unit), color: arc.color }])
              }
              onMouseLeave={onLeave}
              onClick={() => onPointClick?.(config, arc.row)}
            />
          ) : (
            <path
              key={arc.label}
              d={arc.d}
              fill={arc.color}
              stroke="#FFFFFF"
              strokeWidth="2"
              className="ai-chart-clickable ai-pie-slice"
              onMouseMove={(e) =>
                onHover(e, arc.label, [
                  {
                    label: `${primary.label} (${(arc.frac * 100).toFixed(1)}%)`,
                    value: formatMetric(arc.value, primary.unit || config.unit),
                    color: arc.color,
                  },
                ])
              }
              onMouseLeave={onLeave}
              onClick={() => onPointClick?.(config, arc.row)}
            />
          )
        )}
        <text x={cx} y={cy - 4} textAnchor="middle" fill="#718096" fontSize="11" fontWeight="600">
          TOTAL
        </text>
        <text x={cx} y={cy + 16} textAnchor="middle" fill="#172B4D" fontSize="14" fontWeight="700">
          {compactMetric(total, primary.unit || config.unit)}
        </text>
      </svg>

      <div className="ai-pie-legend">
        {arcs.map((arc) => (
          <button
            key={arc.label}
            type="button"
            className="ai-pie-legend-row"
            onClick={() => onPointClick?.(config, arc.row)}
          >
            <span className="ai-legend-dot" style={{ background: arc.color }} />
            <span className="ai-pie-legend-label">{arc.label}</span>
            <span className="ai-pie-legend-val tabular">
              {formatMetric(arc.value, primary.unit || config.unit)} ({(arc.frac * 100).toFixed(1)}%)
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}

function CartesianChart({ config, chartType, svgRef, onHover, onLeave, onPointClick }) {
  const width = 760
  const height = 280
  const pad = { left: 68, right: 28, top: 24, bottom: 48 }
  const plotW = width - pad.left - pad.right
  const plotH = height - pad.top - pad.bottom

  const data = config.data
  const series = config.series
  const n = data.length
  if (!n || !series.length) return null

  // Support dual-scale normalization if two series have different units (e.g. INR and MT)
  const units = [...new Set(series.map((s) => s.unit || config.unit))]
  const multiScale = units.length > 1 && chartType !== 'bar'

  const seriesBounds = series.map((s) => {
    const vals = data.map((d) => Number(d[s.key] || 0))
    return {
      key: s.key,
      min: Math.min(0, ...vals),
      max: Math.max(1, ...vals),
    }
  })

  const globalMin = Math.min(0, ...seriesBounds.map((b) => b.min))
  const globalMax = Math.max(1, ...seriesBounds.map((b) => b.max))

  const getY = (val, sIdx) => {
    const min = multiScale ? seriesBounds[sIdx].min : globalMin
    const max = multiScale ? seriesBounds[sIdx].max : globalMax
    const span = max - min || 1
    return pad.top + plotH - ((val - min) / span) * plotH
  }

  const getX = (index) => {
    if (n === 1) return pad.left + plotW / 2
    return pad.left + (index / (n - 1)) * plotW
  }

  const barGroupWidth = n > 0 ? Math.min(54, (plotW / n) * 0.72) : 24
  const getBarCenterX = (index) => pad.left + ((index + 0.5) / n) * plotW

  const labelStep = Math.max(1, Math.ceil(n / 7))
  const yTicks = [0, 0.25, 0.5, 0.75, 1]
  const zeroY = getY(0, 0)

  const handleRowHover = (e, row) => {
    onHover(
      e,
      String(row[config.xKey] || ''),
      series.map((s) => ({
        label: s.label,
        value: formatMetric(row[s.key], s.unit || config.unit),
        color: s.color,
      }))
    )
  }

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${width} ${height}`}
      className="ai-cartesian-svg"
      role="img"
      aria-label={config.title}
    >
      <defs>
        {series.map((s) => (
          <linearGradient key={s.key} id={`grad-${config.id}-${s.key}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={s.color} stopOpacity="0.42" />
            <stop offset="100%" stopColor={s.color} stopOpacity="0.02" />
          </linearGradient>
        ))}
      </defs>

      {yTicks.map((ratio) => {
        const yPos = pad.top + plotH - ratio * plotH
        const tickVal = globalMin + ratio * (globalMax - globalMin)
        return (
          <g key={ratio}>
            <line
              x1={pad.left}
              y1={yPos}
              x2={width - pad.right}
              y2={yPos}
              stroke="#E5ECF5"
              strokeDasharray="4 4"
            />
            <text x={pad.left - 8} y={yPos + 4} textAnchor="end" fontSize="11" fill="#718096">
              {compactMetric(tickVal, series[0]?.unit || config.unit)}
            </text>
          </g>
        )
      })}

      {(chartType === 'bar' || chartType === 'stock') &&
        data.map((row, idx) => {
          const barSeries =
            chartType === 'stock'
              ? series.filter((s) => s.key !== 'stock_balance_delta_mt')
              : series
          const singleBarW = Math.max(6, (barGroupWidth - 4 * (barSeries.length - 1)) / Math.max(1, barSeries.length))
          const groupStartX = getBarCenterX(idx) - (singleBarW * barSeries.length + 4 * (barSeries.length - 1)) / 2

          return (
            <g
              key={String(row[config.xKey]) + idx}
              className="ai-chart-clickable"
              onMouseMove={(e) => handleRowHover(e, row)}
              onMouseLeave={onLeave}
              onClick={() => onPointClick?.(config, row)}
            >
              {barSeries.map((s, sIdx) => {
                const val = Number(row[s.key] || 0)
                const yVal = getY(val, sIdx)
                const barH = Math.max(2, Math.abs(zeroY - yVal))
                const barY = val >= 0 ? yVal : zeroY
                return (
                  <rect
                    key={s.key}
                    x={groupStartX + sIdx * (singleBarW + 4)}
                    y={barY}
                    width={singleBarW}
                    height={barH}
                    rx="3"
                    fill={s.color}
                    opacity="0.9"
                  />
                )
              })}
            </g>
          )
        })}

      {(chartType === 'line' || chartType === 'area' || chartType === 'stock') &&
        series.map((s, sIdx) => {
          if (chartType === 'stock' && s.key !== 'stock_balance_delta_mt') {
            return null
          }
          const pts = data.map((row, idx) => {
            const xCoord = chartType === 'stock' ? getBarCenterX(idx) : getX(idx)
            const yCoord = getY(Number(row[s.key] || 0), sIdx)
            return { x: xCoord, y: yCoord, row }
          })
          const lineD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')
          const areaD =
            pts.length > 0
              ? `${lineD} L ${pts[pts.length - 1].x} ${zeroY} L ${pts[0].x} ${zeroY} Z`
              : ''

          return (
            <g key={s.key}>
              {chartType === 'area' && areaD && (
                <path d={areaD} fill={`url(#grad-${config.id}-${s.key})`} />
              )}
              <path
                d={lineD}
                fill="none"
                stroke={s.color}
                strokeWidth="2.75"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {pts.map((p, idx) => (
                <circle
                  key={`${s.key}-${idx}`}
                  cx={p.x}
                  cy={p.y}
                  r="4.2"
                  fill={s.color}
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                  className="ai-chart-clickable"
                  onMouseMove={(e) => handleRowHover(e, p.row)}
                  onMouseLeave={onLeave}
                  onClick={() => onPointClick?.(config, p.row)}
                />
              ))}
            </g>
          )
        })}

      {data.map((row, idx) => {
        if (idx % labelStep !== 0 && idx !== n - 1) return null
        const xCoord = chartType === 'bar' || chartType === 'stock' ? getBarCenterX(idx) : getX(idx)
        const rawLabel = String(row[config.xKey] || '')
        const shortLabel = rawLabel.length > 14 ? `${rawLabel.slice(0, 12)}…` : rawLabel
        return (
          <text
            key={`${rawLabel}-${idx}`}
            x={xCoord}
            y={height - 14}
            textAnchor="middle"
            fontSize="11"
            fill="#B7C7DD"
          >
            {shortLabel}
          </text>
        )
      })}
    </svg>
  )
}

export function DynamicChartCard({ config, onPointClick, allowTypeSwitch = true }) {
  const [overrideType, setOverrideType] = useState(null)
  const [tooltip, setTooltip] = useState(null)
  const svgRef = useRef(null)
  const cardRef = useRef(null)

  const activeType = overrideType || config.chartType || 'bar'

  const handleHover = (event, title, items) => {
    if (!cardRef.current) return
    const rect = cardRef.current.getBoundingClientRect()
    setTooltip({
      x: Math.min(rect.width - 210, Math.max(12, event.clientX - rect.left + 12)),
      y: Math.max(12, event.clientY - rect.top - 12),
      title,
      items,
    })
  }

  return (
    <div ref={cardRef} className="card ai-chart-card">
      <div className="card-header">
        <div>
          <h3 className="card-title">{config.title}</h3>
          {config.subtitle && <div className="ai-chart-subtitle">{config.subtitle}</div>}
        </div>

        <div className="ai-chart-actions">
          {allowTypeSwitch && config.hasData && config.chartType !== 'stock' && (
            <div className="tabs" role="group" aria-label="Switch chart type">
              {CHART_TYPES.map((ct) => (
                <button
                  key={ct.key}
                  type="button"
                  className={`tab-btn ${activeType === ct.key ? 'active' : ''}`}
                  onClick={() => setOverrideType(ct.key)}
                >
                  {ct.label}
                </button>
              ))}
            </div>
          )}

          {config.hasData && (
            <>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                title="Export chart data as CSV"
                onClick={() => downloadChartCsv(config)}
              >
                <FileSpreadsheet size={13} /> CSV
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                title="Download chart image (SVG)"
                onClick={() => downloadChartSvg(svgRef, config.id)}
              >
                <Download size={13} /> SVG
              </button>
            </>
          )}
        </div>
      </div>

      <div className="card-body">
        {!config.hasData ? (
          <div className="empty-state ai-empty-box">
            <Info size={18} color="#48A0FF" />
            <span>{config.emptyReason || 'Insufficient data for this chart.'}</span>
          </div>
        ) : (
          <>
            {activeType !== 'pie' && (
              <div className="ai-series-legend">
                {config.series.map((s) => (
                  <span key={s.key} className="ai-series-legend-item">
                    <span className="ai-legend-dot" style={{ background: s.color }} />
                    {s.label}
                  </span>
                ))}
                <span className="ai-click-hint">Click any point/bar for details</span>
              </div>
            )}

            {activeType === 'pie' ? (
              <PieDonutChart
                config={config}
                svgRef={svgRef}
                onHover={handleHover}
                onLeave={() => setTooltip(null)}
                onPointClick={onPointClick}
              />
            ) : (
              <div style={{ width: '100%', overflowX: 'auto' }}>
                <CartesianChart
                  config={config}
                  chartType={activeType}
                  svgRef={svgRef}
                  onHover={handleHover}
                  onLeave={() => setTooltip(null)}
                  onPointClick={onPointClick}
                />
              </div>
            )}
          </>
        )}
      </div>

      {tooltip && (
        <div
          className="ai-chart-tooltip"
          style={{ left: `${tooltip.x}px`, top: `${tooltip.y}px` }}
        >
          <div className="ai-tooltip-title">{tooltip.title}</div>
          {tooltip.items.map((item) => (
            <div key={item.label} className="ai-tooltip-row">
              <span className="ai-legend-dot" style={{ background: item.color }} />
              <span>{item.label}:</span>
              <strong className="tabular">{item.value}</strong>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
