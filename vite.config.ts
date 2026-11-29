import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig(async ({ mode }) => {
  const plugins = [react(), tailwindcss()];
  try {
    // @ts-expect-error - optional local plugin, absent in fresh clones
    const m = await import('./.vite-source-tags.js');
    plugins.push(m.sourceTags());
  } catch { /* optional plugin not installed */ }

  const env = loadEnv(mode, process.cwd(), ['VITE_', 'NEXT_PUBLIC_']);
  const processEnvDefines: Record<string, string> = {};
  for (const [key, value] of Object.entries(env)) {
    processEnvDefines[`process.env.${key}`] = JSON.stringify(value);
  }

  return {
    plugins,
    envPrefix: ['VITE_', 'NEXT_PUBLIC_'],
    define: processEnvDefines,
    // Local dev: `npm run dev:api` mounts the serverless functions on :3001
    // and this proxy forwards /api to it. Also fixes `npm run dev` for the app.
    server: {
      host: true,
      // The app is previewed through sandbox proxy hosts (*.e2b.app); the dot
      // prefix allows every subdomain while keeping localhost defaults.
      allowedHosts: ['.e2b.app'],
      proxy: {
        '/api': {
          target: 'http://localhost:3001',
          changeOrigin: false,
        },
      },
    },
  };
})
