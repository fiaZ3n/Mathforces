import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '..', '');
  const apiPort = env.PORT || '5001';
  return {
    plugins: [react()],
    envDir: '..',
    server: {
      port: 5173,
      headers: { 'Cross-Origin-Opener-Policy': 'same-origin-allow-popups' },
      allowedHosts: [
      'mathforces-web-production.up.railway.app',
      'mathforces.fahmida.tech',
    ],
      proxy: { '/api': { target: env.VITE_DEV_API_TARGET || `http://127.0.0.1:${apiPort}`, changeOrigin: true } },
    },
  };
});
