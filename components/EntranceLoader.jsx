import './EntranceLoader.css'

function TruckWheel({ cx, cy }) {
  return (
    <g transform={`translate(${cx}, ${cy})`}>
      {/* Outer rubber tire */}
      <circle r="20" fill="#0F172A" stroke="#1E293B" strokeWidth="1.5" />
      <circle r="16.5" fill="#1E293B" />

      {/* Rotating rim + lug assembly */}
      <g className="truck-wheel-spin">
        <circle r="12.5" fill="#CBD5E1" stroke="#94A3B8" strokeWidth="1.2" />
        <circle r="9.5" fill="#E2E8F0" />
        <circle r="4.8" fill="#334155" />

        {/* Lug / spoke markers for clear clockwise rotation */}
        <circle cx="0" cy="-7" r="1.35" fill="#475569" />
        <circle cx="6.06" cy="-3.5" r="1.35" fill="#475569" />
        <circle cx="6.06" cy="3.5" r="1.35" fill="#475569" />
        <circle cx="0" cy="7" r="1.35" fill="#475569" />
        <circle cx="-6.06" cy="3.5" r="1.35" fill="#475569" />
        <circle cx="-6.06" cy="-3.5" r="1.35" fill="#475569" />

        {/* Hub highlight bar */}
        <rect x="-1.1" y="-4" width="2.2" height="8" rx="1" fill="#94A3B8" opacity="0.65" />
      </g>
    </g>
  )
}

function TataSignaTruckSvg() {
  return (
    <svg
      viewBox="0 0 360 165"
      className="entrance-truck-svg"
      role="img"
      aria-label="TATA SIGNA 4832.TK 10x2 and 10x4 dump truck"
    >
      <defs>
        <linearGradient id="truckCabGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="72%" stopColor="#F1F5F9" />
          <stop offset="100%" stopColor="#DCE4EE" />
        </linearGradient>

        <linearGradient id="truckBodyGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#E5EAF1" />
          <stop offset="100%" stopColor="#CBD5E1" />
        </linearGradient>

        <linearGradient id="cargoHeapGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>

        <linearGradient id="cabGlassGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1E293B" />
          <stop offset="100%" stopColor="#0F172A" />
        </linearGradient>

        <linearGradient id="headlightBeam" x1="0" y1="0.5" x2="1" y2="0.5">
          <stop offset="0%" stopColor="#60A5FA" stopOpacity="0.48" />
          <stop offset="45%" stopColor="#3978F6" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#3978F6" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Soft ground shadow under truck */}
      <ellipse cx="164" cy="150" rx="142" ry="6" fill="#040B1A" opacity="0.65" />

      {/* Electric-blue headlight beam ahead of cabin */}
      <polygon points="303,103 360,88 360,136 303,115" fill="url(#headlightBeam)" />

      {/* Subtle exhaust puffs behind truck */}
      <circle cx="10" cy="116" r="5" fill="#94A3B8" className="truck-dust-1" />
      <circle cx="2" cy="112" r="7" fill="#64748B" className="truck-dust-2" />

      {/* Main sprung truck body + cabin */}
      <g className="truck-body-bounce">
        {/* Golden-yellow quarry boulder/gravel load */}
        <path
          d="M 28 50 Q 52 28, 84 25 Q 116 18, 148 24 Q 178 27, 196 49 Z"
          fill="url(#cargoHeapGrad)"
        />
        {/* Cargo texture flecks */}
        <circle cx="62" cy="39" r="2.2" fill="#B45309" opacity="0.7" />
        <circle cx="84" cy="33" r="2.8" fill="#FDE68A" opacity="0.65" />
        <circle cx="108" cy="30" r="2.4" fill="#B45309" opacity="0.75" />
        <circle cx="128" cy="38" r="2.1" fill="#FDE68A" opacity="0.6" />
        <circle cx="146" cy="32" r="2.6" fill="#B45309" opacity="0.7" />
        <circle cx="168" cy="39" r="2.2" fill="#92400E" opacity="0.65" />
        <circle cx="48" cy="44" r="1.9" fill="#92400E" opacity="0.6" />

        {/* Grey Dump Body (Tipper Bed) */}
        <rect
          x="22"
          y="48"
          width="178"
          height="55"
          rx="2.5"
          fill="url(#truckBodyGrad)"
          stroke="#94A3B8"
          strokeWidth="1.2"
        />

        {/* Tipper canopy / front headboard */}
        <path
          d="M 186 48 L 210 38 L 212 45 L 200 52 Z"
          fill="#CBD5E1"
          stroke="#94A3B8"
          strokeWidth="1"
        />

        {/* Top & bottom structural rails of dump body */}
        <rect x="21" y="47" width="180" height="5.5" rx="1.5" fill="#CBD5E1" />
        <rect x="21" y="96" width="180" height="7" rx="1.5" fill="#94A3B8" />

        {/* Vertical dump body ribs (8 ribs matching reference) */}
        <rect x="34" y="53" width="6" height="43" rx="1" fill="#CBD5E1" />
        <rect x="55" y="53" width="6" height="43" rx="1" fill="#CBD5E1" />
        <rect x="76" y="53" width="6" height="43" rx="1" fill="#CBD5E1" />
        <rect x="97" y="53" width="6" height="43" rx="1" fill="#CBD5E1" />
        <rect x="118" y="53" width="6" height="43" rx="1" fill="#CBD5E1" />
        <rect x="139" y="53" width="6" height="43" rx="1" fill="#CBD5E1" />
        <rect x="160" y="53" width="6" height="43" rx="1" fill="#CBD5E1" />
        <rect x="181" y="53" width="6" height="43" rx="1" fill="#CBD5E1" />

        {/* Yellow safety detailing along dump body lower sill */}
        <rect x="24" y="98.5" width="174" height="2.8" rx="1" fill="#FBBF24" />
        <rect x="22" y="90" width="4" height="5" rx="1" fill="#F59E0B" />

        {/* Dark Charcoal Chassis Frame */}
        <rect x="24" y="103" width="272" height="14" rx="2" fill="#1E293B" />
        <rect x="24" y="103" width="272" height="3" fill="#334155" />

        {/* Fuel Tank & Air Reservoir between rear tandem and front wheel */}
        <rect x="150" y="109" width="54" height="17" rx="3" fill="#334155" stroke="#475569" strokeWidth="1" />
        <rect x="159" y="109" width="3" height="17" fill="#64748B" />
        <rect x="192" y="109" width="3" height="17" fill="#64748B" />
        <rect x="166" y="116" width="22" height="2.5" rx="1" fill="#FBBF24" />

        {/* Rear Tandem Mudguard Arch */}
        <path
          d="M 34 114 Q 40 100, 64 100 L 114 100 Q 138 100, 144 114 L 138 117 Q 132 106, 114 106 L 64 106 Q 46 106, 40 117 Z"
          fill="#0F172A"
        />

        {/* TATA SIGNA White Cabin (Right Side) */}
        <path
          d="M 212 46 L 278 46 Q 288 46, 293 56 L 301 80 Q 304 86, 304 94 L 304 117 L 212 117 Z"
          fill="url(#truckCabGrad)"
          stroke="#CBD5E1"
          strokeWidth="1.2"
        />

        {/* Cab Roof Visor & Yellow Roof Marker */}
        <path d="M 274 46 L 292 43 L 294 49 L 278 49 Z" fill="#CBD5E1" />
        <rect x="252" y="42.5" width="9" height="3.5" rx="1.5" fill="#FBBF24" />

        {/* Cab Windows (Rear Quarter + Main Side Window + Windshield Edge) */}
        <rect x="218" y="54" width="12" height="24" rx="2" fill="url(#cabGlassGrad)" />
        <path
          d="M 235 54 L 274 54 L 284 78 L 235 78 Z"
          fill="url(#cabGlassGrad)"
        />
        <path
          d="M 282 54 L 289 54 L 297 78 L 289 78 Z"
          fill="url(#cabGlassGrad)"
        />

        {/* Crisp electric-blue window reflections */}
        <line x1="242" y1="74" x2="256" y2="57" stroke="#60A5FA" strokeWidth="2" strokeLinecap="round" opacity="0.45" />
        <line x1="252" y1="74" x2="262" y2="62" stroke="#BAE6FD" strokeWidth="1.4" strokeLinecap="round" opacity="0.35" />

        {/* Side Mirror */}
        <line x1="274" y1="58" x2="281" y2="58" stroke="#334155" strokeWidth="2" />
        <rect x="279" y="52" width="5.5" height="14" rx="2" fill="#1E293B" stroke="#475569" strokeWidth="0.8" />

        {/* Cabin Door Seam & Handle */}
        <path
          d="M 234 52 L 234 112 L 284 112 L 284 82"
          fill="none"
          stroke="#CBD5E1"
          strokeWidth="1.2"
        />
        <rect x="240" y="84" width="8" height="2.6" rx="1.3" fill="#475569" />

        {/* Yellow Detailing on TATA SIGNA Cabin */}
        <rect x="213" y="88" width="70" height="3.8" rx="1" fill="#FBBF24" />
        <rect x="286" y="88" width="16" height="3.8" rx="1" fill="#F59E0B" />

        {/* Front Grille */}
        <rect x="296" y="82" width="8" height="16" rx="1.5" fill="#1E293B" />
        <line x1="297" y1="86" x2="303" y2="86" stroke="#64748B" strokeWidth="1.2" />
        <line x1="297" y1="90" x2="303" y2="90" stroke="#64748B" strokeWidth="1.2" />
        <line x1="297" y1="94" x2="303" y2="94" stroke="#64748B" strokeWidth="1.2" />

        {/* Heavy-Duty Bumper + Headlight + Yellow Indicator */}
        <rect x="286" y="101" width="20" height="15" rx="2.5" fill="#CBD5E1" stroke="#94A3B8" strokeWidth="1" />
        <rect x="298" y="103" width="7" height="5" rx="1.5" fill="#E0F2FE" />
        <rect x="299" y="109.5" width="5.5" height="3.5" rx="1" fill="#FBBF24" />

        {/* Front Steer Wheel Arch */}
        <path
          d="M 234 117 Q 241 99, 264 99 Q 287 99, 294 117 L 287 119 Q 281 105, 264 105 Q 247 105, 241 119 Z"
          fill="#0F172A"
        />
      </g>

      {/* 10x2 & 10x4 Axles: 2 Rear Tandem Wheels + 1 Front Steer Wheel */}
      <TruckWheel cx={64} cy={128} />
      <TruckWheel cx={114} cy={128} />
      <TruckWheel cx={264} cy={128} />
    </svg>
  )
}

export function EntranceLoader({ progress = 0, exiting = false }) {
  const clampedProgress = Math.max(6, Math.min(100, Math.round(progress)))

  return (
    <div
      className={`entrance-loader ${exiting ? 'is-exiting' : ''}`}
      role="status"
      aria-live="polite"
      aria-label="Verifying session"
    >
      {/* Subtle industrial engineering grid */}
      <div className="entrance-grid-bg" aria-hidden="true" />

      {/* Electric-blue quarry horizon glow & mountain ridge */}
      <div className="entrance-horizon-glow" aria-hidden="true" />
      <svg
        className="entrance-quarry-mountains"
        viewBox="0 0 1440 180"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="entMtnBack" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1E3A66" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#081329" stopOpacity="0.95" />
          </linearGradient>
          <linearGradient id="entMtnFront" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#13264A" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#060E1F" stopOpacity="1" />
          </linearGradient>
        </defs>
        <path
          d="M0 180 L0 124 L110 74 L230 118 L380 48 L520 110 L690 36 L860 106 L1020 52 L1190 112 L1330 66 L1440 104 L1440 180 Z"
          fill="url(#entMtnBack)"
        />
        <path
          d="M110 74 L170 96 M380 48 L452 80 M690 36 L776 72 M1020 52 L1105 82"
          stroke="#4D8DFF"
          strokeWidth="1.6"
          strokeOpacity="0.45"
          strokeLinecap="round"
        />
        <path
          d="M0 180 L0 144 L160 112 L310 148 L480 96 L650 146 L840 98 L1010 144 L1210 102 L1440 138 L1440 180 Z"
          fill="url(#entMtnFront)"
        />
      </svg>

      {/* Main Centered Loading Composition */}
      <div className="entrance-center">
        <div className="entrance-brand-pill">
          <span className="entrance-brand-dot" />
          <span>O2BIZZ &bull; MINE DATA</span>
        </div>

        {/* Driving Track Stage */}
        <div className="entrance-stage">
          <div className="entrance-truck-runner">
            <TataSignaTruckSvg />
          </div>

          {/* Glowing Electric-Blue Haul Road */}
          <div className="entrance-road">
            <div className="entrance-road-line" />
            <div className="entrance-road-dashes" />
          </div>
        </div>

        {/* Prominent Required Text */}
        <div className="entrance-status-block">
          <div className="entrance-verifying-text">VERIFYING SESSION...</div>

          {/* Smooth Animated Progress Bar */}
          <div className="entrance-progress-track" aria-hidden="true">
            <div
              className="entrance-progress-fill"
              style={{ width: `${clampedProgress}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
