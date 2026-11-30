import { useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { Icon } from '@/components/ui/Icon';
import plansCreatorProIllustration from '@/assets/plansCreatorPro.svg';
import plansTravelProIllustration from '@/assets/plansTravelPro.svg';
import { TermsOfUseScreen } from '@/components/screens/TermsOfUseScreen';
import { BackButton } from '@/components/ui/BackButton';

interface SubscriptionScreenProps {
  onBack: () => void;
}

type PlanKey = 'creator' | 'traveler';
type Billing = 'monthly' | 'yearly';

interface Plan {
  key: PlanKey;
  tabLabel: string;
  name: string;
  description: string;
  illustration: string;
  features: string[];
  monthlyPrice: number;
}

// Benefícios e preços ainda não estão definidos — valores provisórios.
const PLANS: Plan[] = [
  {
    key: 'creator',
    tabLabel: 'Criador Pro',
    name: 'Criador Pro',
    description: 'Mais ferramentas para criar e vender seus roteiros',
    illustration: plansCreatorProIllustration,
    features: [
      'IA para criar e ajustar seus roteiros',
      'Painel de vendas e desempenho do perfil',
      '3 impulsionamentos de roteiros por mês',
      'Importe PDFs sem limite',
      'Selo de Criador Pro e Perfil em destaque',
    ],
    monthlyPrice: 29.9,
  },
  {
    key: 'traveler',
    tabLabel: 'Viajante Pro',
    name: 'Viajante Pro',
    description: 'Mais praticidade para planejar sua viagem',
    illustration: plansTravelProIllustration,
    features: [
      'IA para criar e ajustar seus roteiros',
      'Exporte lugares direto para o Maps',
      'Importe PDFs sem limite',
      'Exporte seus roteiros em PDF',
      'Acesse seus roteiros offline',
    ],
    monthlyPrice: 19.9,
  },
];

const YEARLY_DISCOUNT = 0.2;
const TRIAL_DAYS = 7;

// Plano atual do usuário. Mock até a assinatura ser integrada ao backend.
const getCurrentSubscription = (): { plan: PlanKey; billing: Billing } | null => null;

const formatBRL = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const yearlyMonthlyPrice = (monthly: number) => Math.round(monthly * (1 - YEARLY_DISCOUNT) * 100) / 100;

interface BillingOptionProps {
  title: string;
  selected: boolean;
  isCurrent: boolean;
  badge?: string;
  discount?: string;
  priceLine: ReactNode;
  footnote?: string;
  onSelect: () => void;
}

function BillingOption({ title, selected, isCurrent, badge, discount, priceLine, footnote, onSelect }: BillingOptionProps) {
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={isCurrent}
      aria-pressed={selected}
      className="relative w-full text-left p-4 transition-colors disabled:cursor-default"
      style={{
        borderRadius: 16,
        border: `1px solid ${selected ? 'hsl(var(--primary))' : '#E3E3E3'}`,
        background: selected ? 'hsl(var(--primary) / 0.12)' : '#FFFFFF',
      }}
    >
      {badge && (
        <span
          className="absolute -top-3 right-4 inline-flex items-center h-6 px-3 text-white"
          style={{ fontSize: 'var(--text-xs)', fontWeight: 'var(--font-weight-medium)', background: '#141530', borderRadius: 9 }}
        >
          {badge}
        </span>
      )}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <span className="text-foreground block" style={{ fontSize: 'var(--text-base)', fontWeight: 'var(--font-weight-semibold)' }}>
            {title}
            {discount && (
              <span className="ml-2" style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--font-weight-medium)', color: '#3C8622' }}>
                ({discount})
              </span>
            )}
          </span>
          <span className="text-foreground block mt-1" style={{ fontSize: 'var(--text-sm)' }}>{priceLine}</span>
          {footnote && (
            <span className="text-muted-foreground block mt-1" style={{ fontSize: 'var(--text-xs)' }}>{footnote}</span>
          )}
        </div>
        {isCurrent ? (
          <span
            className="flex-shrink-0 rounded-full px-2.5 py-1"
            style={{ fontSize: 'var(--text-xs)', fontWeight: 'var(--font-weight-medium)', color: 'hsl(var(--accent))', border: '1px solid hsl(var(--accent) / 0.4)' }}
          >
            Seu plano atual
          </span>
        ) : (
          <span
            className="flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center"
            style={{ border: `2px solid ${selected ? 'hsl(var(--primary))' : '#4A4A4A'}` }}
          >
            {selected && <span className="w-3 h-3 rounded-full" style={{ background: 'hsl(var(--primary))' }} />}
          </span>
        )}
      </div>
    </button>
  );
}

export function SubscriptionScreen({ onBack }: SubscriptionScreenProps) {
  const current = getCurrentSubscription();
  const [planKey, setPlanKey] = useState<PlanKey>(current?.plan ?? 'creator');
  const defaultBilling: Billing | null = current ? null : 'yearly';
  const [billing, setBilling] = useState<Billing | null>(defaultBilling);
  const [showTerms, setShowTerms] = useState(false);
  const [direction, setDirection] = useState(1);
  const [isFirstRender, setIsFirstRender] = useState(true);

  const plan = PLANS.find((p) => p.key === planKey)!;
  const isSubscriber = current !== null;
  const currentBillingHere = current?.plan === planKey ? current.billing : null;

  const monthly = plan.monthlyPrice;
  const yearlyMonthly = yearlyMonthlyPrice(monthly);
  const yearlyTotal = Math.round(yearlyMonthly * 12 * 100) / 100;

  const trialPrice = (price: number) => (
    <>
      {TRIAL_DAYS} dias grátis, depois <strong style={{ fontWeight: 'var(--font-weight-bold)' }}>{formatBRL(price)}/mês</strong>
    </>
  );

  const handleSelectPlan = (key: PlanKey) => {
    if (key === planKey) return;
    setIsFirstRender(false);
    setDirection(PLANS.findIndex((p) => p.key === key) > PLANS.findIndex((p) => p.key === planKey) ? 1 : -1);
    setPlanKey(key);
    setBilling(defaultBilling);
  };

  const handleContinue = () => {
    // Pagamento ainda não integrado.
    toast.info('Assinaturas estarão disponíveis em breve');
  };

  if (showTerms) return <TermsOfUseScreen onBack={() => setShowTerms(false)} />;

  return (
    <div className="min-h-[100dvh] pb-44 overflow-x-hidden" style={{ background: '#FFFFFF' }}>
      <div className="sticky top-0 z-20" style={{ background: '#FFFFFF' }}>
        <div className="flex items-center gap-4 px-4 pb-2" style={{ paddingTop: 'calc(max(16px, env(safe-area-inset-top)) + 12px)' }}>
          <BackButton onClick={onBack} />
          <h1 style={{ fontSize: 20, lineHeight: '24px', fontWeight: 700, color: '#171F2C' }}>
            Escolha seu plano
          </h1>
        </div>
      </div>

      <div className="px-4 pt-4">
        <div className="flex p-[3px] rounded-full mb-6" style={{ background: '#F4F4F4' }} role="tablist">
          {PLANS.map((p) => (
            <button
              key={p.key}
              type="button"
              role="tab"
              aria-selected={planKey === p.key}
              onClick={() => handleSelectPlan(p.key)}
              className="relative flex-1 h-[38px] rounded-full touch-manipulation"
              style={{ fontSize: 14, fontWeight: 600, color: planKey === p.key ? '#FEFEFE' : '#141530', WebkitTapHighlightColor: 'transparent' }}
            >
              {planKey === p.key && (
                <motion.span
                  layoutId="plan-tab-pill"
                  className="absolute inset-0 rounded-full"
                  style={{ background: '#1A1C40' }}
                  transition={{ type: 'spring', stiffness: 300, damping: 32 }}
                />
              )}
              <span className="relative">{p.tabLabel}</span>
            </button>
          ))}
        </div>

        <motion.div
          key={plan.key}
          initial={isFirstRender ? false : { x: direction * 48, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          transition={{ duration: 1.35, ease: [0.22, 1, 0.36, 1] }}
          className="p-6"
          style={{ background: '#FFFFFF', borderRadius: 32, boxShadow: '0px 10px 80px rgba(0, 0, 0, 0.14)' }}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 style={{ fontSize: 22, lineHeight: '26px', fontWeight: 600, color: '#141530' }}>
                {plan.name}
              </h3>
              <p className="mt-2 max-w-[200px]" style={{ fontSize: 14, lineHeight: '17px', fontWeight: 500, color: '#646464' }}>{plan.description}</p>
            </div>
            <img src={plan.illustration} alt="" className="flex-shrink-0 w-[76px] h-[92px] -mt-2" />
          </div>

          <ul className="mt-6 space-y-4">
            {plan.features.map((feature) => (
              <li key={feature} className="flex items-center gap-3">
                <Icon name="check" size={16} className="flex-shrink-0" style={{ color: '#3C8622' }} />
                <span style={{ fontSize: 14, lineHeight: '17px', fontWeight: 500, color: '#1A1C40' }}>{feature}</span>
              </li>
            ))}
          </ul>

          <div className="my-6 h-px" style={{ background: '#E8E8E8' }} />

          <div className="space-y-4">
            <BillingOption
              title="Anual"
              selected={billing === 'yearly'}
              isCurrent={currentBillingHere === 'yearly'}
              badge={isSubscriber ? undefined : 'Recomendado'}
              discount={`${YEARLY_DISCOUNT * 100}% off`}
              priceLine={trialPrice(yearlyMonthly)}
              footnote={`Cobrança total no ano de ${formatBRL(yearlyTotal)}`}
              onSelect={() => setBilling('yearly')}
            />
            <BillingOption
              title="Mensal"
              selected={billing === 'monthly'}
              isCurrent={currentBillingHere === 'monthly'}
              priceLine={currentBillingHere === 'monthly' ? <strong style={{ fontWeight: 'var(--font-weight-bold)' }}>{formatBRL(monthly)}/mês</strong> : trialPrice(monthly)}
              onSelect={() => setBilling('monthly')}
            />
          </div>

          <p className="mt-4" style={{ fontSize: 12, lineHeight: '14px', fontWeight: 500, color: '#646464' }}>
            Cancele quando quiser. Enviaremos um lembrete um dia antes do fim do período grátis.
          </p>
        </motion.div>
      </div>

      <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full px-4 pt-6 pb-[calc(env(safe-area-inset-bottom)+24px)] z-30" style={{ background: '#FFFFFF', borderTop: '1px solid #B6B6B6' }}>
        <button
          type="button"
          onClick={handleContinue}
          disabled={billing === null}
          className="btn-primary w-full disabled:opacity-100 disabled:cursor-not-allowed"
          style={{
            height: 48,
            borderRadius: 16,
            fontSize: 16,
            fontWeight: 700,
            ...(billing === null ? { background: '#B6B6B6', color: '#7F7F7F' } : {}),
          }}
        >
          {isSubscriber ? 'Alterar assinatura' : 'Começar teste grátis'}
        </button>
        <p className="text-center mt-4" style={{ fontSize: 12, lineHeight: '14px', fontWeight: 500, color: '#646464' }}>
          Ao continuar, você concorda com os{' '}
          <button
            type="button"
            onClick={() => setShowTerms(true)}
            className="underline touch-manipulation"
            style={{ fontWeight: 600, color: '#3587F2' }}
          >
            Termos de uso e Condições.
          </button>
        </p>
      </div>
    </div>
  );
}
