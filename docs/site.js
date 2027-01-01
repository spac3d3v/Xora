const $ = selector => document.querySelector(selector)
const $$ = selector => [...document.querySelectorAll(selector)]
const calm = matchMedia('(prefers-reduced-motion: reduce)')

// Download: point the button at the installer itself. Without this it opens the releases page.
const button = $('[data-download]'), note = $('[data-note]')
fetch('https://api.github.com/repos/spac3d3v/Xora/releases/latest')
  .then(response => (response.ok ? response.json() : Promise.reject(response.status)))
  .then(release => {
    const setup = release.assets.find(a => a.name.endsWith('_x64-setup.exe'))
    if (!setup) return
    button.href = setup.browser_download_url
    note.textContent = `Version ${release.tag_name.replace(/^v/, '')}, ${(setup.size / 1048576).toFixed(1)} MB. Free, for Windows PCs.`
  })
  .catch(() => {})
button.addEventListener('click', () => {
  if (!button.href.endsWith('.exe')) return
  button.classList.add('started')
  note.textContent = 'Downloading. Open the file when it finishes to install.'
  setTimeout(() => button.classList.remove('started'), 4000)
})

// Reveal sections as they arrive.
document.documentElement.classList.add('js')
const seen = new IntersectionObserver(entries => entries.forEach(e => {
  if (e.isIntersecting) { e.target.classList.add('seen'); seen.unobserve(e.target) }
}), { rootMargin: '0px 0px -10% 0px' })
$$('[data-reveal]').forEach(section => seen.observe(section))

// Screenshot settles flat as it scrolls up the screen.
const shot = $('.shot')
let queued = false
const lean = () => {
  queued = false
  const top = shot.getBoundingClientRect().top / innerHeight
  shot.style.setProperty('--lean', calm.matches ? 0 : Math.min(1, Math.max(0, (top - .15) / .7)).toFixed(3))
}
const request = () => { if (!queued) { queued = true; requestAnimationFrame(lean) } }
addEventListener('scroll', request, { passive: true })
addEventListener('resize', request)
lean()

// Feature list: behaves like a folder.
const rows = $$('.file'), peek = $('#peek')
let at = 0
const pick = n => {
  at = (n + rows.length) % rows.length
  rows.forEach((row, i) => row.setAttribute('aria-pressed', i === at))
}
const open = () => {
  $('#peek-name').textContent = rows[at].querySelector('strong').textContent
  $('#peek-text').textContent = rows[at].querySelector('span').textContent
  peek.showModal()
}
rows.forEach((row, i) => {
  row.addEventListener('click', event => {
    pick(i)
    if (matchMedia('(pointer: coarse)').matches) open()
    else if (event.detail) row.focus()
  })
  row.addEventListener('dblclick', open)
  row.addEventListener('keydown', event => {
    if (event.key === ' ') { event.preventDefault(); pick(i); open() }
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
    if (step) { event.preventDefault(); pick(i + step); rows[at].focus() }
  })
  row.addEventListener('keyup', event => { if (event.key === ' ') event.preventDefault() })
})
peek.addEventListener('keydown', event => { if (event.key === ' ') { event.preventDefault(); peek.close() } })
peek.addEventListener('click', () => peek.close())

// Terminal commands.
let shell = 'ps'
const copy = $('.copy')
$$('[data-shell]').forEach(tab => tab.addEventListener('click', () => {
  shell = tab.dataset.shell
  $$('[data-shell]').forEach(t => t.setAttribute('aria-pressed', t === tab))
  $$('[data-command]').forEach(c => { c.hidden = c.dataset.command !== shell })
}))
copy.addEventListener('click', async () => {
  const command = $(`[data-command="${shell}"]`)
  try {
    await navigator.clipboard.writeText(command.textContent)
    copy.textContent = 'Copied'
  } catch {
    getSelection().selectAllChildren(command)
    copy.textContent = 'Press Ctrl C'
  }
  setTimeout(() => { copy.textContent = 'Copy' }, 2000)
})
