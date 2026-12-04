const AUTO_COLORS = ['#0E7490', '#9333EA', '#BE185D', '#B45309', '#15803D', '#4338CA', '#0F766E', '#B91C1C']

export function autoCategoryIcon(key, name) {
  let h = 0
  for (const ch of String(key || name || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  const letter = (String(name || key || '?').trim()[0] || '?').toUpperCase()
  return { bg: AUTO_COLORS[h % AUTO_COLORS.length], letter }
}