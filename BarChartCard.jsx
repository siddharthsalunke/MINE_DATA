export function BarChartCard({ title, items, formatValue, emptyText = 'No records yet.', onItemClick }) {
  const maxVal = Math.max(...items.map((item) => Number(item.value || 0)), 0)

  return (
    <div className="card">
      <div className="card-header">
        <h3 className="card-title">{title}</h3>
      </div>
      <div className="card-body">
        {items.length === 0 ? (
          <div className="empty-state">{emptyText}</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {items.map((item) => {
              const val = Number(item.value || 0)
              const pct = maxVal > 0 ? Math.max((val / maxVal) * 100, val > 0 ? 3 : 0) : 0
              const clickable = Boolean(item.onClick || onItemClick)
              const content = (
                <>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '13px',
                      gap: '8px',
                    }}
                  >
                    <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                      {item.label}
                    </span>
                    <span className="tabular" style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
                      {formatValue ? formatValue(val) : val}
                      {item.sub ? ` (${item.sub})` : ''}
                    </span>
                  </div>
                  <div
                    style={{
                      height: '10px',
                      width: '100%',
                      background: 'var(--bg-secondary)',
                      borderRadius: '999px',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        height: '100%',
                        width: `${pct}%`,
                        background: item.color || 'var(--accent)',
                        borderRadius: '999px',
                        transition: 'width 0.25s ease',
                      }}
                    />
                  </div>
                </>
              )

              if (clickable) {
                return (
                  <button
                    key={item.label}
                    type="button"
                    className="bar-chart-row-btn"
                    onClick={() => (item.onClick ? item.onClick(item) : onItemClick(item))}
                  >
                    {content}
                  </button>
                )
              }

              return (
                <div key={item.label} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {content}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
