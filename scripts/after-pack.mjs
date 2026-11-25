// Hook electron-builder (afterPack): memasang ikon & info versi ke .exe Windows
// memakai `resedit` (JavaScript murni), sehingga build dari Linux/macOS pun tidak perlu Wine.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import * as ResEdit from 'resedit';

export default async function afterPack(ctx) {
  if (ctx.electronPlatformName !== 'win32') return;
  const product = ctx.packager.appInfo.productFilename;
  const exe = join(ctx.appOutDir, `${product}.exe`);
  if (!existsSync(exe)) { console.warn('[after-pack] exe tidak ditemukan:', exe); return; }
  const exeData = readFileSync(exe);
  const pe = ResEdit.NtExecutable.from(exeData, { ignoreCert: true });
  const r = ResEdit.NtExecutableResource.from(pe);
  const ico = ResEdit.Data.IconFile.from(readFileSync(join(ctx.packager.projectDir, 'build', 'icon.ico')));
  const groups = ResEdit.Resource.IconGroupEntry.fromEntries(r.entries);
  const groupId = groups.length ? groups[0].id : 1;
  const lang = groups.length ? groups[0].lang : 1033;
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(r.entries, groupId, lang, ico.icons.map((i) => i.data));
  const [vi] = ResEdit.Resource.VersionInfo.fromEntries(r.entries);
  if (vi) {
    const v = ctx.packager.appInfo.version.split('.').map(Number);
    vi.setFileVersion(v[0], v[1], v[2], 0, 1033);
    vi.setProductVersion(v[0], v[1], v[2], 0, 1033);
    vi.setStringValues({ lang: 1033, codepage: 1200 }, {
      FileDescription: ctx.packager.appInfo.productName,
      ProductName: ctx.packager.appInfo.productName,
      CompanyName: ctx.packager.appInfo.companyName || 'AeroLog',
      OriginalFilename: `${product}.exe`,
      InternalName: product,
      LegalCopyright: `© ${new Date().getFullYear()} ${ctx.packager.appInfo.companyName || ''}`.trim(),
    });
    vi.outputToResourceEntries(r.entries);
  }
  r.outputResource(pe);
  writeFileSync(exe, Buffer.from(pe.generate()));
  console.log('[after-pack] ikon & versi dipasang ke', exe);
}
