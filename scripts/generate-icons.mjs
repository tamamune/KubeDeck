import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

/**
 * CRC32テーブルを生成する
 */
const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

/**
 * バッファのCRC32を計算する
 */
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * PNGチャンクを生成する
 */
function createChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([len, combined, crcBuf]);
}

/**
 * RGBAピクセル配列からPNGバイナリを生成する
 */
function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type: RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // フィルタなし
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }

  const compressed = zlib.deflateSync(raw);
  const idat = createChunk('IDAT', compressed);
  const iend = createChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([signature, createChunk('IHDR', ihdr), idat, iend]);
}

/**
 * 角丸矩形内かつ再生アイコンを描画したアイコンPNGを生成する
 */
export function generateIconPng(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const radius = size * 0.22;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      // 中心からの距離（角丸判定）
      const nx = x + 0.5;
      const ny = y + 0.5;
      const cx = Math.max(radius, Math.min(size - radius, nx));
      const cy = Math.max(radius, Math.min(size - radius, ny));
      const dist = Math.hypot(nx - cx, ny - cy);

      if (dist > radius) {
        // 背景外は透明
        rgba[idx] = 0;
        rgba[idx + 1] = 0;
        rgba[idx + 2] = 0;
        rgba[idx + 3] = 0;
        continue;
      }

      // 赤〜ピンクのグラデーション背景
      const t = (nx + ny) / (2 * size);
      let r = Math.round(239 * (1 - t) + 225 * t);
      let g = Math.round(45 * (1 - t) + 29 * t);
      let b = Math.round(68 * (1 - t) + 116 * t);
      let a = 255;

      // 中央の白い再生三角形アイコン（正規化座標）
      const ux = nx / size;
      const uy = ny / size;
      const left = 0.36;
      const right = 0.72;
      if (ux >= left && ux <= right) {
        const progress = (ux - left) / (right - left);
        const halfHeight = 0.22 * (1 - progress);
        if (Math.abs(uy - 0.5) <= halfHeight) {
          r = 255;
          g = 255;
          b = 255;
        }
      }

      // 端のアンチエイリアス
      if (dist > radius - 1) {
        a = Math.max(0, Math.min(255, Math.round((radius - dist) * 255)));
      }

      rgba[idx] = r;
      rgba[idx + 1] = g;
      rgba[idx + 2] = b;
      rgba[idx + 3] = a;
    }
  }

  return encodePng(size, size, rgba);
}

/**
 * アイコン一式を public/icons に出力する
 */
export function writeAllIcons(outDir = path.resolve(process.cwd(), 'public/icons')) {
  fs.mkdirSync(outDir, { recursive: true });
  for (const size of [16, 48, 128]) {
    const filePath = path.join(outDir, `icon${size}.png`);
    fs.writeFileSync(filePath, generateIconPng(size));
  }
}

// 直接実行された場合のみアイコンを生成する
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))) {
  writeAllIcons();
  console.log('アイコンファイルを生成しました。');
}
