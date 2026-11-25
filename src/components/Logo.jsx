// Logo AeroLog: squircle pink dirgantara, pesawat putih terbang di atas garis grafik data
// (respons step) — "penerbangan + analisis log" dalam satu ikon sederhana.
export default function Logo({ size = 28 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-label="AeroLog" style={{ flex: 'none' }}>
      <defs>
        <linearGradient id="alg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff6fb5" />
          <stop offset="1" stopColor="#f0287a" />
        </linearGradient>
      </defs>
      <path d="M50 2C14 2 2 14 2 50s12 48 48 48 48-12 48-48S86 2 50 2z" fill="url(#alg)" />
      {/* garis data (grafik respons) */}
      <path d="M16 74 H34 L40 52 Q44 40 50 46 T62 50 T84 49" fill="none" stroke="#fff" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />
      {/* pesawat (tampak atas), hidung ke kanan-atas */}
      <g transform="translate(68 27) rotate(45)">
        <path d="M0 -17 C2 -17 2.6 -13 2.6 -10 L2.6 -4 L16 4 L16 8 L2.6 4 L2.2 11 L7 14.5 L7 17 L0 15.5 L-7 17 L-7 14.5 L-2.2 11 L-2.6 4 L-16 8 L-16 4 L-2.6 -4 L-2.6 -10 C-2.6 -13 -2 -17 0 -17 Z" fill="#fff" />
      </g>
    </svg>
  );
}
