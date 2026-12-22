import { Component, ErrorInfo, ReactNode } from "react";
import { ErrorScreen } from "@/components/errors/ErrorScreen";
import { isOffline } from "@/lib/loadError";

interface Props {
  children?: ReactNode;
}

interface State {
  hasError: boolean;
}

/** Última barreira: um erro de renderização mostra "Algo deu errado" em vez de uma tela em branco. */
export class ErrorBoundary extends Component<Props, State> {
  public state: State = { hasError: false };

  public static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Uncaught error:", error, errorInfo);
  }

  public render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <ErrorScreen
        // Sem internet, o que costuma quebrar é o download de uma tela carregada sob demanda.
        variant={isOffline() ? "no-connection" : "generic"}
        onAction={() => window.location.reload()}
        onClose={() => window.location.assign("/home")}
      />
    );
  }
}
