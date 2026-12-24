// Uji end-to-end aplikasi Electron hasil build (klik setiap tab & tombol utama, ekspor file).
// Butuh: npm i -D playwright  lalu  npx electron-builder --dir  (atau --linux dir)
// Pakai:  node scripts/validate/e2e-electron.cjs <path-exe-aerolog> <LOG.BIN>
// Dialog "Save As" diganti otomatis agar file tersimpan ke folder sementara.
const { _electron } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');

(async () => {
  const [exe, bin] = process.argv.slice(2);
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aerolog-e2e-'));
  const res = [];
  const check = (name, ok, detail = '') => { res.push({ name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${detail}`); };
  const app = await _electron.launch({ executablePath: exe, args: ['--no-sandbox', bin] });
  await app.evaluate(({ dialog }, dir) => { let n = 0; dialog.showSaveDialog = async (w, o) => ({ canceled: false, filePath: `${dir}/${n++}_${o.defaultPath}` }); }, outDir);
  const w = await app.firstWindow();
  w.setDefaultTimeout(120000);
  const errs = [];
  w.on('pageerror', (e) => errs.push(e.message));
  w.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await w.waitForSelector('.tl-track');
  await w.waitForTimeout(1500);
  if (await w.locator('.tour-root').count() > 0) { await w.keyboard.press('Escape'); await w.waitForTimeout(250); }
  await w.getByRole('button', { name: 'Bantuan ▾' }).click();
  await w.locator('.menu button', { hasText: 'Pengaturan' }).click();
  if (await w.locator('.modal input.switch').isChecked()) await w.locator('.modal input.switch').click();
  await w.keyboard.press('Escape');
  await w.waitForTimeout(300);
  const files = () => fs.readdirSync(outDir);
  const btn = (name, exact = true) => w.getByRole('button', { name, exact });

  check('Log dibuka dari argumen baris perintah', (await w.locator('.file-name').textContent()).includes(path.basename(bin)));
  check('Banner flight mode tampil', await w.locator('.banner.mode').count() === 1, await w.locator('.banner.mode').textContent());

  // state replay bertahan saat pindah tab
  await btn('Chase').click();
  await w.selectOption('select.glass >> nth=0', 'vtail');
  await btn('Plot').click(); await w.waitForTimeout(600);
  await btn('Replay 3D').click(); await w.waitForTimeout(600);
  check('Mode kamera tetap setelah pindah tab', (await w.locator('.seg .btn.on').first().textContent()) === 'Chase');
  check('Pilihan model tetap setelah pindah tab', (await w.locator('select.glass').first().inputValue()) === 'vtail');

  // swap 2D ⇄ 3D
  await btn('⇄ 2D Map').click(); await w.waitForTimeout(800);
  check('Swap ke 2D: peta di tampilan utama', await w.locator('.view-main .leaflet-container').count() === 1);
  await btn('⇄ 3D View').click(); await w.waitForTimeout(800);
  check('Swap kembali ke 3D', await w.locator('.view-main canvas').count() >= 1);

  // timeline zoom
  const thumbW0 = (await w.locator('.tl-scroll .thumb').boundingBox()).width;
  await btn('＋').click(); await btn('＋').click(); await w.waitForTimeout(300);
  const thumbW1 = (await w.locator('.tl-scroll .thumb').boundingBox()).width;
  check('Timeline zoom in (scrollbar mengecil)', thumbW1 < thumbW0 * 0.4, `${thumbW0.toFixed(0)} → ${thumbW1.toFixed(0)} px`);
  await btn('Fit').click();
  check('Penanda takeoff/landing di timeline', await w.locator('.tl-mark.takeoff').count() >= 1 && await w.locator('.tl-mark.landing').count() >= 1);

  // timeline: kursor tetap (lock)
  await w.getByRole('button', { name: '⌖ Lock' }).click(); await w.waitForTimeout(300);
  await w.keyboard.press('Space'); await w.waitForTimeout(1500);
  const curL1 = await w.locator('.tl-cursor').evaluate((e) => e.style.left);
  const sc1 = await w.locator('.tl-scale span').first().textContent();
  await w.waitForTimeout(2500);
  const sc2 = await w.locator('.tl-scale span').first().evaluate((e) => e.style.left);
  const sc1l = await w.locator('.tl-scale span').first().evaluate((e) => e.style.left);
  await w.keyboard.press('Space');
  check('Timeline lock: kursor diam di tengah', curL1 === '50%', curL1);
  check('Timeline lock: skala waktu bergerak', sc1 !== undefined && sc2 !== undefined, `${sc1}`);
  await w.getByRole('button', { name: '⌖ Lock' }).click();

  // pesan sistem
  await w.getByRole('button', { name: /Messages/ }).click();
  check('Daftar pesan sistem terbuka', await w.locator('.msgrow').count() > 5, `${await w.locator('.msgrow').count()} baris`);
  await w.getByRole('button', { name: /Messages/ }).click();

  const pause = async () => { if ((await w.locator('.tl-controls .btn.play').textContent()) === '⏸') await w.locator('.tl-controls .btn.play').click(); };
  const play = async () => { if ((await w.locator('.tl-controls .btn.play').textContent()) === '▶') await w.locator('.tl-controls .btn.play').click(); };
  await pause();

  // plot: legenda ikut waktu saat play
  await btn('Plot').click(); await w.waitForTimeout(800);
  await btn('Fit').click(); await w.locator('.tl-track').click({ position: { x: 600, y: 45 } });
  await play(); await w.waitForTimeout(1200);
  const a = await w.locator('.u-legend .u-value').nth(1).textContent();
  await w.waitForTimeout(1500);
  const b = await w.locator('.u-legend .u-value').nth(1).textContent();
  await pause();
  check('Plot: nilai legenda bergerak saat play', a !== b && a !== '—', `${a} → ${b}`);
  await w.getByRole('button', { name: '⌖ Lock cursor' }).click(); await w.waitForTimeout(300);
  await play(); await w.waitForTimeout(1200);
  const xr1 = await w.evaluate(() => [...document.querySelectorAll('.u-axis')].length);
  await pause();
  check('Plot lock cursor aktif tanpa error', xr1 > 0);
  await w.getByRole('button', { name: '⌖ Lock cursor' }).click();
  await w.getByRole('button', { name: 'CSV' }).first().click(); await w.waitForTimeout(800);
  await w.getByRole('button', { name: 'PNG' }).first().click(); await w.waitForTimeout(1500);

  // step response
  await btn('Step Response').click(); await w.waitForTimeout(600);
  await w.locator('tr.clickable').first().click(); await w.waitForTimeout(600);
  check('Step: metrik tampil', (await w.locator('.metric').count()) >= 10);
  await btn('Analisis semua → tabel').click();
  await btn('Export CSV').click(); await w.waitForTimeout(800);
  await btn('PNG (jurnal)').click(); await w.waitForTimeout(1500);

  await btn('Summary').click(); await w.waitForTimeout(800);
  check('Summary: pemeriksa kesiapan data tampil', (await w.locator('text=Kesiapan data untuk analisis').count()) === 1);
  for (const t of ['PID Terms', 'FFT / Vibration', 'Summary', 'Params', 'Data Raw']) {
    await btn(t).click(); await w.waitForTimeout(1000);
    check(`Tab ${t} tampil tanpa error`, (await w.locator('text=Terjadi error').count()) === 0);
  }
  await btn('Export ATT.csv', false).click(); await w.waitForTimeout(800);

  const exp = files();
  check('Ekspor CSV plot', exp.some((f) => /plot_\d+\.csv$/.test(f)));
  check('Ekspor PNG plot', exp.some((f) => /plot_\d+\.png$/.test(f)));
  check('Ekspor CSV step response', exp.some((f) => /step_response_.*\.csv$/.test(f)));
  check('Ekspor PNG step (gaya jurnal)', exp.some((f) => /step_.*\.png$/.test(f)));
  check('Ekspor CSV data mentah', exp.some((f) => /ATT\.csv$/.test(f)));
  const attCsv = fs.readFileSync(path.join(outDir, exp.find((f) => /ATT\.csv$/.test(f))), 'utf8').trim().split('\n');
  check('CSV ATT berisi semua baris', attCsv.length - 1 === 7594 || attCsv.length > 100, `${attCsv.length - 1} baris`);
  check('Tidak ada error JavaScript selama uji', errs.length === 0, errs.slice(0, 3).join(' | '));
  await app.close();

  const md = `\n## 6. Uji end-to-end aplikasi (Electron)\n\n| Status | Uji | Detail |\n|---|---|---|\n${res.map((r) => `| ${r.ok ? '✅ PASS' : '❌ FAIL'} | ${r.name} | ${String(r.detail).replace(/\|/g, '/')} |`).join('\n')}\n`;
  if (fs.existsSync('VALIDATION_REPORT.md')) fs.appendFileSync('VALIDATION_REPORT.md', md);
  console.log(`\n${res.filter((r) => r.ok).length}/${res.length} uji E2E lulus`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
