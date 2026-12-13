import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * Photos keep their file names when they are replaced, so browsers would go on
 * showing a cached copy. This gives each team a short fingerprint of its photo
 * files, which the app adds to the photo links: a replaced photo gets a new
 * link, and every untouched photo stays cached.
 */
function photoVersions(): Plugin {
  const name = 'virtual:photo-versions'
  const resolved = '\0' + name
  return {
    name: 'photo-versions',
    resolveId: (id) => (id === name ? resolved : undefined),
    load(id) {
      if (id !== resolved) return
      const root = join(import.meta.dirname, 'public/img')
      const hashes = new Map<string, ReturnType<typeof createHash>>()
      for (const kind of ['p', 't', 'h']) {
        for (const file of readdirSync(join(root, kind)).sort()) {
          if (!file.endsWith('.webp')) continue
          // Heads are named <team id>-<n>.webp; the rest are <team id>.webp.
          const team = file.replace(kind === 'h' ? /-\d+\.webp$/ : /\.webp$/, '')
          if (!hashes.has(team)) hashes.set(team, createHash('sha256'))
          hashes.get(team)!.update(`${kind}/${file}`).update(readFileSync(join(root, kind, file)))
        }
      }
      const versions = Object.fromEntries(
        [...hashes].map(([team, hash]) => [team, hash.digest('hex').slice(0, 6)]),
      )
      return `export default ${JSON.stringify(versions)}`
    },
  }
}

// Relative base so the site works from any GitHub Pages path.
export default defineConfig({
  base: './',
  plugins: [react(), photoVersions()],
})
