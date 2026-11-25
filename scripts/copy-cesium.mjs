// Menyalin aset Cesium (Workers, Assets, Widgets, Cesium.js) ke public/cesium
// supaya bisa dimuat sebagai script global dan berjalan offline.
import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
const src = join('node_modules', 'cesium', 'Build', 'Cesium');
const dst = join('public', 'cesium');
if (!existsSync(src)) { console.warn('[copy-cesium] cesium belum terinstal, dilewati'); process.exit(0); }
mkdirSync(dst, { recursive: true });
cpSync(src, dst, { recursive: true });
console.log('[copy-cesium] OK ->', dst);
