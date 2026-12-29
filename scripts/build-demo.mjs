import { build } from 'vite';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
const test = process.argv.includes('--test');
const { output } = await build({
  plugins: test
    ? [
        {
          name: 'browser-check',
          transform(code, id) {
            if (id.endsWith('/demo.ts')) return code + "\nimport './tests/browser.ts'";
          },
        },
      ]
    : [],
  base: './',
  build: { outDir: 'demo-dist', write: false, assetsInlineLimit: 2000000 },
});
const script = output.find((x) => x.type === 'chunk').code;
const css = output.find((x) => x.fileName.endsWith('.css')).source;
const page = output
  .find((x) => x.fileName === 'index.html')
  .source.replace(/<script type="module".*?<\/script>/, '')
  .replace(/<link rel="stylesheet".*?>/, () => '<style>' + css + '</style>')
  .replace(
    '</body>',
    () => '<script type="module">' + script.replaceAll('</script', '<\\/script') + '</script></body>',
  );
const license = await readFile('src/fonts/GUST-FONT-LICENSE.txt', 'utf8');
const html = `${page}
<!-- ${await readFile('src/fonts/README-New-Computer-Modern.txt', 'utf8')}
${license}-->`;
if (test) {
  await writeFile('browser-check.html', html);
} else {
  await writeFile('playground.html', html);
  await mkdir('demo-dist', { recursive: true });
  await writeFile('demo-dist/index.html', html);
}
