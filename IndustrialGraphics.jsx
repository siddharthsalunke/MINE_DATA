export function QuarryPlantIllustration({ className = '' }) {
  return (
    <svg
      viewBox="0 0 360 120"
      className={className}
      role="img"
      aria-label="Quarry, excavator, dump truck, and crusher plant illustration"
      style={{ width: '320px', maxWidth: '100%', height: 'auto', display: 'block' }}
    >
      <defs>
        <linearGradient id="quarrySky" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#EAF1FF" />
          <stop offset="100%" stopColor="#DCE8FF" />
        </linearGradient>
        <linearGradient id="quarryBlue" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#4D8DFF" />
          <stop offset="100%" stopColor="#3978F6" />
        </linearGradient>
      </defs>

      {/* Soft backdrop */}
      <rect x="4" y="6" width="352" height="108" rx="16" fill="url(#quarrySky)" />

      {/* Quarry mountain silhouettes */}
      <path d="M22 96 L74 34 L120 74 L162 28 L224 96 Z" fill="#FFFFFF" stroke="#D3E0F2" strokeWidth="1.5" />
      <path d="M74 34 L94 64 L76 72 L58 60 Z" fill="#EAF1FF" />
      <path d="M162 28 L184 58 L164 68 L142 54 Z" fill="#EAF1FF" />

      {/* Crusher plant & conveyor */}
      <rect x="234" y="48" width="52" height="48" rx="6" fill="#FFFFFF" stroke="#3978F6" strokeWidth="1.8" />
      <polygon points="230,48 290,48 278,34 242,34" fill="url(#quarryBlue)" />
      <rect x="246" y="60" width="28" height="14" rx="3" fill="#EAF1FF" />
      <line x1="200" y1="76" x2="238" y2="54" stroke="#172B4D" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="200" cy="76" r="4" fill="#3978F6" />
      <circle cx="238" cy="54" r="4" fill="#3978F6" />

      {/* Aggregate stockpile */}
      <path d="M294 96 L316 70 L338 96 Z" fill="url(#quarryBlue)" opacity="0.9" />
      <path d="M282 96 L298 78 L314 96 Z" fill="#172B4D" opacity="0.85" />

      {/* Dump truck */}
      <rect x="116" y="70" width="38" height="18" rx="4" fill="url(#quarryBlue)" />
      <rect x="156" y="74" width="18" height="14" rx="3" fill="#FFFFFF" stroke="#172B4D" strokeWidth="1.6" />
      <rect x="160" y="77" width="10" height="6" rx="1.5" fill="#EAF1FF" />
      <circle cx="126" cy="91" r="6" fill="#172B4D" />
      <circle cx="126" cy="91" r="2.4" fill="#FFFFFF" />
      <circle cx="164" cy="91" r="6" fill="#172B4D" />
      <circle cx="164" cy="91" r="2.4" fill="#FFFFFF" />

      {/* Excavator */}
      <rect x="52" y="78" width="28" height="10" rx="5" fill="#172B4D" />
      <rect x="58" y="66" width="18" height="12" rx="3" fill="#FFFFFF" stroke="#3978F6" strokeWidth="1.6" />
      <path d="M76 70 L94 56 L104 68" fill="none" stroke="#3978F6" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M102 68 L108 75 L98 76 Z" fill="#172B4D" />

      {/* Ground line */}
      <line x1="20" y1="97" x2="340" y2="97" stroke="#C5D6F0" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}
