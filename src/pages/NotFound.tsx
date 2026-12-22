import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { ErrorScreen } from "@/components/errors/ErrorScreen";
import { useGoHome } from "@/hooks/useGoHome";
import { useSafeBack } from "@/hooks/useSafeBack";

/** Endereço que não existe no app. */
const NotFound = () => {
  const location = useLocation();
  const goHome = useGoHome();
  const goBack = useSafeBack();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return <ErrorScreen variant="not-found" onAction={goHome} onClose={goBack} />;
};

export default NotFound;
