import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function readBuildMetadata(): { version: string; buildNumber: string; commit: string } {
  let version = '0.0.0';
  try {
    const pkg = JSON.parse(fs.readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
    if (typeof pkg.version === 'string') version = pkg.version;
  } catch {
    // Fallback to default
  }

  let buildNumber = '1';
  try {
    const gradle = fs.readFileSync(
      new URL('./android/app/build.gradle', import.meta.url),
      'utf8'
    );
    const match = gradle.match(/versionCode\s+(\d+)/);
    if (match?.[1]) buildNumber = match[1];
  } catch {
    // Fallback to default
  }

  let commit = '';
  try {
    commit = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    // Git not available
  }

  return { version, buildNumber, commit };
}

const buildMeta = readBuildMetadata();

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(buildMeta.version),
    __APP_BUILD_NUMBER__: JSON.stringify(buildMeta.buildNumber),
    __APP_COMMIT__: JSON.stringify(buildMeta.commit),
  },
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
  },
});
