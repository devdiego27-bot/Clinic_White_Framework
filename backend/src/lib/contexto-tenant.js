// Contexto do tenant da requisição (AsyncLocalStorage).
// Mesmo padrão de `contexto-area-requisicao.js`: o contexto viaja com a
// requisição sem precisar passar `req` por todos os services.
// O middleware `resolverTenant` preenche; `lib/prisma.js` consome.

import { AsyncLocalStorage } from "node:async_hooks";

const armazenamentoTenant = new AsyncLocalStorage();

export function executarComContextoTenant(contextoTenant, callback) {
  return armazenamentoTenant.run(
    Object.freeze({ ...contextoTenant }),
    callback,
  );
}

export function obterContextoTenant() {
  return armazenamentoTenant.getStore() || null;
}

export function obterTenantAtivo() {
  return obterContextoTenant()?.tenant || null;
}

// Cliente Prisma do banco da clínica ativa (ou null fora de um tenant).
export function obterPrismaTenantAtivo() {
  return obterContextoTenant()?.prisma || null;
}
