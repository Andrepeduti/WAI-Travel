import { useEffect, useRef, useState, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Heart,
  Info,
  Landmark,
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
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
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
  onSubmit: (data: CreatorApplicationInput) => void;
  /** Respostas já preenchidas (ex.: ao voltar depois de uma falha ao salvar). */
  initialData?: CreatorApplicationInput | null;
}

export function CreatorProfileFlow({ onExit, onSubmit, initialData }: CreatorProfileFlowProps) {
  const [step, setStep] = useState(initialData ? TOTAL_STEPS - 1 : 0);
  const [destinations, setDestinations] = useState<CreatorDestination[]>(initialData?.destinations ?? []);
  const [types, setTypes] = useState<string[]>(initialData?.itineraryTypes ?? []);
  const [socialNetwork, setSocialNetwork] = useState(initialData?.socialNetwork ?? SOCIAL_NETWORKS[0].id);
  const [socialHandle, setSocialHandle] = useState(initialData?.socialHandle ?? '');
  const [motivation, setMotivation] = useState(initialData?.motivation ?? '');

  const canAdvance =
    step === 0 ? destinations.length > 0 :
    step === 1 ? types.length > 0 :
    step === 2 ? true :
    motivation.trim().length > 0;

  const next = () => {
    if (!canAdvance) return;
    if (step < TOTAL_STEPS - 1) {
      setStep((s) => s + 1);
      return;
    }
    onSubmit({ destinations, itineraryTypes: types, socialNetwork, socialHandle, motivation });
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
          <ArrowLeft size={22} />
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
          disabled={!canAdvance}
          className={cn(
            'w-full h-14 rounded-2xl font-bold text-[16px] tracking-[-0.01em] transition-all',
            canAdvance
              ? 'bg-[#9DCC36] text-[#0A0A0A] active:scale-[0.99]'
              : 'bg-[#E6E8DC] text-[#0A0A0A]/30 cursor-not-allowed',
          )}
        >
          {step === TOTAL_STEPS - 1 ? 'Enviar respostas' : 'Continuar'}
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

function Checkbox({ checked }: { checked: boolean }) {
  return (
    <span
      className={cn(
        'w-5 h-5 shrink-0 rounded-[5px] border-[1.5px] flex items-center justify-center transition-colors',
        checked ? 'bg-[#9DCC36] border-[#9DCC36]' : 'border-[#131535]/55',
      )}
    >
      {checked && <Check size={13} strokeWidth={3} className="text-[#0A0A0A]" />}
    </span>
  );
}

/* --------------------------------- Step 1 --------------------------------- */

function DestinationsStep({
  value,
  onChange,
}: {
  value: CreatorDestination[];
  onChange: (v: CreatorDestination[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const full = value.length >= MAX_CREATOR_DESTINATIONS;

  return (
    <>
      <StepHeading
        title="Quais destinos você conhece bem e poderia criar roteiros para vender?"
        subtitle={`Selecione até ${MAX_CREATOR_DESTINATIONS} destinos.`}
      />

      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={full}
        className="mt-6 w-full h-14 px-4 rounded-2xl bg-[#F5F5F5] flex items-center gap-3 text-left disabled:opacity-50"
      >
        <Search size={18} className="text-[#131535]/70 shrink-0" />
        <span className="text-[14px] text-[#131535]/50">Buscar cidade, país ou região</span>
      </button>

      {value.length > 0 && (
        <>
          <h2 className="mt-8 mb-3 text-[16px] font-semibold text-[#131535]">Adicionados</h2>
          <div className="flex flex-wrap gap-2">
            <AnimatePresence initial={false}>
              {value.map((d) => (
                <motion.div
                  key={d.placeId}
                  layout
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  className="h-11 pl-3 pr-2 rounded-full border border-[#131535] flex items-center gap-2 text-[14px] text-[#131535] max-w-full"
                >
                  <span className="text-[18px] leading-none">{d.flag}</span>
                  <span className="truncate">{destinationLabel(d)}</span>
                  <button
                    type="button"
                    aria-label={`Remover ${d.name}`}
                    onClick={() => onChange(value.filter((x) => x.placeId !== d.placeId))}
                    className="w-6 h-6 rounded-full flex items-center justify-center active:bg-[#131535]/10"
                  >
                    <X size={14} />
                  </button>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </>
      )}

      <DestinationSearchSheet
        open={open}
        onOpenChange={setOpen}
        current={value}
        onConfirm={(added) => onChange([...value, ...added])}
      />
    </>
  );
}

function DestinationSearchSheet({
  open,
  onOpenChange,
  current,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  current: CreatorDestination[];
  onConfirm: (added: CreatorDestination[]) => void;
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<CreatorDestination[]>([]);
  const [loading, setLoading] = useState(false);
  const [picked, setPicked] = useState<Map<string, CreatorDestination>>(new Map());
  const requestRef = useRef(0);

  const currentIds = new Set(current.map((d) => d.placeId));
  const remaining = MAX_CREATOR_DESTINATIONS - current.length;

  useEffect(() => {
    if (!open) {
      setQuery('');
      setResults([]);
      setPicked(new Map());
      setLoading(false);
    }
  }, [open]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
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

  const toggle = (d: CreatorDestination) =>
    setPicked((cur) => {
      const next = new Map(cur);
      if (next.has(d.placeId)) next.delete(d.placeId);
      else if (next.size < remaining) next.set(d.placeId, d);
      return next;
    });

  const confirm = () => {
    onConfirm(Array.from(picked.values()));
    onOpenChange(false);
  };

  const noQuery = query.trim().length < 2;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="rounded-t-[28px] px-0 pt-5 pb-0 flex flex-col max-h-[88dvh] h-[88dvh] gap-0"
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <div className="px-5 flex justify-end">
          <SheetClose
            aria-label="Fechar"
            className="w-9 h-9 -mr-1 rounded-full flex items-center justify-center text-[#131535] active:bg-[#131535]/5"
          >
            <X size={22} />
          </SheetClose>
        </div>
        <SheetTitle className="px-5 mt-2 text-[22px] font-bold tracking-[-0.02em] text-[#131535]">Buscar lugar</SheetTitle>
        <SheetDescription className="sr-only">Busque cidades, países ou regiões para adicionar</SheetDescription>

        <div className="px-5 mt-5">
          <div className="h-14 px-4 rounded-2xl bg-[#F5F5F5] flex items-center gap-3">
            <Search size={18} className="text-[#131535]/70 shrink-0" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar cidade, país ou região"
              autoComplete="off"
              autoCorrect="off"
              enterKeyHint="search"
              className="flex-1 min-w-0 bg-transparent outline-none text-[16px] text-[#131535] placeholder:text-[#131535]/45"
            />
            {query && (
              <button type="button" aria-label="Limpar" onClick={() => setQuery('')} className="text-[#131535]/70">
                <X size={18} />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-5 mt-2">
          {noQuery ? (
            <p className="py-10 text-center text-[14px] text-[#131535]/50">Digite o nome de uma cidade, país ou região.</p>
          ) : loading && results.length === 0 ? (
            <div className="py-4 space-y-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-12 rounded-xl animate-shimmer bg-[length:200%_100%] bg-[linear-gradient(90deg,#EEF0E6_25%,#F8F9F3_50%,#EEF0E6_75%)]" />
              ))}
            </div>
          ) : results.length === 0 ? (
            <p className="py-10 text-center text-[14px] text-[#131535]/50">Nenhum lugar encontrado.</p>
          ) : (
            <ul>
              {results.map((d) => {
                const already = currentIds.has(d.placeId);
                const checked = already || picked.has(d.placeId);
                const blocked = !checked && picked.size >= remaining;
                return (
                  <li key={d.placeId} className="border-b border-[#131535]/10 last:border-b-0">
                    <button
                      type="button"
                      disabled={already || blocked}
                      onClick={() => toggle(d)}
                      className="w-full py-4 flex items-center gap-3 text-left disabled:opacity-50"
                    >
                      <span className="text-[22px] leading-none w-7 text-center">{d.flag}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-[14px] font-semibold text-[#131535] truncate">{d.name}</p>
                        {d.location && <p className="text-[13px] text-[#131535]/55 truncate">{d.location}</p>}
                      </div>
                      <Checkbox checked={checked} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="px-5 pt-4 pb-[max(env(safe-area-inset-bottom),24px)] border-t border-[#131535]/10 bg-white">
          <button
            type="button"
            onClick={confirm}
            disabled={picked.size === 0}
            className={cn(
              'w-full h-14 rounded-2xl font-bold text-[16px] transition-all',
              picked.size > 0 ? 'bg-[#9DCC36] text-[#0A0A0A] active:scale-[0.99]' : 'bg-[#E6E8DC] text-[#0A0A0A]/30 cursor-not-allowed',
            )}
          >
            Adicionar
          </button>
        </div>
      </SheetContent>
    </Sheet>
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
        <div className="h-14 rounded-2xl bg-[#F5F5F5] flex items-center">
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
  return (
    <>
      <StepHeading
        title="Por que você quer ser um criador WAI?"
        subtitle="Compartilhe o que inspira você a viajar e o que torna suas experiências únicas."
      />
      <label className="mt-6 block rounded-2xl bg-[#F5F5F5] p-4 focus-within:bg-white border border-transparent focus-within:border-[#131535]/40 transition-colors">
        <span className="block text-[12px] text-[#131535]/55">
          O que torna seus roteiros especiais?<span className="text-[#D92D20]">*</span>
        </span>
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value.slice(0, 1000))}
          rows={8}
          className="mt-2 w-full resize-none bg-transparent outline-none text-[16px] leading-snug text-[#131535]"
        />
      </label>
    </>
  );
}
