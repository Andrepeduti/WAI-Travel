import { CreditCard } from '@phosphor-icons/react/dist/csr/CreditCard';
import mastercardLogo from '@/assets/payment/mastercard-logo.svg';

/** Selo da bandeira (28×18) como no Figma; bandeiras sem selo próprio mostram um cartão genérico. */
export function BrandBadge({ brand }: { brand: string }) {
  const b = brand.toUpperCase();
  if (b === 'MASTERCARD') {
    return (
      <span className="w-7 h-[18px] rounded border border-[#E7E7EE] bg-white flex items-center justify-center flex-shrink-0 overflow-hidden">
        <img src={mastercardLogo} alt="Mastercard" width={16} height={12.4} />
      </span>
    );
  }
  const solid: Record<string, { bg: string; label: string }> = {
    VISA: { bg: '#1A1F71', label: 'VISA' },
    ELO: { bg: '#121212', label: 'elo' },
  };
  const s = solid[b];
  if (s) {
    return (
      <span
        className="w-7 h-[18px] rounded flex items-center justify-center flex-shrink-0 overflow-hidden text-[8px] font-bold text-white"
        style={{ background: s.bg }}
      >
        {s.label}
      </span>
    );
  }
  return (
    <span className="w-7 h-[18px] rounded border border-[#E7E7EE] bg-white flex items-center justify-center flex-shrink-0">
      <CreditCard size={14} color="#141530" aria-hidden="true" />
    </span>
  );
}
