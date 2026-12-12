import { defineConfig } from 'vite';

/**
 * Собирает игру в один index.html: JS и CSS вписываются прямо в страницу.
 * Так игра открывается двойным кликом из распакованного ZIP (file://):
 * внешний модульный скрипт браузер по file:// не загрузит из-за CORS, а встроенный — выполнит.
 */
function singleFile() {
  return {
    name: 'aurora-single-file',
    enforce: 'post',
    generateBundle(_opts, bundle) {
      const html = Object.values(bundle).find((f) => f.type === 'asset' && f.fileName === 'index.html');
      if (!html) return;
      let src = String(html.source);
      for (const [name, file] of Object.entries(bundle)) {
        if (file.type === 'chunk' && file.isEntry) {
          const code = file.code.replace(/<\/script/gi, '<\\/script');
          const re = new RegExp(`<script type="module"[^>]*src="[^"]*${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*></script>`);
          if (!re.test(src)) throw new Error(`не нашёл тег скрипта ${name}`);
          src = src.replace(re, () => '');
          // скрипт — в конец body: к его запуску #app и #ui уже есть
          src = src.replace('</body>', () => `<script type="module">\n${code}\n</script>\n</body>`);
          delete bundle[name];
        } else if (file.type === 'asset' && name.endsWith('.css')) {
          const re = new RegExp(`<link rel="stylesheet"[^>]*href="[^"]*${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>`);
          if (!re.test(src)) throw new Error(`не нашёл тег стилей ${name}`);
          src = src.replace(re, () => `<style>\n${String(file.source)}\n</style>`);
          delete bundle[name];
        }
      }
      html.source = src;
    },
  };
}

export default defineConfig({
  base: './',
  assetsInclude: ['**/*.glb'],
  plugins: [singleFile()],
  build: {
    target: 'es2020',
    outDir: 'dist',
    assetsInlineLimit: 100000000,
    chunkSizeWarningLimit: 2000,
    cssCodeSplit: false,
    modulePreload: false,
  },
  server: { host: true },
});
