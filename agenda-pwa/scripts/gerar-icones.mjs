// Ícones da agenda PWA gerados no build (varreduras 5 e 6): os PNG
// não entram no repositório pelo push do conector (sem binários),
// então o build os recria a partir desta fonte textual versionável.
// Mantém a instalabilidade Android (192/512 maskable) e iOS
// (apple-touch-icon).
//
// Varredura 6: o ícone antigo era um "M" genérico (herdado da
// clínica Demo) e não dizia nada para as outras clínicas. Agora é
// um calendário com relógio — "minha agenda" — desenhado em código
// (sem fonte, sem imagem externa), nas cores da PWA (creme/dourado).
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

const CREME = [248, 245, 239];
const DOURADO = [194, 161, 92];
const DOURADO_ESCURO = [138, 109, 53];
const BRANCO = [255, 255, 255];
const AREIA = [227, 213, 184];
const TINTA = [47, 42, 36];

// Desenho em coordenadas de um quadrado 512x512, tudo dentro da
// zona segura maskable (margem de ~10% nas bordas).
function dentroRetanguloArredondado(x, y, x0, y0, x1, y1, raio) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + raio), x1 - raio);
  const cy = Math.min(Math.max(y, y0 + raio), y1 - raio);
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= raio * raio;
}

function dentroCirculo(x, y, cx, cy, raio) {
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= raio * raio;
}

function distanciaSegmento(x, y, x0, y0, x1, y1) {
  const vx = x1 - x0;
  const vy = y1 - y0;
  const t = Math.min(
    1,
    Math.max(0, ((x - x0) * vx + (y - y0) * vy) / (vx * vx + vy * vy)),
  );
  const dx = x - (x0 + t * vx);
  const dy = y - (y0 + t * vy);
  return Math.sqrt(dx * dx + dy * dy);
}

function corNoPonto(x, y) {
  // Relógio (selo no canto do calendário): por cima de tudo.
  if (dentroCirculo(x, y, 372, 388, 60)) {
    const ponteiroHora = distanciaSegmento(x, y, 372, 388, 372, 356);
    const ponteiroMinuto = distanciaSegmento(x, y, 372, 388, 398, 402);
    if (ponteiroHora <= 8 || ponteiroMinuto <= 8) return BRANCO;
    if (dentroCirculo(x, y, 372, 388, 9)) return BRANCO;
    return TINTA;
  }

  // Argolas do calendário.
  for (const cx of [182, 330]) {
    if (dentroRetanguloArredondado(x, y, cx - 13, 92, cx + 13, 172, 13)) {
      return DOURADO_ESCURO;
    }
  }

  // Corpo do calendário.
  if (dentroRetanguloArredondado(x, y, 112, 128, 400, 416, 38)) {
    // Faixa superior dourada (só os cantos de cima arredondados).
    if (
      y <= 216 &&
      dentroRetanguloArredondado(x, y, 112, 128, 400, 254, 38)
    ) {
      return DOURADO;
    }
    // Dias marcados na grade.
    for (const cy of [272, 344]) {
      for (const cx of [182, 256, 330]) {
        if (dentroCirculo(x, y, cx, cy, 19)) {
          return cx === 256 && cy === 272 ? DOURADO : AREIA;
        }
      }
    }
    return BRANCO;
  }

  // Contorno do calendário.
  if (dentroRetanguloArredondado(x, y, 100, 116, 412, 428, 46)) {
    return DOURADO_ESCURO;
  }

  return CREME;
}

function desenhar(tamanho) {
  const pixels = Buffer.alloc(tamanho * tamanho * 4);
  const escala = 512 / tamanho;
  const amostras = 3; // supersampling 3x3 para suavizar as bordas
  for (let py = 0; py < tamanho; py += 1) {
    for (let px = 0; px < tamanho; px += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let sy = 0; sy < amostras; sy += 1) {
        for (let sx = 0; sx < amostras; sx += 1) {
          const x = (px + (sx + 0.5) / amostras) * escala;
          const y = (py + (sy + 0.5) / amostras) * escala;
          const cor = corNoPonto(x, y);
          r += cor[0];
          g += cor[1];
          b += cor[2];
        }
      }
      const total = amostras * amostras;
      const indice = (py * tamanho + px) * 4;
      pixels[indice] = Math.round(r / total);
      pixels[indice + 1] = Math.round(g / total);
      pixels[indice + 2] = Math.round(b / total);
      pixels[indice + 3] = 255;
    }
  }
  return pixels;
}

// --- Codificador PNG mínimo (RGBA, sem dependências) ---
const TABELA_CRC = (() => {
  const tabela = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    tabela[n] = c;
  }
  return tabela;
})();

function crc32(buffer) {
  let c = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    c = TABELA_CRC[(c ^ buffer[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function blocoPng(tipo, dados) {
  const tamanho = Buffer.alloc(4);
  tamanho.writeUInt32BE(dados.length, 0);
  const tipoBuffer = Buffer.from(tipo, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([tipoBuffer, dados])), 0);
  return Buffer.concat([tamanho, tipoBuffer, dados, crc]);
}

function codificarPng(tamanho, pixels) {
  const assinatura = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(tamanho, 0);
  ihdr.writeUInt32BE(tamanho, 4);
  ihdr[8] = 8; // bits por canal
  ihdr[9] = 6; // RGBA
  const bruto = Buffer.alloc(tamanho * (tamanho * 4 + 1));
  for (let y = 0; y < tamanho; y += 1) {
    bruto[y * (tamanho * 4 + 1)] = 0; // filtro: nenhum
    pixels.copy(
      bruto,
      y * (tamanho * 4 + 1) + 1,
      y * tamanho * 4,
      (y + 1) * tamanho * 4,
    );
  }
  return Buffer.concat([
    assinatura,
    blocoPng("IHDR", ihdr),
    blocoPng("IDAT", deflateSync(bruto, { level: 9 })),
    blocoPng("IEND", Buffer.alloc(0)),
  ]);
}

const ICONES = {
  "icon-192.png": 192,
  "icon-512.png": 512,
  "apple-touch-icon.png": 180,
};

const destino = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "public",
);
mkdirSync(destino, { recursive: true });
for (const [nome, tamanho] of Object.entries(ICONES)) {
  writeFileSync(
    path.join(destino, nome),
    codificarPng(tamanho, desenhar(tamanho)),
  );
}
console.log("Ícones da agenda PWA gerados:", Object.keys(ICONES).join(", "));
