import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  BadgeCheck,
  Compass,
  Heart,
  MapPin,
  Plane,
  Route,
  Sparkles,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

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

interface Tag {
  label: string;
  icon: LucideIcon;
}

/**
 * Sempre no máximo duas tags ao mesmo tempo, em faixas separadas (uma em cima, outra embaixo).
 * Cada "slot" alterna entre as tags da sua lista; os dois ciclos são defasados em meio ciclo,
 * então enquanto uma some a outra continua na tela e logo entra a próxima.
 */
const TAG_SLOTS: {
  /** faixa vertical (% da altura do carrossel) em que a tag pode aparecer */
  zone: [number, number];
  /** faixa horizontal (% da largura) do canto esquerdo da tag */
  left: [number, number];
  tags: Tag[];
  startDelay: number;
}[] = [
  {
    zone: [10, 34],
    left: [4, 36],
    startDelay: 600,
    tags: [
      { label: 'Feito por criadores', icon: Sparkles },
      { label: 'Experiências reais', icon: Users },
      { label: 'Ganhe com seus roteiros', icon: Wallet },
      { label: 'Dicas de quem já foi', icon: BadgeCheck },
      { label: 'Achados locais', icon: MapPin },
    ],
  },
  {
    zone: [60, 86],
    left: [10, 42],
    startDelay: 2500,
    tags: [
      { label: 'Viagens do seu jeito', icon: Plane },
      { label: 'Roteiros prontos', icon: Route },
      { label: 'Destinos que você ama', icon: Heart },
      { label: 'Monte o seu', icon: Compass },
    ],
  },
];

// Ciclo = VISIBLE_MS + HIDDEN_MS; o segundo slot começa meio ciclo depois do primeiro.
const VISIBLE_MS = 3600;
const HIDDEN_MS = 600;

const rand = (min: number, max: number) => min + Math.random() * (max - min);

function FloatingTagSlot({ zone, left, tags, startDelay }: (typeof TAG_SLOTS)[number]) {
  const [index, setIndex] = useState(0);
  const [visible, setVisible] = useState(false);
  const [pos, setPos] = useState({ top: zone[0], left: left[0] });

  useEffect(() => {
    let timer: number;
    const show = () => {
      // nova posição aleatória (dentro da faixa do slot) a cada aparição
      setPos({ top: rand(zone[0], zone[1]), left: rand(left[0], left[1]) });
      setVisible(true);
      timer = window.setTimeout(hide, VISIBLE_MS);
    };
    const hide = () => {
      setVisible(false);
      timer = window.setTimeout(() => {
        setIndex((i) => (i + 1) % tags.length);
        show();
      }, HIDDEN_MS);
    };
    timer = window.setTimeout(show, startDelay);
    return () => window.clearTimeout(timer);
  }, [tags.length, startDelay, zone, left]);

  const { label, icon: Icon } = tags[index];

  return (
    <div className="absolute z-10" style={{ top: `${pos.top}%`, left: `${pos.left}%` }}>
      <AnimatePresence>
        {visible && (
          <motion.div
            key={label}
            initial={{ opacity: 0, scale: 0.85, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: -6 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="flex items-center gap-1.5 h-8 pl-2.5 pr-3 rounded-full bg-white border border-[#1A1C40] text-[#1A1C40] text-[12.5px] font-medium whitespace-nowrap shadow-[0_6px_18px_-8px_rgba(26,28,64,0.45)]"
          >
            <Icon className="w-4 h-4" strokeWidth={2.2} />
            {label}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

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

interface WelcomeCarouselProps {
  onSignup: () => void;
  onLogin: () => void;
}

export function WelcomeCarousel({ onSignup, onLogin }: WelcomeCarouselProps) {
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
    <div className="flex flex-col w-full h-full bg-white">
      {/* Carrossel de fotos */}
      <div ref={areaRef} className="relative flex-1 min-h-0 overflow-hidden">
        <div
          className="absolute inset-0 flex justify-center pt-[max(env(safe-area-inset-top),12px)]"
          style={{ gap: GAP }}
        >
          {colWidth > 0 &&
            COLUMNS.map((col, i) => <PhotoColumn key={i} {...col} width={colWidth} />)}
        </div>

        {TAG_SLOTS.map((slot) => (
          <FloatingTagSlot key={slot.zone.join('-')} {...slot} />
        ))}
      </div>

      {/* Texto + ações */}
      <div className="shrink-0 mt-[68px] px-5 pb-[max(env(safe-area-inset-bottom),24px)]">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          className="text-center"
        >
          <h1 className="text-[30px] leading-[1.1] font-extrabold tracking-[-0.025em] text-[#1A1C40]">
            Feito por viajantes
            <br />
            para viajantes
          </h1>
          <p className="mt-3 text-[15px] leading-snug text-[#1A1C40]/65 max-w-[300px] mx-auto">
            Encontre roteiros ou planeje sua próxima viagem do seu jeito.
          </p>
        </motion.div>

        <div className="mt-5 h-px bg-[#1A1C40]/10" />

        <div className="mt-5 space-y-3">
          <button
            onClick={onSignup}
            className="w-full h-14 rounded-2xl bg-[#9DCC36] text-[#0A0A0A] font-bold text-[16px] tracking-[-0.01em] active:scale-[0.99] transition-transform"
          >
            Criar conta
          </button>
          <button
            onClick={onLogin}
            className="w-full h-14 rounded-2xl bg-transparent border-[1.5px] border-[#1A1C40] text-[#1A1C40] font-bold text-[16px] tracking-[-0.01em] active:bg-[#1A1C40]/5 transition-colors"
          >
            Já tenho conta
          </button>
        </div>

      </div>
    </div>
  );
}
