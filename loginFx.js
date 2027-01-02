// Sign-in animations. Reads only the password length, never the password itself.
(function () {
  if (window.mdLoginFx) return
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
  const $ = (s) => document.querySelector(s)
  const wait = (ms) => new Promise((r) => setTimeout(r, ms))
  let bend = 0, speed = 0, target = 0, frame = 0, length = 0, message = ''

  function draw() {
    const path = $('.md-string path')
    if (!path) return (frame = 0)
    // spring: the string overshoots and settles
    speed = (speed + (target - bend) * 0.16) * 0.82
    bend += speed
    path.setAttribute('d', `M2 20 Q150 ${20 + bend * 2} 298 20`)
    frame = Math.abs(speed) + Math.abs(target - bend) > 0.05 ? requestAnimationFrame(draw) : 0
  }
  function set(state, sag, text) {
    const box = $('.md-pass-wrap')
    if (!box) return
    box.dataset.state = state
    box.querySelector('.md-hint').textContent = text
    target = still() ? 0 : sag
    if (!frame) frame = requestAnimationFrame(draw)
  }
  document.addEventListener('input', (e) => {
    if (!e.target.closest('.md-pass')) return
    length = e.target.value.length
    message = ''
    if (!length) set('', 0, '')
    else if (length < 6) { speed += 2; set('weak', 3 + length * 1.4, 'Keep typing…') }
    else { speed -= 3; set('ok', 0, 'Ready to sign in.') }
  })

  function dot(x, y) {
    const d = document.createElement('i')
    d.className = 'md-dot'
    d.style.left = x + 'px'
    d.style.top = y + 'px'
    document.body.appendChild(d)
    return d
  }
  // Wrong password: the string pulls down, then flings the dots out of the field
  async function reject(error) {
    if (!/invalid|incorrect|wrong|password|credential|401/i.test(error || '')) return
    const input = $('.md-pass input')
    if (!input) return
    message = 'Thrown out. Check your username and password.'
    set('bad', 22, message)
    if (still()) return
    await wait(280)
    const r = input.getBoundingClientRect()
    const n = Math.min(length || 8, 18)
    set('bad', 0, message)
    speed -= 9
    for (let i = 0; i < n; i++) {
      const x = r.left + 16 + i * 11, y = r.top + r.height / 2
      const a = Math.PI * (1.1 + (0.8 * i) / Math.max(1, n - 1))
      dot(x, y).animate(
        [
          { transform: 'translate(0,14px)', opacity: 1 },
          { transform: `translate(${Math.cos(a) * 110}px,${Math.sin(a) * 160}px)`, opacity: 1, offset: 0.45 },
          { transform: `translate(${Math.cos(a) * 240}px,${Math.sin(a) * 60 + 380}px)`, opacity: 0 },
        ],
        { duration: 1100, easing: 'cubic-bezier(.2,.6,.4,1)', fill: 'forwards' },
      ).onfinish = function () { this.effect.target.remove() }
    }
  }
  // Correct password: dots circle up, the ring draws, then the tick
  async function success() {
    const card = $('.md-card'), input = $('.md-pass input')
    if (!card) return
    set('ok', 0, 'Signed in.')
    const button = card.querySelector('.md-submit')
    if (button) button.dataset.done = 'Signed in'
    card.classList.add('is-ok')
    if (still()) return wait(500)
    const c = card.querySelector('.md-done').getBoundingClientRect()
    const r = input.getBoundingClientRect()
    const cx = c.left + c.width / 2, cy = c.top + c.height / 2
    const n = Math.min(Math.max(length, 8), 18)
    for (let i = 0; i < n; i++) {
      const x = r.left + 16 + i * 11, y = r.top + r.height / 2
      const a = (i / n) * Math.PI * 2
      const at = (turn) => `translate(${cx + Math.cos(a + turn) * 44 - x}px,${cy + Math.sin(a + turn) * 44 - y}px)`
      dot(x, y).animate(
        [{ transform: 'none' }, { transform: at(0), offset: 0.5 }, { transform: at(1.2), opacity: 1, offset: 0.85 }, { transform: at(2), opacity: 0 }],
        { duration: 1200, easing: 'ease-in-out', fill: 'forwards' },
      ).onfinish = function () { this.effect.target.remove() }
    }
    await wait(2000)
  }
  window.mdLoginFx = { reject, success }
})()
