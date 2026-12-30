function toSvgDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

// Unified flat illustrated hand-position icons & guide cards for all 6 signs
const hintHelpImg = toSvgDataUri(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240">
    <defs>
      <linearGradient id="bgHelp" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#DCFCE7"/>
        <stop offset="100%" stop-color="#D1FAE5"/>
      </linearGradient>
    </defs>
    <rect width="240" height="240" rx="28" fill="url(#bgHelp)"/>
    <circle cx="120" cy="118" r="78" fill="#FFFFFF" fill-opacity="0.72"/>
    <!-- Upright open hand (palm forward/up) -->
    <g transform="translate(88 126) rotate(-4)">
      <rect x="-22" y="-14" width="44" height="50" rx="18" fill="#FDE68A" stroke="#15803D" stroke-width="4.5"/>
      <rect x="-20" y="-44" width="11" height="36" rx="5.5" fill="#FDE68A" stroke="#15803D" stroke-width="4"/>
      <rect x="-7" y="-52" width="11" height="44" rx="5.5" fill="#FDE68A" stroke="#15803D" stroke-width="4"/>
      <rect x="6" y="-47" width="11" height="39" rx="5.5" fill="#FDE68A" stroke="#15803D" stroke-width="4"/>
      <rect x="18" y="-34" width="10" height="28" rx="5" fill="#FDE68A" stroke="#15803D" stroke-width="4"/>
      <rect x="-32" y="-2" width="14" height="26" rx="7" transform="rotate(-24 -25 11)" fill="#FDE68A" stroke="#15803D" stroke-width="4"/>
    </g>
    <!-- Tilted supporting hand beside it -->
    <g transform="translate(154 146) rotate(-42) scale(-1 1)">
      <rect x="-20" y="-12" width="40" height="44" rx="16" fill="#FDE68A" stroke="#15803D" stroke-width="4.5"/>
      <rect x="-18" y="-36" width="10" height="30" rx="5" fill="#FDE68A" stroke="#15803D" stroke-width="4"/>
      <rect x="-6" y="-43" width="10" height="36" rx="5" fill="#FDE68A" stroke="#15803D" stroke-width="4"/>
      <rect x="6" y="-38" width="10" height="32" rx="5" fill="#FDE68A" stroke="#15803D" stroke-width="4"/>
      <rect x="16" y="-28" width="9" height="24" rx="4.5" fill="#FDE68A" stroke="#15803D" stroke-width="4"/>
      <rect x="-29" y="-2" width="12" height="22" rx="6" transform="rotate(-22 -23 9)" fill="#FDE68A" stroke="#15803D" stroke-width="4"/>
    </g>
    <!-- Upward lift arrow -->
    <path d="M120 202 L120 174 M106 186 L120 171 L134 186" fill="none" stroke="#16A34A" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`
);

const guideHelpImg = toSvgDataUri(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240">
    <defs>
      <linearGradient id="gbgHelp" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#F0FDF4"/>
        <stop offset="100%" stop-color="#DCFCE7"/>
      </linearGradient>
    </defs>
    <rect width="240" height="240" fill="url(#gbgHelp)"/>
    <circle cx="120" cy="64" r="28" fill="#FFFFFF" stroke="#22C55E" stroke-width="4"/>
    <path d="M62 192 C62 128 84 106 120 106 C156 106 178 128 178 192" fill="#FFFFFF" stroke="#22C55E" stroke-width="4"/>
    <!-- Upright open hand & tilted side hand -->
    <circle cx="96" cy="136" r="20" fill="#FDE68A" stroke="#15803D" stroke-width="4"/>
    <path d="M96 112 L96 90 M87 99 L96 89 L105 99" fill="none" stroke="#16A34A" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
    <ellipse cx="144" cy="148" rx="22" ry="15" transform="rotate(-24 144 148)" fill="#FDE68A" stroke="#15803D" stroke-width="4"/>
    <rect x="24" y="186" width="192" height="36" rx="18" fill="#15803D"/>
    <text x="120" y="210" text-anchor="middle" font-family="sans-serif" font-size="16" font-weight="700" fill="#FFFFFF">إيد لفوق والتانية جنبها</text>
  </svg>`
);

const hintDangerImg = toSvgDataUri(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240">
    <defs>
      <linearGradient id="bgDanger" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#FEF3C7"/>
        <stop offset="100%" stop-color="#FFEDD5"/>
      </linearGradient>
    </defs>
    <rect width="240" height="240" rx="28" fill="url(#bgDanger)"/>
    <circle cx="120" cy="122" r="78" fill="#FFFFFF" fill-opacity="0.72"/>
    <!-- Back hand raised up -->
    <g transform="translate(90 116) rotate(-8)">
      <rect x="-21" y="-13" width="42" height="46" rx="17" fill="#FDE68A" stroke="#B45309" stroke-width="4.5"/>
      <rect x="-19" y="-40" width="10.5" height="34" rx="5.2" fill="#FDE68A" stroke="#B45309" stroke-width="4"/>
      <rect x="-6.5" y="-48" width="10.5" height="42" rx="5.2" fill="#FDE68A" stroke="#B45309" stroke-width="4"/>
      <rect x="6" y="-43" width="10.5" height="37" rx="5.2" fill="#FDE68A" stroke="#B45309" stroke-width="4"/>
      <rect x="17" y="-32" width="9.5" height="27" rx="4.7" fill="#FDE68A" stroke="#B45309" stroke-width="4"/>
      <rect x="-30" y="-2" width="13" height="24" rx="6.5" transform="rotate(-24 -23 10)" fill="#FDE68A" stroke="#B45309" stroke-width="4"/>
    </g>
    <!-- Front hand angled diagonally downward -->
    <g transform="translate(136 150) rotate(122)">
      <rect x="-19" y="-12" width="38" height="42" rx="16" fill="#FDE68A" stroke="#B45309" stroke-width="4.5"/>
      <rect x="-17" y="-35" width="9.5" height="29" rx="4.7" fill="#FDE68A" stroke="#B45309" stroke-width="4"/>
      <rect x="-5.5" y="-41" width="9.5" height="35" rx="4.7" fill="#FDE68A" stroke="#B45309" stroke-width="4"/>
      <rect x="5.5" y="-37" width="9.5" height="31" rx="4.7" fill="#FDE68A" stroke="#B45309" stroke-width="4"/>
      <rect x="15.5" y="-27" width="8.5" height="23" rx="4.2" fill="#FDE68A" stroke="#B45309" stroke-width="4"/>
      <rect x="-27" y="-1" width="11.5" height="21" rx="5.7" transform="rotate(-22 -21 9)" fill="#FDE68A" stroke="#B45309" stroke-width="4"/>
    </g>
    <!-- Warning triangle badge -->
    <g transform="translate(174 64)">
      <path d="M0 -28 L27 20 L-27 20 Z" fill="#F59E0B" stroke="#FFFFFF" stroke-width="5" stroke-linejoin="round"/>
      <rect x="-3.2" y="-12" width="6.4" height="15" rx="3.2" fill="#FFFFFF"/>
      <circle cx="0" cy="11" r="3.6" fill="#FFFFFF"/>
    </g>
  </svg>`
);

const guideDangerImg = toSvgDataUri(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240">
    <defs>
      <linearGradient id="gbgDanger" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#FFFBEB"/>
        <stop offset="100%" stop-color="#FEF3C7"/>
      </linearGradient>
    </defs>
    <rect width="240" height="240" fill="url(#gbgDanger)"/>
    <circle cx="114" cy="64" r="28" fill="#FFFFFF" stroke="#F59E0B" stroke-width="4"/>
    <path d="M56 192 C56 128 78 106 114 106 C150 106 172 128 172 192" fill="#FFFFFF" stroke="#F59E0B" stroke-width="4"/>
    <!-- One hand up, front hand angled down -->
    <circle cx="94" cy="126" r="19" fill="#FDE68A" stroke="#B45309" stroke-width="4"/>
    <path d="M94 103 L94 84 M86 92 L94 83 L102 92" fill="none" stroke="#D97706" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
    <ellipse cx="130" cy="152" rx="22" ry="14" transform="rotate(32 130 152)" fill="#FDE68A" stroke="#B45309" stroke-width="4"/>
    <path d="M148 164 L162 174 M159 162 L163 175 L150 176" fill="none" stroke="#D97706" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
    <!-- Warning badge -->
    <g transform="translate(178 56)">
      <path d="M0 -22 L22 16 L-22 16 Z" fill="#F59E0B"/>
      <rect x="-2.6" y="-9" width="5.2" height="12" rx="2.6" fill="#FFFFFF"/>
      <circle cx="0" cy="9" r="3" fill="#FFFFFF"/>
    </g>
    <rect x="20" y="186" width="200" height="36" rx="18" fill="#B45309"/>
    <text x="120" y="210" text-anchor="middle" font-family="sans-serif" font-size="15" font-weight="700" fill="#FFFFFF">إيد لفوق والتانية مايلة لتحت</text>
  </svg>`
);

const hintAmbulanceImg = toSvgDataUri(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240">
    <defs>
      <linearGradient id="bgAmb" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#E0F2FE"/>
        <stop offset="100%" stop-color="#DBEAFE"/>
      </linearGradient>
    </defs>
    <rect width="240" height="240" rx="28" fill="url(#bgAmb)"/>
    <circle cx="120" cy="122" r="78" fill="#FFFFFF" fill-opacity="0.72"/>
    <!-- Light glow rays above curved twisting hand (siren / unscrewing a bulb) -->
    <path d="M120 34 L120 48 M82 48 L91 58 M158 48 L149 58" stroke="#0EA5E9" stroke-width="5.5" stroke-linecap="round"/>
    <!-- Curved circular twist arrows -->
    <path d="M62 114 A58 26 0 0 1 174 108" fill="none" stroke="#0284C7" stroke-width="5.5" stroke-linecap="round"/>
    <path d="M164 98 L178 108 L163 116" fill="none" stroke="#0284C7" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M178 134 A58 26 0 0 1 66 140" fill="none" stroke="#0284C7" stroke-width="5.5" stroke-linecap="round"/>
    <path d="M76 150 L62 140 L77 132" fill="none" stroke="#0284C7" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>
    <!-- Raised slightly curved 5-finger hand (bulb-unscrewing shape) -->
    <g transform="translate(120 144)">
      <rect x="-26" y="-8" width="52" height="50" rx="21" fill="#FDE68A" stroke="#0369A1" stroke-width="4.5"/>
      <!-- Index -->
      <rect x="-24" y="-34" width="12" height="30" rx="6" transform="rotate(14 -18 -20)" fill="#FDE68A" stroke="#0369A1" stroke-width="4"/>
      <!-- Middle -->
      <rect x="-9" y="-42" width="12" height="36" rx="6" transform="rotate(4 -3 -24)" fill="#FDE68A" stroke="#0369A1" stroke-width="4"/>
      <!-- Ring -->
      <rect x="6" y="-39" width="12" height="34" rx="6" transform="rotate(-6 12 -22)" fill="#FDE68A" stroke="#0369A1" stroke-width="4"/>
      <!-- Pinky -->
      <rect x="20" y="-29" width="10" height="26" rx="5" transform="rotate(-16 25 -16)" fill="#FDE68A" stroke="#0369A1" stroke-width="4"/>
      <!-- Thumb -->
      <rect x="-36" y="-2" width="14" height="28" rx="7" transform="rotate(-28 -29 12)" fill="#FDE68A" stroke="#0369A1" stroke-width="4"/>
    </g>
    <!-- Small medical cross badge -->
    <circle cx="176" cy="64" r="22" fill="#0EA5E9" stroke="#FFFFFF" stroke-width="5"/>
    <rect x="-4" y="-11" width="8" height="22" rx="2.5" transform="translate(176 64)" fill="#FFFFFF"/>
    <rect x="-11" y="-4" width="22" height="8" rx="2.5" transform="translate(176 64)" fill="#FFFFFF"/>
  </svg>`
);

const guideAmbulanceImg = toSvgDataUri(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240">
    <defs>
      <linearGradient id="gbgAmb" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#F0F9FF"/>
        <stop offset="100%" stop-color="#E0F2FE"/>
      </linearGradient>
    </defs>
    <rect width="240" height="240" fill="url(#gbgAmb)"/>
    <circle cx="104" cy="66" r="27" fill="#FFFFFF" stroke="#0EA5E9" stroke-width="4"/>
    <path d="M46 192 C46 128 68 108 104 108 C140 108 162 128 162 192" fill="#FFFFFF" stroke="#0EA5E9" stroke-width="4"/>
    <!-- Raised curved hand rotating overhead like unscrewing a light bulb -->
    <circle cx="166" cy="96" r="21" fill="#FDE68A" stroke="#0369A1" stroke-width="4"/>
    <path d="M134 86 A34 15 0 0 1 196 84" fill="none" stroke="#0284C7" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M188 76 L198 84 L186 90" fill="none" stroke="#0284C7" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M196 108 A34 15 0 0 1 134 110" fill="none" stroke="#0284C7" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M142 118 L132 110 L144 104" fill="none" stroke="#0284C7" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M166 56 L166 66 M146 64 L152 70 M186 64 L180 70" stroke="#0EA5E9" stroke-width="4" stroke-linecap="round"/>
    <rect x="20" y="186" width="200" height="36" rx="18" fill="#0369A1"/>
    <text x="120" y="210" text-anchor="middle" font-family="sans-serif" font-size="15.5" font-weight="700" fill="#FFFFFF">لف إيدك زي ما بتفك لمبة</text>
  </svg>`
);

const hintPoliceImg = toSvgDataUri(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240">
    <defs>
      <linearGradient id="bgPol" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#FCE7F3"/>
        <stop offset="100%" stop-color="#FFE4E6"/>
      </linearGradient>
    </defs>
    <rect width="240" height="240" rx="28" fill="url(#bgPol)"/>
    <circle cx="120" cy="120" r="78" fill="#FFFFFF" fill-opacity="0.72"/>
    <!-- Raised hand with index & pinky extended, middle & ring curled -->
    <g transform="translate(120 96)">
      <rect x="-24" y="-8" width="48" height="44" rx="17" fill="#FDE68A" stroke="#BE185D" stroke-width="4.5"/>
      <!-- Extended Index -->
      <rect x="-22" y="-48" width="12" height="44" rx="6" fill="#FDE68A" stroke="#BE185D" stroke-width="4"/>
      <!-- Curled Middle & Ring -->
      <rect x="-9" y="-20" width="11" height="20" rx="5.5" fill="#FCD34D" stroke="#BE185D" stroke-width="4"/>
      <rect x="3" y="-20" width="11" height="20" rx="5.5" fill="#FCD34D" stroke="#BE185D" stroke-width="4"/>
      <!-- Extended Pinky -->
      <rect x="15" y="-42" width="11" height="38" rx="5.5" fill="#FDE68A" stroke="#BE185D" stroke-width="4"/>
      <!-- Relaxed Thumb across front -->
      <rect x="-28" y="-2" width="24" height="13" rx="6.5" transform="rotate(14 -16 4)" fill="#FDE68A" stroke="#BE185D" stroke-width="4"/>
    </g>
    <!-- Horizontal flat hand below across chest -->
    <g transform="translate(122 164) rotate(90)">
      <rect x="-18" y="-22" width="36" height="48" rx="16" fill="#FDE68A" stroke="#BE185D" stroke-width="4.5"/>
      <rect x="-16" y="-52" width="9" height="34" rx="4.5" fill="#FDE68A" stroke="#BE185D" stroke-width="3.8"/>
      <rect x="-5" y="-57" width="9" height="38" rx="4.5" fill="#FDE68A" stroke="#BE185D" stroke-width="3.8"/>
      <rect x="6" y="-53" width="9" height="34" rx="4.5" fill="#FDE68A" stroke="#BE185D" stroke-width="3.8"/>
      <rect x="15" y="-43" width="8" height="28" rx="4" fill="#FDE68A" stroke="#BE185D" stroke-width="3.8"/>
    </g>
    <!-- Shield badge accent -->
    <g transform="translate(178 62)">
      <path d="M0 -22 L19 -14 L17 4 C15 16 7 23 0 26 C-7 23 -15 16 -17 4 L-19 -14 Z" fill="#EC4899" stroke="#FFFFFF" stroke-width="4.5" stroke-linejoin="round"/>
      <path d="M0 -9 L3 -2 L10 -2 L4 3 L6 10 L0 6 L-6 10 L-4 3 L-10 -2 L-3 -2 Z" fill="#FFFFFF"/>
    </g>
  </svg>`
);

const guidePoliceImg = toSvgDataUri(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240">
    <defs>
      <linearGradient id="gbgPol" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#FDF2F8"/>
        <stop offset="100%" stop-color="#FCE7F3"/>
      </linearGradient>
    </defs>
    <rect width="240" height="240" fill="url(#gbgPol)"/>
    <circle cx="116" cy="64" r="28" fill="#FFFFFF" stroke="#EC4899" stroke-width="4"/>
    <path d="M58 192 C58 128 80 106 116 106 C152 106 174 128 174 192" fill="#FFFFFF" stroke="#EC4899" stroke-width="4"/>
    <!-- Flat horizontal hand across chest -->
    <rect x="74" y="148" width="84" height="22" rx="11" fill="#FDE68A" stroke="#BE185D" stroke-width="4"/>
    <!-- Raised hand above showing index & pinky -->
    <g transform="translate(116 122)">
      <rect x="-15" y="-6" width="30" height="26" rx="10" fill="#FDE68A" stroke="#BE185D" stroke-width="3.8"/>
      <rect x="-14" y="-28" width="8" height="24" rx="4" fill="#FDE68A" stroke="#BE185D" stroke-width="3.4"/>
      <rect x="6" y="-25" width="8" height="22" rx="4" fill="#FDE68A" stroke="#BE185D" stroke-width="3.4"/>
    </g>
    <!-- Shield badge -->
    <g transform="translate(178 56)">
      <path d="M0 -18 L16 -11 L14 3 C12 13 6 19 0 22 C-6 19 -12 13 -14 3 L-16 -11 Z" fill="#EC4899"/>
      <path d="M0 -7 L2.5 -1.5 L8 -1.5 L3.5 2 L5 8 L0 4.5 L-5 8 L-3.5 2 L-8 -1.5 L-2.5 -1.5 Z" fill="#FFFFFF"/>
    </g>
    <rect x="20" y="186" width="200" height="36" rx="18" fill="#BE185D"/>
    <text x="120" y="210" text-anchor="middle" font-family="sans-serif" font-size="15.5" font-weight="700" fill="#FFFFFF">إيد بالعرض والتانية فوق</text>
  </svg>`
);

const hintNeedYourHelpImg = toSvgDataUri(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240">
    <defs>
      <linearGradient id="bg1" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#CCFBF1"/>
        <stop offset="100%" stop-color="#E0F2FE"/>
      </linearGradient>
    </defs>
    <rect width="240" height="240" rx="28" fill="url(#bg1)"/>
    <circle cx="120" cy="116" r="78" fill="#FFFFFF" fill-opacity="0.72"/>
    <!-- Left forward open hand -->
    <g transform="translate(76 122) rotate(-14)">
      <rect x="-22" y="-14" width="44" height="50" rx="18" fill="#FDE68A" stroke="#0F766E" stroke-width="4.5"/>
      <rect x="-20" y="-42" width="11" height="34" rx="5.5" fill="#FDE68A" stroke="#0F766E" stroke-width="4"/>
      <rect x="-7" y="-50" width="11" height="42" rx="5.5" fill="#FDE68A" stroke="#0F766E" stroke-width="4"/>
      <rect x="6" y="-46" width="11" height="38" rx="5.5" fill="#FDE68A" stroke="#0F766E" stroke-width="4"/>
      <rect x="18" y="-34" width="10" height="28" rx="5" fill="#FDE68A" stroke="#0F766E" stroke-width="4"/>
      <rect x="-32" y="-2" width="14" height="26" rx="7" transform="rotate(-24 -25 11)" fill="#FDE68A" stroke="#0F766E" stroke-width="4"/>
    </g>
    <!-- Right forward open hand -->
    <g transform="translate(164 122) rotate(14) scale(-1 1)">
      <rect x="-22" y="-14" width="44" height="50" rx="18" fill="#FDE68A" stroke="#0F766E" stroke-width="4.5"/>
      <rect x="-20" y="-42" width="11" height="34" rx="5.5" fill="#FDE68A" stroke="#0F766E" stroke-width="4"/>
      <rect x="-7" y="-50" width="11" height="42" rx="5.5" fill="#FDE68A" stroke="#0F766E" stroke-width="4"/>
      <rect x="6" y="-46" width="11" height="38" rx="5.5" fill="#FDE68A" stroke="#0F766E" stroke-width="4"/>
      <rect x="18" y="-34" width="10" height="28" rx="5" fill="#FDE68A" stroke="#0F766E" stroke-width="4"/>
      <rect x="-32" y="-2" width="14" height="26" rx="7" transform="rotate(-24 -25 11)" fill="#FDE68A" stroke="#0F766E" stroke-width="4"/>
    </g>
    <!-- Symmetric forward arrows -->
    <path d="M98 188 L120 172 L142 188" fill="none" stroke="#0D9488" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
    <line x1="120" y1="208" x2="120" y2="176" stroke="#0D9488" stroke-width="6" stroke-linecap="round"/>
  </svg>`
);

const guideNeedYourHelpImg = toSvgDataUri(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240">
    <defs>
      <linearGradient id="gbg1" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#F0FDFA"/>
        <stop offset="100%" stop-color="#CCFBF1"/>
      </linearGradient>
    </defs>
    <rect width="240" height="240" fill="url(#gbg1)"/>
    <!-- Stylized torso & head guide -->
    <circle cx="120" cy="64" r="28" fill="#FFFFFF" stroke="#14B8A6" stroke-width="4"/>
    <path d="M62 192 C62 128 84 106 120 106 C156 106 178 128 178 192" fill="#FFFFFF" stroke="#14B8A6" stroke-width="4"/>
    <!-- Two open hands moving forward from chest -->
    <circle cx="80" cy="142" r="20" fill="#FDE68A" stroke="#0F766E" stroke-width="4"/>
    <circle cx="160" cy="142" r="20" fill="#FDE68A" stroke="#0F766E" stroke-width="4"/>
    <path d="M80 118 L80 96 M71 105 L80 95 L89 105" fill="none" stroke="#0D9488" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M160 118 L160 96 M151 105 L160 95 L169 105" fill="none" stroke="#0D9488" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="28" y="186" width="184" height="36" rx="18" fill="#0F766E"/>
    <text x="120" y="210" text-anchor="middle" font-family="sans-serif" font-size="16" font-weight="700" fill="#FFFFFF">إيديك الاتنين قدّام صدرك</text>
  </svg>`
);

const hintNeedMyHelpImg = toSvgDataUri(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240">
    <defs>
      <linearGradient id="bg2" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#EDE9FE"/>
        <stop offset="100%" stop-color="#FCE7F3"/>
      </linearGradient>
    </defs>
    <rect width="240" height="240" rx="28" fill="url(#bg2)"/>
    <circle cx="120" cy="122" r="78" fill="#FFFFFF" fill-opacity="0.72"/>
    <!-- Main reaching hand -->
    <g transform="translate(106 132) rotate(-8)">
      <rect x="-24" y="-14" width="48" height="54" rx="20" fill="#FDE68A" stroke="#6D28D9" stroke-width="4.5"/>
      <rect x="-22" y="-46" width="12" height="38" rx="6" fill="#FDE68A" stroke="#6D28D9" stroke-width="4"/>
      <rect x="-7" y="-54" width="12" height="46" rx="6" fill="#FDE68A" stroke="#6D28D9" stroke-width="4"/>
      <rect x="8" y="-48" width="12" height="40" rx="6" fill="#FDE68A" stroke="#6D28D9" stroke-width="4"/>
      <rect x="21" y="-36" width="11" height="30" rx="5.5" fill="#FDE68A" stroke="#6D28D9" stroke-width="4"/>
      <rect x="-34" y="-2" width="15" height="28" rx="7.5" transform="rotate(-24 -26 12)" fill="#FDE68A" stroke="#6D28D9" stroke-width="4"/>
    </g>
    <!-- Question badge -->
    <circle cx="174" cy="68" r="28" fill="#7C3AED" stroke="#FFFFFF" stroke-width="5"/>
    <text x="174" y="81" text-anchor="middle" font-family="sans-serif" font-size="38" font-weight="800" fill="#FFFFFF">؟</text>
    <!-- Secondary supporting hand hint -->
    <circle cx="166" cy="164" r="17" fill="#DDD6FE" stroke="#7C3AED" stroke-width="4" stroke-dasharray="6 4"/>
    <path d="M96 196 L114 182 L132 196" fill="none" stroke="#7C3AED" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`
);

const guideNeedMyHelpImg = toSvgDataUri(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240">
    <defs>
      <linearGradient id="gbg2" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#F5F3FF"/>
        <stop offset="100%" stop-color="#EDE9FE"/>
      </linearGradient>
    </defs>
    <rect width="240" height="240" fill="url(#gbg2)"/>
    <circle cx="112" cy="64" r="28" fill="#FFFFFF" stroke="#8B5CF6" stroke-width="4"/>
    <path d="M54 192 C54 128 76 106 112 106 C148 106 170 128 170 192" fill="#FFFFFF" stroke="#8B5CF6" stroke-width="4"/>
    <!-- Dominant hand extended forward -->
    <circle cx="104" cy="142" r="21" fill="#FDE68A" stroke="#6D28D9" stroke-width="4"/>
    <path d="M104 116 L104 94 M95 103 L104 93 L113 103" fill="none" stroke="#7C3AED" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
    <!-- Secondary hand joins at the end -->
    <circle cx="154" cy="150" r="16" fill="#DDD6FE" stroke="#6D28D9" stroke-width="3.5" stroke-dasharray="5 4"/>
    <!-- Question mark -->
    <circle cx="176" cy="56" r="22" fill="#7C3AED"/>
    <text x="176" y="66" text-anchor="middle" font-family="sans-serif" font-size="28" font-weight="800" fill="#FFFFFF">؟</text>
    <rect x="28" y="186" width="184" height="36" rx="18" fill="#6D28D9"/>
    <text x="120" y="210" text-anchor="middle" font-family="sans-serif" font-size="16" font-weight="700" fill="#FFFFFF">مدّ إيدك قدّام مع سؤال</text>
  </svg>`
);

export interface AnnotationRecord {
  id: string;
  label: string;
  mode: string;
  frames: number;
  dim: number;
  data: number[][];
}

export interface AnnotationDataset {
  format: string;
  version: number;
  project: {
    name: string;
    description: string;
    task: string;
    region: string;
    hands: string;
    hand_engine: string;
    classes: string[];
  };
  annotations: AnnotationRecord[];
}

export interface Point3D {
  x: number;
  y: number;
  z: number;
}

export interface PreparedGesture {
  id: string;
  label: string;
  english: string;
  rawFrames: number[][];
  resampled: number[][];
  meanFrame: number[];
  hasLeft: boolean;
  hasRight: boolean;
}

export type ParameterKey = 'shape' | 'orientation' | 'location' | 'motion';

export const PARAMETER_LABELS_AR: Record<ParameterKey, string> = {
  location: 'الموقع',
  orientation: 'اتجاه الكف',
  shape: 'شكل اليد',
  motion: 'مسار الحركة',
};

export const PARAMETER_ORDER: readonly ParameterKey[] = [
  'location',
  'orientation',
  'shape',
  'motion',
];

export interface ParameterBreakdown {
  score: number; // 0..1
  passed: boolean;
  mismatchKey: string; // e.g. 'facing_up', 'too_low', 'too_curled', 'too_still', 'match'
  detailAr: string;
}

export interface KinematicEvaluation {
  location: ParameterBreakdown;
  orientation: ParameterBreakdown;
  shape: ParameterBreakdown;
  motion: ParameterBreakdown;
  dtwBaselineScore: number; // whole-frame flat DTW baseline 0..1
  failedParameter: ParameterKey | null; // first failing param in graded order
  feedbackText: string; // exact fixed DB template text
  speechText: string; // exact fixed DB template speech
  usedPoseAnchor: boolean; // true when MediaPipe Pose provided real nose/shoulder reference
}

export interface MatchResult {
  score: number;
  isMatch: boolean;
  handsDetected: number;
  closestLabel: string | null;
  closestScore: number;
  kinematic?: KinematicEvaluation;
}

export type RepPhase = 'idle' | 'tracking' | 'holding' | 'cooldown' | 'completed';

export interface RepState {
  count: number;
  goal: number;
  phase: RepPhase;
  holdProgress: number;
  holdStartedAt: number | null;
  cooldownUntil: number;
  needsRelease: boolean;
  restStartedAt: number | null;
  restProgress: number;
  justCountedAt: number | null;
  completedAt: number | null;
}

export interface SignVisualMeta {
  hintImage: string;
  instructorPhoto: string;
  shortTip: string;
  softBg: string;
  borderActive: string;
  badgeBg: string;
  accentHex: string;
}

export const SIGN_META: Record<string, SignVisualMeta> = {
  'مساعدة': {
    hintImage: hintHelpImg,
    instructorPhoto: guideHelpImg,
    shortTip: 'افتح إيد لفوق والتانية مايلة جنبها.',
    softBg: 'bg-emerald-50',
    borderActive: 'border-emerald-500',
    badgeBg: 'bg-emerald-500',
    accentHex: '#16A34A',
  },
  'خطر': {
    hintImage: hintDangerImg,
    instructorPhoto: guideDangerImg,
    shortTip: 'ارفع إيد لفوق وحط التانية قدامها مايلة لتحت.',
    softBg: 'bg-amber-50',
    borderActive: 'border-amber-400',
    badgeBg: 'bg-amber-500',
    accentHex: '#F59E0B',
  },
  'اسعاف': {
    hintImage: hintAmbulanceImg,
    instructorPhoto: guideAmbulanceImg,
    shortTip: 'ارفع إيدك لفوق وصوابعك متنية شوية ولفها زي ما بتفك لمبة.',
    softBg: 'bg-sky-50',
    borderActive: 'border-sky-400',
    badgeBg: 'bg-sky-500',
    accentHex: '#0EA5E9',
  },
  'شرطة': {
    hintImage: hintPoliceImg,
    instructorPhoto: guidePoliceImg,
    shortTip: 'إيد مفرودة بالعرض والتانية مرفوعة لفوق والسبابة والخنصر مفرودين.',
    softBg: 'bg-pink-50',
    borderActive: 'border-pink-400',
    badgeBg: 'bg-pink-500',
    accentHex: '#EC4899',
  },
  'انا محتاج مساعدتك': {
    hintImage: hintNeedYourHelpImg,
    instructorPhoto: guideNeedYourHelpImg,
    shortTip: 'مدّ إيديك الاتنين قدّام صدرك وافتحهم ناحية قدّام.',
    softBg: 'bg-teal-50',
    borderActive: 'border-teal-500',
    badgeBg: 'bg-teal-500',
    accentHex: '#0D9488',
  },
  'انت محتاج مساعدتي؟': {
    hintImage: hintNeedMyHelpImg,
    instructorPhoto: guideNeedMyHelpImg,
    shortTip: 'مدّ إيدك قدّام ناحية اللي بتسأله، وفي الآخر ضمّ إيدك التانية كسؤال.',
    softBg: 'bg-violet-50',
    borderActive: 'border-violet-500',
    badgeBg: 'bg-violet-500',
    accentHex: '#7C3AED',
  },
};

export const FALLBACK_SIGN_META: SignVisualMeta = {
  hintImage: hintHelpImg,
  instructorPhoto: guideHelpImg,
  shortTip: 'بص على الصورة وقلّد حركة الإيدين قدام الكاميرا.',
  softBg: 'bg-emerald-50',
  borderActive: 'border-emerald-500',
  badgeBg: 'bg-emerald-500',
  accentHex: '#16A34A',
};

export function getSignMeta(label: string): SignVisualMeta {
  return SIGN_META[label] ?? FALLBACK_SIGN_META;
}

export const REP_PRAISE_MESSAGES: Record<number, string[]> = {
  1: ['أحسنت! أول مرة صح', 'برافو! كمّل'],
  2: ['ممتاز! فاضلك مرة واحدة', 'برافو! كمان مرة'],
  3: ['مبروك! خلّصت ٣ من ٣ صح'],
};

export const CHILD_WELCOME_TITLES: readonly string[] = [
  'أهلاً بيك',
  'نوّرت إشارتي',
  'يلا بينا',
  'سعداء بوجودك',
];

export const CHILD_ENCOURAGEMENTS: readonly string[] = [
  'كل إشارة بتتعلّمها بتقرّبك خطوة كبيرة لقدّام!',
  'النهاردة يوم جديد وحركة جديدة — يلا نبدأ!',
  'واحدة واحدة وعلى مهلك، المهم إنك بتحاول وبتتقدّم.',
  'تدريبك النهاردة هيخلّي إشاراتك أوضح وأسرع.',
  'جاهز تجمع ٣ نجوم في كل إشارة النهاردة؟',
  'كل محاولة بتعلّمك حاجة جديدة — كمّل زي ما أنت!',
  'إيديك هتتعلّم الإشارات بسرعة مع شوية تدريب.',
  'خلّينا نشوف كام إشارة هتعملها صح النهاردة!',
  'لو إشارة صعبة شوية، ريّح إيديك وجرّبها تاني بهدوء.',
  'خطوة صغيرة كل يوم بتعمل فرق كبير.',
];

export const GESTURE_ENGLISH: Record<string, string> = {
  'مساعدة': 'مساعدة',
  'خطر': 'خطر',
  'اسعاف': 'اسعاف',
  'شرطة': 'شرطة',
  'انا محتاج مساعدتك': 'انا محتاج مساعدتك',
  'انت محتاج مساعدتي؟': 'انت محتاج مساعدتي؟',
};

export const HAND_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

export const TARGET_REPS = 3;

export type UserRole = 'parent' | 'child' | 'admin';

export interface AuthUser {
  id: string;
  role: UserRole;
  name: string;
  email: string;
  familyId: string | null;
  familyCode: string | null;
  createdAt: number;
}

export interface UserSession {
  role: UserRole;
  name: string;
  email: string;
  userId?: string;
  familyId?: string | null;
  familyCode?: string | null;
}

export interface SignCatalogItem {
  id: string;
  label: string;
  category: string;
  description: string;
  sourceName: string;
  sourceLicense: string;
  paramNotes: Partial<Record<ParameterKey, string>>;
  isDailyDefault: boolean;
  sortOrder: number;
}

export interface FeedbackTemplate {
  id: string;
  parameter: ParameterKey | 'ok' | 'rest';
  mismatchKey: string;
  textAr: string;
  speechAr: string;
}

export interface MoveProgress {
  gestureId: string;
  label: string;
  english: string;
  repsCompleted: number;
  setsCompleted: number;
  droppedHolds: number;
  scoreSum: number;
  scoreSamples: number;
  bestScore: number;
  shapeAvg: number;
  orientationAvg: number;
  locationAvg: number;
  motionAvg: number;
  shapeFails: number;
  orientationFails: number;
  locationFails: number;
  motionFails: number;
  lastPracticedAt: number | null;
}

export interface ActivityEvent {
  id: string;
  type: 'rep' | 'set_complete' | 'struggle';
  gestureId: string;
  label: string;
  english: string;
  detail: string;
  failedParameter?: ParameterKey | null;
  scores?: {
    overall: number;
    shape: number;
    orientation: number;
    location: number;
    motion: number;
    dtwBaseline: number;
  };
  timestamp: number;
}

export interface ProgressSnapshot {
  childName: string;
  moves: Record<string, MoveProgress>;
  recentActivity: ActivityEvent[];
}

export interface WeeklyRoleStats {
  totalAttempts: number;
  correctAttempts: number;
  masteredSigns: number;
  avgOverall: number;
  avgShape: number;
  avgOrientation: number;
  avgLocation: number;
  avgMotion: number;
  avgBaseline: number;
  fails: Record<ParameterKey, number>;
}

export interface WeeklyReport {
  periodStart: number;
  periodEnd: number;
  child: WeeklyRoleStats;
  parent: WeeklyRoleStats;
  sharedExercisesTotal: number;
  sharedExercisesConfirmed: number;
  weakestParameter: ParameterKey | null;
}

export interface SharedExercise {
  id: string;
  signId: string;
  signLabel: string;
  promptText: string;
  replyText: string;
  initiatorName: string;
  initiatorRole: string;
  initiatorScore: number;
  partnerConfirmed: boolean;
  partnerScore: number | null;
  createdAt: number;
  confirmedAt: number | null;
}

export interface AdminOverview {
  totals: {
    users: number;
    families: number;
    attempts: number;
    sharedExercises: number;
  };
  roleBreakdown: Array<{ role: string; cnt: number }>;
  paramFailures: Array<{ param: string; cnt: number }>;
  families: Array<{
    id: string;
    familyCode: string;
    name: string;
    memberCount: number;
    attemptCount: number;
    createdAt: number;
  }>;
}

export type MoveStatus = 'mastered' | 'needs_repeat' | 'in_progress' | 'not_started';
