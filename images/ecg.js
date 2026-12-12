/**
 * Reusable clinical ECG SVG generator for NEET PG questions.
 * @param {object} opts
 * @param {"stemi-anterior"|"stemi-inferior"|"afib"|"vtach"|"hyperkalemia"} opts.pattern
 * @param {string} [opts.label]
 * @returns {string} SVG markup string
 */
export function generateEcgSvg({ pattern = "stemi-anterior", label = "Lead II / Precordial Rhythm Strip" } = {}) {
  const paths = {
    "stemi-anterior":
      "M 10 90 L 45 90 Q 52 78 58 90 L 70 90 L 74 102 L 80 35 L 86 68 L 118 68 Q 130 62 142 90 L 185 90 Q 192 78 198 90 L 210 90 L 214 102 L 220 35 L 226 68 L 258 68 Q 270 62 282 90 L 340 90",
    "stemi-inferior":
      "M 10 90 L 45 90 Q 52 80 58 90 L 72 90 L 78 40 L 84 72 L 112 72 Q 124 64 136 90 L 185 90 Q 192 80 198 90 L 212 90 L 218 40 L 224 72 L 252 72 Q 264 64 276 90 L 340 90",
    "afib":
      "M 10 90 Q 16 86 22 92 Q 28 87 34 91 L 40 32 L 45 104 L 50 90 Q 62 86 72 92 Q 80 88 92 90 Q 104 86 114 91 L 120 32 L 125 104 L 130 90 Q 145 87 160 91 Q 175 86 190 90 Q 202 87 215 91 L 220 32 L 225 104 L 230 90 Q 250 86 270 91 L 340 90",
    "hyperkalemia":
      "M 10 95 L 55 95 L 64 108 L 72 45 L 80 95 L 92 95 L 106 24 L 120 95 L 165 95 L 174 108 L 182 45 L 190 95 L 202 95 L 216 24 L 230 95 L 340 95",
    "vtach":
      "M 10 85 Q 25 20 40 85 Q 55 130 70 85 Q 85 20 100 85 Q 115 130 130 85 Q 145 20 160 85 Q 175 130 190 85 Q 205 20 220 85 Q 235 130 250 85 Q 265 20 280 85 Q 295 130 310 85 L 340 85"
  };

  const safeLabel = String(label)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  const d = paths[pattern] || paths["stemi-anterior"];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 150" width="360" height="150" style="background:#140d10;border:1px solid #3c4358;">
  <defs>
    <pattern id="ecgGrid" width="12" height="12" patternUnits="userSpaceOnUse">
      <path d="M 12 0 L 0 0 0 12" fill="none" stroke="#3a1c22" stroke-width="0.6"/>
    </pattern>
  </defs>
  <rect width="360" height="150" fill="url(#ecgGrid)"/>
  <text x="12" y="18" fill="#a7b0c2" font-family="monospace" font-size="10">${safeLabel}</text>
  <path d="${d}" fill="none" stroke="#00e5ff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;
}
