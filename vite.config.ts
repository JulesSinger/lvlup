import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * La liste des fichiers d'une version (02/12/2026), lue par le service worker
 * (`public/sw.js`) : il les garde TOUS avant de remplacer la page gardée.
 * Sans elle, il gardait la page d'une nouvelle version sans le code qu'elle
 * appelle — ouverte sans réseau (Auchan), elle restait noire. Le lecteur de
 * code-barres (.wasm, 1 Mo) n'y est pas : il ne sert qu'avec du réseau.
 */
function precacheList(): Plugin {
  return {
    name: 'atlas-precache-list',
    apply: 'build',
    generateBundle(_options, bundle) {
      const files = Object.keys(bundle)
        .filter((name) => name.startsWith('assets/') && !name.endsWith('.wasm') && !name.endsWith('.map'))
        .map((name) => `/${name}`)
        .sort()
      this.emitFile({ type: 'asset', fileName: 'precache.json', source: JSON.stringify({ files }) })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), precacheList()],
})
