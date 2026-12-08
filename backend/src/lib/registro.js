// Acesso ao banco REGISTRO (central, só metadados).
//
// O REGISTRO só existe quando REGISTRO_DATABASE_URL está configurada.
// Sem ela, o framework opera em modo single-tenant (legado): o middleware
// de tenant não resolve nada e o singleton de lib/prisma.js continua sendo
// o banco único — é assim que os testes atuais e o deploy de uma clínica só
// continuam funcionando sem nenhuma mudança.
//
// O client do REGISTRO é gerado por:
//   npx prisma generate --schema prisma-registro/schema.prisma
// (saída em src/generated/registro-client, ignorada pelo git).

let clienteRegistro = null;
let avisoAusenciaEmitido = false;

export function registroConfigurado() {
  return Boolean(String(process.env.REGISTRO_DATABASE_URL || "").trim());
}

export async function obterClienteRegistro() {
  if (!registroConfigurado()) return null;

  if (!clienteRegistro) {
    const { PrismaClient } = await import(
      "../generated/registro-client/index.js"
    );

    clienteRegistro = new PrismaClient({
      datasourceUrl: process.env.REGISTRO_DATABASE_URL,
    });
  }

  return clienteRegistro;
}

export async function desconectarRegistro() {
  if (!clienteRegistro) return;

  const cliente = clienteRegistro;
  clienteRegistro = null;

  try {
    await cliente.$disconnect();
  } catch (error) {
    console.error("Não foi possível desconectar o REGISTRO:", error);
  }
}

// Resolve um tenant pelo host (normalizado: minúsculas, sem porta).
// Retorna null quando o REGISTRO não está configurado ou o host não existe.
// Nunca lança erro de "tenant não encontrado": quem decide a resposta
// (404 tenant_nao_encontrado) é o middleware.
export async function buscarTenantPorHost(host) {
  const registro = await obterClienteRegistro();

  if (!registro) {
    if (!avisoAusenciaEmitido) {
      avisoAusenciaEmitido = true;
      console.warn(
        "REGISTRO_DATABASE_URL não configurada: operando em modo single-tenant (sem resolução por domínio).",
      );
    }

    return null;
  }

  const hostNormalizado = String(host || "")
    .trim()
    .toLowerCase()
    .split(":")[0];

  if (!hostNormalizado) return null;

  const dominio = await registro.dominio.findUnique({
    where: { host: hostNormalizado },
    include: {
      tenant: {
        include: {
          tema: true,
          modulos: true,
          dominios: true,
        },
      },
    },
  });

  if (!dominio?.tenant) return null;

  const tenant = dominio.tenant;

  return {
    id: tenant.id,
    slug: tenant.slug,
    nome: tenant.nome,
    nomeSistema: tenant.nomeSistema,
    status: tenant.status,
    databaseUrl: tenant.databaseUrl,
    tema: tenant.tema
      ? {
          corPrimaria: tenant.tema.corPrimaria,
          corFundo: tenant.tema.corFundo,
          corTexto: tenant.tema.corTexto,
          fonteTitulo: tenant.tema.fonteTitulo,
          fonteTexto: tenant.tema.fonteTexto,
          logoUrl: tenant.tema.logoUrl,
          nomeExibicao: tenant.tema.nomeExibicao,
        }
      : null,
    modulos: tenant.modulos
      .filter((modulo) => modulo.habilitado)
      .map((modulo) => modulo.modulo),
    dominios: tenant.dominios.map((item) => ({
      host: item.host,
      tipo: item.tipo,
      principal: item.principal,
    })),
  };
}

export async function listarTenantsAtivos() {
  const registro = await obterClienteRegistro();

  if (!registro) return [];

  const tenants = await registro.tenant.findMany({
    where: { status: "ATIVO" },
    select: { id: true, slug: true, nome: true, databaseUrl: true },
    orderBy: { slug: "asc" },
  });

  return tenants;
}
