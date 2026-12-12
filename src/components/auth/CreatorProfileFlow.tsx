import { CaretLeft } from '@phosphor-icons/react/dist/csr/CaretLeft';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Check,
  ChevronDown,
  Heart,
  Info,
  Landmark,
  Loader2,
  Mountain,
  Search,
  Sparkles,
  UsersRound,
  UserRound,
  UtensilsCrossed,
  Wallet,
  Gem,
  House,
  X,
  MapPin,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  ITINERARY_TYPE_OPTIONS,
  MAX_CREATOR_DESTINATIONS,
  destinationLabel,
  searchDestinations,
  type CreatorApplicationInput,
  type CreatorDestination,
} from '@/lib/creatorApplicationApi';
import { SOCIAL_NETWORKS } from './SocialIcons';

const TOTAL_STEPS = 4;
const MAX_ITINERARY_TYPES = 5;
const MAX_MOTIVATION = 500;

const TYPE_ICONS: Record<string, LucideIcon> = {
  budget: Wallet,
  luxury: Gem,
  solo: UserRound,
  family: House,
  couple: Heart,
  friends: UsersRound,
  gastronomy: UtensilsCrossed,
  culture: Landmark,
  adventure: Mountain,
  other: Sparkles,
};

interface CreatorProfileFlowProps {
  /** Voltar no primeiro passo (volta para a intro do criador). */
  onExit: () => void;
  /** Salva as respostas; devolve false se falhar (o formulário continua aberto). */
  onSubmit: (data: CreatorApplicationInput) => Promise<boolean> | boolean | void;
  /** Respostas já preenchidas (ex.: ao voltar depois de uma falha ao salvar). */
  initialData?: CreatorApplicationInput | null;
}

export function CreatorProfileFlow({ onExit, onSubmit, initialData }: CreatorProfileFlowProps) {
  const [step, setStep] = useState(initialData ? TOTAL_STEPS - 1 : 0);
  const [destinations, setDestinations] = useState<CreatorDestination[]>(initialData?.destinations ?? []);
  const [types, setTypes] = useState<string[]>(initialData?.itineraryTypes ?? []);
  const [socialNetwork, setSocialNetwork] = useState(initialData?.socialNetwork ?? SOCIAL_NETWORKS[0].id);
  const [socialHandle, setSocialHandle] = useState(initialData?.socialHandle ?? '');
  const [motivation, setMotivation] = useState((initialData?.motivation ?? '').slice(0, MAX_MOTIVATION));
  const [submitting, setSubmitting] = useState(false);

  const canAdvance =
    step === 0 ? destinations.length > 0 :
    step === 1 ? types.length > 0 :
    step === 2 ? true :
    motivation.trim().length > 0;

  const next = async () => {
    if (!canAdvance || submitting) return;
    if (step < TOTAL_STEPS - 1) {
      setStep((s) => s + 1);
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit({ destinations, itineraryTypes: types, socialNetwork, socialHandle, motivation });
    } finally {
      setSubmitting(false);
    }
  };

  const back = () => (step === 0 ? onExit() : setStep((s) => s - 1));

  const toggleType = (id: string) =>
    setTypes((cur) =>
      cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= MAX_ITINERARY_TYPES ? cur : [...cur, id],
    );

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
      className="absolute inset-0 flex flex-col bg-white"
    >
      <div className="pt-[max(env(safe-area-inset-top),16px)] px-4">
        <button
          type="button"
          onClick={back}
          aria-label="Voltar"
          className="w-10 h-10 -ml-1 rounded-full flex items-center justify-center text-[#131535] active:bg-[#131535]/5"
        >
          <CaretLeft size={22} />
        </button>
        <div className="mt-3 px-1 flex items-center gap-2 text-[13px] text-[#131535]/55">
          <span>{step + 1} de {TOTAL_STEPS}</span>
          <div className="flex items-center gap-1">
            {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
              <div
                key={i}
                className={cn(
                  'h-1.5 rounded-full transition-all duration-300',
                  i === step ? 'w-5 bg-[#131535]' : i < step ? 'w-1.5 bg-[#9DCC36]' : 'w-1.5 bg-[#131535]/35',
                )}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={step}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="px-5 pt-6 pb-6"
          >
            {step === 0 && <DestinationsStep value={destinations} onChange={setDestinations} />}
            {step === 1 && <TypesStep selected={types} onToggle={toggleType} />}
            {step === 2 && (
              <SocialStep
                network={socialNetwork}
                onNetworkChange={setSocialNetwork}
                handle={socialHandle}
                onHandleChange={setSocialHandle}
              />
            )}
            {step === 3 && <MotivationStep value={motivation} onChange={setMotivation} />}
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="px-5 pt-4 pb-[max(env(safe-area-inset-bottom),24px)] border-t border-[#131535]/10 bg-white">
        <button
          type="button"
          onClick={next}
          disabled={!canAdvance || submitting}
          className={cn(
            'w-full h-14 rounded-2xl font-bold text-[16px] tracking-[-0.01em] transition-all flex items-center justify-center gap-2',
            canAdvance
              ? 'bg-[#9DCC36] text-[#0A0A0A] active:scale-[0.99]'
              : 'bg-[#E6E8DC] text-[#0A0A0A]/30 cursor-not-allowed',
          )}
        >
          {submitting && <Loader2 size={18} className="animate-spin" />}
          {step === TOTAL_STEPS - 1 ? 'Enviar respostas' : step === 0 ? `Continuar (${destinations.length})` : 'Continuar'}
        </button>
      </div>
    </motion.div>
  );
}

/* ------------------------------- Layout bits ------------------------------ */

function StepHeading({ title, subtitle }: { title: ReactNode; subtitle?: string }) {
  return (
    <>
      <h1 className="text-[24px] leading-[1.2] font-bold tracking-[-0.02em] text-[#131535] break-words">{title}</h1>
      {subtitle && <p className="mt-2 text-[14px] leading-snug text-[#131535]/60">{subtitle}</p>}
    </>
  );
}

function Checkbox({ checked, dark }: { checked: boolean; /** Quadrado escuro (lista de destinos). */ dark?: boolean }) {
  return (
    <span
      className={cn(
        'shrink-0 flex items-center justify-center transition-colors',
        dark ? 'w-6 h-6 rounded-[6px] border-[1.5px]' : 'w-5 h-5 rounded-[5px] border-[1.5px]',
        checked
          ? dark
            ? 'bg-[#141530] border-[#141530]'
            : 'bg-[#9DCC36] border-[#9DCC36]'
          : 'border-[#131535]/55',
      )}
    >
      {checked && <Check size={dark ? 16 : 13} strokeWidth={3} className={dark ? 'text-white' : 'text-[#0A0A0A]'} />}
    </span>
  );
}

/* --------------------------------- Step 1 --------------------------------- */

/** Sugestões fixas (sempre visíveis, independentes da busca). */
const SUGGESTED_DESTINATIONS: CreatorDestination[] = [
  { placeId: 'suggested:paris-fr', name: 'Paris', location: 'França', countryCode: 'FR', flag: '🇫🇷' },
  { placeId: 'suggested:london-gb', name: 'Londres', location: 'Reino Unido', countryCode: 'GB', flag: '🇬🇧' },
  { placeId: 'suggested:italy', name: 'Itália', location: '', countryCode: 'IT', flag: '🇮🇹' },
  { placeId: 'suggested:brazil', name: 'Brasil', location: '', countryCode: 'BR', flag: '🇧🇷' },
  { placeId: 'suggested:rio-br', name: 'Rio de Janeiro', location: 'Brasil', countryCode: 'BR', flag: '🇧🇷' },
];

function DestinationsStep({
  value,
  onChange,
}: {
  value: CreatorDestination[];
  onChange: (v: CreatorDestination[]) => void;
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<CreatorDestination[]>([]);
  const [loading, setLoading] = useState(false);
  const requestRef = useRef(0);

  const selectedIds = new Set(value.map((d) => d.placeId));
  const full = value.length >= MAX_CREATOR_DESTINATIONS;
  const searching = query.trim().length >= 2;

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      requestRef.current++;
      setResults([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const id = ++requestRef.current;
    const t = setTimeout(async () => {
      const list = await searchDestinations(q);
      if (requestRef.current !== id) return;
      setResults(list);
      setLoading(false);
    }, 300);
    return () => clearTimeout(t);
  }, [query]);

  const toggle = (d: CreatorDestination) => {
    if (selectedIds.has(d.placeId)) onChange(value.filter((x) => x.placeId !== d.placeId));
    else if (!full) onChange([...value, d]);
  };

  const rows = searching ? results : value;

  return (
    <>
      <StepHeading
        title="Quais destinos você conhece bem e poderia criar roteiros para vender?"
        subtitle={`Selecione até ${MAX_CREATOR_DESTINATIONS} destinos.`}
      />

      <div className="mt-8 h-14 px-4 rounded-2xl bg-[#F6F6F6] flex items-center gap-2 border border-transparent focus-within:border-[#9DCC36] focus-within:bg-white transition-colors">
        <Search size={16} className="text-[#818181] shrink-0" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar cidade, país ou região"
          autoComplete="off"
          autoCorrect="off"
          enterKeyHint="search"
          className="flex-1 min-w-0 bg-transparent outline-none text-[16px] text-[#141530] placeholder:text-[#818181]"
        />
        {query && (
          <button type="button" aria-label="Limpar busca" onClick={() => setQuery('')} className="text-[#131535]/70">
            <X size={18} />
          </button>
        )}
      </div>

      {searching && loading && results.length === 0 ? (
        <div className="mt-8 space-y-3">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-12 rounded-xl animate-shimmer bg-[length:200%_100%] bg-[linear-gradient(90deg,#EEF0E6_25%,#F8F9F3_50%,#EEF0E6_75%)]"
            />
          ))}
        </div>
      ) : searching && results.length === 0 ? (
        <p className="mt-8 text-center text-[14px] text-[#131535]/50">Nenhum lugar encontrado.</p>
      ) : rows.length > 0 ? (
        <ul className="mt-8">
          {rows.map((d) => {
            const checked = selectedIds.has(d.placeId);
            const blocked = !checked && full;
            return (
              <li key={d.placeId} className="border-b border-[#E7E7EE] last:border-b-0">
                <button
                  type="button"
                  disabled={blocked}
                  onClick={() => toggle(d)}
                  aria-pressed={checked}
                  className="w-full py-4 flex items-center gap-4 text-left disabled:opacity-50"
                >
                  <MapPin size={16} className="text-[#141530] shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-[14px] font-semibold leading-4 text-[#141530] truncate">{d.name}</p>
                    <p className="mt-1 text-[14px] font-medium leading-4 text-[#646464] truncate">{d.location || 'País'}</p>
                  </div>
                  <Checkbox checked={checked} dark />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}

      <h2 className="mt-8 mb-4 text-[16px] font-semibold text-[#171F2C]">Sugestões</h2>
      <div className="flex flex-wrap gap-3">
        {SUGGESTED_DESTINATIONS.map((d) => {
          const checked = selectedIds.has(d.placeId);
          const blocked = !checked && full;
          return (
            <button
              key={d.placeId}
              type="button"
              disabled={blocked}
              onClick={() => toggle(d)}
              aria-pressed={checked}
              className={cn(
                'h-10 pl-3 pr-4 rounded-full border border-[#141530] flex items-center gap-1.5 text-[14px] font-medium transition-colors disabled:opacity-45',
                checked ? 'bg-[#141530] text-white' : 'bg-white text-[#141530]',
              )}
            >
              <span className="text-[20px] leading-none">{d.flag}</span>
              {destinationLabel(d)}
            </button>
          );
        })}
      </div>
    </>
  );
}

/* --------------------------------- Step 2 --------------------------------- */

function TypesStep({ selected, onToggle }: { selected: string[]; onToggle: (id: string) => void }) {
  return (
    <>
      <StepHeading
        title="Que tipo de roteiro você gostaria de criar no WAI?"
        subtitle={`Selecione até ${MAX_ITINERARY_TYPES} que melhor se aplicam.`}
      />
      <div className="mt-6 space-y-3">
        {ITINERARY_TYPE_OPTIONS.map(({ id, label }) => {
          const Icon = TYPE_ICONS[id] ?? MapPin;
          const active = selected.includes(id);
          const blocked = !active && selected.length >= MAX_ITINERARY_TYPES;
          return (
            <motion.button
              key={id}
              type="button"
              whileTap={{ scale: 0.99 }}
              onClick={() => onToggle(id)}
              aria-pressed={active}
              disabled={blocked}
              className={cn(
                'w-full h-16 px-4 rounded-2xl border bg-white flex items-center gap-3 text-left transition-colors disabled:opacity-45',
                active ? 'border-[#9DCC36] shadow-[0_0_0_1px_#9DCC36]' : 'border-[#131535]/10',
              )}
            >
              <Icon size={18} strokeWidth={1.7} className="text-[#131535] shrink-0" />
              <span className="flex-1 text-[14px] font-medium text-[#131535]">{label}</span>
              <Checkbox checked={active} />
            </motion.button>
          );
        })}
      </div>
    </>
  );
}

/* --------------------------------- Step 3 --------------------------------- */

function SocialStep({
  network,
  onNetworkChange,
  handle,
  onHandleChange,
}: {
  network: string;
  onNetworkChange: (id: string) => void;
  handle: string;
  onHandleChange: (v: string) => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const current = SOCIAL_NETWORKS.find((n) => n.id === network) ?? SOCIAL_NETWORKS[0];

  return (
    <>
      <StepHeading
        title="Você tem algum perfil para compartilhar suas viagens?"
        subtitle="Informe seu Instagram, TikTok ou outro perfil onde publica suas viagens, experiências e dicas."
      />

      <div className="relative mt-6">
        <div className="h-14 rounded-2xl bg-[#F5F5F5] flex items-center border border-transparent focus-within:border-[#9DCC36] focus-within:bg-white transition-colors">
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-label="Escolher rede social"
            aria-expanded={menuOpen}
            className="h-full pl-4 pr-3 flex items-center gap-1.5 text-[#131535] border-r border-[#131535]/10"
          >
            <current.Icon size={20} />
            <ChevronDown size={14} className={cn('text-[#131535]/60 transition-transform', menuOpen && 'rotate-180')} />
          </button>
          <span className="pl-3 text-[16px] font-medium text-[#131535]/70">@</span>
          <input
            value={handle}
            onChange={(e) => onHandleChange(e.target.value.replace(/^@+/, '').replace(/\s/g, '').slice(0, 60))}
            placeholder="seuperfil"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className="flex-1 min-w-0 h-full pl-1.5 pr-4 bg-transparent outline-none text-[16px] text-[#131535] placeholder:text-[#131535]/40"
          />
        </div>

        <AnimatePresence>
          {menuOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
              <motion.ul
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.15 }}
                className="absolute z-20 left-0 right-0 top-[calc(100%+8px)] rounded-2xl bg-white border border-[#131535]/10 shadow-[0_12px_32px_-12px_rgba(19,21,53,0.3)] py-1.5"
              >
                {SOCIAL_NETWORKS.map(({ id, label, Icon }) => (
                  <li key={id}>
                    <button
                      type="button"
                      onClick={() => {
                        onNetworkChange(id);
                        setMenuOpen(false);
                      }}
                      className="w-full h-12 px-4 flex items-center gap-3 text-left text-[14px] text-[#131535] active:bg-[#131535]/5"
                    >
                      <Icon size={20} />
                      <span className="flex-1">{label}</span>
                      {id === network && <Check size={16} className="text-[#5BA800]" strokeWidth={2.5} />}
                    </button>
                  </li>
                ))}
              </motion.ul>
            </>
          )}
        </AnimatePresence>
      </div>

      <div className="mt-6 p-4 rounded-2xl border border-[#131535]/10 flex items-start gap-3">
        <Info size={18} className="mt-0.5 shrink-0 text-[#131535]" />
        <p className="text-[13px] leading-snug text-[#131535]/70">
          Não tem um perfil para compartilhar? Tudo bem. Você pode contar mais sobre suas viagens na próxima etapa.
        </p>
      </div>
    </>
  );
}

/* --------------------------------- Step 4 --------------------------------- */

function MotivationStep({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);

  // Cresce junto com o texto, sem barra de rolagem interna.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  return (
    <>
      <StepHeading
        title="Por que você quer ser um criador WAI?"
        subtitle="Compartilhe o que inspira você a viajar e o que torna suas experiências únicas."
      />
      <label className="mt-6 block rounded-2xl bg-[#F5F5F5] p-4 focus-within:bg-white border border-transparent focus-within:border-[#9DCC36] transition-colors">
        <span className="block text-[12px] text-[#131535]/55">
          O que torna seus roteiros especiais?<span className="text-[#D92D20]">*</span>
        </span>
        <textarea
          ref={ref}
          value={value}
          onChange={(e) => onChange(e.target.value.slice(0, MAX_MOTIVATION))}
          maxLength={MAX_MOTIVATION}
          rows={3}
          className="mt-2 w-full resize-none overflow-hidden bg-transparent outline-none text-[16px] leading-snug text-[#131535]"
        />
        <span className="mt-1 block text-right text-[12px] text-[#131535]/55">
          {value.length}/{MAX_MOTIVATION}
        </span>
      </label>
    </>
  );
}
