import { useEffect } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { isValidReferralCode, storePendingReferralCode } from '@/lib/referral';

/** Rota `/i/:code` — guarda o código de indicação e manda a pessoa para o cadastro/app. */
const ReferralRedirectPage = () => {
  const { code } = useParams<{ code: string }>();
  const { user, loading } = useAuth();

  useEffect(() => {
    if (isValidReferralCode(code)) storePendingReferralCode(code);
  }, [code]);

  if (loading) return null;
  // Quem já está logado não é "novo": o banco ignora a indicação, então vai direto para o app.
  return <Navigate to={user ? '/home' : '/login'} replace />;
};

export default ReferralRedirectPage;
