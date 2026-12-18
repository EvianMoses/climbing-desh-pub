import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/** Writes sw.js from src/sw.js, with the list of files this build made. See the comment there. */
function serviceWorker(): Plugin {
  return {
    name: 'service-worker',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const built = Object.values(bundle)
        // The other alphabets of the font are not needed here.
        .filter(({ fileName }) => !/rubik-(arabic|cyrillic|latin-ext)/.test(fileName))
        .filter(({ fileName }) => fileName !== 'index.html');
      const files = ['/', ...readdirSync('public').map((f) => `/${f}`), ...built.map((f) => `/${f.fileName}`)].sort();
      const source = readFileSync('src/sw.js', 'utf8');
      // The built names carry a hash of their contents; the page and the public files do not.
      const version = createHash('sha256').update(JSON.stringify(files)).update(source).update(readFileSync('index.html'));
      for (const f of readdirSync('public')) version.update(readFileSync(`public/${f}`));
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: source
          .replace('__FILES__', JSON.stringify(files))
          .replace('__VERSION__', version.digest('hex').slice(0, 12)),
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), serviceWorker()],
});
