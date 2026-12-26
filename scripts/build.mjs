/**
 * Bundles src/ into a single file, dist/lumbre.html, that opens without a server.
 */
import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

const bundle = async (options) =>
  (await build({ bundle: true, write: false, target: 'es2022', ...options })).outputFiles[0].text;

export async function buildHtml({ entry = 'src/main.js', minify = false } = {}) {
  const js = await bundle({ entryPoints: [entry], format: 'iife', minify });
  const css = await bundle({ entryPoints: ['src/styles.css'], minify });
  const html = await read('src/index.html');
  const { version } = JSON.parse(await read('package.json'));
  // Replacement functions, because the code contains `$` signs.
  return html
    .replace('%VERSION%', version)
    .replace('<link rel="stylesheet" href="styles.css" />', () => `<style>\n${css}</style>`)
    .replace(
      '<script type="module" src="main.js"></script>',
      () => `<script>\n${js.replaceAll('</script', '<\\/script')}</script>`,
    );
}

if (process.argv[1]?.endsWith('build.mjs')) {
  await mkdir('dist', { recursive: true });
  const html = await buildHtml();
  await writeFile('dist/lumbre.html', html);
  console.log(`dist/lumbre.html  ${(html.length / 1024).toFixed(0)} KB`);
}
