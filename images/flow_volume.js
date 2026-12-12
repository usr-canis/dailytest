/**
 * Reusable spirometry flow-volume loop SVG generator.
 */
export function generateFlowVolumeSvg({ pattern = "obstructive", label = "Flow-Volume Loop" } = {}) {
  const path = pattern === "restrictive"
    ? "M 220 90 Q 205 28 175 45 L 115 90 Q 170 128 220 90 Z"
    : "M 260 90 Q 230 22 195 55 Q 150 85 80 90 Q 170 132 260 90 Z";

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 150" width="360" height="150" style="background:#11131a;border:1px solid #3c4358;">
  <line x1="40" y1="90" x2="320" y2="90" stroke="#3c4358" stroke-width="1"/>
  <line x1="80" y1="20" x2="80" y2="140" stroke="#3c4358" stroke-width="1"/>
  <text x="12" y="18" fill="#a7b0c2" font-family="monospace" font-size="10">${label}</text>
  <path d="${path}" fill="rgba(0,229,255,0.12)" stroke="#00e5ff" stroke-width="2.2"/>
</svg>`;
}
