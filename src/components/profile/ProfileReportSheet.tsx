import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { cn } from '@/lib/utils';
import { formatHandle } from '@/types/profile';

const REPORT_REASONS = [
  'Spam ou golpe',
  'Perfil falso ou se passando por alguém',
  'Conteúdo impróprio',
  'Assédio ou discurso de ódio',
  'Uso indevido de conteúdo meu',
  'Outro motivo',
];

const MAX_DETAILS = 500;

interface ProfileReportSheetProps {
  open: boolean;
  username: string;
  onClose: () => void;
  onSubmit: (reason: string, details: string) => Promise<void>;
}

/** Denúncia de perfil: um motivo + detalhes opcionais, em uma única tela. */
export function ProfileReportSheet({ open, username, onClose, onSubmit }: ProfileReportSheetProps) {
  const [reason, setReason] = useState<string | null>(null);
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) return;
    setReason(null);
    setDetails('');
  }, [open]);

  const handleSubmit = async () => {
    if (!reason) return;
    setSubmitting(true);
    try {
      await onSubmit(reason, details.trim());
      toast.success('Denúncia enviada. Obrigado por nos avisar.');
      onClose();
    } catch (error) {
      console.error('[ProfileReportSheet] submit failed', error);
      toast.error('Não foi possível enviar a denúncia. Tente novamente.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Denunciar perfil"
      maxHeight="90vh"
      footer={
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!reason || submitting}
          className="h-12 w-full rounded-full bg-primary text-[15px] font-bold text-[#080B43] disabled:opacity-50"
        >
          {submitting ? 'Enviando…' : 'Enviar denúncia'}
        </button>
      }
    >
      <p className="-mt-2 mb-4 text-[14px] text-muted-foreground">
        Sua denúncia é anônima. {formatHandle(username)} não vai saber quem denunciou.
      </p>

      <div role="radiogroup" className="flex flex-col">
        {REPORT_REASONS.map((label) => {
          const selected = reason === label;
          return (
            <button
              key={label}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => setReason(label)}
              className="flex items-center gap-3 py-3 text-left"
            >
              <span
                className={cn(
                  'flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full border-2',
                  selected ? 'border-[#141530]' : 'border-[#C9C9D1]',
                )}
              >
                {selected && <span className="h-3 w-3 rounded-full bg-primary" />}
              </span>
              <span className={cn('text-[15px] text-[#141530]', selected && 'font-semibold')}>{label}</span>
            </button>
          );
        })}
      </div>

      <label className="mt-4 block rounded-2xl bg-field p-4">
        <span className="block text-[12px] text-muted-foreground">Conte mais (opcional)</span>
        <textarea
          value={details}
          onChange={(e) => setDetails(e.target.value.slice(0, MAX_DETAILS))}
          placeholder="Ex.: está usando fotos de outra pessoa…"
          rows={4}
          className="mt-1 w-full resize-none bg-transparent text-[16px] text-[#141530] placeholder:text-muted-foreground focus:outline-none"
        />
      </label>
    </BottomSheet>
  );
}
