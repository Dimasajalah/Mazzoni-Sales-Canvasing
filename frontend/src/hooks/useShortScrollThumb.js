// frontend/src/hooks/useShortScrollThumb.js
// Thumb scroll bar pendek ala Figma 48/49 (4 x 202,12 px, jalur 4px). Scroll bar bawaan disembunyikan di journeytaskinfo.css.
// always = true: jalur dan penggeser tetap tampil walau isi halaman tidak perlu digulir (mis. Order Totals).
import { useEffect, useRef } from 'react'

export function useShortScrollThumb(watch, always = false) {
  const scrollRef = useRef(null)
  const trackRef = useRef(null)
  const thumbRef = useRef(null)

  useEffect(() => {
    const el = scrollRef.current
    const track = trackRef.current
    const thumb = thumbRef.current
    if (!el || !track || !thumb) return undefined
    const update = () => {
      const max = el.scrollHeight - el.clientHeight
      if (max <= 4 && !always) { track.style.display = 'none'; return }
      const trackH = el.clientHeight - 8
      const h = Math.min(202.12, trackH - 10)
      const ratio = max > 4 ? el.scrollTop / max : 0
      track.style.display = 'block'
      track.style.top = `${el.offsetTop + 4}px`
      track.style.height = `${trackH}px`
      thumb.style.height = `${h}px`
      thumb.style.top = `${4.91 + ratio * (trackH - h - 9.82)}px`
    }
    update()
    el.addEventListener('scroll', update, { passive: true })
    let ro
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(update)
      ro.observe(el)
      Array.from(el.children).forEach((c) => ro.observe(c))
    }
    return () => {
      el.removeEventListener('scroll', update)
      ro?.disconnect()
    }
  }, [watch, always])

  return { scrollRef, trackRef, thumbRef }
}