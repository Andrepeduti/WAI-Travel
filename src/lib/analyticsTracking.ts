import { supabase } from '@/integrations/supabase/client';

/**
 * Registra as categorias (tags de roteiro) buscadas, para o ranking do portal admin.
 * Fire-and-forget: falha de rede nunca atrapalha a busca.
 */
export function logCategorySearch(tags: string[], source: 'home' | 'filters') {
  const clean = Array.from(new Set(tags.map((t) => t.trim()).filter(Boolean))).slice(0, 10);
  if (!clean.length) return;
  void supabase
    .rpc('log_category_search', { p_tags: clean, p_source: source })
    .then(({ error }) => {
      if (error) console.warn('[analyticsTracking] log_category_search failed', error.message);
    });
}

/** Salva a tela do onboarding em que o usuário está (funil de cadastro no portal admin). */
export function trackOnboardingStep(step: number) {
  void supabase.rpc('set_onboarding_step', { p_step: step }).then(({ error }) => {
    if (error) console.warn('[analyticsTracking] set_onboarding_step failed', error.message);
  });
}
