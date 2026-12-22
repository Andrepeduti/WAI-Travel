import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';

/** Vai para a aba Home, fechando qualquer tela aberta dentro do Index (que trata `goHome`). */
export function useGoHome() {
  const navigate = useNavigate();
  return useCallback(() => navigate('/home', { replace: true, state: { goHome: true } }), [navigate]);
}
