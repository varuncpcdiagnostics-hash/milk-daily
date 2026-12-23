import React from 'react';

export function HeroDairyArtwork() {
  return (
    <svg
      viewBox="0 0 360 220"
      fill="none"
      aria-hidden="true"
      className="h-auto w-full max-w-[340px]"
    >
      <rect width="360" height="220" rx="24" fill="#EEF5EE" />
      {/* Sunrise glow */}
      <circle cx="282" cy="64" r="46" fill="#F5C66B" opacity="0.55" />
      <circle cx="282" cy="64" r="30" fill="#F5C66B" opacity="0.85" />
      {/* Rolling botanical hills */}
      <path d="M0 165C72 135 150 142 225 162C280 176 324 166 360 152V220H0V165Z" fill="#8DBF67" opacity="0.35" />
      <path d="M0 182C86 164 166 178 248 186C304 191 335 182 360 176V220H0V182Z" fill="#286344" opacity="0.18" />
      {/* Crate shadow */}
      <ellipse cx="164" cy="184" rx="88" ry="10" fill="#20352B" opacity="0.1" />
      {/* Glass milk bottle */}
      <rect x="92" y="72" width="44" height="106" rx="14" fill="#FFFFFF" stroke="#286344" strokeWidth="2.5" />
      <path d="M103 54H125L129 72H99L103 54Z" fill="#FFFFFF" stroke="#286344" strokeWidth="2.5" />
      <rect x="100" y="46" width="28" height="10" rx="4" fill="#F5C66B" stroke="#286344" strokeWidth="2" />
      <rect x="97" y="106" width="34" height="64" rx="8" fill="#F7FAF4" />
      <path d="M97 120H131" stroke="#8DBF67" strokeWidth="3" />
      <circle cx="114" cy="140" r="8" fill="#286344" opacity="0.15" />
      {/* Chilled pouch / carton */}
      <rect x="150" y="88" width="60" height="90" rx="12" fill="#286344" />
      <path d="M150 112C170 104 190 120 210 112V170C210 174.4 206.4 178 202 178H158C153.6 178 150 174.4 150 170V112Z" fill="#FFFFFF" />
      <path d="M180 124C180 124 169 136 169 144C169 150.1 173.9 155 180 155C186.1 155 191 150.1 191 144C191 136 180 124 180 124Z" fill="#8DBF67" />
      {/* Curd earthen cup */}
      <path d="M224 134H276L269 172C267.8 176.2 264 179 259.6 179H240.4C236 179 232.2 176.2 231 172L224 134Z" fill="#FFFFFF" stroke="#286344" strokeWidth="2.5" />
      <path d="M221 134C221 128 232 124 250 124C268 124 279 128 279 134H221Z" fill="#F5C66B" stroke="#286344" strokeWidth="2" />
      {/* 4°C cold badge */}
      <rect x="24" y="22" width="74" height="28" rx="14" fill="#FFFFFF" stroke="#286344" strokeOpacity="0.2" />
      <circle cx="38" cy="36" r="5" fill="#8DBF67" />
      <text x="48" y="40" fill="#20352B" fontSize="12" fontWeight="700" fontFamily="system-ui, sans-serif">
        4°C Fresh
      </text>
    </svg>
  );
}

export function ProductArtwork({ slug }: { slug: string }) {
  const palette = slug.includes('buffalo')
    ? { bg: '#EEF5EE', main: '#286344', accent: '#8DBF67', badge: 'RICH' }
    : slug.includes('a2')
      ? { bg: '#FFF8E8', main: '#286344', accent: '#F5C66B', badge: 'A2 GLASS' }
      : slug.includes('toned')
        ? { bg: '#EFF6F8', main: '#286344', accent: '#8DBF67', badge: 'LIGHT' }
        : slug.includes('curd')
          ? { bg: '#F4F8EF', main: '#286344', accent: '#F5C66B', badge: 'CULTURED' }
          : slug.includes('mor')
            ? { bg: '#EEF7F0', main: '#286344', accent: '#8DBF67', badge: 'SPICED' }
            : slug.includes('paneer')
              ? { bg: '#F7F9F4', main: '#286344', accent: '#F5C66B', badge: 'FRESH' }
              : slug.includes('ghee')
                ? { bg: '#FFF6DF', main: '#8B5E12', accent: '#F5C66B', badge: 'PURE' }
                : slug.includes('egg')
                  ? { bg: '#FAF3EC', main: '#6E4726', accent: '#F5C66B', badge: 'FARM' }
                  : slug.includes('batter')
                    ? { bg: '#F3F7F0', main: '#286344', accent: '#8DBF67', badge: 'NO SODA' }
                    : { bg: '#EEF5EE', main: '#286344', accent: '#8DBF67', badge: 'DAILY' };

  return (
    <div
      className="relative flex h-32 w-full items-center justify-center overflow-hidden rounded-2xl border border-[#286344]/8"
      style={{ backgroundColor: palette.bg }}
    >
      <span className="absolute top-2.5 left-2.5 rounded-full bg-white/90 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-[#20352B] shadow-2xs">
        {palette.badge}
      </span>
      <svg viewBox="0 0 120 84" className="h-20 w-28" fill="none" aria-hidden="true">
        {slug.includes('ghee') ? (
          <>
            <rect x="38" y="24" width="44" height="48" rx="10" fill="#F5C66B" stroke="#8B5E12" strokeWidth="2.5" />
            <rect x="35" y="16" width="50" height="10" rx="4" fill="#8B5E12" />
            <rect x="46" y="37" width="28" height="22" rx="5" fill="#FFFDF7" />
            <circle cx="60" cy="48" r="5" fill="#F5C66B" />
          </>
        ) : slug.includes('egg') ? (
          <>
            <rect x="20" y="38" width="80" height="32" rx="8" fill="#E6D2BC" stroke="#6E4726" strokeWidth="2" />
            <ellipse cx="38" cy="36" rx="11" ry="15" fill="#D49B6A" stroke="#6E4726" strokeWidth="2" />
            <ellipse cx="60" cy="34" rx="11" ry="16" fill="#C98A55" stroke="#6E4726" strokeWidth="2" />
            <ellipse cx="82" cy="36" rx="11" ry="15" fill="#D49B6A" stroke="#6E4726" strokeWidth="2" />
          </>
        ) : slug.includes('paneer') ? (
          <>
            <rect x="26" y="26" width="38" height="32" rx="6" fill="#FFFFFF" stroke="#286344" strokeWidth="2.5" />
            <rect x="56" y="38" width="36" height="28" rx="6" fill="#FFFDF7" stroke="#286344" strokeWidth="2.5" />
            <circle cx="44" cy="42" r="4" fill="#8DBF67" />
          </>
        ) : slug.includes('curd') || slug.includes('batter') ? (
          <>
            <path d="M26 36H94L86 68C84.5 72 80.5 74 76 74H44C39.5 74 35.5 72 34 68L26 36Z" fill="#FFFFFF" stroke="#286344" strokeWidth="2.5" />
            <ellipse cx="60" cy="36" rx="34" ry="8" fill={palette.accent} stroke="#286344" strokeWidth="2" />
            <circle cx="52" cy="35" r="3" fill="#FFFFFF" />
            <circle cx="67" cy="36" r="2.5" fill="#FFFFFF" />
          </>
        ) : slug.includes('mor') ? (
          <>
            <path d="M40 20H80L74 72H46L40 20Z" fill="#FFFFFF" stroke="#286344" strokeWidth="2.5" />
            <path d="M42 36H78" stroke="#8DBF67" strokeWidth="3" />
            <path d="M62 12L66 26" stroke="#286344" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="56" cy="50" r="4" fill="#8DBF67" />
          </>
        ) : (
          <>
            <rect x="40" y="22" width="40" height="52" rx="10" fill="#FFFFFF" stroke={palette.main} strokeWidth="2.5" />
            <path d="M48 12H72L75 22H45L48 12Z" fill="#FFFFFF" stroke={palette.main} strokeWidth="2.5" />
            <rect x="46" y="8" width="28" height="6" rx="3" fill={palette.accent} stroke={palette.main} strokeWidth="2" />
            <path d="M60 36C60 36 50 47 50 54C50 59.5 54.5 64 60 64C65.5 64 70 59.5 70 54C70 47 60 36 60 36Z" fill={palette.accent} opacity="0.85" />
          </>
        )}
      </svg>
    </div>
  );
}
