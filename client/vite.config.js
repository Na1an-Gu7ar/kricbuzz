import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'https://kricbuzz-92pc.onrender.com',
        changeOrigin: true,
        secure: true,
      },
      '/ws': {
        target: 'https://kricbuzz-92pc.onrender.com',
        changeOrigin: true,
        ws: true,
        secure: true,
      },
    },
  },
});
