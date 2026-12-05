import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

const u = (id: string) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=500&q=70`;

interface Photo {
  src: string;
  /** proporção largura/altura do card */
  ratio: number;
}

/** Três colunas de fotos. Cada coluna é repetida 2x para o loop ficar contínuo. */
const COLUMNS: { photos: Photo[]; duration: number; offset: number }[] = [
  {
    duration: 70,
    offset: 0,
    photos: [
      { src: u('photo-1499856871958-5b9627545d1a'), ratio: 0.62 }, // Paris
      { src: u('photo-1523906834658-6e24ef2386f9'), ratio: 0.82 }, // Veneza
      { src: u('photo-1513635269975-59663e0ac1ad'), ratio: 0.7 }, // Londres
      { src: u('photo-1469854523086-cc02fe5d8800'), ratio: 1.0 }, // Estrada
      { src: u('photo-1502602898657-3e91760cbb34'), ratio: 0.75 }, // Paris
      { src: u('photo-1506905925346-21bda4d32df4'), ratio: 0.66 }, // Montanhas
    ],
  },
  {
    duration: 56,
    offset: -18,
    photos: [
      { src: u('photo-1555396273-367ea4eb4db5'), ratio: 1.15 }, // Itália
      { src: u('photo-1528360983277-13d401cdc186'), ratio: 0.95 }, // Tailândia
      { src: u('photo-1534113414509-0eec2bfb493f'), ratio: 0.72 }, // NYC
      { src: u('photo-1548013146-72479768bada'), ratio: 0.9 }, // Índia
      { src: u('photo-1476514525535-07fb3b4ae5f1'), ratio: 1.1 }, // Lago
      { src: u('photo-1489749798305-4fea3ae63d43'), ratio: 0.7 }, // Cidade
    ],
  },
  {
    duration: 80,
    offset: -30,
    photos: [
      { src: u('photo-1493976040374-85c8e12f0c0e'), ratio: 0.68 }, // Japão
      { src: u('photo-1539650116574-8efeb43e2750'), ratio: 0.78 }, // Egito
      { src: u('photo-1507525428034-b723cf961d3e'), ratio: 1.1 }, // Praia
      { src: u('photo-1512453979798-5ea266f8880c'), ratio: 0.72 }, // Dubai
      { src: u('photo-1527631746610-bca00a040d60'), ratio: 0.85 }, // Mochileiro
      { src: u('photo-1518548419970-58e3b4079ab2'), ratio: 0.68 }, // Cidade
    ],
  },
];

const GAP = 10;
const SIDE_PADDING = 16;

/**
 * Larguras/alturas sempre em pixels inteiros: tamanhos fracionados (ex. 129.33 x 179.61)
 * fazem a imagem "tremer" por subpixel durante a rolagem.
 */
function PhotoColumn({
  photos,
  duration,
  offset,
  width,
}: (typeof COLUMNS)[number] & { width: number }) {
  const heights = photos.map((p) => Math.round(width / p.ratio));
  const setHeight = heights.reduce((sum, h) => sum + h + GAP, 0); // cada card + gap

  const renderSet = (suffix: string) =>
    photos.map((p, i) => (
      <div
        key={`${suffix}-${i}`}
        className="rounded-[24px] overflow-hidden bg-[#E9ECDD] shrink-0 [transform:translateZ(0)] [isolation:isolate]"
        style={{ width, height: heights[i] }}
      >
        <img
          src={p.src}
          alt=""
          loading="eager"
          decoding="sync"
          draggable={false}
          className="w-full h-full object-cover select-none block"
        />
      </div>
    ));

  return (
    <div className="h-full overflow-hidden shrink-0" style={{ width }}>
      {/* Duas cópias empilhadas; a trilha anda exatamente uma cópia (em px) de cima para baixo. */}
      <div
        className="flex flex-col will-change-transform animate-wai-scroll-down [backface-visibility:hidden] motion-reduce:animate-none"
        style={
          {
            animationDuration: `${duration}s`,
            animationDelay: `${offset}s`,
            '--wai-set-h': `${setHeight}px`,
          } as React.CSSProperties
        }
      >
        <div className="flex flex-col" style={{ gap: GAP, paddingBottom: GAP }}>
          {renderSet('a')}
        </div>
        <div className="flex flex-col" style={{ gap: GAP, paddingBottom: GAP }} aria-hidden>
          {renderSet('b')}
        </div>
      </div>
    </div>
  );
}

interface PhotoCarouselProps {
  className?: string;
  /** Camadas extras sobre as fotos (ex.: tags flutuantes). */
  children?: ReactNode;
}

/** Três colunas de fotos rolando em loop; usado na boas-vindas e como capa de login/cadastro. */
export function PhotoCarousel({ className, children }: PhotoCarouselProps) {
  const areaRef = useRef<HTMLDivElement>(null);
  const [colWidth, setColWidth] = useState(0);

  useLayoutEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const measure = () =>
      setColWidth(Math.floor((el.clientWidth - SIDE_PADDING * 2 - GAP * 2) / 3));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={areaRef} className={cn('relative overflow-hidden', className)}>
      <div
        className="absolute inset-0 flex justify-center pt-[max(env(safe-area-inset-top),12px)]"
        style={{ gap: GAP }}
      >
        {colWidth > 0 &&
          COLUMNS.map((col, i) => <PhotoColumn key={i} {...col} width={colWidth} />)}
      </div>
      {children}
    </div>
  );
}
