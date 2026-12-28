import { existsSync, globSync, readFileSync } from 'node:fs'
import { build } from 'esbuild'
import { defineConfig, type Plugin } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import { featureKey, type Site } from './src/core/model'
import { version } from './package.json'

// Build a separate classic content script for each site. No site means no host access.
function extension(): Plugin {
  return {
    name: 'sitecraft',
    async buildStart() {
      this.addWatchFile('src/sites')
      const scripts = []
      const workers: string[] = []
      const permissions = new Set<string>()
      const bundle = async (fileName: string, contents: string) => {
        const result = await build({
          stdin: { resolveDir: process.cwd(), contents },
          bundle: true, write: false, minify: true, format: 'iife', metafile: true,
        })
        for (const file of Object.keys(result.metafile.inputs)) {
          if (file !== '<stdin>') this.addWatchFile(file)
        }
        this.emitFile({ type: 'asset', fileName, source: result.outputFiles[0].contents })
      }

      for (const path of globSync('src/sites/*/site.json').sort()) {
        const site: Site = JSON.parse(readFileSync(path, 'utf8'))
        const id = path.split('/')[2]
        const files = globSync(`src/sites/${id}/features/*/meta.ts`).sort()
        if (!files.length) continue
        for (const permission of site.hostPermissions ?? []) permissions.add(permission)
        const imports: string[] = []
        const entries: string[] = []
        const mains: string[] = []
        for (const [i, file] of files.entries()) {
          const dir = file.slice(0, -'/meta.ts'.length)
          const feature = dir.split('/').pop()!
          const key = JSON.stringify(featureKey(id, feature))
          const content = existsSync(`${dir}/content.ts`)
          const main = existsSync(`${dir}/main.ts`)
          if (!content && !main) this.error(`${dir} 缺少 content.ts 或 main.ts`)

          imports.push(`import meta${i} from './${file}'`)
          if (content) imports.push(`import enable${i} from './${dir}/content.ts'`)
          entries.push(`${JSON.stringify(feature)}: { ...meta${i}, main: ${main}, enable: ${content ? 'enable' + i : 'undefined'} }`)
          if (main) mains.push(`import main${i} from './${dir}/main.ts'
            registerMain(${key}, main${i})`)
          if (existsSync(`${dir}/background.ts`)) {
            const name = `worker${workers.length}`
            workers.push(`import ${name} from './${dir}/background.ts'
              registerBackground(${key}, ${name})`)
          }
        }

        const matches = site.hosts.map(host => `*://${host}/*`)
        if (mains.length) {
          const pageFile = `sites/${id}.main.js`
          await bundle(pageFile, `import { registerMain } from './src/core/main'
            ${mains.join('\n')}`)
          scripts.push({ matches, js: [pageFile], run_at: 'document_start', world: 'MAIN' })
        }
        const fileName = `sites/${id}.js`
        await bundle(fileName, `import { start } from './src/core/engine'
          ${imports.join('\n')}
          start(${JSON.stringify(id)}, { ${entries.join(',')} })`)
        scripts.push({ matches, js: [fileName], run_at: 'document_start' })
      }
      if (workers.length) {
        await bundle('background.js', `import { registerBackground } from './src/core/background'
          ${workers.join('\n')}`)
      }
      const manifest = {
        manifest_version: 3, name: 'SiteCraft', version,
        description: '按网站管理网页定制功能。',
        icons: { 16: 'icon16.png', 32: 'icon32.png', 48: 'icon48.png', 128: 'icon128.png' },
        permissions: ['storage', 'activeTab'],
        host_permissions: permissions.size ? [...permissions] : undefined,
        background: workers.length ? { service_worker: 'background.js' } : undefined,
        action: { default_popup: 'popup.html' },
        options_page: 'options.html',
        content_scripts: scripts.length ? scripts : undefined,
      }
      this.emitFile({ type: 'asset', fileName: 'manifest.json', source: JSON.stringify(manifest, null, 2) })
    },
  }
}

export default defineConfig({
  plugins: [tailwindcss(), extension()],
  build: { rollupOptions: { input: ['options.html', 'popup.html'] } },
})
