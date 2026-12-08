// Fábrica de PrismaClient por tenant (um cliente por banco de clínica).
// O cliente fica em cache por tenant_id e é desconectado quando o tenant é
// desativado/excluído. A URL do banco vem do REGISTRO e nunca é impressa em
// log (aqui só guardamos o tenant_id no cache, nunca a URL).

import { PrismaClient } from "@prisma/client";

const clientes = new Map(); // tenantId -> PrismaClient

export function obterClientePrisma(tenant) {
  if (!tenant?.id || !tenant?.databaseUrl) {
    throw new Error("Tenant sem id ou sem databaseUrl.");
  }

  if (!clientes.has(tenant.id)) {
    clientes.set(
      tenant.id,
      new PrismaClient({ datasourceUrl: tenant.databaseUrl }),
    );
  }

  return clientes.get(tenant.id);
}

export function clientePrismaEmCache(tenantId) {
  return clientes.get(tenantId) || null;
}

export async function desconectarClientePrisma(tenantId) {
  const cliente = clientes.get(tenantId);

  if (!cliente) return;

  clientes.delete(tenantId);

  try {
    await cliente.$disconnect();
  } catch (error) {
    console.error(
      `Não foi possível desconectar o Prisma do tenant ${tenantId}:`,
      error,
    );
  }
}

export async function desconectarTodosClientesPrisma() {
  const ids = [...clientes.keys()];

  for (const id of ids) {
    await desconectarClientePrisma(id);
  }
}

export function quantidadeClientesPrisma() {
  return clientes.size;
}
