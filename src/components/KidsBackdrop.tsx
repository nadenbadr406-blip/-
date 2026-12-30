/**
 * Bright, joyful cosmic sky backdrop inspired by the parent dashboard's
 * starry planets space theme — crisp twinkling stars, pastel planets,
 * and gentle floating rings without any raster wallpaper image.
 */

const TINY_STARS: ReadonlyArray<{
  top: string;
  left: string;
  size: number;
  color: string;
  delay: string;
  duration: string;
}> = [
  { top: '6%', left: '8%', size: 4, color: '#FFFFFF', delay: '0s', duration: '2.8s' },
  { top: '9%', left: '22%', size: 5, color: '#FEF08A', delay: '0.6s', duration: '3.4s' },
  { top: '4%', left: '38%', size: 3, color: '#FFFFFF', delay: '1.1s', duration: '2.6s' },
  { top: '11%', left: '54%', size: 4, color: '#FDE68A', delay: '0.4s', duration: '3.1s' },
  { top: '7%', left: '71%', size: 3, color: '#FFFFFF', delay: '1.7s', duration: '3.5s' },
  { top: '14%', left: '88%', size: 5, color: '#FEF08A', delay: '0.9s', duration: '2.9s' },
  { top: '21%', left: '4%', size: 3, color: '#BAE6FD', delay: '1.4s', duration: '3.2s' },
  { top: '26%', left: '16%', size: 4, color: '#FFFFFF', delay: '0.2s', duration: '2.7s' },
  { top: '19%', left: '32%', size: 3, color: '#FBCFE8', delay: '1.9s', duration: '3.6s' },
  { top: '23%', left: '66%', size: 4, color: '#FFFFFF', delay: '0.5s', duration: '3.0s' },
  { top: '28%', left: '82%', size: 3, color: '#A7F3D0', delay: '1.2s', duration: '2.8s' },
  { top: '34%', left: '95%', size: 4, color: '#FEF08A', delay: '0.3s', duration: '3.3s' },
  { top: '39%', left: '6%', size: 5, color: '#FDE68A', delay: '1.6s', duration: '3.1s' },
  { top: '44%', left: '91%', size: 3, color: '#FFFFFF', delay: '0.8s', duration: '2.5s' },
  { top: '52%', left: '3%', size: 4, color: '#FBCFE8', delay: '1.3s', duration: '3.4s' },
  { top: '56%', left: '14%', size: 3, color: '#FFFFFF', delay: '0.1s', duration: '2.9s' },
  { top: '58%', left: '87%', size: 5, color: '#FEF08A', delay: '1.5s', duration: '3.2s' },
  { top: '63%', left: '94%', size: 3, color: '#BAE6FD', delay: '0.7s', duration: '2.7s' },
  { top: '71%', left: '7%', size: 4, color: '#A7F3D0', delay: '1.8s', duration: '3.5s' },
  { top: '74%', left: '24%', size: 3, color: '#FFFFFF', delay: '0.4s', duration: '2.8s' },
  { top: '78%', left: '79%', size: 4, color: '#FEF08A', delay: '1.0s', duration: '3.0s' },
  { top: '83%', left: '92%', size: 5, color: '#FFFFFF', delay: '0.6s', duration: '3.3s' },
  { top: '87%', left: '14%', size: 3, color: '#FDE68A', delay: '1.4s', duration: '2.9s' },
  { top: '91%', left: '35%', size: 4, color: '#FFFFFF', delay: '0.2s', duration: '3.4s' },
  { top: '89%', left: '58%', size: 3, color: '#FBCFE8', delay: '1.7s', duration: '2.6s' },
  { top: '93%', left: '73%', size: 5, color: '#FEF08A', delay: '0.9s', duration: '3.1s' },
  { top: '48%', left: '47%', size: 3, color: '#FFFFFF', delay: '1.1s', duration: '3.0s' },
  { top: '31%', left: '50%', size: 3, color: '#FEF08A', delay: '0.5s', duration: '2.9s' },
  { top: '67%', left: '44%', size: 4, color: '#FFFFFF', delay: '1.3s', duration: '3.2s' },
  { top: '82%', left: '48%', size: 3, color: '#A7F3D0', delay: '0.8s', duration: '2.8s' },
];

const SPARKLE_STARS: ReadonlyArray<{
  top: string;
  left: string;
  size: number;
  color: string;
  delay: string;
}> = [
  { top: '12%', left: '14%', size: 22, color: '#FDE047', delay: '0.2s' },
  { top: '17%', left: '78%', size: 18, color: '#FFFFFF', delay: '1.1s' },
  { top: '42%', left: '92%', size: 20, color: '#FDE047', delay: '0.7s' },
  { top: '64%', left: '5%', size: 22, color: '#FEF08A', delay: '1.5s' },
  { top: '86%', left: '84%', size: 24, color: '#FACC15', delay: '0.4s' },
  { top: '84%', left: '28%', size: 16, color: '#FFFFFF', delay: '1.3s' },
  { top: '5%', left: '61%', size: 16, color: '#A7F3D0', delay: '0.9s' },
];

function FourPointStar({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path
        d="M12 1.5C12.7 7.6 16.4 11.3 22.5 12C16.4 12.7 12.7 16.4 12 22.5C11.3 16.4 7.6 12.7 1.5 12C7.6 11.3 11.3 7.6 12 1.5Z"
        fill={color}
      />
    </svg>
  );
}

export function KidsBackdrop() {
  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#4E7CEB]"
      aria-hidden="true"
    >
      {/* Bright cheerful twilight-to-sky cosmic gradient */}
      <div className="absolute inset-0 bg-[linear-gradient(155deg,#3B82F6_0%,#60A5FA_28%,#818CF8_62%,#A78BFA_100%)]" />

      {/* Soft pastel nebula glows echoing the colorful space palette */}
      <div className="absolute -top-28 -right-24 h-[420px] w-[420px] rounded-full bg-[#38BDF8]/45 blur-3xl" />
      <div className="absolute top-[18%] -left-24 h-[360px] w-[360px] rounded-full bg-[#F472B6]/28 blur-3xl" />
      <div className="absolute -bottom-32 left-[22%] h-[420px] w-[420px] rounded-full bg-[#34D399]/30 blur-3xl" />
      <div className="absolute right-[14%] bottom-[8%] h-[320px] w-[320px] rounded-full bg-[#FDE047]/22 blur-3xl" />

      {/* Twinkling star field dots */}
      {TINY_STARS.map((star, idx) => (
        <span
          key={`dot-${idx}`}
          className="animate-twinkle absolute rounded-full"
          style={{
            top: star.top,
            left: star.left,
            width: `${star.size}px`,
            height: `${star.size}px`,
            backgroundColor: star.color,
            animationDelay: star.delay,
            animationDuration: star.duration,
            boxShadow: `0 0 ${star.size * 2}px ${star.color}`,
          }}
        />
      ))}

      {/* Four-point sparkle stars */}
      {SPARKLE_STARS.map((star, idx) => (
        <div
          key={`spark-${idx}`}
          className="animate-twinkle absolute drop-shadow-[0_0_8px_rgba(255,255,255,0.65)]"
          style={{
            top: star.top,
            left: star.left,
            animationDelay: star.delay,
          }}
        >
          <FourPointStar size={star.size} color={star.color} />
        </div>
      ))}

      {/* Planet 1: Cheerful golden ringed Saturn (top-right) */}
      <div className="animate-float-slow absolute top-[6%] right-[4%] hidden sm:block">
        <svg width="108" height="72" viewBox="0 0 108 72" fill="none">
          <ellipse
            cx="54"
            cy="38"
            rx="46"
            ry="13"
            transform="rotate(-14 54 38)"
            stroke="#FEF08A"
            strokeWidth="6"
            opacity="0.7"
          />
          <circle cx="54" cy="36" r="24" fill="url(#saturnGold)" />
          <ellipse
            cx="47"
            cy="28"
            rx="8"
            ry="5"
            transform="rotate(-24 47 28)"
            fill="#FEF9C3"
            opacity="0.55"
          />
          <path
            d="M11 47C23 53 41 53 59 48C77 43 91 34 97 26"
            stroke="#FDE047"
            strokeWidth="6"
            strokeLinecap="round"
          />
          <defs>
            <linearGradient id="saturnGold" x1="34" y1="14" x2="74" y2="58">
              <stop stopColor="#FDE047" />
              <stop offset="0.55" stopColor="#FB923C" />
              <stop offset="1" stopColor="#F97316" />
            </linearGradient>
          </defs>
        </svg>
      </div>

      {/* Planet 2: Bright coral-peach planet (upper-left) */}
      <div className="animate-float-alt absolute top-[15%] left-[3%]">
        <svg width="68" height="68" viewBox="0 0 68 68" fill="none">
          <circle cx="34" cy="34" r="26" fill="url(#coralPlanet)" />
          <circle cx="24" cy="24" r="6" fill="#FFEDD5" opacity="0.45" />
          <circle cx="44" cy="41" r="4.5" fill="#BE123C" opacity="0.22" />
          <circle cx="27" cy="44" r="3" fill="#BE123C" opacity="0.18" />
          <defs>
            <linearGradient id="coralPlanet" x1="12" y1="12" x2="56" y2="56">
              <stop stopColor="#FDBA74" />
              <stop offset="0.5" stopColor="#FB7185" />
              <stop offset="1" stopColor="#F43F5E" />
            </linearGradient>
          </defs>
        </svg>
      </div>

      {/* Planet 3: Mint-teal crescent moon planet (mid-right) */}
      <div
        className="animate-float-alt absolute top-[54%] right-[2.5%]"
        style={{ animationDelay: '1.2s' }}
      >
        <svg width="58" height="58" viewBox="0 0 58 58" fill="none">
          <circle cx="29" cy="29" r="21" fill="url(#mintPlanet)" />
          <path
            d="M36 12C27 14 21 22 22 31C23 39 29 45 37 47C34 49 30 50 26 49C15 47 7 37 9 26C11 15 21 7 32 9C33.5 9.3 34.8 10.6 36 12Z"
            fill="#FEF08A"
            opacity="0.72"
          />
          <defs>
            <linearGradient id="mintPlanet" x1="10" y1="10" x2="48" y2="48">
              <stop stopColor="#5EEAD4" />
              <stop offset="1" stopColor="#0EA5E9" />
            </linearGradient>
          </defs>
        </svg>
      </div>

      {/* Planet 4: Lavender ringed mini-planet (bottom-left) */}
      <div
        className="animate-float-slow absolute bottom-[7%] left-[4%] hidden sm:block"
        style={{ animationDelay: '0.8s' }}
      >
        <svg width="86" height="60" viewBox="0 0 86 60" fill="none">
          <ellipse
            cx="43"
            cy="31"
            rx="36"
            ry="10"
            transform="rotate(14 43 31)"
            stroke="#E9D5FF"
            strokeWidth="4.5"
            opacity="0.75"
          />
          <circle cx="43" cy="30" r="19" fill="url(#lavPlanet)" />
          <circle cx="37" cy="23" r="5" fill="#F5F3FF" opacity="0.55" />
          <path
            d="M9 22C19 30 34 36 49 38C63 40 73 39 77 37"
            stroke="#DDD6FE"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <defs>
            <linearGradient id="lavPlanet" x1="26" y1="12" x2="60" y2="48">
              <stop stopColor="#C4B5FD" />
              <stop offset="0.55" stopColor="#818CF8" />
              <stop offset="1" stopColor="#6366F1" />
            </linearGradient>
          </defs>
        </svg>
      </div>

      {/* Small colorful sky-blue dot planet (bottom-right) */}
      <div
        className="animate-float-alt absolute right-[12%] bottom-[16%] hidden md:block"
        style={{ animationDelay: '0.4s' }}
      >
        <svg width="42" height="42" viewBox="0 0 42 42" fill="none">
          <circle cx="21" cy="21" r="15" fill="url(#skyPlanet)" />
          <circle cx="16" cy="15" r="4" fill="#E0F2FE" opacity="0.65" />
          <defs>
            <linearGradient id="skyPlanet" x1="6" y1="6" x2="36" y2="36">
              <stop stopColor="#7DD3FC" />
              <stop offset="1" stopColor="#2563EB" />
            </linearGradient>
          </defs>
        </svg>
      </div>

      {/* Gentle soft vignette sheen so foreground cards pop cleanly */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.1)_0%,rgba(59,130,246,0.08)_100%)]" />
    </div>
  );
}
