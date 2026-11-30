import { useState } from 'react';
import { toast } from 'sonner';
import { FormSheet, FormField, FormTextArea } from '@/components/settings/FormSheet';
import { useSupportRequest } from '@/hooks/useSupportRequest';

interface ContactUsSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

const MESSAGE_MAX_LENGTH = 500;

export function ContactUsSheet({ isOpen, onClose }: ContactUsSheetProps) {
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');

  const { send, sending } = useSupportRequest();

  const canSubmit = subject.trim() !== '' && message.trim() !== '';

  const handleOpenChange = (next: boolean) => {
    if (next) return;
    setSubject('');
    setMessage('');
    onClose();
  };

  const handleSubmit = async () => {
    if (!canSubmit || sending) return;
    try {
      await send({ type: 'contact', subject, message });
      toast.success('Mensagem enviada!');
      handleOpenChange(false);
    } catch (error) {
      console.error('[ContactUsSheet] send failed', error);
      toast.error('Não foi possível enviar. Tente novamente.');
    }
  };

  return (
    <FormSheet open={isOpen} onOpenChange={handleOpenChange} title="Fale conosco" descriptionSize={14} description="Tem alguma dúvida, comentário ou precisa de ajuda?">
      <div className="space-y-4">
        <FormField required label="Assunto" value={subject} onChange={setSubject} placeholder="Digite o assunto da sua mensagem" />
        <FormTextArea
          required
          label="Mensagem"
          value={message}
          onChange={setMessage}
          placeholder="Sobre o que você precisa de ajuda?"
          maxLength={MESSAGE_MAX_LENGTH}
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
          Enviar mensagem
        </button>
      </div>
    </FormSheet>
  );
}
