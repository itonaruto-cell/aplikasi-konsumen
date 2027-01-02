// Filter foto dokumen (seperti aplikasi scan): memutihkan kertas, menghilangkan bayangan, menajamkan tulisan.
// Murni hitungan piksel dan jalan di HP: tidak mengarang / menulis ulang huruf, jadi isi dokumen tidak berubah.
export type NamaFilter = 'asli' | 'ajaib' | 'bayangan' | 'tajam' | 'abu' | 'hp';
export const FILTER: { k: NamaFilter; nama: string; atur: boolean }[] = [
  { k: 'asli', nama: 'Asli', atur: false },
  { k: 'ajaib', nama: 'Ajaib', atur: true },
  { k: 'bayangan', nama: 'Tanpa bayangan', atur: false },
  { k: 'tajam', nama: 'Pertajam', atur: true },
  { k: 'abu', nama: 'Abu-abu', atur: true },
  { k: 'hp', nama: 'Hitam putih', atur: true },
];

const jepit = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const halus = (a: number, b: number, v: number) => { const t = jepit((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const LR = 0.299, LG = 0.587, LB = 0.114;

// Filter kotak (maks / min / rata-rata) satu arah lalu arah lain, di peta kecil
function sapu(src: Float32Array, w: number, h: number, r: number, jenis: 'maks' | 'min' | 'rata'): Float32Array {
  const jalan = (a: Float32Array, n: number, m: number, langkah: number, baris: number) => {
    const out = new Float32Array(a.length);
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      const dari = Math.max(0, i - r), ke = Math.min(n - 1, i + r);
      let v = jenis === 'maks' ? -1 : jenis === 'min' ? 1e9 : 0;
      for (let x = dari; x <= ke; x++) {
        const q = a[j * baris + x * langkah];
        if (jenis === 'maks') { if (q > v) v = q; } else if (jenis === 'min') { if (q < v) v = q; } else v += q;
      }
      out[j * baris + i * langkah] = jenis === 'rata' ? v / (ke - dari + 1) : v;
    }
    return out;
  };
  return jalan(jalan(src, w, h, 1, w), h, w, w, 1);
}

// Perkiraan warna kertas di tiap titik (peta kecil): bagian terang tiap petak, tulisan & garis gelap ditutup
function petaKertas(d: Uint8ClampedArray, w: number, h: number) {
  const petak = Math.max(3, Math.round(Math.max(w, h) / 240));
  const gw = Math.ceil(w / petak), gh = Math.ceil(h / petak);
  const ch = [new Float32Array(gw * gh), new Float32Array(gw * gh), new Float32Array(gw * gh)];
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
    const x0 = gx * petak, y0 = gy * petak, x1 = Math.min(w, x0 + petak), y1 = Math.min(h, y0 + petak);
    let s = 0, n = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * w + x) * 4; s += LR * d[i] + LG * d[i + 1] + LB * d[i + 2]; n++; }
    const rata = s / n;
    let r = 0, g = 0, b = 0, m = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = (y * w + x) * 4;
      if (LR * d[i] + LG * d[i + 1] + LB * d[i + 2] >= rata - 0.5) { r += d[i]; g += d[i + 1]; b += d[i + 2]; m++; }
    }
    const k = gy * gw + gx;
    ch[0][k] = r / m; ch[1][k] = g / m; ch[2][k] = b / m;
  }
  const rTutup = Math.max(2, Math.round(Math.max(gw, gh) * 0.028)), rHalus = Math.max(1, Math.round(rTutup * 0.6));
  const hasil = ch.map((c) => sapu(sapu(sapu(sapu(c, gw, gh, rTutup, 'maks'), gw, gh, rTutup, 'min'), gw, gh, rHalus, 'rata'), gw, gh, rHalus, 'rata'));
  const lum = Float32Array.from(hasil[0], (_, i) => LR * hasil[0][i] + LG * hasil[1][i] + LB * hasil[2][i]);
  const urut = Float32Array.from(lum).sort();
  const terang = Math.max(40, urut[Math.floor(urut.length * 0.9)]);
  // Bidang yang memang gelap (meja, foto) tidak ikut diputihkan
  for (let i = 0; i < lum.length; i++) if (lum[i] < terang * 0.42) { const k = (terang * 0.42) / Math.max(1, lum[i]); hasil[0][i] *= k; hasil[1][i] *= k; hasil[2][i] *= k; lum[i] *= k; }
  return { petak, gw, gh, r: hasil[0], g: hasil[1], b: hasil[2], lum, terang };
}

// Rata-rata kotak (untuk mempertajam), dua arah dengan jumlah berjalan
function kabur(a: Float32Array, w: number, h: number, r: number): Float32Array {
  const t = new Float32Array(a.length), o = new Float32Array(a.length);
  for (let y = 0; y < h; y++) {
    let s = 0; const b = y * w;
    for (let x = -r; x <= r; x++) s += a[b + jepit(x, 0, w - 1)];
    for (let x = 0; x < w; x++) { t[b + x] = s / (2 * r + 1); s += a[b + Math.min(w - 1, x + r + 1)] - a[b + Math.max(0, x - r)]; }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let y = -r; y <= r; y++) s += t[jepit(y, 0, h - 1) * w + x];
    for (let y = 0; y < h; y++) { o[y * w + x] = s / (2 * r + 1); s += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; }
  }
  return o;
}

// Mengubah piksel RGBA langsung di tempat. kuat = 0..1 (kekuatan filter)
export function olahPiksel(d: Uint8ClampedArray, w: number, h: number, filter: NamaFilter, kuat = 0.5) {
  if (filter === 'asli' || w < 8 || h < 8) return;
  const n = w * h;
  const rTajam = Math.max(1, Math.round(Math.max(w, h) / 1100));

  if (filter === 'tajam') {
    const L = new Float32Array(n);
    for (let i = 0, p = 0; i < n; i++, p += 4) L[i] = LR * d[p] + LG * d[p + 1] + LB * d[p + 2];
    const K = kabur(L, w, h, rTajam);
    const a = 0.7 + 1.5 * kuat, kontras = 1.05 + 0.25 * kuat;
    for (let i = 0, p = 0; i < n; i++, p += 4) {
      const t = (L[i] + a * (L[i] - K[i]) - 128) * kontras + 134 - L[i];
      d[p] += t; d[p + 1] += t; d[p + 2] += t;
    }
    return;
  }

  const P = petaKertas(d, w, h);
  // Nilai peta di titik (x, y), dihaluskan antar petak
  const kx0 = new Int32Array(w), kx1 = new Int32Array(w), fx = new Float32Array(w);
  for (let x = 0; x < w; x++) { const g = jepit((x + 0.5) / P.petak - 0.5, 0, P.gw - 1); kx0[x] = Math.floor(g); kx1[x] = Math.min(P.gw - 1, kx0[x] + 1); fx[x] = g - kx0[x]; }
  const tiap = (f: (i: number, p: number, br: number, bg: number, bb: number, bl: number) => void) => {
    for (let y = 0; y < h; y++) {
      const g = jepit((y + 0.5) / P.petak - 0.5, 0, P.gh - 1), y0 = Math.floor(g), y1 = Math.min(P.gh - 1, y0 + 1), fy = g - y0;
      const a = y0 * P.gw, b = y1 * P.gw;
      for (let x = 0; x < w; x++) {
        const q = fx[x], w00 = (1 - q) * (1 - fy), w10 = q * (1 - fy), w01 = (1 - q) * fy, w11 = q * fy;
        const i0 = a + kx0[x], i1 = a + kx1[x], i2 = b + kx0[x], i3 = b + kx1[x], i = y * w + x;
        const br = P.r[i0] * w00 + P.r[i1] * w10 + P.r[i2] * w01 + P.r[i3] * w11;
        const bg = P.g[i0] * w00 + P.g[i1] * w10 + P.g[i2] * w01 + P.g[i3] * w11;
        const bb = P.b[i0] * w00 + P.b[i1] * w10 + P.b[i2] * w01 + P.b[i3] * w11;
        f(i, i * 4, br, bg, bb, LR * br + LG * bg + LB * bb);
      }
    }
  };

  if (filter === 'bayangan') {
    // Terang diratakan, warna kertas dipertahankan
    const tuju = Math.max(P.terang, 226);
    tiap((_, p, _r, _g, _b, bl) => { const k = tuju / Math.max(1, bl); d[p] *= k; d[p + 1] *= k; d[p + 2] *= k; });
    return;
  }

  // Ajaib / abu-abu / hitam putih: piksel dibagi warna kertasnya, sehingga kertas jadi putih rata
  const L = new Float32Array(n), cr = new Float32Array(n), cb = new Float32Array(n);
  tiap((i, p, br, bg, bb) => {
    const r = d[p] / Math.max(1, br), g = d[p + 1] / Math.max(1, bg), b = d[p + 2] / Math.max(1, bb);
    const l = LR * r + LG * g + LB * b;
    L[i] = l; cr[i] = r - l; cb[i] = b - l;
  });
  const K = kabur(L, w, h, rTajam);
  const a = 0.7 + 1.1 * kuat;
  const hitam = 0.1 + 0.34 * kuat, putih = 0.95 - 0.13 * kuat;
  const batas = 0.62 + 0.22 * kuat;
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    // Beda sangat kecil = bintik kamera, bukan tulisan: dihaluskan, tidak ikut dipertajam
    const beda = L[i] - K[i], tepi = halus(0.015, 0.07, Math.abs(beda));
    const l = K[i] + beda * (0.35 + (0.65 + a) * tepi);
    if (filter === 'hp') { d[p] = d[p + 1] = d[p + 2] = 255 * halus(batas - 0.1, batas + 0.1, l); continue; }
    const v = jepit((l - hitam) / (putih - hitam));
    if (filter === 'abu') { d[p] = d[p + 1] = d[p + 2] = 255 * v; continue; }
    // Warna tipis (pola latar) dibuang, warna yang jelas (cap, tinta biru, sorotan) dipertahankan
    const r = cr[i], b = cb[i], g = -(LR * r + LB * b) / LG;
    const c = Math.max(Math.abs(r), Math.abs(g), Math.abs(b));
    const f = 1.35 * halus(0.03 + 0.05 * kuat, 0.11 + 0.08 * kuat, c);
    d[p] = 255 * (v + r * f); d[p + 1] = 255 * (v + g * f); d[p + 2] = 255 * (v + b * f);
  }
}
