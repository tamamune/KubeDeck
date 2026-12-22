import fs from 'node:fs';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { build } from 'vite';
import { writeAllIcons } from './generate-icons.mjs';

const rootDir = process.cwd();
const distDir = path.resolve(rootDir, 'dist');

async function runBuild() {
  // 0. 出力先ディレクトリ（dist/）を初期化
  fs.rmSync(distDir, { recursive: true, force: true });
  fs.mkdirSync(distDir, { recursive: true });

  // 1. アイコンPNGを public/icons に生成
  const iconsSrcDir = path.resolve(rootDir, 'public/icons');
  writeAllIcons(iconsSrcDir);

  // 2. dist/ へ manifest.json と icons/ をコピー
  fs.mkdirSync(path.resolve(distDir, 'icons'), { recursive: true });
  fs.copyFileSync(
    path.resolve(rootDir, 'public/manifest.json'),
    path.resolve(distDir, 'manifest.json'),
  );
  for (const size of [16, 48, 128]) {
    fs.copyFileSync(
      path.resolve(iconsSrcDir, `icon${size}.png`),
      path.resolve(distDir, `icons/icon${size}.png`),
    );
  }

  // 3. Content Script を IIFE 単一ファイルとして dist/content.js へビルド
  await build({
    root: rootDir,
    publicDir: false,
    build: {
      outDir: distDir,
      emptyOutDir: false,
      lib: {
        entry: path.resolve(rootDir, 'src/content/index.ts'),
        name: 'YouTubeCustomizerContent',
        formats: ['iife'],
        fileName: () => 'content.js',
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
    },
  });

  // 4. MAIN ワールド用再生リストネイティブプレビューを dist/playlistPreviewMain.js へビルド
  await build({
    root: rootDir,
    publicDir: false,
    build: {
      outDir: distDir,
      emptyOutDir: false,
      lib: {
        entry: path.resolve(rootDir, 'src/content/playlistPreviewMain.ts'),
        name: 'YouTubeCustomizerPlaylistPreviewMain',
        formats: ['iife'],
        fileName: () => 'playlistPreviewMain.js',
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
    },
  });

  // 5. Content Script 用 CSS を dist/content.css へコピー
  fs.copyFileSync(
    path.resolve(rootDir, 'src/content/content.css'),
    path.resolve(distDir, 'content.css'),
  );

  // 6. Background Service Worker を単一 ES モジュールとして dist/background.js へビルド
  await build({
    root: rootDir,
    publicDir: false,
    build: {
      outDir: distDir,
      emptyOutDir: false,
      lib: {
        entry: path.resolve(rootDir, 'src/background/index.ts'),
        formats: ['es'],
        fileName: () => 'background.js',
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
    },
  });

  // 7. Options 画面（Google Drive 同期設定）を dist/options.js / options.html / options.css へビルド・コピー
  await build({
    root: rootDir,
    publicDir: false,
    plugins: [react()],
    define: {
      'process.env.NODE_ENV': JSON.stringify('production'),
    },
    build: {
      outDir: distDir,
      emptyOutDir: false,
      lib: {
        entry: path.resolve(rootDir, 'src/options/index.tsx'),
        formats: ['es'],
        fileName: () => 'options.js',
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
    },
  });

  fs.copyFileSync(
    path.resolve(rootDir, 'public/options.html'),
    path.resolve(distDir, 'options.html'),
  );
  fs.copyFileSync(
    path.resolve(rootDir, 'src/options/options.css'),
    path.resolve(distDir, 'options.css'),
  );

  console.log('Chrome拡張機能のビルドが完了しました: dist/');
}

runBuild().catch((err) => {
  console.error('ビルド中にエラーが発生しました:', err);
  process.exit(1);
});
