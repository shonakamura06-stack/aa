import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { SITE_URL, buildSecurityTxt } from './src/lib/site';

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

/**
 * Genera `dist/.well-known/security.txt` en cada build a partir de
 * `PRIVACY_CONTACT_EMAIL` / `SITE_URL` (src/lib/site.ts), de modo que el correo
 * de privacidad viva en una sola constante. Sin correo definido, `Contact:`
 * apunta al formulario de soporte.
 */
function securityTxtPlugin(): Plugin {
  return {
    name: 'junte:security-txt',
    apply: 'build',
    closeBundle() {
      const targetDir = path.resolve(projectRoot, 'dist/.well-known');
      mkdirSync(targetDir, { recursive: true });
      writeFileSync(path.join(targetDir, 'security.txt'), buildSecurityTxt(SITE_URL), 'utf8');
    },
  };
}

export default defineConfig({
  plugins: [react(), securityTxtPlugin()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom'],
          supabase: ['@supabase/supabase-js'],
          icons: ['lucide-react'],
        },
      },
    },
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
    headers: {
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    },
  },
  preview: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
    headers: {
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    },
  },
});
