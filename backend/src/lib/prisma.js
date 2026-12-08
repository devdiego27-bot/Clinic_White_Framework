// Cliente Prisma do framework.
//
// Comportamento:
// - Sem tenant resolvido (modo single-tenant, deploy atual de uma clínica
//   só, scripts e testes): o singleton de sempre, no DATABASE_URL.
// - Com tenant resolvido pelo middleware `resolverTenant`: cada acesso a
//   `prisma.<modelo>` resolve o PrismaClient do banco daquela clínica
//   (via AsyncLocalStorage, mesmo padrão de `contexto-area-requisicao.js`).
//   Nenhum service/route/controller precisou mudar de import: todos os
//   23 arquivos que importam daqui passam a enxergar o banco certo.
//
// O proxy resolve o cliente efetivo a cada acesso (sem cache de delegates
// aqui): o cache por tenant vive em `lib/prisma-tenant.js`.

import { PrismaClient } from "@prisma/client";

import { obterPrismaTenantAtivo } from "./contexto-tenant.js";
import { desconectarTodosClientesPrisma } from "./prisma-tenant.js";

const contextoGlobal = globalThis;

const prismaBase =
  contextoGlobal.__marcellaErpPrisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") {
  contextoGlobal.__marcellaErpPrisma = prismaBase;
}

function clienteEfetivo() {
  return obterPrismaTenantAtivo() || prismaBase;
}

const prisma = new Proxy(prismaBase, {
  get(alvo, propriedade) {
    // Acesso interno do proxy multi-área e de testes.
    if (propriedade === "__prismaBase") return prismaBase;

    const cliente = clienteEfetivo();
    const valor = Reflect.get(cliente, propriedade, cliente);

    if (typeof valor === "function") {
      return valor.bind(cliente);
    }

    return valor;
  },
});

export async function desconectarPrisma() {
  await desconectarTodosClientesPrisma();

  try {
    await prismaBase.$disconnect();
  } catch (error) {
    console.error("Não foi possível desconectar o Prisma:", error);
  }
}

export default prisma;
