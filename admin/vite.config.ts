import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react-swc';
import path from 'path';

// Portal admin WAI: app web separado do app mobile (não entra no bundle do Capacitor).
// Usa o node_modules e o .env da raiz do projeto.
//   npm run admin:dev    -> http://localhost:5180
//   npm run admin:build  -> admin/dist (deploy estático, ex.: adm.<dominio>)
export default defineConfig({
  root: __dirname,
  envDir: path.resolve(__dirname, '..'),
  // Cache próprio: na pasta padrão, o admin sobrescreve o cache do app (504 Outdated Optimize Dep).
  cacheDir: path.resolve(__dirname, '../node_modules/.vite-admin'),
  base: '/',
  plugins: [react()],
  // Reaproveita código puro do app (ex.: src/lib/countryResolver.ts).
  resolve: { alias: { '@': path.resolve(__dirname, '../src') } },
  // CSS próprio: não passa pelo Tailwind/PostCSS do app.
  css: { postcss: { plugins: [] } },
  server: { port: 5180, strictPort: true },
  preview: { port: 5180 },
  build: {
    outDir: path.resolve(__dirname, 'dist'),
    emptyOutDir: true,
    target: 'es2020',
  },
});
