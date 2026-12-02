// Vite inlines this in index.html so a cached page can still update if
// its old hashed game bundle has already been removed from the server.
(() => {
  const meta = (page, name) => page.querySelector('meta[name="fortress-' + name + '"]')?.content
  const running = {version: meta(document, 'version'), commit: meta(document, 'commit')}
  const label = document.getElementById('build-label')
  label.textContent = 'v' + running.version + ' · ' + running.commit.slice(0, 7)
  label.title = running.commit
  if (meta(document, 'updates') !== 'enabled') return

  const root = new URL('./', location.href)
  const notices = [...document.querySelectorAll('[data-update-notice]')]
  const buttons = notices.map(notice => notice.querySelector('button'))
  const messages = notices.map(notice => notice.querySelector('[role=status]'))
  let checking = false
  let busy = false
  let checkedAt = 0

  function status(text) {
    messages.forEach(message => { message.textContent = text })
  }

  function freshUrl(file) {
    const url = new URL(file, root)
    url.searchParams.set('_fresh', Date.now().toString(36) + '-' + Math.random().toString(36).slice(2))
    return url
  }

  async function latest() {
    const response = await fetch(freshUrl('version.json'), {cache: 'no-store', mode: 'same-origin'})
    if (!response.ok) throw new Error('Version manifest unavailable')
    const release = await response.json()
    if (typeof release?.version !== 'string' || !/^\d+\.\d+\.\d+(?:[-+][\w.+-]+)?$/.test(release.version) ||
        typeof release.commit !== 'string' || !/^[a-f0-9]{40}$/.test(release.commit)) {
      throw new Error('Invalid version manifest')
    }
    return release
  }

  const changed = release => release.commit !== running.commit || release.version !== running.version

  async function check() {
    if (busy || checking || Date.now() - checkedAt < 30000) return
    checkedAt = Date.now()
    checking = true
    try {
      const release = await latest()
      if (!busy) notices.forEach(notice => { notice.hidden = !changed(release) })
    } catch {
      // Offline, delayed Pages deploys, and older sites without a manifest
      // leave the current game available.
    } finally {
      checking = false
    }
  }

  async function update() {
    if (busy) return
    busy = true
    buttons.forEach(button => { button.disabled = true })
    status('최신 빌드 확인 중…')
    try {
      const release = await latest()
      if (!changed(release)) {
        notices.forEach(notice => { notice.hidden = true })
        status('')
        return
      }
      const url = freshUrl('index.html')
      url.searchParams.set('build', release.commit)
      const response = await fetch(url, {cache: 'no-store', mode: 'same-origin'})
      if (!response.ok) throw new Error('New game page unavailable')
      const page = new DOMParser().parseFromString(await response.text(), 'text/html')
      if (meta(page, 'commit') !== release.commit || meta(page, 'version') !== release.version) {
        throw new Error('Pages returned a different build')
      }
      // The running game synchronously saves to the existing origin before
      // navigation. If no game bundle loaded, no in-memory run needs saving.
      if (!window.dispatchEvent(new Event('fortress:before-update', {cancelable: true}))) {
        status('회차를 저장할 수 없어 업데이트를 중단했습니다.')
        return
      }
      location.replace(url.href)
    } catch {
      status('최신 파일을 아직 불러올 수 없습니다. 잠시 후 다시 시도하세요.')
    } finally {
      busy = false
      buttons.forEach(button => { button.disabled = false })
    }
  }

  buttons.forEach(button => button.addEventListener('click', update))
  window.addEventListener('pageshow', check)
  window.addEventListener('online', () => { checkedAt = 0; void check() })
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void check()
  })
  void check()
})()
