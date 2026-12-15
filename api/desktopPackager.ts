import fs from 'fs';
import path from 'path';
import { sanitizeAndroidAppUrl } from './androidPackager.ts';

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC32_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

interface ZipEntry {
  name: string;
  data: Buffer;
}

function buildZipBuffer(entries: ZipEntry[]): Buffer {
  const localChunks: Buffer[] = [];
  const centralChunks: Buffer[] = [];
  let offset = 0;

  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((now.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((Math.max(now.getFullYear(), 1980) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name.replace(/\\/g, '/'), 'utf8');
    const dataBuf = entry.data;
    const checksum = crc32(dataBuf);
    const size = dataBuf.length;

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6);
    localHeader.writeUInt16LE(0, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(size, 18);
    localHeader.writeUInt32LE(size, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localChunks.push(localHeader, nameBuf, dataBuf);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(size, 20);
    centralHeader.writeUInt32LE(size, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralChunks.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + dataBuf.length;
  }

  const centralSize = centralChunks.reduce((sum, b) => sum + b.length, 0);

  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, ...centralChunks, eocd]);
}

function collectDesktopFiles(baseDir: string, currentDir = baseDir): string[] {
  if (!fs.existsSync(currentDir)) return [];
  const results: string[] = [];
  for (const dirent of fs.readdirSync(currentDir, { withFileTypes: true })) {
    if (
      dirent.name === 'node_modules' ||
      dirent.name === 'dist-installers' ||
      dirent.name === 'win-native'
    ) {
      continue;
    }
    const full = path.join(currentDir, dirent.name);
    if (dirent.isDirectory()) {
      results.push(...collectDesktopFiles(baseDir, full));
    } else if (dirent.isFile()) {
      results.push(full);
    }
  }
  return results.sort();
}

export { buildWindowsOneClickExe } from './windowsExeBuilder.ts';

export function getDesktopProjectSummary(rootDir: string) {
  const desktopDir = path.resolve(rootDir, 'desktop');
  const files = collectDesktopFiles(desktopDir);
  const prebuiltWinPath = path.resolve(rootDir, 'public', 'downloads', 'Longclaw-Setup-1.3.0.exe');
  const hasPrebuiltWinExe = fs.existsSync(prebuiltWinPath);
  const prebuiltWinBytes = hasPrebuiltWinExe ? fs.statSync(prebuiltWinPath).size : 0;

  return {
    appId: 'app.longclaw.desktop',
    versionName: '1.3.0',
    runtime: 'NSIS Setup Wizard · Native Win32 Longclaw.exe',
    platforms: ['Windows 10/11 (Setup .exe)', 'macOS (Universal .dmg)', 'Linux (.AppImage / .deb)'],
    globalShortcut: 'Ctrl+Shift+L / Cmd+Shift+L',
    projectFileCount: files.length + 1, // + icon.png bundled on export
    hasOneClickWinExe: true,
    oneClickWinExeUrl: '/api/desktop/download-exe',
    hasPrebuiltWinExe,
    prebuiltWinExeUrl: hasPrebuiltWinExe ? '/downloads/Longclaw-Setup-1.3.0.exe' : null,
    prebuiltWinBytes,
  };
}

export function createDesktopProjectZip(rootDir: string, options?: { appUrl?: string }): Buffer {
  const desktopDir = path.resolve(rootDir, 'desktop');
  const files = collectDesktopFiles(desktopDir);
  const safeAppUrl = sanitizeAndroidAppUrl(options?.appUrl);

  const entries: ZipEntry[] = files.map((filePath) => {
    const rel = path.relative(desktopDir, filePath).replace(/\\/g, '/');
    let data = fs.readFileSync(filePath);

    if (rel === 'config.json') {
      data = Buffer.from(
        JSON.stringify({ appUrl: safeAppUrl, version: '1.3.0' }, null, 2) + '\n',
        'utf8'
      );
    }

    return {
      name: `longclaw-pc-setup-1.3.0/${rel}`,
      data,
    };
  });

  // Bundle crisp 512x512 Longclaw app icon for Windows/macOS/Linux builds
  const iconPath = path.resolve(rootDir, 'public', 'icon-512.png');
  if (fs.existsSync(iconPath)) {
    entries.push({
      name: 'longclaw-pc-setup-1.3.0/icon.png',
      data: fs.readFileSync(iconPath),
    });
  }

  // Include GitHub Actions multi-OS installer builder workflow
  const workflowPath = path.resolve(rootDir, '.github', 'workflows', 'build-desktop-setup.yml');
  if (fs.existsSync(workflowPath)) {
    entries.push({
      name: 'longclaw-pc-setup-1.3.0/.github/workflows/build-desktop-setup.yml',
      data: fs.readFileSync(workflowPath),
    });
  }

  return buildZipBuffer(entries);
}

/**
 * Generates a zero-dependency Windows 10/11 PC Setup & Standalone App Launcher (.cmd).
 * Creates real Desktop & Start Menu shortcuts pointing to Longclaw in borderless Edge/Chrome App Mode
 * and launches Longclaw Desktop immediately.
 */
export function createWindowsQuickSetupScript(appUrlRaw?: string): string {
  const safeAppUrl = sanitizeAndroidAppUrl(appUrlRaw);
  const launchUrl = `${safeAppUrl}/app?source=pc_windows_setup`;

  return [
    '@echo off',
    'setlocal EnableDelayedExpansion',
    'title Longclaw 1.3 - Windows PC Setup',
    'echo.',
    'echo  =================================================',
    'echo   Longclaw 1.3 - Windows PC Quick Setup',
    'echo  =================================================',
    'echo.',
    `set "LC_URL=${launchUrl}"`,
    'set "LC_BROWSER="',
    '',
    'for %%B in (',
    '  "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe"',
    '  "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe"',
    '  "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe"',
    '  "%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe"',
    '  "%LocalAppData%\\Google\\Chrome\\Application\\chrome.exe"',
    '  "%ProgramFiles%\\BraveSoftware\\Brave-Browser\\Application\\brave.exe"',
    ') do (',
    '  if not defined LC_BROWSER if exist %%~B set "LC_BROWSER=%%~B"',
    ')',
    '',
    'if not defined LC_BROWSER (',
    '  echo  Opening Longclaw in your default browser...',
    '  start "" "%LC_URL%"',
    '  exit /b 0',
    ')',
    '',
    'echo  [1/2] Creating Desktop and Start Menu shortcuts for Longclaw...',
    'set "LC_ARGS=--app=%LC_URL%"',
    'powershell -NoProfile -ExecutionPolicy Bypass -Command ^',
    '  "$ws = New-Object -ComObject WScript.Shell; ^',
    '   $desk = [Environment]::GetFolderPath(\'Desktop\'); ^',
    '   $start = Join-Path $env:APPDATA \'Microsoft\\Windows\\Start Menu\\Programs\'; ^',
    '   foreach ($dir in @($desk, $start)) { ^',
    '     if (Test-Path $dir) { ^',
    '       $lnk = $ws.CreateShortcut((Join-Path $dir \'Longclaw.lnk\')); ^',
    '       $lnk.TargetPath = $env:LC_BROWSER; ^',
    '       $lnk.Arguments = $env:LC_ARGS; ^',
    '       $lnk.Description = \'Longclaw 1.3 AI Workspace\'; ^',
    '       $lnk.Save(); ^',
    '     } ^',
    '   }"',
    '',
    'echo  [2/2] Launching Longclaw 1.3 PC App...',
    'start "" "%LC_BROWSER%" --app="%LC_URL%"',
    'echo.',
    'echo  Longclaw is installed on your Desktop and Start Menu.',
    'timeout /t 2 /nobreak >nul',
    'exit /b 0',
    '',
  ].join('\r\n');
}
