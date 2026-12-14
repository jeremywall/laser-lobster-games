import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    // The browser talks to one address; this passes lobby traffic to the server.
    proxy: { '/ws': { target: 'ws://127.0.0.1:8787', ws: true, changeOrigin: false } },
  },
});
