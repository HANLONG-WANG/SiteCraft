import { existsSync, globSync, readFileSync } from 'node:fs'
import { build } from 'esbuild'
import { defineConfig, type Plugin } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import type { Site } from './src/core/model'
import { version } from './package.json'

// Build a separate classic content script for each site. No site means no host access.
function extension(): Plugin {
  return {
    name: 'sitecraft',
    async buildStart() {
      this.addWatchFile('src/sites')
      this.addWatchFile('src/core/engine.ts')
      const scripts = []
      for (const path of globSync('src/sites/*/site.json').sort()) {
        const site: Site = JSON.parse(readFileSync(path, 'utf8'))
        const id = path.split('/')[2]
        const files = globSync(`src/sites/${id}/features/*.ts`).sort()
        if (!files.length) continue
        const imports = files.map((file, i) => `import f${i} from './${file}'`)
        const entries = files.map((file, i) => `"${file.split('/').pop()!.slice(0,-3)}": f${i}`)
        const result = await build({
          stdin: {
            resolveDir: process.cwd(),
            contents: `import { start } from './src/core/engine'
              ${imports.join('\n')}
              start("${id}", { ${entries.join(',')} })`,
          },
          bundle: true, write: false, minify: true, format: 'iife',
        })
        const fileName = `sites/${id}.js`
        this.emitFile({ type: 'asset', fileName, source: result.outputFiles[0].contents })
        const matches = site.hosts.map(host => `*://${host}/*`)
        const main = `src/sites/${id}/main.ts`
        if (existsSync(main)) {
          const page = await build({
            entryPoints: [main], bundle: true, write: false, minify: true, format: 'iife',
          })
          const pageFile = `sites/${id}.main.js`
          this.emitFile({ type: 'asset', fileName: pageFile, source: page.outputFiles[0].contents })
          scripts.push({ matches, js: [pageFile], run_at: 'document_start', world: 'MAIN' })
        }
        scripts.push({ matches, js: [fileName], run_at: 'document_start' })
      }
      const manifest = {
        manifest_version: 3, name: 'SiteCraft', version,
        description: '按网站管理网页定制功能。',
        icons: { 16: 'icon16.png', 32: 'icon32.png', 48: 'icon48.png', 128: 'icon128.png' },
        permissions: ['storage', 'activeTab'],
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
