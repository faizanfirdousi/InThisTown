import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/* Keep in step with apps/server/src/http.ts. The end-to-end tests run under this policy. */
const headers = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
};
export default defineConfig({ base: './', plugins: [react()], build: { target: 'es2022', assetsInlineLimit: 0, rolldownOptions: { input: { town: 'index.html', lab: 'lab.html' } } }, server: { proxy: { '/api': 'http://127.0.0.1:8787' } }, worker: { format: 'es' }, preview: { headers } });
