import { execFileSync } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { sanitizeAndroidAppUrl } from './androidPackager.ts';

const installerCache = new Map<string, Buffer>();
const MAX_CACHE_ENTRIES = 8;

function cacheInstaller(key: string, buf: Buffer): void {
  if (installerCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = installerCache.keys().next().value;
    if (oldest) installerCache.delete(oldest);
  }
  installerCache.set(key, buf);
}

function isValidWindowsPeExe(buf: Buffer): boolean {
  return buf.length > 50_000 && buf[0] === 0x4d && buf[1] === 0x5a;
}

function findPrebuiltInstallerPath(rootDir: string): string | null {
  const candidates = [
    path.resolve(rootDir, 'public', 'downloads', 'Longclaw-Setup-1.3.0.exe'),
    path.resolve(rootDir, 'dist', 'downloads', 'Longclaw-Setup-1.3.0.exe'),
    path.resolve(process.cwd(), 'public', 'downloads', 'Longclaw-Setup-1.3.0.exe'),
    path.resolve(process.cwd(), 'dist', 'downloads', 'Longclaw-Setup-1.3.0.exe'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      return p;
    }
  }
  return null;
}

/**
 * Returns a genuine, compiled NSIS 3 MUI2 Windows Setup Wizard (`Longclaw-Setup-1.3.0.exe`)
 * bundling our MinGW-w64 compiled native Win32 `Longclaw.exe`, multi-resolution `longclaw.ico`,
 * bilingual Turkish/English wizard pages, Desktop/Start Menu shortcuts, `longclaw://` handler,
 * and native Windows Installed Apps `Uninstall.exe`.
 */
export function buildWindowsOneClickExe(rootDir: string, appUrlRaw?: string): Buffer {
  const safeAppUrl = sanitizeAndroidAppUrl(appUrlRaw);
  const cached = installerCache.get(safeAppUrl);
  if (cached) {
    return cached;
  }

  const nativeDir = path.resolve(rootDir, 'desktop', 'win-native');
  const nsiScript = path.join(nativeDir, 'installer.nsi');
  const launcherExe = path.join(nativeDir, 'Longclaw.exe');

  if (fs.existsSync(nsiScript) && fs.existsSync(launcherExe)) {
    const tmpOut = path.join(
      os.tmpdir(),
      `longclaw-setup-${crypto.randomBytes(6).toString('hex')}.exe`
    );
    try {
      execFileSync(
        'makensis',
        ['-V1', `-DLONGCLAW_URL=${safeAppUrl}`, `-DOUT_EXE=${tmpOut}`, nsiScript],
        {
          cwd: nativeDir,
          timeout: 15_000,
          stdio: 'pipe',
        }
      );
      if (fs.existsSync(tmpOut)) {
        const compiled = fs.readFileSync(tmpOut);
        if (isValidWindowsPeExe(compiled)) {
          cacheInstaller(safeAppUrl, compiled);
          return compiled;
        }
      }
    } catch {
      // Fall through cleanly to the pre-compiled NSIS installer artifact
    } finally {
      try {
        if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut);
      } catch {
        // Ignore temp cleanup failures
      }
    }
  }

  const prebuiltPath = findPrebuiltInstallerPath(rootDir);
  if (prebuiltPath) {
    const prebuilt = fs.readFileSync(prebuiltPath);
    if (isValidWindowsPeExe(prebuilt)) {
      cacheInstaller(safeAppUrl, prebuilt);
      return prebuilt;
    }
  }

  throw new Error('Windows Setup executable is not available on this server.');
}
