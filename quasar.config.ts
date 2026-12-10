// Configuration for your app
// https://quasar.dev/quasar-cli-vite/quasar-config-file

import { defineConfig } from '#q-app';

export default defineConfig((ctx) => {
  return {
    // app boot file (/src/boot)
    // --> boot files are part of "main.js"
    // https://quasar.dev/quasar-cli-vite/boot-files
    boot: [],

    // https://quasar.dev/quasar-cli-vite/quasar-config-file#css
    css: ['app.scss'],

    // https://github.com/quasarframework/quasar/tree/dev/extras
    extras: ['roboto-font', 'material-icons', 'material-icons-outlined'],

    // Full list of options: https://quasar.dev/quasar-cli-vite/quasar-config-file#build
    build: {
      // keep "history" mode so that URLs (and their query parameters such as
      // inspire_id and resource_id) stay the same; Quasar 3 defaults to "hash"
      vueRouterMode: 'history',

      // the source code imports from these folders without the "@/" prefix;
      // Quasar 3 only injects "@/" by default, so the old aliases are kept here
      alias: {
        src: ctx.appPaths.srcDir,
        app: ctx.appPaths.appDir,
        components: ctx.appPaths.resolve.src('components'),
        layouts: ctx.appPaths.resolve.src('layouts'),
        pages: ctx.appPaths.resolve.src('pages'),
        assets: ctx.appPaths.resolve.src('assets'),
        boot: ctx.appPaths.resolve.src('boot'),
        stores: ctx.appPaths.resolve.src('stores'),
      },

      // base URL of the fit backend, available in the app as
      // import.meta.env.BACKEND_URL; set BACKEND_URL when building to use another backend
      defineEnv: {
        BACKEND_URL: (
          process.env.BACKEND_URL ||
          'https://workspaceexplorerbackend-workspaceexplorerbackend.app.cern.ch'
        ).replace(/\/+$/, ''),
      },

      typescript: {
        // ESLint needs the *.vue shim file to resolve imports of .vue files
        vueShim: true,
      },
    },

    // Full list of options: https://quasar.dev/quasar-cli-vite/quasar-config-file#devserver
    devServer: {
      open: true, // opens browser window automatically
    },

    // https://quasar.dev/quasar-cli-vite/quasar-config-file#framework
    framework: {
      config: {},

      // Quasar plugins
      plugins: ['Notify'],
    },

    // https://quasar.dev/options/animations
    animations: [],
  };
});
