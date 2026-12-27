import { defineConfig } from 'vite';

export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/assets/the-challenges/' : '/',
  publicDir: command === 'build' ? false : 'public',
  build: {
    target: 'es2022',
    assetsDir: 'build',
    assetsInlineLimit: 0,
    sourcemap: false,
    cssCodeSplit: false,
    chunkSizeWarningLimit: 950,
    rolldownOptions: {
      output: {
        codeSplitting: { groups: [{ name: 'engine', test: /node_modules\/(?:three|meshoptimizer)\// }] },
        entryFileNames: 'build/[name]-[hash].mjs',
        chunkFileNames: 'build/[name]-[hash].mjs'
      }
    }
  }
}));
