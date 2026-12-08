import prisma from "../../../lib/prisma-multiarea.js";
import { obterAreaAtivaContexto } from "../../../lib/contexto-area-requisicao.js";

const handlers = new Map();
const TIMEOUT_TRANSACAO_ACTION_MS = 15_000;

export function registrarHandlerModulo(nome, handler) {
  if (!/^[a-z][A-Za-z0-9]*$/.test(nome) || typeof handler !== "function") {
    throw new TypeError("Handler de modulo invalido.");
  }
  if (handlers.has(nome)) {
    throw new Error(`O handler \"${nome}\" ja foi registrado.`);
  }
  handlers.set(nome, handler);
}

export async function executarHandlerModulo(nome, contexto, { transacional = false, exigeArea = false } = {}) {
  const handler = handlers.get(nome);
  if (!handler) {
    const erro = new Error(`O handler de dominio \"${nome}\" nao esta registrado.`);
    erro.status = 501;
    erro.codigo = "handler_nao_registrado";
    throw erro;
  }
  const areaSistema = obterAreaAtivaContexto();
  if (exigeArea && !areaSistema) {
    const erro = new Error("A area ativa e obrigatoria para esta action.");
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
