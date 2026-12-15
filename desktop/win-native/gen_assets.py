#!/usr/bin/env python3
"""
Converts public/icon-192.png into:
  - desktop/win-native/longclaw.ico  (multi-size 16/32/48/64/128 32-bit RGBA BMP ICO)
  - desktop/win-native/welcome.bmp   (164x314 24-bit BGR BMP for NSIS MUI2 Welcome/Finish page)
  - desktop/win-native/header.bmp    (150x57  24-bit BGR BMP for NSIS MUI2 Header)
Uses only Python standard library (struct + zlib).
"""
import os
import struct
import zlib

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_DIR = os.path.dirname(os.path.abspath(__file__))
PNG_PATH = os.path.join(ROOT, "public", "icon-192.png")


def paeth(a: int, b: int, c: int) -> int:
    p = a + b - c
    pa = abs(p - a)
    pb = abs(p - b)
    pc = abs(p - c)
    if pa <= pb and pa <= pc:
        return a
    return b if pb <= pc else c


def decode_rgba_png(path: str):
    with open(path, "rb") as f:
        data = f.read()
    assert data[:8] == b"\x89PNG\r\n\x1a\n", "Not a PNG file"
    pos = 8
    width = height = 0
    bit_depth = color_type = 0
    idat = bytearray()
    while pos < len(data):
        length = struct.unpack(">I", data[pos : pos + 4])[0]
        ctype = data[pos + 4 : pos + 8]
        chunk = data[pos + 8 : pos + 8 + length]
        pos += 12 + length
        if ctype == b"IHDR":
            width, height, bit_depth, color_type = struct.unpack(">IIBB", chunk[:10])
        elif ctype == b"IDAT":
            idat.extend(chunk)
        elif ctype == b"IEND":
            break

    assert bit_depth == 8 and color_type in (2, 6), f"Unsupported PNG format: {bit_depth}/{color_type}"
    bpp = 4 if color_type == 6 else 3
    raw = zlib.decompress(bytes(idat))
    stride = width * bpp
    recon = bytearray(height * stride)

    for y in range(height):
        flt = raw[y * (stride + 1)]
        row_in = raw[y * (stride + 1) + 1 : (y + 1) * (stride + 1)]
        row_off = y * stride
        for x in range(stride):
            left = recon[row_off + x - bpp] if x >= bpp else 0
            up = recon[row_off - stride + x] if y > 0 else 0
            up_left = recon[row_off - stride + x - bpp] if (y > 0 and x >= bpp) else 0
            val = row_in[x]
            if flt == 0:
                out = val
            elif flt == 1:
                out = (val + left) & 0xFF
            elif flt == 2:
                out = (val + up) & 0xFF
            elif flt == 3:
                out = (val + ((left + up) >> 1)) & 0xFF
            elif flt == 4:
                out = (val + paeth(left, up, up_left)) & 0xFF
            else:
                raise ValueError(f"Unknown PNG filter {flt}")
            recon[row_off + x] = out

    # Normalize to RGBA
    if bpp == 4:
        rgba = bytes(recon)
    else:
        out_buf = bytearray(width * height * 4)
        for i in range(width * height):
            out_buf[i * 4 : i * 4 + 3] = recon[i * 3 : i * 3 + 3]
            out_buf[i * 4 + 3] = 255
        rgba = bytes(out_buf)
    return width, height, rgba


def resize_rgba(src_w: int, src_h: int, src: bytes, dst_w: int, dst_h: int) -> bytes:
    """High-quality area/box filter downscaler."""
    out = bytearray(dst_w * dst_h * 4)
    scale_x = src_w / dst_w
    scale_y = src_h / dst_h
    for dy in range(dst_h):
        sy0 = int(dy * scale_y)
        sy1 = max(sy0 + 1, min(src_h, int((dy + 1) * scale_y)))
        for dx in range(dst_w):
            sx0 = int(dx * scale_x)
            sx1 = max(sx0 + 1, min(src_w, int((dx + 1) * scale_x)))
            r = g = b = a = count = 0
            for sy in range(sy0, sy1):
                row_base = sy * src_w * 4
                for sx in range(sx0, sx1):
                    idx = row_base + sx * 4
                    pa = src[idx + 3]
                    r += src[idx] * pa
                    g += src[idx + 1] * pa
                    b += src[idx + 2] * pa
                    a += pa
                    count += 1
            dst_idx = (dy * dst_w + dx) * 4
            if a > 0:
                out[dst_idx] = min(255, r // a)
                out[dst_idx + 1] = min(255, g // a)
                out[dst_idx + 2] = min(255, b // a)
                out[dst_idx + 3] = min(255, a // count)
            else:
                out[dst_idx : dst_idx + 4] = b"\x00\x00\x00\x00"
    return bytes(out)


def rgba_to_ico_dib(w: int, h: int, rgba: bytes) -> bytes:
    """Builds a 32-bit BGRA DIB + 1-bit AND mask frame for classic Windows .ico compatibility."""
    xor_buf = bytearray(w * h * 4)
    # BMP DIB is bottom-up
    for y in range(h):
        src_y = h - 1 - y
        for x in range(w):
            si = (src_y * w + x) * 4
            di = (y * w + x) * 4
            xor_buf[di] = rgba[si + 2]      # B
            xor_buf[di + 1] = rgba[si + 1]  # G
            xor_buf[di + 2] = rgba[si]      # R
            xor_buf[di + 3] = rgba[si + 3]  # A

    # 1-bit AND mask, rows padded to 32-bit (4-byte) boundary
    mask_row_bytes = ((w + 31) // 32) * 4
    and_buf = bytearray(mask_row_bytes * h)
    for y in range(h):
        src_y = h - 1 - y
        for x in range(w):
            alpha = rgba[(src_y * w + x) * 4 + 3]
            if alpha < 128:
                and_buf[y * mask_row_bytes + (x >> 3)] |= 0x80 >> (x & 7)

    bi_size = 40
    bi_width = w
    bi_height = h * 2  # ICO spec: height includes XOR + AND masks
    bi_planes = 1
    bi_bitcount = 32
    bi_compression = 0
    bi_sizeimage = len(xor_buf) + len(and_buf)
    header = struct.pack(
        "<IIIHHIIIIII",
        bi_size,
        bi_width,
        bi_height,
        bi_planes,
        bi_bitcount,
        bi_compression,
        bi_sizeimage,
        0,
        0,
        0,
        0,
    )
    return header + bytes(xor_buf) + bytes(and_buf)


def write_multi_ico(out_path: str, src_w: int, src_h: int, src_rgba: bytes):
    sizes = [16, 32, 48, 64, 128]
    frames = []
    for sz in sizes:
        resized = resize_rgba(src_w, src_h, src_rgba, sz, sz)
        frames.append((sz, rgba_to_ico_dib(sz, sz, resized)))

    icon_dir = struct.pack("<HHH", 0, 1, len(frames))
    entries = bytearray()
    payload = bytearray()
    offset = 6 + len(frames) * 16
    for sz, dib in frames:
        bdim = 0 if sz >= 256 else sz
        entries.extend(struct.pack("<BBBBHHII", bdim, bdim, 0, 0, 1, 32, len(dib), offset))
        payload.extend(dib)
        offset += len(dib)

    with open(out_path, "wb") as f:
        f.write(icon_dir + bytes(entries) + bytes(payload))


def write_bmp24(out_path: str, w: int, h: int, bg_rgb: tuple, accent_rgb: tuple, icon_rgba: bytes, icon_sz: int, icon_x: int, icon_y: int):
    row_pad = (4 - (w * 3) % 4) % 4
    stride = w * 3 + row_pad
    pixels = bytearray(stride * h)

    for y in range(h):
        # Subtle vertical monochrome studio gradient
        t = y / max(1, h - 1)
        br = int(bg_rgb[0] + (accent_rgb[0] - bg_rgb[0]) * t)
        bg = int(bg_rgb[1] + (accent_rgb[1] - bg_rgb[1]) * t)
        bb = int(bg_rgb[2] + (accent_rgb[2] - bg_rgb[2]) * t)
        dst_row = (h - 1 - y) * stride
        for x in range(w):
            # Subtle hairline divider on right edge for welcome banner
            if w == 164 and x == w - 1:
                r, g, b = 46, 46, 52
            else:
                r, g, b = br, bg, bb
            pixels[dst_row + x * 3] = b
            pixels[dst_row + x * 3 + 1] = g
            pixels[dst_row + x * 3 + 2] = r

    # Alpha-composite icon cleanly onto canvas
    for iy in range(icon_sz):
        cy = icon_y + iy
        if cy < 0 or cy >= h:
            continue
        dst_row = (h - 1 - cy) * stride
        for ix in range(icon_sz):
            cx = icon_x + ix
            if cx < 0 or cx >= w:
                continue
            si = (iy * icon_sz + ix) * 4
            sr, sg, sb, sa = icon_rgba[si], icon_rgba[si + 1], icon_rgba[si + 2], icon_rgba[si + 3]
            if sa == 0:
                continue
            di = dst_row + cx * 3
            db, dg, dr = pixels[di], pixels[di + 1], pixels[di + 2]
            inv = 255 - sa
            pixels[di] = (sb * sa + db * inv) // 255
            pixels[di + 1] = (sg * sa + dg * inv) // 255
            pixels[di + 2] = (sr * sa + dr * inv) // 255

    img_size = len(pixels)
    file_size = 54 + img_size
    file_hdr = struct.pack("<2sIHHI", b"BM", file_size, 0, 0, 54)
    dib_hdr = struct.pack("<IIIHHIIIIII", 40, w, h, 1, 24, 0, img_size, 2835, 2835, 0, 0)
    with open(out_path, "wb") as f:
        f.write(file_hdr + dib_hdr + bytes(pixels))


def main():
    w, h, rgba = decode_rgba_png(PNG_PATH)
    write_multi_ico(os.path.join(OUT_DIR, "longclaw.ico"), w, h, rgba)

    # NSIS MUI2 Welcome/Finish side banner (164x314)
    welcome_icon = resize_rgba(w, h, rgba, 76, 76)
    write_bmp24(
        os.path.join(OUT_DIR, "welcome.bmp"),
        164,
        314,
        (16, 16, 19),
        (26, 26, 31),
        welcome_icon,
        76,
        (164 - 76) // 2,
        64,
    )

    # NSIS MUI2 Header banner (150x57, light studio top bar)
    header_icon = resize_rgba(w, h, rgba, 36, 36)
    write_bmp24(
        os.path.join(OUT_DIR, "header.bmp"),
        150,
        57,
        (250, 250, 251),
        (244, 244, 246),
        header_icon,
        36,
        150 - 36 - 14,
        (57 - 36) // 2,
    )
    print("Generated longclaw.ico, welcome.bmp, header.bmp successfully.")


if __name__ == "__main__":
    main()
