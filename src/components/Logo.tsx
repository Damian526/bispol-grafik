/**
 * Logo Bispol: pierścień podzielony na trzy zmiany (06–14, 14–22, 22–06)
 * w kolorach używanych w całej aplikacji, ze wskazówkami zegara pośrodku.
 */
export function LogoMark({ size = 36 }: { size?: number }) {
  const radius = 13;
  const circumference = 2 * Math.PI * radius;
  const arc = circumference / 3 - 3.4; // trzy łuki z odstępami
  const shifts = ["#fbbf24", "#38bdf8", "#a78bfa"];

  return (
    <svg width={size} height={size} viewBox="0 0 48 48" role="img" aria-label="Bispol" className="logo-mark">
      <defs>
        <linearGradient id="logo-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#262d3f" />
          <stop offset="1" stopColor="#12151c" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="46" height="46" rx="13" fill="url(#logo-bg)" stroke="#3b4459" strokeWidth="1.5" />
      {shifts.map((color, i) => (
        <circle
          key={color}
          cx="24"
          cy="24"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={`${arc} ${circumference - arc}`}
          transform={`rotate(${-90 + i * 120 + 6} 24 24)`}
        />
      ))}
      <path d="M24 24 V15.5 M24 24 L29.5 27.5" stroke="#f8fafc" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      <circle cx="24" cy="24" r="2.3" fill="#f8fafc" />
    </svg>
  );
}

export function Logo() {
  return (
    <div className="logo">
      <LogoMark />
      <div className="logo-text">
        <span className="logo-name">Bispol</span>
        <span className="logo-tagline">GRAFIK ZMIAN</span>
      </div>
    </div>
  );
}
