/**
 * Reusable pure-tone audiogram SVG generator for ENT questions.
 */
export function generateAudiogramSvg({ pattern = "otosclerosis", label = "Pure Tone Audiogram (Right Ear)" } = {}) {
  const configs = {
    otosclerosis: {
      ac: [[40, 85], [95, 95], [150, 95], [205, 85], [260, 75], [315, 70]],
      bc: [[40, 35], [95, 38], [150, 42], [205, 68], [260, 40], [315, 38]] // Carhart notch at 2kHz
    },
    presbycusis: {
      ac: [[40, 35], [95, 40], [150, 50], [205, 75], [260, 100], [315, 115]],
      bc: [[40, 33], [95, 38], [150, 48], [205, 73], [260, 98], [315, 113]]
    }
  };
  const cfg = configs[pattern] || configs.otosclerosis;
  const acPts = cfg.ac.map((p) => p.join(",")).join(" ");
  const bcPts = cfg.bc.map((p) => p.join(",")).join(" ");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 150" width="360" height="150" style="background:#11131a;border:1px solid #3c4358;">
  <text x="12" y="18" fill="#a7b0c2" font-family="monospace" font-size="10">${label}</text>
  <polyline points="${acPts}" fill="none" stroke="#e10600" stroke-width="2"/>
  <polyline points="${bcPts}" fill="none" stroke="#00e5ff" stroke-width="2" stroke-dasharray="4 3"/>
  <text x="12" y="140" fill="#e10600" font-family="monospace" font-size="9">O—O Air Conduction</text>
  <text x="140" y="140" fill="#00e5ff" font-family="monospace" font-size="9">[--[ Bone Conduction</text>
</svg>`;
}
