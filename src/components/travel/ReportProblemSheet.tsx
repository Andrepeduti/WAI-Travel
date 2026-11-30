import { useState } from 'react';
import { toast } from 'sonner';
import { FormSheet, FormField, FormTextArea } from '@/components/settings/FormSheet';
import { useSupportRequest } from '@/hooks/useSupportRequest';

interface ReportProblemSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

const DESCRIPTION_MAX_LENGTH = 500;

export function ReportProblemSheet({ isOpen, onClose }: ReportProblemSheetProps) {
  const [where, setWhere] = useState('');
  const [description, setDescription] = useState('');

  const { send, sending } = useSupportRequest();

  const canSubmit = description.trim() !== '';

  const handleOpenChange = (next: boolean) => {
    if (next) return;
    setWhere('');
    setDescription('');
    onClose();
  };

  const handleSubmit = async () => {
    if (!canSubmit || sending) return;
    try {
      await send({ type: 'problem', whereHappened: where, message: description });
      toast.success('Relatório enviado! Obrigado por avisar.');
      handleOpenChange(false);
    } catch (error) {
      console.error('[ReportProblemSheet] send failed', error);
      toast.error('Não foi possível enviar. Tente novamente.');
    }
  };

  return (
    <FormSheet
      open={isOpen}
      onOpenChange={handleOpenChange}
      title="Reportar problema"
      descriptionSize={14}
      description="Encontrou um erro ou algo que não está funcionando como deveria? Conte o que aconteceu para que possamos investigar."
    >
      <div className="space-y-4">
        <FormField label="Onde aconteceu? (Opcional)" value={where} onChange={setWhere} placeholder="Informe uma etapa ou tela" />
        <FormTextArea
          required
          label="Descrição do problema"
          value={description}
          onChange={setDescription}
          placeholder="O que aconteceu?"
          maxLength={DESCRIPTION_MAX_LENGTH}
        />
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!canSubmit || sending}
          className="btn-primary w-full disabled:!opacity-100 disabled:!bg-[#E4E4E4] disabled:!text-[#9A9A9A] disabled:cursor-not-allowed"
          style={{
            fontSize: 'var(--text-base)',
            borderRadius: 16,
            fontWeight: 'var(--font-weight-semibold)',
            ...(!canSubmit ? { background: 'hsl(var(--muted))', color: 'hsl(var(--muted-foreground))' } : {}),
          }}
        >
          Enviar relatório
        </button>
      </div>
    </FormSheet>
  );
}
