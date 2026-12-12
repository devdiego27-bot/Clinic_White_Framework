import prisma from "../../../lib/prisma-multiarea.js";
import { obterAreaAtivaContexto } from "../../../lib/contexto-area-requisicao.js";

const handlers = new Map();
const TIMEOUT_TRANSACAO_ACTION_MS = 15_000;

export function registrarHandlerModulo(nome, handler) {
  if (!/^[a-z][A-Za-z0-9]*$/.test(nome) || typeof handler !== "function") {
    throw new TypeError("Handler de modulo inválido.");
  }
  if (handlers.has(nome)) {
    throw new Error(`O handler \"${nome}\" já foi registrado.`);
  }
  handlers.set(nome, handler);
}

export async function executarHandlerModulo(nome, contexto, { transacional = false, exigeArea = false } = {}) {
  const handler = handlers.get(nome);
  if (!handler) {
    const erro = new Error(`O handler de dominio \"${nome}\" não está registrado.`);
    erro.status = 501;
    erro.codigo = "handler_nao_registrado";
    throw erro;
  }
  const areaSistema = obterAreaAtivaContexto();
  if (exigeArea && !areaSistema) {
    const erro = new Error("A área ativa é obrigatória para esta ação.");
    erro.status = 422;
    erro.codigo = "area_ativa_obrigatoria";
    throw erro;
  }
  const contextoSeguro = { ...contexto, areaSistema };
  if (transacional) {
    return prisma.$transaction(
      (tx) => handler({ ...contextoSeguro, prisma: tx }),
      { timeout: TIMEOUT_TRANSACAO_ACTION_MS },
    );
  }
  return handler({ ...contextoSeguro, prisma });
}

export function limparHandlersModuloParaTestes() {
  handlers.clear();
}
