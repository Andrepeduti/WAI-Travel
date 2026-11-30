import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { buildReferralLink } from '@/lib/referral';

type RpcClient = { rpc: (fn: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }> };
const db = supabase as unknown as RpcClient;

export interface ReferralStatus {
  code: string;
  link: string;
  /** Indicações qualificadas (1ª compra/assinatura) ainda não consumidas por um cupom. */
  progress: number;
  goal: number;
  coupon: { code: string; percent: number } | null;
}

interface RawStatus {
  code: string;
  progress: number;
  goal: number;
  coupon: { code: string; percent: number } | null;
}

/** Estado da tela "Indique um amigo" do usuário logado (RPC `get_referral_status`). */
export function useReferral() {
  const { user } = useAuth();
  const [status, setStatus] = useState<ReferralStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    if (!user) { setStatus(null); setLoading(false); return; }
    setLoading(true);
    const { data, error: rpcError } = await db.rpc('get_referral_status');
    if (rpcError || !data) {
      console.error('[useReferral] get_referral_status failed', rpcError);
      setError(true);
      setLoading(false);
      return;
    }
    const raw = data as RawStatus;
    setStatus({ ...raw, link: buildReferralLink(raw.code) });
    setError(false);
    setLoading(false);
  }, [user]);

  useEffect(() => { load(); }, [load]);

  return { status, loading, error, reload: load };
}
