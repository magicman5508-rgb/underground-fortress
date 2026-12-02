import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {defineConfig} from 'vite'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const {version} = JSON.parse(read('./package.json'))
const isCommit = value => /^[a-f0-9]{40}$/.test(value ?? '')

function buildCommit() {
  if (isCommit(process.env.GITHUB_SHA)) return process.env.GITHUB_SHA
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], {
      encoding: 'utf8',
      cwd: new URL('.', import.meta.url),
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
  } catch {
    return 'local'
  }
}

export default defineConfig(({command}) => {
  const release = {version, commit: buildCommit()}
  return {
    base: './',
    plugins: [{
      name: 'fortress-release',
      transformIndexHtml() {
        return [
          {tag: 'meta', attrs: {name: 'fortress-version', content: release.version}, injectTo: 'head'},
          {tag: 'meta', attrs: {name: 'fortress-commit', content: release.commit}, injectTo: 'head'},
          {tag: 'script', children: read('./src/update.js'), injectTo: 'body'},
          ...(command === 'build'
            ? [{tag: 'meta', attrs: {name: 'fortress-updates', content: 'enabled'}, injectTo: 'head'}]
            : []),
        ]
      },
      generateBundle() {
        this.emitFile({type: 'asset', fileName: 'version.json', source: JSON.stringify(release) + '\n'})
      },
    }],
  }
})
