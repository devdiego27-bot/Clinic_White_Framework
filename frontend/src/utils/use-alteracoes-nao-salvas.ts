import { useEffect, useRef } from "react";
import { confirmarInterno } from "./dialogo-interno";

// Aviso de alterações não salvas (varredura 10) — padrão único.
//
// Voltar/recarregar/trocar de área no meio do formulário perdia os
// dados sem aviso. Cada formulário principal registra se está
// "sujo" (difere do estado inicial/carregado) com este hook:
// - recarregar/fechar a aba: aviso nativo do navegador (beforeunload,
//   único mecanismo possível nesse caso);
// - navegar pelo menu ou trocar de área: o AppLayout consulta o
//   registro e pede confirmação interna antes de descartar.
// Salvar ou limpar o formulário volta sujo=false e desregistra.

const formulariosSujos = new Set<symbol>();

export function temAlteracoesNaoSalvas(): boolean {
  return formulariosSujos.size > 0;
}

/** Confirmação interna única antes de descartar alterações. */
export async function confirmarDescartarAlteracoes(
  contexto = "sair desta tela",
): Promise<boolean> {
  if (!temAlteracoesNaoSalvas()) return true;
  return confirmarInterno({
    titulo: "Alterações não salvas",
    texto:
      `Você alterou o formulário e ainda não salvou. ` +
      `Se ${contexto} agora, essas alterações serão perdidas. ` +
      `Para manter, volte e clique em Salvar antes.`,
    confirmar: "Descartar e continuar",
    cancelar: "Voltar e salvar",
    perigo: true,
  });
}

export function useAlteracoesNaoSalvas(sujo: boolean): void {
  const chaveRef = useRef<symbol | null>(null);
  if (chaveRef.current === null) {
    chaveRef.current = Symbol("formulario");
  }

  useEffect(() => {
    const chave = chaveRef.current as symbol;
    if (sujo) {
      formulariosSujos.add(chave);
    } else {
      formulariosSujos.delete(chave);
    }
    return () => {
      formulariosSujos.delete(chave);
    };
  }, [sujo]);

  useEffect(() => {
    if (!sujo) return;
    const avisar = (evento: BeforeUnloadEvent) => {
      evento.preventDefault();
      evento.returnValue = "";
    };
    window.addEventListener("beforeunload", avisar);
    return () => window.removeEventListener("beforeunload", avisar);
  }, [sujo]);
}

/** Comparação estável formulário × estado inicial (dirty-check). */
export function formularioAlterado(
  atual: unknown,
  inicial: unknown,
): boolean {
  return JSON.stringify(atual) !== JSON.stringify(inicial);
}
