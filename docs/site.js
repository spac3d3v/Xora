// Point the button at the latest installer. Without this it opens the releases page.
const button = document.querySelector('[data-download]')
const note = document.querySelector('[data-note]')
fetch('https://api.github.com/repos/spac3d3v/Xora/releases/latest')
  .then(response => (response.ok ? response.json() : Promise.reject(response.status)))
  .then(release => {
    const setup = release.assets.find(a => a.name.endsWith('_x64-setup.exe'))
    if (!setup) return
    button.href = setup.browser_download_url
    note.textContent = `Version ${release.tag_name.replace(/^v/, '')} · ${(setup.size / 1048576).toFixed(1)} MB · Free`
  })
  .catch(() => {})
button.addEventListener('click', () => {
  if (button.href.endsWith('.exe')) note.textContent = 'Downloading. Open the file to install.'
})

const command = document.querySelector('.command'), code = command.querySelector('code')
const state = document.querySelector('[data-copied]')
command.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(code.textContent)
    state.textContent = 'Copied'
  } catch {
    getSelection().selectAllChildren(code)
    state.textContent = 'Press Ctrl C'
  }
  setTimeout(() => { state.textContent = 'Copy' }, 2000)
})

// If the developer picture cannot load, leave it out.
const avatar = document.querySelector('.dev img')
const drop = () => avatar.remove()
if (avatar.complete && !avatar.naturalWidth) drop()
else avatar.addEventListener('error', drop)
