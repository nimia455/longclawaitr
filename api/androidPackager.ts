import fs from 'fs';
import path from 'path';

// Standard IEEE 802.3 CRC-32 table for PKZIP archives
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

    // Local File Header (30 bytes + filename)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // signature
    localHeader.writeUInt16LE(20, 4); // version needed (2.0)
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(0, 8); // compression method: 0 (store)
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(size, 18);
    localHeader.writeUInt32LE(size, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28); // extra len

    localChunks.push(localHeader, nameBuf, dataBuf);

    // Central Directory Header (46 bytes + filename)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0); // signature
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 flag
    centralHeader.writeUInt16LE(0, 10); // store
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(size, 20);
    centralHeader.writeUInt32LE(size, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30); // extra len
    centralHeader.writeUInt16LE(0, 32); // comment len
    centralHeader.writeUInt16LE(0, 34); // disk number
    centralHeader.writeUInt16LE(0, 36); // internal attrs
    centralHeader.writeUInt32LE(0, 38); // external attrs
    centralHeader.writeUInt32LE(offset, 42); // local header offset

    centralChunks.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + dataBuf.length;
  }

  const centralSize = centralChunks.reduce((sum, b) => sum + b.length, 0);

  // End of Central Directory Record (22 bytes)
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

function collectFilesRecursively(baseDir: string, currentDir = baseDir): string[] {
  if (!fs.existsSync(currentDir)) return [];
  const results: string[] = [];
  for (const dirent of fs.readdirSync(currentDir, { withFileTypes: true })) {
    if (dirent.name === '.gradle' || dirent.name === 'build' || dirent.name === '.idea') {
      continue;
    }
    const full = path.join(currentDir, dirent.name);
    if (dirent.isDirectory()) {
      results.push(...collectFilesRecursively(baseDir, full));
    } else if (dirent.isFile()) {
      results.push(full);
    }
  }
  return results.sort();
}

export function sanitizeAndroidPackageId(raw?: string): string {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._]/g, '');
  if (/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(cleaned)) {
    return cleaned;
  }
  return 'app.longclaw.android';
}

export function sanitizeAndroidAppUrl(raw?: string): string {
  const candidate = String(raw || '').trim();
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return `${parsed.protocol}//${parsed.host}`;
    }
  } catch {
    // Fallback to default hosted Longclaw URL
  }
  return 'https://longclaw.vercel.app';
}

export function getAndroidProjectSummary(rootDir: string) {
  const androidDir = path.resolve(rootDir, 'android-app');
  const files = collectFilesRecursively(androidDir);
  const prebuiltApkPath = path.resolve(rootDir, 'public', 'downloads', 'longclaw-android.apk');
  const hasPrebuiltApk = fs.existsSync(prebuiltApkPath);
  const prebuiltApkBytes = hasPrebuiltApk ? fs.statSync(prebuiltApkPath).size : 0;

  return {
    packageId: process.env.ANDROID_PACKAGE_NAME || 'app.longclaw.android',
    versionName: '1.3.0',
    versionCode: 130,
    minSdk: 24,
    targetSdk: 35,
    language: 'Kotlin',
    gradleVersion: '8.9',
    projectFileCount: files.length,
    hasPrebuiltApk,
    prebuiltApkUrl: hasPrebuiltApk ? '/downloads/longclaw-android.apk' : null,
    prebuiltApkBytes,
  };
}

export function createAndroidProjectZip(
  rootDir: string,
  options?: { appUrl?: string; packageId?: string }
): Buffer {
  const androidDir = path.resolve(rootDir, 'android-app');
  const files = collectFilesRecursively(androidDir);
  const safeAppUrl = sanitizeAndroidAppUrl(options?.appUrl);
  const safePackageId = sanitizeAndroidPackageId(options?.packageId);

  const entries: ZipEntry[] = files.map((filePath) => {
    const rel = path.relative(androidDir, filePath).replace(/\\/g, '/');
    let data = fs.readFileSync(filePath);

    // Pre-configure gradle.properties with the live origin and chosen Package ID
    if (rel === 'gradle.properties') {
      const baseText = data.toString('utf8').trimEnd();
      const configured =
        `${baseText}\n` +
        `LONGCLAW_APP_URL=${safeAppUrl}\n` +
        `LONGCLAW_PACKAGE_ID=${safePackageId}\n`;
      data = Buffer.from(configured, 'utf8');
    } else if (rel === 'app/src/main/res/xml/shortcuts.xml' && safePackageId !== 'app.longclaw.android') {
      const updated = data
        .toString('utf8')
        .replace(/android:targetPackage="app\.longclaw\.android"/g, `android:targetPackage="${safePackageId}"`);
      data = Buffer.from(updated, 'utf8');
    }

    return {
      name: `longclaw-android-1.3.0/${rel}`,
      data,
    };
  });

  // Also include the GitHub Actions workflow inside the exported bundle for instant CI APK builds
  const workflowPath = path.resolve(rootDir, '.github', 'workflows', 'build-android-apk.yml');
  if (fs.existsSync(workflowPath)) {
    entries.push({
      name: 'longclaw-android-1.3.0/.github/workflows/build-android-apk.yml',
      data: fs.readFileSync(workflowPath),
    });
  }

  return buildZipBuffer(entries);
}
