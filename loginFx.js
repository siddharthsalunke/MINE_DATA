// Sign-in animation: falling password dots. Reads only the password length, never the password.
(function () {
  if (window.mdLoginFx) return
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
  const $ = (s) => document.querySelector(s)
  const wait = (ms) => new Promise((r) => setTimeout(r, ms))
  const R = 5, GRAVITY = 0.55, BOUNCE = 0.52
  let dots = [], canvas = null, frame = 0, tick = null, pointer = null

  // one dot in the field for each character
  function sync() {
    const input = $('.md-pass input'), row = $('.md-dots')
    if (!input || !row) {
      if (!$('.md-card') && canvas) clear()
      return
    }
    const max = Math.max(1, Math.floor((input.clientWidth - 90) / 14))
    const n = Math.min(input.value.length, max)
    while (row.children.length < n) row.appendChild(document.createElement('i'))
    while (row.children.length > n) row.lastChild.remove()
    row.classList.toggle('focus', document.activeElement === input)
  }
  setInterval(sync, 150)
  document.addEventListener('focusin', sync)
  document.addEventListener('focusout', () => setTimeout(sync))

  let before = 0
  document.addEventListener('beforeinput', (e) => {
    if (e.target.closest('.md-pass')) before = e.target.value.length
  })
  document.addEventListener('input', (e) => {
    if (!e.target.closest('.md-pass')) return
    const added = e.target.value.length - before
    before = e.target.value.length
    // each new letter clears one fallen dot
    if (added > 0) dots.filter((d) => !d.leaving).slice(0, added).forEach((d) => (d.leaving = true))
    const box = $('.md-pass-wrap')
    if (box) { box.dataset.state = ''; box.querySelector('.md-hint').textContent = '' }
    sync()
  })
  window.addEventListener('pointermove', (e) => {
    const dx = pointer ? e.clientX - pointer.x : 0, dy = pointer ? e.clientY - pointer.y : 0
    pointer = { x: e.clientX, y: e.clientY }
    for (const d of dots) {
      if (!tick && Math.hypot(d.x - e.clientX, d.y - e.clientY) < 18) {
        d.vx = Math.max(-14, Math.min(14, dx * 0.7))
        d.vy = Math.max(-14, Math.min(14, dy * 0.7)) - 3
      }
    }
  })

  function stage() {
    if (!canvas) {
      canvas = document.createElement('canvas')
      canvas.className = 'md-stage'
      canvas.setAttribute('aria-hidden', 'true')
      document.body.appendChild(canvas)
    }
    if (!frame) frame = requestAnimationFrame(step)
  }
  function clear() {
    cancelAnimationFrame(frame)
    canvas?.remove()
    canvas = null; frame = 0; dots = []; tick = null
  }
  // positions of the field dots on screen
  function origins(n) {
    const row = $('.md-dots')
    const shown = [...(row?.children || [])].map((el) => {
      const r = el.getBoundingClientRect()
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
    })
    const r = $('.md-pass input').getBoundingClientRect()
    return Array.from({ length: n }, (_, i) => shown[i] || { x: r.left + 20 + (i % 16) * 14, y: r.top + r.height / 2 })
  }

  function physics(button) {
    for (const d of dots) {
      d.vy += GRAVITY
      d.x += d.vx
      d.y += d.vy
      if (button) {
        const nx = Math.max(button.left + 10, Math.min(d.x, button.right - 10))
        const ny = Math.max(button.top, Math.min(d.y, button.bottom))
        const dist = Math.hypot(d.x - nx, d.y - ny)
        if (dist < R && d.vy > 0 && d.y < button.top + R) {
          d.y = button.top - R
          d.vy *= -BOUNCE
          d.vx += d.x < button.left + button.width / 2 ? -0.22 : 0.22 // roll to the nearer edge
        }
      }
      if (d.y > innerHeight - R) {
        d.y = innerHeight - R
        d.vy = Math.abs(d.vy) < 1.4 ? 0 : -d.vy * BOUNCE
        d.vx *= 0.975
      }
      if (d.x < R || d.x > innerWidth - R) {
        d.x = Math.max(R, Math.min(innerWidth - R, d.x))
        d.vx *= -BOUNCE
      }
    }
    // dots push each other apart
    for (let i = 0; i < dots.length; i++) {
      for (let j = i + 1; j < dots.length; j++) {
        const a = dots[i], b = dots[j]
        const dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy)
        if (dist > 0 && dist < R * 2) {
          const push = (R * 2 - dist) / 2, ux = dx / dist, uy = dy / dist
          a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push
          a.vx -= ux * push * 0.3; b.vx += ux * push * 0.3
        }
      }
    }
  }
  function step(now) {
    if (!canvas) return
    const ratio = devicePixelRatio || 1
    if (canvas.width !== Math.round(innerWidth * ratio) || canvas.height !== Math.round(innerHeight * ratio)) {
      canvas.width = Math.round(innerWidth * ratio)
      canvas.height = Math.round(innerHeight * ratio)
    }
    const c = canvas.getContext('2d')
    c.setTransform(ratio, 0, 0, ratio, 0, 0)
    c.clearRect(0, 0, innerWidth, innerHeight)
    if (tick) {
      for (const d of dots) {
        const t = Math.max(0, Math.min(1, (now - tick - d.delay) / 650))
        const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
        d.x = d.fx + (d.tx - d.fx) * ease
        d.y = d.fy + (d.ty - d.fy) * ease - Math.sin(Math.PI * t) * 40
      }
    } else {
      physics($('.md-submit')?.getBoundingClientRect())
    }
    for (const d of dots) {
      if (d.leaving) d.size -= 0.09
      c.beginPath()
      c.arc(d.x, d.y, Math.max(0, d.r * d.size), 0, Math.PI * 2)
      c.fillStyle = d.color
      c.fill()
    }
    dots = dots.filter((d) => d.size > 0)
    frame = dots.length ? requestAnimationFrame(step) : 0
  }

  const color = (name, fallback) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback

  // Wrong password: shake, then the dots fall out, roll over the button and drop
  function reject(error) {
    if (!/invalid|incorrect|wrong|password|credential|401/i.test(error || '')) return
    const input = $('.md-pass input'), box = $('.md-pass-wrap'), card = $('.md-card')
    if (!input || !box) return
    box.dataset.state = 'bad'
    box.querySelector('.md-hint').textContent = 'Wrong username or password. Please try again.'
    if (still()) return
    card.animate(
      [0, -11, 10, -8, 6, -3, 0].map((x) => ({ transform: `translateX(${x}px)` })),
      { duration: 480, easing: 'ease-out' },
    )
    const n = Math.min(input.value.length || 8, 32)
    const fill = color('--accent', '#3978f6')
    dots = origins(n).map((p, i) => ({
      x: p.x, y: p.y, r: R, size: 1, color: fill,
      vx: (i - n / 2) * 0.22 + (Math.random() - 0.5) * 2.4,
      vy: -2 - Math.random() * 3.5,
    }))
    $('.md-dots')?.replaceChildren()
    stage()
  }
  // Called only after the server has accepted the login: dots form a check mark
  async function success() {
    const card = $('.md-card'), input = $('.md-pass input')
    if (!card || !input) return
    const button = card.querySelector('.md-submit')
    if (button) button.dataset.done = 'Signed in'
    $('.md-pass-wrap .md-hint').textContent = 'Signed in.'
    const from = origins(Math.min(input.value.length || 8, 22))
    card.classList.add('is-ok')
    if (still()) return wait(500)
    const m = card.querySelector('.md-done').getBoundingClientRect()
    const cx = m.left + m.width / 2, cy = m.top + m.height / 2
    const total = 22, fill = color('--accent', '#3978f6')
    // evenly spaced points along the two strokes of the tick
    const a = [-56, 2], b = [-18, 38], d = [58, -38]
    const l1 = Math.hypot(b[0] - a[0], b[1] - a[1]), l2 = Math.hypot(d[0] - b[0], d[1] - b[1])
    const point = (i) => {
      const s = (i / (total - 1)) * (l1 + l2)
      const [p, q, t] = s <= l1 ? [a, b, s / l1] : [b, d, (s - l1) / l2]
      return [cx + p[0] + (q[0] - p[0]) * t, cy + p[1] + (q[1] - p[1]) * t]
    }
    const pool = [...dots.map((o) => ({ x: o.x, y: o.y })), ...from]
    dots = Array.from({ length: total }, (_, i) => {
      const p = pool[i % pool.length], [tx, ty] = point(i)
      return { x: p.x, y: p.y, fx: p.x, fy: p.y, tx, ty, delay: i * 22, r: 6.5, size: 1, color: fill }
    })
    $('.md-dots')?.replaceChildren()
    tick = performance.now()
    stage()
    card.classList.add('is-drawing')
    await wait(2000)
    clear()
  }
  window.mdLoginFx = { reject, success }
})()
