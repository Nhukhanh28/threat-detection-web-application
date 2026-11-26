export function clampTrustScore(score) {
  return Math.max(0, Math.min(100, Number(score)));
}
