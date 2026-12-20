import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import type { BuildStamp } from '@lobster/protocol';
import root from '../../package.json' with { type: 'json' };

export default defineConfig(({ command }) => {
  // Railway passes these to the Docker build (the Dockerfile declares them as ARGs).
  const commit = command === 'build' ? process.env.RAILWAY_GIT_COMMIT_SHA?.trim().slice(0, 7) : undefined;
  const stamp: BuildStamp = {
    version: root.version,
    build: commit || 'dev',
    builtAt: command === 'build' ? new Date().toISOString() : null,
    environment: process.env.RAILWAY_ENVIRONMENT_NAME?.trim() || null,
  };

  return {
    plugins: [
      react(),
      {
        // The server reads this so its /version reports the same build as the website.
        name: 'build-stamp',
        apply: 'build',
        generateBundle() {
          this.emitFile({ type: 'asset', fileName: 'build.json', source: JSON.stringify(stamp, null, 2) + '\n' });
        },
      },
    ],
    define: { __BUILD_STAMP__: JSON.stringify(stamp) },
    server: {
      port: 5173,
      strictPort: true,
      // The browser talks to one address; this passes lobby traffic to the server.
      proxy: {
        '/ws': { target: 'ws://127.0.0.1:8787', ws: true, changeOrigin: false },
        '/version': { target: 'http://127.0.0.1:8787' },
        '/coming-soon': { target: 'http://127.0.0.1:8787' },
      },
    },
  };
});
