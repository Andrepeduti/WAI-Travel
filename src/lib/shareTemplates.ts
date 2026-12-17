import globeUrl from '@/assets/share/globo.png';
import balloonLightUrl from '@/assets/share/wai-balloon-light.svg';
import balloonDarkUrl from '@/assets/share/wai-balloon-dark.svg';
import type { VisitedPlace } from '@/types/visitedPlace';

/** Dados que alimentam os templates de compartilhamento (só os números mudam, o layout é fixo). */
export interface ShareTemplateData {
  /** 0–100, "do mundo explorado". */
  percent: number;
  places: number;
  countries: number;
  /** Países com mais lugares, do maior para o menor (até 4). */
  topCountries: ShareCountry[];
  /** Lugares destacados na colagem (até 4); `image` é null quando não há foto ou ela não carregou. */
  collage: { name: string; image: HTMLImageElement | null }[];
}

export interface ShareCountry {
  name: string;
  count: number;
  /** Anos das visitas, em ordem crescente. */
  years: number[];
}

export interface ShareTemplate {
  id: string;
  label: string;
  render: (ctx: CanvasRenderingContext2D, data: ShareTemplateData) => void;
}

/** Formato Stories 9:16. O Figma é 270×480; tudo aqui é ×4 desse frame. */
export const STORY_W = 1080;
export const STORY_H = 1920;

const LIME = '#B8F03C';
const FONT = "'Urbanist', sans-serif";

/** Países com mais lugares (até 4), com os anos das visitas. */
export function computeTopCountries(places: VisitedPlace[]): ShareCountry[] {
  const byCountry = new Map<string, ShareCountry>();
  places.forEach((p) => {
    const entry = byCountry.get(p.countryCode) ?? { name: p.countryName, count: 0, years: [] };
    entry.count += 1;
    const year = p.visitedAt ? Number(p.visitedAt.slice(0, 4)) : null;
    if (year && !entry.years.includes(year)) entry.years.push(year);
    byCountry.set(p.countryCode, entry);
  });
  return Array.from(byCountry.values())
    .map((c) => ({ ...c, years: [...c.years].sort((a, b) => a - b) }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, 4);
}

/** Foto de usuário para o canvas: com CORS, senão o canvas "suja" e não exporta. Falha vira null. */
export const loadPhoto = (url: string) =>
  new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    // Parâmetro extra evita reaproveitar do cache a versão carregada sem CORS.
    img.src = `${url}${url.includes('?') ? '&' : '?'}wai-share=1`;
  });

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });

export interface ShareAssets {
  globe: HTMLImageElement;
  balloonLight: HTMLImageElement;
  balloonDark: HTMLImageElement;
}

let assetsPromise: Promise<ShareAssets> | null = null;

/** Imagens + fontes carregadas uma única vez; o canvas só desenha depois disso. */
export function loadShareAssets() {
  if (!assetsPromise) {
    assetsPromise = Promise.all([
      loadImage(globeUrl),
      loadImage(balloonLightUrl),
      loadImage(balloonDarkUrl),
      ...['600 48px', '500 36px', '700 84px', '700 42px', '800 54px', '800 288px'].map((f) => document.fonts.load(`${f} Urbanist`)),
    ]).then(([globe, balloonLight, balloonDark]) => ({ globe, balloonLight, balloonDark }));
    assetsPromise.catch(() => { assetsPromise = null; });
  }
  return assetsPromise;
}

/** Estrelas determinísticas (mesmo céu em toda renderização). */
function drawStars(ctx: CanvasRenderingContext2D) {
  let seed = 7;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 70; i++) {
    const x = rand() * STORY_W;
    const y = rand() * 1250;
    const r = 1 + rand() * 2.6;
    ctx.globalAlpha = 0.25 + rand() * 0.6;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function text(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, weight: number, size: number, color: string, align: CanvasTextAlign = 'left') {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  ctx.fillText(value, x, y);
}

function fitText(ctx: CanvasRenderingContext2D, value: string, maxWidth: number) {
  if (ctx.measureText(value).width <= maxWidth) return value;
  let out = value;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) out = out.slice(0, -1);
  return `${out.trimEnd()}…`;
}

function drawCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number, r: number) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.clip();
  const k = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const dw = img.naturalWidth * k;
  const dh = img.naturalHeight * k;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  ctx.restore();
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Rodapé comum: logo WAI à esquerda e assinatura à direita. */
function drawFooter(ctx: CanvasRenderingContext2D, balloon: HTMLImageElement, wordColor: string, tagColor: string) {
  ctx.drawImage(balloon, 72, 1776, 78, 78);
  ctx.letterSpacing = '2.16px';
  text(ctx, 'WAI', 168, 1792, 800, 54, wordColor);
  ctx.letterSpacing = '0px';
  text(ctx, 'meus lugares pelo mundo', 1008, 1800, 500, 36, tagColor, 'right');
}

function createGlobeTemplate(assets: ShareAssets): ShareTemplate {
  return {
    id: 'globe',
    label: 'Globo',
    render: (ctx, { percent, places, countries }) => {
      const bg = ctx.createLinearGradient(0, 0, 0, STORY_H);
      bg.addColorStop(0, '#0B1E4A');
      bg.addColorStop(1, '#171936');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, STORY_W, STORY_H);

      drawStars(ctx);
      text(ctx, 'Minha jornada pelo mundo', 72, 96, 600, 48, 'rgba(255,255,255,0.85)');
      ctx.drawImage(assets.globe, 45, 210, 990, 990);

      text(ctx, `${percent}%`, 72, 1200, 800, 288, LIME);
      text(ctx, 'do mundo explorado', 72, 1500, 600, 72, '#fff');
      text(ctx, `${plural(places, 'lugar', 'lugares')}  ·  ${plural(countries, 'país', 'países')}`, 72, 1608, 500, 48, 'rgba(255,255,255,0.7)');
      drawFooter(ctx, assets.balloonLight, '#fff', 'rgba(255,255,255,0.7)');
    },
  };
}

function createNumbersTemplate(assets: ShareAssets): ShareTemplate {
  const INK = '#171936';
  return {
    id: 'numbers',
    label: 'Números',
    render: (ctx, { percent, places, countries }) => {
      ctx.fillStyle = LIME;
      ctx.fillRect(0, 0, STORY_W, STORY_H);

      // O globo sangra para fora da borda direita de propósito.
      ctx.drawImage(assets.globe, 720, 30, 660, 660);

      text(ctx, 'Meus números', 72, 120, 700, 84, INK);
      text(ctx, 'de viagem', 72, 120 + 84 * 1.1, 700, 84, INK);

      const rows: [string, string][] = [
        [String(places), places === 1 ? 'lugar visitado' : 'lugares visitados'],
        [String(countries), countries === 1 ? 'país explorado' : 'países explorados'],
        [`${percent}%`, 'do mundo conhecido'],
      ];
      rows.forEach(([value, label], i) => {
        const top = 450 + i * 420;
        text(ctx, value, 72, top, 800, 252, INK);
        text(ctx, label, 72, top + 258, 600, 54, 'rgba(23,25,54,0.75)');
        if (i < rows.length - 1) {
          ctx.fillStyle = 'rgba(23,25,54,0.2)';
          ctx.fillRect(72, top + 372, 936, 4.5);
        }
      });

      drawFooter(ctx, assets.balloonDark, INK, 'rgba(23,25,54,0.7)');
    },
  };
}

function createTopDestinationsTemplate(assets: ShareAssets): ShareTemplate {
  return {
    id: 'top-destinations',
    label: 'Top destinos',
    render: (ctx, { percent, places, countries, topCountries }) => {
      ctx.fillStyle = '#171936';
      ctx.fillRect(0, 0, STORY_W, STORY_H);

      text(ctx, 'Meus top', 72, 120, 700, 96, '#fff');
      text(ctx, 'destinos', 72, 120 + 96 * 1.05, 700, 96, '#fff');

      const max = Math.max(1, ...topCountries.map((c) => c.count));
      topCountries.forEach(({ name, count }, i) => {
        const top = 504 + i * 216;
        text(ctx, String(i + 1).padStart(2, '0'), 72, top + 12, 600, 42, LIME);
        ctx.font = `700 66px ${FONT}`;
        text(ctx, fitText(ctx, name, 560), 168, top, 700, 66, '#fff');
        text(ctx, plural(count, 'lugar', 'lugares'), 1008, top + 18, 500, 42, 'rgba(255,255,255,0.7)', 'right');
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.beginPath();
        ctx.roundRect(168, top + 114, 840, 24, 12);
        ctx.fill();
        ctx.fillStyle = LIME;
        ctx.beginPath();
        ctx.roundRect(168, top + 114, Math.max(24, 840 * (count / max)), 24, 12);
        ctx.fill();
      });

      // Resumo: caixa translúcida com largura ajustada ao conteúdo.
      const items: [string, string][] = [
        [String(places), places === 1 ? 'lugar' : 'lugares'],
        [String(countries), countries === 1 ? 'país' : 'países'],
        [`${percent}%`, 'do mundo'],
      ];
      const widths = items.map(([value, label]) => {
        ctx.font = `800 78px ${FONT}`;
        const v = ctx.measureText(value).width;
        ctx.font = `500 36px ${FONT}`;
        return Math.max(v, ctx.measureText(label).width);
      });
      const gap = 72;
      const boxW = widths.reduce((a, b) => a + b, 0) + gap * (items.length - 1) + 120;
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.beginPath();
      ctx.roundRect(72, 1440, boxW, 228, 60);
      ctx.fill();
      let x = 72 + 60;
      items.forEach(([value, label], i) => {
        text(ctx, value, x, 1440 + 48, 800, 78, LIME);
        text(ctx, label, x, 1440 + 48 + 84, 500, 36, 'rgba(255,255,255,0.7)');
        x += widths[i] + gap;
      });

      drawFooter(ctx, assets.balloonLight, '#fff', 'rgba(255,255,255,0.7)');
    },
  };
}

function createCollageTemplate(assets: ShareAssets): ShareTemplate {
  const INK = '#171936';
  // Colunas esquerda/direita alternando alta e baixa, como no Figma.
  const slots = [
    { x: 72, y: 480, w: 456, h: 600 },
    { x: 552, y: 480, w: 456, h: 420 },
    { x: 72, y: 1104, w: 456, h: 420 },
    { x: 552, y: 924, w: 456, h: 600 },
  ];
  return {
    id: 'collage',
    label: 'Colagem',
    render: (ctx, { places, countries, collage }) => {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, STORY_W, STORY_H);

      text(ctx, 'Lugares que', 72, 108, 700, 90, INK);
      text(ctx, 'já visitei', 72, 108 + 90 * 1.05, 700, 90, INK);

      const pill = `${plural(places, 'lugar', 'lugares')} · ${plural(countries, 'país', 'países')}`;
      ctx.font = `600 36px ${FONT}`;
      const pillW = ctx.measureText(pill).width + 72;
      ctx.fillStyle = LIME;
      ctx.beginPath();
      ctx.roundRect(72, 348, pillW, 80, 40);
      ctx.fill();
      text(ctx, pill, 72 + 36, 348 + 20, 600, 36, INK);

      collage.slice(0, slots.length).forEach(({ name, image }, i) => {
        const { x, y, w, h } = slots[i];
        // Base cinza também sob a foto: PNGs com transparência não ficam "vazados".
        ctx.fillStyle = '#E9EEF5';
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 54);
        ctx.fill();
        if (image) {
          drawCover(ctx, image, x, y, w, h, 54);
        }
        ctx.font = `600 33px ${FONT}`;
        const label = fitText(ctx, name, w - 48 - 60);
        const capW = ctx.measureText(label).width + 60;
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.beginPath();
        ctx.roundRect(x + 24, y + h - 24 - 62, capW, 62, 31);
        ctx.fill();
        text(ctx, label, x + 24 + 30, y + h - 24 - 62 + 14, 600, 33, INK);
      });

      const more = places - Math.min(collage.length, slots.length);
      if (more > 0) text(ctx, `e mais ${plural(more, 'lugar', 'lugares')} por aí ✈︎`, 72, 1584, 500, 42, 'rgba(23,25,54,0.6)');
      drawFooter(ctx, assets.balloonDark, INK, 'rgba(23,25,54,0.7)');
    },
  };
}

function createPassportTemplate(assets: ShareAssets): ShareTemplate {
  const INK = '#171936';
  // Centro, rotação (graus) e cor de cada carimbo, como no Figma.
  const stamps = [
    { cx: 283, cy: 667, rot: 8, color: '#2E7D32' },
    { cx: 793, cy: 665, rot: -10, color: '#1F3B8C' },
    { cx: 391, cy: 1131, rot: -6, color: '#B3261E' },
    { cx: 748, cy: 1218, rot: 12, color: '#E07A00' },
  ];
  const D = 384;
  return {
    id: 'passport',
    label: 'Passaporte',
    render: (ctx, { countries, topCountries }) => {
      ctx.fillStyle = '#F4EEDF';
      ctx.fillRect(0, 0, STORY_W, STORY_H);

      text(ctx, 'Carimbos no', 72, 108, 700, 84, INK);
      text(ctx, 'meu passaporte', 72, 108 + 84 * 1.08, 700, 84, INK);

      topCountries.slice(0, stamps.length).forEach((country, i) => {
        const { cx, cy, rot, color } = stamps[i];
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate((rot * Math.PI) / 180);
        ctx.globalAlpha = 0.92;

        ctx.strokeStyle = color;
        ctx.lineWidth = 9;
        ctx.setLineDash([27, 18]);
        ctx.beginPath();
        ctx.arc(0, 0, D / 2 - 4.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Nome diminui até caber dentro do círculo.
        const name = country.name.toUpperCase();
        let size = 51;
        ctx.letterSpacing = '3px';
        ctx.font = `800 ${size}px ${FONT}`;
        while (size > 24 && ctx.measureText(name).width > 290) {
          size -= 2;
          ctx.font = `800 ${size}px ${FONT}`;
        }
        const years = country.years.length ? country.years.join(' · ') : '';
        const lines = [
          { t: '★', w: 700, s: 42, c: color, ls: '0px' },
          { t: name, w: 800, s: size, c: color, ls: '3px' },
          { t: plural(country.count, 'lugar', 'lugares'), w: 600, s: 33, c: color, ls: '0px' },
          ...(years ? [{ t: years, w: 500, s: 30, c: `${color}CC`, ls: '0px' }] : []),
        ];
        const total = lines.reduce((a, l) => a + l.s * 1.2, 0) + 6 * (lines.length - 1);
        let y = -total / 2;
        lines.forEach((l) => {
          ctx.letterSpacing = l.ls;
          text(ctx, l.t, 0, y, l.w, l.s, l.c, 'center');
          y += l.s * 1.2 + 6;
        });
        ctx.letterSpacing = '0px';
        ctx.restore();
      });

      text(ctx, plural(countries, 'país carimbado', 'países carimbados'), 72, 1500, 700, 66, INK);
      text(ctx, 'e o passaporte ainda tem muita página', 72, 1596, 500, 42, 'rgba(23,25,54,0.6)');
      drawFooter(ctx, assets.balloonDark, INK, 'rgba(23,25,54,0.7)');
    },
  };
}

export const createShareTemplates = (assets: ShareAssets): ShareTemplate[] => [
  createGlobeTemplate(assets),
  createNumbersTemplate(assets),
  createCollageTemplate(assets),
  createPassportTemplate(assets),
  createTopDestinationsTemplate(assets),
];

/** Desenha o template num canvas; `scale` 1 = 1080×1920 (exportação), menor = prévia leve e nítida. */
export function renderTemplate(template: ShareTemplate, data: ShareTemplateData, scale = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(STORY_W * scale);
  canvas.height = Math.round(STORY_H * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas indisponível');
  ctx.imageSmoothingQuality = 'high';
  ctx.scale(scale, scale);
  template.render(ctx, data);
  return canvas;
}

export const canvasToBlob = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Falha ao gerar imagem'))), 'image/png'));
