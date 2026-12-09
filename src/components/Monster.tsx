/**
 * Realistycznie wyglądająca twarz potwora rysowana w SVG (bez zewnętrznych obrazków):
 * plamista, zniekształcona skóra, zapadnięte przekrwione oczy, rozdarte usta z krzywymi zębami,
 * włosy opadające na twarz. Geometria jest deterministyczna (stałe ziarno losowania).
 */

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const r = seeded(666);
const f = (n: number) => n.toFixed(1);

// ——— usta: nienaturalnie rozciągnięta szczęka ———
const MOUTH_CX = 200;
const MOUTH_RX = 92;
const mouthTop = (x: number) => {
  const u = (x - MOUTH_CX) / MOUTH_RX;
  return 336 - 12 * (1 - u * u);
};
const mouthBottom = (x: number) => {
  const u = Math.min(1, Math.abs((x - MOUTH_CX) / MOUTH_RX));
  return 342 + 128 * Math.sqrt(1 - u * u);
};

function buildMouthPath(): string {
  const steps = 48;
  const top: string[] = [];
  const bottom: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const x = MOUTH_CX - MOUTH_RX + (2 * MOUTH_RX * i) / steps;
    top.push(`${f(x)} ${f(mouthTop(x))}`);
  }
  for (let i = steps; i >= 0; i--) {
    const x = MOUTH_CX - MOUTH_RX + (2 * MOUTH_RX * i) / steps;
    bottom.push(`${f(x)} ${f(mouthBottom(x))}`);
  }
  return `M${top.join(" L")} L${bottom.join(" L")} Z`;
}

function buildTeeth(count: number, from: number, to: number, upper: boolean): string[] {
  const width = (to - from) / count;
  return Array.from({ length: count }, (_, i) => {
    const xl = from + i * width + r() * 1.5;
    const xr = from + (i + 1) * width - r() * 1.5;
    const xc = (xl + xr) / 2;
    const fang = upper && (i === 2 || i === count - 3);
    const length = (upper ? 18 + r() * 22 : 12 + r() * 18) + (fang ? 22 : 0);
    const base = upper ? mouthTop(xc) + 3 : mouthBottom(xc) - 3;
    const tipY = upper ? base + length : base - length;
    const tipX = xc + (r() - 0.5) * 6;
    const bulge = upper ? length * 0.55 : -length * 0.55;
    return `M${f(xl)} ${f(base)} Q${f(xl + 1)} ${f(base + bulge)} ${f(tipX)} ${f(tipY)} Q${f(xr - 1)} ${f(base + bulge)} ${f(xr)} ${f(base)} Z`;
  });
}

function buildDrool(): string[] {
  return [136, 171, 214, 252, 268].map((x) => {
    const y1 = mouthTop(x) + 26 + r() * 10;
    const y2 = mouthBottom(x) - 22 - r() * 14;
    const sway = (r() - 0.5) * 18;
    return `M${f(x)} ${f(y1)} C${f(x + sway)} ${f(y1 + 40)} ${f(x - sway)} ${f(y2 - 40)} ${f(x + sway / 2)} ${f(y2)}`;
  });
}

function buildVeins(cx: number, cy: number, rx: number, ry: number): string[] {
  return Array.from({ length: 9 }, () => {
    const a = r() * Math.PI * 2;
    const sx = cx + Math.cos(a) * rx;
    const sy = cy + Math.sin(a) * ry;
    const depth = 0.35 + r() * 0.3;
    const ex = cx + Math.cos(a + (r() - 0.5) * 0.6) * rx * depth;
    const ey = cy + Math.sin(a + (r() - 0.5) * 0.6) * ry * depth;
    const mx = (sx + ex) / 2 + (r() - 0.5) * 8;
    const my = (sy + ey) / 2 + (r() - 0.5) * 8;
    return `M${f(sx)} ${f(sy)} Q${f(mx)} ${f(my)} ${f(ex)} ${f(ey)}`;
  });
}

function buildCrack(x: number, y: number, angle: number, steps: number): string {
  let px = x;
  let py = y;
  let a = angle;
  const points = [`M${f(px)} ${f(py)}`];
  for (let i = 0; i < steps; i++) {
    a += (r() - 0.5) * 1.1;
    const len = 6 + r() * 9;
    px += Math.cos(a) * len;
    py += Math.sin(a) * len;
    points.push(`L${f(px)} ${f(py)}`);
  }
  return points.join(" ");
}

function buildHair(): { d: string; w: number; o: number }[] {
  const strands: { d: string; w: number; o: number }[] = [];
  for (let i = 0; i < 150; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const sx = 200 + side * (2 + r() * 22);
    const sy = 26 + r() * 14;
    const c1x = 200 + side * (60 + r() * 60);
    const c1y = 30 + r() * 50;
    const ex = 200 + side * (95 + r() * 75);
    const ey = 330 + r() * 200;
    const c2x = ex - side * (r() * 30);
    const c2y = ey - 120 - r() * 80;
    strands.push({
      d: `M${f(sx)} ${f(sy)} C${f(c1x)} ${f(c1y)} ${f(c2x)} ${f(c2y)} ${f(ex)} ${f(ey)}`,
      w: 0.6 + r() * 2.2,
      o: 0.55 + r() * 0.45,
    });
  }
  // kilka kosmyków spada na twarz i przez lewe oko
  for (let i = 0; i < 9; i++) {
    const sx = 196 - r() * 8;
    const ex = 118 + r() * 50;
    const ey = 250 + r() * 140;
    strands.push({
      d: `M${f(sx)} 32 C${f(sx - 20)} 90 ${f(ex + 20)} ${f(ey - 110)} ${f(ex)} ${f(ey)}`,
      w: 1 + r() * 2,
      o: 0.75 + r() * 0.25,
    });
  }
  return strands;
}

const HEAD =
  "M200 28 C108 28 66 112 68 204 C70 276 92 336 118 394 C140 446 170 486 200 490 C230 486 260 446 282 394 C308 336 330 276 332 204 C334 112 292 28 200 28 Z";
const MOUTH = buildMouthPath();
const UPPER_TEETH = buildTeeth(13, 116, 284, true);
const LOWER_TEETH = buildTeeth(11, 128, 272, false);
const DROOL = buildDrool();
const VEINS_L = buildVeins(146, 214, 30, 20);
const VEINS_R = buildVeins(254, 214, 30, 20);
const CRACKS = [
  buildCrack(176, 112, 2.3, 9),
  buildCrack(226, 98, 0.7, 10),
  buildCrack(108, 270, 1.9, 7),
  buildCrack(292, 262, 1.2, 8),
  buildCrack(200, 150, 1.6, 6),
];
const HAIR = buildHair();

export function Monster({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 400 520" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      <defs>
        <clipPath id="m-head">
          <path d={HEAD} />
        </clipPath>
        <radialGradient id="m-skin" cx="50%" cy="72%" r="70%">
          <stop offset="0" stopColor="#cfcab3" />
          <stop offset="0.35" stopColor="#9c9a83" />
          <stop offset="0.7" stopColor="#5c5e4e" />
          <stop offset="1" stopColor="#1d1f19" />
        </radialGradient>
        <linearGradient id="m-toplight" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#000" stopOpacity="0.75" />
          <stop offset="0.45" stopColor="#000" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="m-vignette" cx="50%" cy="55%" r="58%">
          <stop offset="0.55" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.9" />
        </radialGradient>
        <radialGradient id="m-socket" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#050203" />
          <stop offset="0.6" stopColor="#1a0d12" stopOpacity="0.9" />
          <stop offset="1" stopColor="#1a0d12" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="m-sclera" cx="45%" cy="40%" r="60%">
          <stop offset="0" stopColor="#f6f2e2" />
          <stop offset="0.65" stopColor="#ddd3b4" />
          <stop offset="0.9" stopColor="#b88a78" />
          <stop offset="1" stopColor="#6e2a26" />
        </radialGradient>
        <radialGradient id="m-iris" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#d4d8dc" />
          <stop offset="0.7" stopColor="#7d858c" />
          <stop offset="1" stopColor="#2b2f33" />
        </radialGradient>
        <radialGradient id="m-mouth" cx="50%" cy="38%" r="65%">
          <stop offset="0" stopColor="#3d0405" />
          <stop offset="0.55" stopColor="#120000" />
          <stop offset="1" stopColor="#000" />
        </radialGradient>
        <linearGradient id="m-tooth-up" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5d4a22" />
          <stop offset="0.3" stopColor="#cbbd8a" />
          <stop offset="1" stopColor="#efe6c8" />
        </linearGradient>
        <linearGradient id="m-tooth-down" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#5d4a22" />
          <stop offset="0.3" stopColor="#c2b27c" />
          <stop offset="1" stopColor="#e6dcbc" />
        </linearGradient>
        <filter id="m-mottle" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="5" seed="13" />
          <feColorMatrix
            type="matrix"
            values="0 0 0 0 0.22  0 0 0 0 0.16  0 0 0 0 0.2  0 0 0 -1.6 1.25"
          />
        </filter>
        <filter id="m-pores" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="turbulence" baseFrequency="0.6" numOctaves="2" seed="4" />
          <feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2 1.1" />
        </filter>
        <filter id="m-warp" x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.018" numOctaves="2" seed="9" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="14" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        <filter id="m-soft">
          <feGaussianBlur stdDeviation="2.2" />
        </filter>
        <filter id="m-blur1">
          <feGaussianBlur stdDeviation="0.7" />
        </filter>
        <filter id="m-blur2" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="1.8" />
        </filter>
      </defs>

      <rect width="400" height="520" fill="#000" />

      {/* tylne włosy (za głową) */}
      <g stroke="#040303" fill="none" strokeLinecap="round">
        {HAIR.slice(0, 75).map((h, i) => (
          <path key={`hb${i}`} d={h.d} strokeWidth={h.w * 1.3} opacity={h.o} />
        ))}
      </g>

      <g filter="url(#m-warp)">
        {/* skóra */}
        <path d={HEAD} fill="url(#m-skin)" />
        <g clipPath="url(#m-head)">
          <rect width="400" height="520" filter="url(#m-mottle)" opacity="0.85" style={{ mixBlendMode: "multiply" }} />
          <rect width="400" height="520" filter="url(#m-pores)" opacity="0.25" style={{ mixBlendMode: "multiply" }} />

          {/* zapadnięte policzki i skronie */}
          <ellipse cx="112" cy="300" rx="40" ry="62" fill="#120a0e" opacity="0.6" filter="url(#m-soft)" />
          <ellipse cx="288" cy="300" rx="40" ry="62" fill="#120a0e" opacity="0.6" filter="url(#m-soft)" />
          <ellipse cx="92" cy="180" rx="26" ry="48" fill="#120a0e" opacity="0.5" filter="url(#m-soft)" />
          <ellipse cx="308" cy="180" rx="26" ry="48" fill="#120a0e" opacity="0.5" filter="url(#m-soft)" />

          {/* pęknięcia i żyły na skórze */}
          <g stroke="#2a1426" strokeWidth="1.4" fill="none" opacity="0.75" filter="url(#m-blur1)">
            {CRACKS.map((d, i) => (
              <path key={`c${i}`} d={d} />
            ))}
          </g>

          {/* zmarszczki gniewu nad oczami */}
          <g stroke="#1b1013" strokeWidth="5" fill="none" opacity="0.4" strokeLinecap="round" filter="url(#m-blur2)">
            <path d="M118 168 Q150 152 186 182" />
            <path d="M282 168 Q250 152 214 182" />
            <path d="M192 150 Q196 172 194 196" />
            <path d="M208 150 Q204 172 206 196" />
            <path d="M150 130 Q200 118 250 130" strokeWidth="2.5" />
          </g>

          {/* oczodoły */}
          <ellipse cx="146" cy="214" rx="58" ry="44" fill="url(#m-socket)" transform="rotate(14 146 214)" />
          <ellipse cx="254" cy="214" rx="58" ry="44" fill="url(#m-socket)" transform="rotate(-14 254 214)" />

          {/* gałki oczne: przekrwione, z malutkimi źrenicami */}
          {[
            { cx: 146, cy: 214, ix: 152, veins: VEINS_L, rot: 10 },
            { cx: 254, cy: 214, ix: 248, veins: VEINS_R, rot: -10 },
          ].map((eye) => (
            <g key={eye.cx} transform={`rotate(${eye.rot} ${eye.cx} ${eye.cy})`}>
              <ellipse cx={eye.cx} cy={eye.cy} rx="30" ry="20" fill="url(#m-sclera)" />
              <g stroke="#a3121a" strokeWidth="0.9" fill="none" opacity="0.85">
                {eye.veins.map((d, i) => (
                  <path key={i} d={d} />
                ))}
              </g>
              <circle cx={eye.ix} cy={eye.cy + 1} r="7.5" fill="url(#m-iris)" />
              <circle cx={eye.ix} cy={eye.cy + 1} r="2" fill="#000" />
              <circle cx={eye.ix - 3} cy={eye.cy - 3} r="1.6" fill="#fff" opacity="0.85" />
              {/* górna powieka przycina oko */}
              <path
                d={`M${eye.cx - 31} ${eye.cy} Q${eye.cx} ${eye.cy - 41} ${eye.cx + 31} ${eye.cy} Q${eye.cx} ${eye.cy - 15} ${eye.cx - 31} ${eye.cy} Z`}
                fill="#4a4038"
                opacity="0.92"
                filter="url(#m-blur1)"
              />
            </g>
          ))}

          {/* worki pod oczami */}
          <path d="M114 240 Q146 262 180 238" stroke="#24122a" strokeWidth="10" fill="none" opacity="0.55" filter="url(#m-soft)" />
          <path d="M220 238 Q254 262 286 240" stroke="#24122a" strokeWidth="10" fill="none" opacity="0.55" filter="url(#m-soft)" />

          {/* nos jak w czaszce */}
          <path d="M191 262 C182 280 181 300 192 305 C198 298 198 280 191 262 Z" fill="#0a0405" />
          <path d="M209 262 C218 280 219 300 208 305 C202 298 202 280 209 262 Z" fill="#0a0405" />

          {/* usta */}
          <path d={MOUTH} fill="url(#m-mouth)" />
          <ellipse cx="200" cy="418" rx="40" ry="44" fill="#000" filter="url(#m-soft)" />
          <path
            d={`M${MOUTH_CX - MOUTH_RX + 6} ${mouthTop(MOUTH_CX - MOUTH_RX + 6) + 4} Q200 ${mouthTop(200) - 2} ${MOUTH_CX + MOUTH_RX - 6} ${mouthTop(MOUTH_CX + MOUTH_RX - 6) + 4}`}
            stroke="#5e0f15"
            strokeWidth="10"
            strokeLinecap="round"
            fill="none"
          />
          <g stroke="#1a1408" strokeWidth="0.8">
            {UPPER_TEETH.map((d, i) => (
              <path key={`ut${i}`} d={d} fill="url(#m-tooth-up)" />
            ))}
            {LOWER_TEETH.map((d, i) => (
              <path key={`lt${i}`} d={d} fill="url(#m-tooth-down)" />
            ))}
          </g>
          <g stroke="#e6e0c4" fill="none" opacity="0.35" strokeLinecap="round">
            {DROOL.map((d, i) => (
              <path key={`dr${i}`} d={d} strokeWidth={1 + (i % 3) * 0.6} />
            ))}
          </g>
          <path d={MOUTH} fill="none" stroke="#2e080b" strokeWidth="6" strokeLinejoin="round" />
          {/* rozdarte kąciki ust */}
          <path d="M108 338 L88 322 M108 340 L92 352" stroke="#3a0a0d" strokeWidth="3" strokeLinecap="round" />
          <path d="M292 338 L312 322 M292 340 L308 352" stroke="#3a0a0d" strokeWidth="3" strokeLinecap="round" />

          {/* oświetlenie od dołu i winieta */}
          <rect width="400" height="520" fill="url(#m-toplight)" />
          <rect width="400" height="520" fill="url(#m-vignette)" />
        </g>
      </g>

      {/* przednie włosy: zasłaniają brzegi twarzy i lewe oko */}
      <g stroke="#030202" fill="none" strokeLinecap="round">
        {HAIR.slice(75).map((h, i) => (
          <path key={`hf${i}`} d={h.d} strokeWidth={h.w} opacity={h.o} />
        ))}
      </g>
    </svg>
  );
}
