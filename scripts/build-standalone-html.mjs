process.env.NODE_ENV = 'production';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { build } = await import('vite');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const tmpDir = path.resolve(rootDir, '.tmp-standalone');
const publicDir = path.resolve(rootDir, 'public');
const outFile = path.resolve(publicDir, 'timberline.html');

async function main() {
  fs.rmSync(tmpDir, { recursive: true, force: true });

  await build({
    mode: 'production',
    root: rootDir,
    publicDir: false,
    logLevel: 'warn',
    build: {
      outDir: '.tmp-standalone',
      emptyOutDir: true,
      assetsInlineLimit: 100_000_000,
      cssCodeSplit: false,
      rolldownOptions: {
        output: {
          format: 'iife',
          name: 'TimberlineApp',
          inlineDynamicImports: true,
        },
      },
    },
  });

  const htmlPath = path.resolve(tmpDir, 'index.html');
  let html = fs.readFileSync(htmlPath, 'utf8');

  const assetsDir = path.resolve(tmpDir, 'assets');
  const assetFiles = fs.existsSync(assetsDir) ? fs.readdirSync(assetsDir) : [];

  const cssFiles = assetFiles.filter((f) => f.endsWith('.css'));
  const jsFiles = assetFiles.filter((f) => f.endsWith('.js'));

  const cssContent = cssFiles
    .map((f) => fs.readFileSync(path.resolve(assetsDir, f), 'utf8'))
    .join('\n')
    .replace(/<\/style/gi, '<\\/style');

  const jsContent = jsFiles
    .map((f) => fs.readFileSync(path.resolve(assetsDir, f), 'utf8'))
    .join('\n')
    .replace(/<\/script/gi, '<\\/script');

  // Remove Vite's external stylesheet and module script tags
  html = html.replace(/<link[^>]*rel=["']stylesheet["'][^>]*>\s*/gi, '');
  html = html.replace(/<script\b[^>]*\bsrc=["'][^"']+["'][^>]*><\/script>\s*/gi, '');

  // Inline CSS into <head>
  if (cssContent) {
    html = html.replace('</head>', () => `    <style>\n${cssContent}\n    </style>\n  </head>`);
  }

  // Inline IIFE JS right before </body> so #root is already mounted
  html = html.replace('</body>', () => `    <script>\n${jsContent}\n    </script>\n  </body>`);

  fs.mkdirSync(publicDir, { recursive: true });
  fs.writeFileSync(outFile, html, 'utf8');
  fs.rmSync(tmpDir, { recursive: true, force: true });

  const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
  console.log(`Generated standalone HTML: ${path.relative(rootDir, outFile)} (${kb} kB)`);
}

main().catch((err) => {
  console.error(err);
  fs.rmSync(tmpDir, { recursive: true, force: true });
  process.exit(1);
});
