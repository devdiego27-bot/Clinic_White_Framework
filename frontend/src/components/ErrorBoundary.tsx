import {
  Component,
  type ErrorInfo,
  type ReactNode,
} from "react";

interface ErrorBoundaryProps {
  children: ReactNode;
  /**
   * Quando muda (ex.: troca de rota), um erro anterior é limpo
   * automaticamente e a tela volta a tentar renderizar.
   */
  resetKey?: string;
  titulo?: string;
}

interface ErrorBoundaryState {
  erro: Error | null;
  resetKeyAnterior?: string;
}

/**
 * Fronteira de erro global: se qualquer tela lançar exceção no render,
 * mostra uma mensagem em pt-BR com "Tentar novamente" em vez de deixar
 * a página branca e calada (foi o que aconteceu em /relatorios na
 * varredura 4: TypeError num useMemo desmontou a árvore inteira).
 */
export default class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = {
    erro: null,
    resetKeyAnterior: this.props.resetKey,
  };

  static getDerivedStateFromError(
    erro: Error,
  ): Partial<ErrorBoundaryState> {
    return { erro };
  }

  static getDerivedStateFromProps(
    props: ErrorBoundaryProps,
    state: ErrorBoundaryState,
  ): Partial<ErrorBoundaryState> | null {
    if (props.resetKey !== state.resetKeyAnterior) {
      return {
        erro: null,
        resetKeyAnterior: props.resetKey,
      };
    }

    return null;
  }

  componentDidCatch(
    erro: Error,
    info: ErrorInfo,
  ) {
    console.error(
      "[ErrorBoundary] Erro ao renderizar a tela:",
      erro,
      info.componentStack,
    );
  }

  private tentarNovamente = () => {
    this.setState({ erro: null });
  };

  render() {
    const { erro } = this.state;

    if (!erro) {
      return this.props.children;
    }

    return (
      <main
        role="alert"
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "12px",
          padding: "48px 24px",
          textAlign: "center",
          fontFamily: "inherit",
        }}
      >
        <strong style={{ fontSize: "1.25rem" }}>
          {this.props.titulo ??
            "Algo deu errado ao carregar esta tela"}
        </strong>

        <span style={{ maxWidth: "480px", opacity: 0.8 }}>
          A tela encontrou um erro inesperado e não conseguiu
          abrir. Nenhum dado foi alterado. Tente novamente; se o
          problema continuar, avise o suporte informando qual tela
          você estava abrindo.
        </span>

        <div
          style={{
            display: "flex",
            gap: "12px",
            flexWrap: "wrap",
            justifyContent: "center",
          }}
        >
          <button
            type="button"
            onClick={this.tentarNovamente}
            style={{
              padding: "10px 20px",
              borderRadius: "8px",
              border: "none",
              cursor: "pointer",
              fontWeight: 600,
              background: "var(--primary, #c6a96b)",
              color: "var(--primary-foreground, #0f0f0f)",
            }}
          >
            Tentar novamente
          </button>

          <a
            href="/"
            style={{
              padding: "10px 20px",
              borderRadius: "8px",
              border: "1px solid currentColor",
              color: "inherit",
              textDecoration: "none",
              fontWeight: 600,
            }}
          >
            Voltar ao início
          </a>
        </div>
      </main>
    );
  }
}
