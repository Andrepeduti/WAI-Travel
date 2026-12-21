import { CaretLeft } from '@phosphor-icons/react/dist/csr/CaretLeft';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Binoculars,
  Bike,
  Brush,
  Building2,
  CalendarDays,
  Check,
  Drama,
  Film,
  Music,
  PartyPopper,
  Pizza,
  ShoppingBag,
  Trophy,
  TreePalm,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { AuthField } from './AuthField';
import { GOAL_OPTIONS } from '@/lib/goalOptions';
import { supabase } from '@/integrations/supabase/client';
import { trackOnboardingStep } from '@/lib/analyticsTracking';
import {
  buildUsernameCandidates,
  filterAvailableUsernames,
  isValidUsername,
} from '@/lib/username';

export interface OnboardingData {
  name: string;
  username: string;
  birthdate: string;
  gender: string | null;
  interests: string[];
  goals: string[];
}

interface OnboardingFlowProps {
  /** E-mail da conta (já verificado). Só leitura: nunca é enviado ao salvar o perfil. */
  email: string;
  onComplete: (data: OnboardingData) => void;
  /** Voltar na primeira tela. */
  initialStep?: number;
  initialData?: Partial<OnboardingData>;
  usernameError?: string | null;
}

const TOTAL_STEPS = 4;
const MIN_TRIP_TYPES = 5;
/** Idade mínima para usar o WAI (também imposta no banco). */
export const MIN_AGE = 18;

const GENDERS = [
  { id: 'male', label: 'Homem' },
  { id: 'female', label: 'Mulher' },
  { id: 'other', label: 'Outro' },
];

const TRIP_TYPES: { label: string; icon: LucideIcon }[] = [
  { label: 'Praia', icon: TreePalm },
  { label: 'Natureza', icon: Binoculars },
  { label: 'Aventura', icon: Bike },
  { label: 'Museus', icon: Brush },
  { label: 'Compras', icon: ShoppingBag },
  { label: 'Cultural', icon: Film },
  { label: 'Urbano', icon: Building2 },
  { label: 'Shows', icon: Music },
  { label: 'Esportes', icon: Trophy },
  { label: 'Teatros', icon: Drama },
  { label: 'Gastronomia', icon: Pizza },
  { label: 'Vida noturna', icon: PartyPopper },
];

function isValidBirthdate(v: string) {
  if (!/^\d{2}\/\d{2}\/\d{4}$/.test(v)) return false;
  const [d, m, y] = v.split('/').map(Number);
  const date = new Date(y, m - 1, d);
  return (
    y >= 1900 &&
    date.getFullYear() === y &&
    date.getMonth() === m - 1 &&
    date.getDate() === d &&
    date.getTime() <= Date.now()
  );
}

/** Idade completa em anos a partir de DD/MM/AAAA (assume data já válida). */
function ageFromBirthdate(v: string) {
  const [d, m, y] = v.split('/').map(Number);
  const today = new Date();
  let age = today.getFullYear() - y;
  if (today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d)) age -= 1;
  return age;
}

const isAdult = (v: string) => isValidBirthdate(v) && ageFromBirthdate(v) >= MIN_AGE;

function maskBirthdate(raw: string) {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

export function OnboardingFlow({
  email,
  onComplete,
  initialStep = 0,
  initialData,
  usernameError,
}: OnboardingFlowProps) {
  const [step, setStep] = useState(initialStep);
  // Funil do cadastro (portal admin): guarda a tela em que a pessoa está.
  useEffect(() => { trackOnboardingStep(step); }, [step]);
  const [name, setName] = useState(initialData?.name ?? '');
  const [birthdate, setBirthdate] = useState(initialData?.birthdate ?? '');
  const [gender, setGender] = useState<string | null>(initialData?.gender ?? null);
  const [username, setUsername] = useState(initialData?.username ?? '');
  const [interests, setInterests] = useState<string[]>(initialData?.interests ?? []);
  const [goals, setGoals] = useState<string[]>(initialData?.goals ?? []);
  // Estado do @ vindo da tela de @ (disponibilidade checada lá).
  const [usernameStatus, setUsernameStatus] = useState<'idle' | 'checking' | 'available' | 'taken' | 'error'>('idle');

  const toggle = (list: string[], set: (v: string[]) => void, id: string) =>
    set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  const canAdvance =
    step === 0 ? name.trim().length > 0 && isAdult(birthdate) :
    step === 1 ? isValidUsername(username) && (usernameStatus === 'available' || usernameStatus === 'error') :
    step === 2 ? interests.length >= MIN_TRIP_TYPES :
    goals.length > 0;

  const next = () => {
    if (!canAdvance) return;
    if (step < TOTAL_STEPS - 1) {
      setStep((s) => s + 1);
      return;
    }
    onComplete({
      name: name.trim(),
      username: username.trim().toLowerCase(),
      birthdate: birthdate.trim(),
      gender,
      interests,
      goals,
    });
  };

  const back = () => setStep((s) => Math.max(0, s - 1));

  return (
    <div className="absolute inset-0 flex flex-col bg-white">
      <div className="pt-[max(env(safe-area-inset-top),16px)] px-4">
        {/* Sem seta no primeiro passo (não há para onde voltar); o espaço é mantido. */}
        {step > 0 ? (
          <button
            type="button"
            onClick={back}
            aria-label="Voltar"
            className="w-10 h-10 -ml-1 rounded-full flex items-center justify-center text-[#131535] active:bg-[#131535]/5"
          >
            <CaretLeft size={22} />
          </button>
        ) : (
          <div className="h-10" />
        )}
        <div className="mt-3 px-1 flex items-center gap-2 text-[13px] text-[#131535]/55">
          <span>{step + 1} de {TOTAL_STEPS}</span>
          <div className="flex items-center gap-1">
            {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
              <div
                key={i}
                className={cn(
                  'h-1.5 rounded-full transition-all duration-300',
                  i === step ? 'w-5 bg-[#131535]' : 'w-1.5 bg-[#131535]/35',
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
            {step === 0 && (
              <ProfileStep
                name={name}
                onNameChange={setName}
                gender={gender}
                onGenderChange={setGender}
                birthdate={birthdate}
                onBirthdateChange={setBirthdate}
              />
            )}
            {step === 1 && (
              <UsernameStep
                value={username}
                onChange={setUsername}
                name={name}
                email={email}
                externalError={usernameError ?? null}
                onStatusChange={setUsernameStatus}
              />
            )}
            {step === 2 && (
              <TripTypeStep selected={interests} onToggle={(l) => toggle(interests, setInterests, l)} />
            )}
            {step === 3 && (
              <GoalsStep selected={goals} onToggle={(id) => toggle(goals, setGoals, id)} />
            )}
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
          Continuar
        </button>
      </div>
    </div>
  );
}

/* ------------------------------- Layout bits ------------------------------ */

function StepHeading({ title, subtitle }: { title: ReactNode; subtitle?: string }) {
  return (
    <>
      <h1 className="text-[22px] leading-[1.15] font-semibold tracking-[-0.02em] text-[#131535] break-words">{title}</h1>
      {subtitle && <p className="mt-2 text-[14px] leading-snug text-[#131535]/60">{subtitle}</p>}
    </>
  );
}

const Divider = () => <div className="h-8" aria-hidden />;

function Chip({
  active,
  onClick,
  icon: Icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon?: LucideIcon;
  children: ReactNode;
}) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.95 }}
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'h-10 px-4 rounded-full border text-[14px] font-medium flex items-center gap-1.5 transition-colors',
        active ? 'bg-[#131535] border-[#131535] text-white' : 'bg-white border-[#131535] text-[#131535]',
      )}
    >
      {Icon && <Icon size={16} strokeWidth={2} />}
      {children}
    </motion.button>
  );
}

/* --------------------------------- Step 1 --------------------------------- */

function ProfileStep({
  name,
  onNameChange,
  gender,
  onGenderChange,
  birthdate,
  onBirthdateChange,
}: {
  name: string;
  onNameChange: (v: string) => void;
  gender: string | null;
  onGenderChange: (v: string | null) => void;
  birthdate: string;
  onBirthdateChange: (v: string) => void;
}) {
  const [birthTouched, setBirthTouched] = useState(false);
  const birthFormatInvalid = birthdate.length === 10 ? !isValidBirthdate(birthdate) : birthTouched && birthdate.length > 0;
  const underage = birthdate.length === 10 && isValidBirthdate(birthdate) && !isAdult(birthdate);
  const birthError = underage
    ? `Você precisa ter ${MIN_AGE} anos ou mais`
    : birthFormatInvalid
      ? 'Informe uma data de nascimento válida.'
      : null;

  return (
    <>
      <StepHeading
        title="Olá, viajante!"
        subtitle="Responda algumas perguntas para finalizar seu cadastro."
      />

      <h2 className="mt-7 mb-3 text-[16px] font-semibold text-[#131535]">Qual será o seu nome no perfil?</h2>
      <div className="space-y-3">
        <AuthField
          label="Digite seu nome ou apelido"
          required
          value={name}
          onValueChange={(v) => onNameChange(v.slice(0, 40))}
          autoCapitalize="words"
          autoComplete="nickname"
        />
      </div>

      <Divider />

      <h2 className="mb-3 text-[16px] font-semibold text-[#131535]">Selecione seu gênero</h2>
      <div className="flex flex-wrap gap-2">
        {GENDERS.map((g) => (
          <Chip
            key={g.id}
            active={gender === g.id}
            onClick={() => onGenderChange(gender === g.id ? null : g.id)}
          >
            {g.label}
          </Chip>
        ))}
      </div>

      <Divider />

      <h2 className="mb-3 text-[16px] font-semibold text-[#131535]">Sua data de nascimento</h2>
      <AuthField
        label="DD/MM/AAAA"
        required
        value={birthdate}
        onValueChange={(v) => onBirthdateChange(maskBirthdate(v))}
        onBlur={() => setBirthTouched(true)}
        inputMode="numeric"
        autoComplete="bday"
        icon={<CalendarDays size={18} />}
        error={birthError}
      />
    </>
  );
}

/* --------------------------------- Step 2 --------------------------------- */

function UsernameStep({
  value,
  onChange,
  name,
  email,
  externalError,
  onStatusChange,
}: {
  value: string;
  onChange: (v: string) => void;
  name: string;
  email: string;
  externalError: string | null;
  onStatusChange: (s: 'idle' | 'checking' | 'available' | 'taken' | 'error') => void;
}) {
  const [touched, setTouched] = useState(false);
  const [availability, setAvailability] = useState<'idle' | 'checking' | 'available' | 'taken' | 'error'>('idle');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(true);
  const trimmed = value.trim().toLowerCase();
  const formatValid = isValidUsername(trimmed);

  // Sugestões a partir do nome e do e-mail, já filtradas por quem ainda não existe.
  // Quando o @ digitado já está em uso, as sugestões passam a partir dele.
  const [takenSeed, setTakenSeed] = useState('');
  const candidates = useMemo(
    () => buildUsernameCandidates(name, email, takenSeed),
    [name, email, takenSeed],
  );
  useEffect(() => {
    let cancelled = false;
    setLoadingSuggestions(true);
    filterAvailableUsernames(candidates, 3)
      .then((list) => {
        if (!cancelled) setSuggestions(list);
      })
      .finally(() => {
        if (!cancelled) setLoadingSuggestions(false);
      });
    return () => {
      cancelled = true;
    };
  }, [candidates]);

  useEffect(() => {
    if (!formatValid) {
      setAvailability('idle');
      return;
    }
    setAvailability('checking');
    let cancelled = false;
    const t = setTimeout(async () => {
      const { data, error } = await supabase
        .from('profiles_public')
        .select('username')
        .eq('username', trimmed)
        .maybeSingle();
      if (cancelled) return;
      setAvailability(error ? 'error' : data ? 'taken' : 'available');
      if (!error && data) setTakenSeed(trimmed);
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [trimmed, formatValid]);

  useEffect(() => {
    onStatusChange(availability);
  }, [availability, onStatusChange]);

  const error =
    touched && trimmed.length === 0
      ? 'Escolha um nome de usuário.'
      : touched && trimmed.length > 0 && !formatValid
        ? 'Use 3 a 20 caracteres: letras minúsculas, números, "." ou "_".'
        : availability === 'taken'
          ? `O @${trimmed} já está em uso. Tente outro.`
          : externalError;

  const available = formatValid && availability === 'available' && !error;

  return (
    <>
      <StepHeading title="Escolha seu @" subtitle="É assim que outras pessoas encontram você" />

      <div className="mt-6">
        <AuthField
          label="seunome"
          inlineLabel
          required
          value={value}
          onValueChange={(v) => {
            onChange(v.toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, 20));
            if (touched) setTouched(false);
          }}
          onBlur={() => setTouched(true)}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          icon={<span className="block w-[14px] text-center text-[18px] font-medium leading-none">@</span>}
          error={error}
          success={available ? 'Essa é uma boa escolha!' : null}
          rightSlot={
            formatValid && availability === 'checking' ? (
              <span className="block w-4 h-4 mr-1 rounded-full border-2 border-[#131535]/20 border-t-[#131535]/60 animate-spin" />
            ) : available ? (
              <Check size={20} className="mr-1 text-[#5BA800]" strokeWidth={2.5} />
            ) : null
          }
        />
      </div>

      {(loadingSuggestions || suggestions.length > 0) && (
        <>
          <Divider />
          <h2 className="mb-3 text-[16px] font-semibold text-[#131535]">Que tal algum desses?</h2>
          <div className="flex flex-wrap gap-2">
            {loadingSuggestions
              ? [132, 148, 108].map((w) => (
                  <div
                    key={w}
                    aria-hidden
                    className="h-10 rounded-full animate-shimmer bg-[length:200%_100%] bg-[linear-gradient(90deg,#EEF0E6_25%,#F8F9F3_50%,#EEF0E6_75%)]"
                    style={{ width: w }}
                  />
                ))
              : suggestions.map((s) => (
                  <Chip key={s} active={trimmed === s} onClick={() => onChange(s)}>
                    @{s}
                  </Chip>
                ))}
          </div>
        </>
      )}
    </>
  );
}

/* --------------------------------- Step 3 --------------------------------- */

function TripTypeStep({ selected, onToggle }: { selected: string[]; onToggle: (label: string) => void }) {
  return (
    <>
      <StepHeading
        title="Qual seu tipo de viagem?"
        subtitle={`Escolha pelo menos ${MIN_TRIP_TYPES}: é por elas que a WAI começa`}
      />
      <div className="mt-6 flex flex-wrap gap-2">
        {TRIP_TYPES.map(({ label, icon }) => (
          <Chip key={label} icon={icon} active={selected.includes(label)} onClick={() => onToggle(label)}>
            {label}
          </Chip>
        ))}
      </div>
    </>
  );
}

/* --------------------------------- Step 4 --------------------------------- */

function GoalsStep({ selected, onToggle }: { selected: string[]; onToggle: (id: string) => void }) {
  return (
    <>
      <StepHeading title="O que você busca na WAI?" subtitle="Escolha as opções que mais combinam com você" />
      <div className="mt-6 space-y-3">
        {GOAL_OPTIONS.map(({ id, title }) => {
          const active = selected.includes(id);
          return (
            <motion.button
              key={id}
              type="button"
              whileTap={{ scale: 0.99 }}
              onClick={() => onToggle(id)}
              aria-pressed={active}
              className={cn(
                'w-full h-[72px] px-4 rounded-2xl border bg-white flex items-center justify-between text-left transition-colors',
                active ? 'border-[#9DCC36] shadow-[0_0_0_1px_#9DCC36]' : 'border-[#131535]/10',
              )}
            >
              <span className="text-[14px] font-medium text-[#131535]">{title}</span>
              <span
                className={cn(
                  'w-5 h-5 rounded-[5px] border-[1.5px] flex items-center justify-center transition-colors',
                  active ? 'bg-[#9DCC36] border-[#9DCC36]' : 'border-[#131535]/55',
                )}
              >
                {active && <Check size={13} strokeWidth={3} className="text-[#0A0A0A]" />}
              </span>
            </motion.button>
          );
        })}
      </div>
    </>
  );
}
