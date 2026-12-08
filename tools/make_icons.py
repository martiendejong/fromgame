#!/usr/bin/env python3
"""Generates the app icons (engine/icons/icon-192.png, icon-512.png, maskable-512.png) in pure Python: a dark forest disc with a pale moon and a talisman ring."""
import math, os, struct, zlib
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); OUT = os.path.join(ROOT, 'engine', 'icons'); os.makedirs(OUT, exist_ok=True)
def png(path, n, maskable):
    rows = []
    for y in range(n):
        row = bytearray([0])
        for x in range(n):
            u, v = (x + .5) / n * 2 - 1, (y + .5) / n * 2 - 1; r = math.hypot(u, v)
            # sky gradient
            R, G, B = 14 + 20 * (1 - (v + 1) / 2), 20 + 26 * (1 - (v + 1) / 2), 32 + 34 * (1 - (v + 1) / 2)
            # moon
            d = math.hypot(u + .28, v + .34)
            if d < .2: R, G, B = 232, 226, 200
            elif d < .3: t = (.3 - d) / .1; R, G, B = R + (232 - R) * t * .25, G + (226 - G) * t * .25, B + (200 - B) * t * .2
            # tree line
            tree = .35 + .12 * math.sin(u * 9) * (.5 + .5 * math.sin(u * 23 + 1)) + .5 * abs(math.sin(u * 7.3)) ** 6 * .35
            if v > tree + .18: R, G, B = 6, 10, 9
            # talisman ring
            rr = math.hypot(u, v - .08)
            if .36 < rr < .44 and v > -.2: R, G, B = 216, 180, 106
            if not maskable and r > 1: row += bytes([0, 0, 0, 0]); continue
            row += bytes([int(R), int(G), int(B), 255])
        rows.append(bytes(row))
    raw = b''.join(rows)
    def chunk(t, d): c = struct.pack('>I', len(d)) + t + d; return c + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', n, n, 8, 6, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))
png(os.path.join(OUT, 'icon-192.png'), 192, False); png(os.path.join(OUT, 'icon-512.png'), 512, False); png(os.path.join(OUT, 'maskable-512.png'), 512, True); print('icons written to', OUT)
