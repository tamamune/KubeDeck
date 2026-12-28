import fs from 'node:fs';
import path from 'node:path';
import { build } from 'vite';
import { writeAllIcons } from './generate-icons.mjs';

const rootDir = process.cwd();
const distDir = path.resolve(rootDir, 'dist');

// 04-subscriptions-hub.css と 06-modals.css は通常視聴時の負荷削減のため src/content/lazyStyles.ts から遅延注入する
const CONTENT_CSS_FILES = [
  '00-tokens.css',
  '01-grid-and-tagbar.css',
  '02-sidebar-and-menus.css',
  '03-playlists-and-thumbs.css',
  '05-player.css',
  '07-music-dock.css',
];

/**
 * Content Script 用 CSS を結合またはコピーして dist/content.css に出力する
 */
function buildContentCss() {
  const stylesDir = path.resolve(rootDir, 'src/content/styles');
  const outPath = path.resolve(distDir, 'content.css');
  if (fs.existsSync(stylesDir)) {
    const combined = CONTENT_CSS_FILES.map((name) => {
      const filePath = path.resolve(stylesDir, name);
      if (!fs.existsSync(filePath)) {
        throw new Error(`CSS 分割ファイルが見つかりません: ${filePath}`);
      }
      return fs.readFileSync(filePath, 'utf8');
    }).join('\n\n');
    fs.writeFileSync(outPath, combined, 'utf8');
    return;
  }
  fs.copyFileSync(path.resolve(rootDir, 'src/content/content.css'), outPath);
}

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
    define: {
      'process.env.NODE_ENV': JSON.stringify('production'),
    },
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

  // 5. Content Script 用 CSS を dist/content.css へ出力
  buildContentCss();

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

  console.log('Chrome拡張機能のビルドが完了しました: dist/');
}

runBuild().catch((err) => {
  console.error('ビルド中にエラーが発生しました:', err);
  process.exit(1);
});
