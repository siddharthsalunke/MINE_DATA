export function QuarryPlantIllustration({ className = '' }) {
  return null
}

export function SidebarMountainGraphic({ className = '' }) {
  return (
    <div className={`sidebar-mountain-wrap ${className}`} aria-hidden="true">
      <svg
        viewBox="0 0 268 72"
        preserveAspectRatio="none"
        className="sidebar-mountain-svg"
      >
        <defs>
          <linearGradient id="mtnGlow" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4D8DFF" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#EAF1FF" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="mtnBack" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#4D8DFF" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#3978F6" stopOpacity="0.78" />
          </linearGradient>
          <linearGradient id="mtnMid" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3978F6" />
            <stop offset="100%" stopColor="#1E3A66" />
          </linearGradient>
          <linearGradient id="mtnFront" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1E3A66" />
            <stop offset="100%" stopColor="#172B4D" />
          </linearGradient>
          <filter id="mtnPeakGlow" x="-10%" y="-20%" width="120%" height="140%">
            <feGaussianBlur stdDeviation="2.2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Soft electric-blue horizon glow */}
        <rect x="0" y="0" width="268" height="72" fill="url(#mtnGlow)" />

        {/* Back electric-blue mountain range */}
        <path
          d="M0 72 L0 46 L36 22 L72 44 L116 14 L158 42 L202 18 L242 38 L268 28 L268 72 Z"
          fill="url(#mtnBack)"
        />

        {/* Glowing electric-blue ridge highlights */}
        <path
          d="M36 22 L54 33 M116 14 L138 29 M202 18 L222 29"
          stroke="#8BB4FF"
          strokeWidth="1.6"
          strokeLinecap="round"
          filter="url(#mtnPeakGlow)"
        />

        {/* Mid layered peaks */}
        <path
          d="M0 72 L0 54 L28 36 L64 56 L98 28 L142 54 L182 30 L224 52 L268 38 L268 72 Z"
          fill="url(#mtnMid)"
        />

        {/* Foreground deep-navy industrial peaks */}
        <path
          d="M0 72 L0 60 L44 46 L86 62 L134 40 L176 60 L218 44 L268 56 L268 72 Z"
          fill="url(#mtnFront)"
        />
      </svg>
    </div>
  )
}
