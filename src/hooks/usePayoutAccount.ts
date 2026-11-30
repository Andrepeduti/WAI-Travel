import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

type PayoutClient = typeof supabase & { from: (table: string) => any };

const db = supabase as PayoutClient;

export interface PayoutAccount {
  /** Somente dígitos. */
  cpf: string;
  pixKey: string;
}

/** Conta de recebimento do usuário logado (tabela `payout_accounts`). */
export function usePayoutAccount() {
  const { user } = useAuth();
  const [account, setAccount] = useState<PayoutAccount | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) { setAccount(null); setLoading(false); return; }
    let cancelled = false;
    db.from('payout_accounts')
      .select('cpf, pix_key')
      .eq('user_id', user.id)
      .maybeSingle()
      .then(({ data, error }: { data: { cpf: string; pix_key: string } | null; error: unknown }) => {
        if (cancelled) return;
        if (error) console.error('[usePayoutAccount] fetch failed', error);
        setAccount(data ? { cpf: data.cpf, pixKey: data.pix_key } : null);
        setLoading(false);
      });
    return () => { cancelled = true; };
  }, [user]);

  /**
   * Cria a conta. A chave Pix é sempre o próprio CPF (a AbacatePay não consulta chaves; uma
   * chave do tipo CPF só pode pertencer ao titular). O banco recusa trocar o CPF depois.
   */
  const save = useCallback(async (cpf: string) => {
    if (!user) throw new Error('Faça login para continuar');
    const { error } = await db.from('payout_accounts').upsert(
      { user_id: user.id, cpf, pix_key: cpf, pix_key_type: 'CPF' },
      { onConflict: 'user_id' },
    );
    if (error) throw error;
    setAccount({ cpf, pixKey: cpf });
  }, [user]);

  return { account, loading, save };
}
