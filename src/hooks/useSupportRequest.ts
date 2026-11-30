import { useCallback, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

type SupportClient = typeof supabase & { from: (table: string) => any };

const db = supabase as SupportClient;

export interface SupportRequestInput {
  /** 'contact' = Fale conosco; 'problem' = Reportar um problema. */
  type: 'contact' | 'problem';
  subject?: string;
  whereHappened?: string;
  message: string;
}

/** Envia pedidos de suporte do usuário logado (tabela `support_requests`). */
export function useSupportRequest() {
  const { user } = useAuth();
  const [sending, setSending] = useState(false);

  /** Lança erro se o envio falhar, para a tela manter o texto digitado. */
  const send = useCallback(async (input: SupportRequestInput) => {
    if (!user) throw new Error('Faça login para continuar');
    setSending(true);
    try {
      const { error } = await db.from('support_requests').insert({
        user_id: user.id,
        type: input.type,
        subject: input.subject?.trim() || null,
        where_happened: input.whereHappened?.trim() || null,
        message: input.message.trim(),
      });
      if (error) throw error;
    } finally {
      setSending(false);
    }
  }, [user]);

  return { send, sending };
}
