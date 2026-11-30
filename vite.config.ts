import { cloudflare } from '@cloudflare/vite-plugin';
import { createEnv } from '@t3-oss/env-core';
import tailwindcss from '@tailwindcss/vite';
import { devtools } from '@tanstack/devtools-vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import react from '@vitejs/plugin-react';
import compression from 'compression';
import { constants } from 'node:zlib';
import { defineConfig, loadEnv, type Connect, type Plugin } from 'vite';
import {
  CLIENT_ENV_PREFIX,
  clientEnvSchema,
  serverEnvSchema,
} from './src/env.schema.ts';

// The preview reaches the browser through a remote tunnel, and Vite sends its files uncompressed.
function compressDevFiles(): Plugin {
  return {
    name: 'starty:compress-dev-files',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(
        compression({
          brotli: { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } },
          // Only Vite's code files: compressing a streamed reply holds it back until it ends.
          filter: (req, res) =>
            /javascript|css/.test(String(res.getHeader('Content-Type'))) &&
            compression.filter(req, res),
        }) as unknown as Connect.NextHandleFunction
      );
    },
  };
}

// Prebundle dependencies that lazy routes could otherwise discover mid-session.
const PREBUNDLED = [
  '@base-ui/react/alert-dialog',
  '@base-ui/react/avatar',
  '@base-ui/react/input',
  '@base-ui/react/menu',
  '@base-ui/react/merge-props',
  '@base-ui/react/select',
  '@base-ui/react/toggle',
  '@base-ui/react/toggle-group',
  '@base-ui/react/use-render',
  '@tanstack/react-table',
  '@tanstack/react-form',
  'date-fns',
  '@date-fns/tz',
  'html2canvas-pro',
  'streamdown',
];

export default defineConfig(({ command, mode, isPreview }) => {
  const loadedEnv = loadEnv(mode, import.meta.dirname, '');

  // Fail fast on a missing or invalid variable: client variables when they are
  // inlined (dev and build; preview serves an existing build), server variables
  // when serving locally (deployed Workers validate theirs in src/server.ts).
  if (!isPreview) {
    createEnv({
      clientPrefix: CLIENT_ENV_PREFIX,
      client: clientEnvSchema,
      runtimeEnv: loadedEnv,
      emptyStringAsUndefined: true,
      isServer: true,
    });
  }

  if (command === 'serve') {
    createEnv({
      server: serverEnvSchema,
      runtimeEnv: loadedEnv,
      emptyStringAsUndefined: true,
      isServer: true,
    });
  }

  return {
    envPrefix: CLIENT_ENV_PREFIX,
    server: { port: 3000, strictPort: true },
    resolve: { tsconfigPaths: true },
    optimizeDeps: { include: PREBUNDLED },
    environments: { ssr: { optimizeDeps: { include: PREBUNDLED } } },
    plugins: [
      compressDevFiles(),
      devtools(),
      cloudflare({ viteEnvironment: { name: 'ssr' } }),
      tailwindcss(),
      tanstackStart({ router: { quoteStyle: 'single', semicolons: true } }),
      react(),
    ],
  };
});
