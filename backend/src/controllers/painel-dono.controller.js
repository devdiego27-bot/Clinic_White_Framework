// Controllers do painel do Diego (super-admin).
// Validação com zod, como o restante do backend. Nenhum segredo (URL de
// banco, hash de senha) sai nas respostas.

import { z } from "zod";

import { obterClienteRegistro } from "../lib/registro.js";
import {
  resolverHostDominio,
  validarHost,
} from "../lib/registro.js";
import {
  estadoAcessoTenant,
} from "../lib/acesso-tenant.js";
import {
  atualizarConfiguracaoClinica,
  normalizarModoClinica,
  obterOuCriarConfiguracao,
} from "../lib/configuracao-clinica.js";
import { invalidarCacheTenant } from "../middlewares/resolver-tenant.middleware.js";
import {
  desconectarClientePrisma,
  obterClientePrisma,
} from "../lib/prisma-tenant.js";
import {
  MODULOS_OPCIONAIS,
  TODOS_MODULOS,
  moduloBase,
  podeDesligarModulo,
  validarConjuntoModulos,
} from "../lib/catalogo-modulos.js";
import {
  executarMigrationsTodosTenants,
  provisionarClinica,
  validarSlug,
} from "../services/provisionamento.service.js";
import {
  obterUltimoBackup,
  restaurarUltimoBackup,
} from "../services/restauracao-backup.service.js";
import {
  atualizarBaseClinica,
  atualizarTodasBases,
  estadoAtualizacaoBase,
} from "../services/atualizacao-base.service.js";
import { excluirClinica } from "../services/exclusao-clinica.service.js";
import { compararSenha } from "../utils/senha.js";
import { assinarTokenPainel } from "../middlewares/autenticacao-painel.middleware.js";

const COR_HEX = /^#[0-9A-F]{6}$/i;

function responderErroValidacao(response, error) {
  return response.status(400).json({
    erro: "Dados inválidos.",
    detalhes: error.issues.map((issue) => ({
      campo: issue.path.join("."),
      mensagem: issue.message,
    })),
  });
}

function semSegredos(tenant) {
  if (!tenant) return null;

  const { databaseUrl: _databaseUrl, ...resto } = tenant;

  return resto;
}

// Estado de acesso calculado (regra única em lib/acesso-tenant.js) junto
// ao tenant, para o painel mostrar "Vitalício", "Assinatura ativa até
// ...", "Assinatura expirada" ou "Suspenso" sem duplicar a regra.
function comEstadoAcesso(tenant) {
  const limpo = semSegredos(tenant);

  if (!limpo) return null;

  return {
    ...limpo,
    estadoAcesso: estadoAcessoTenant(tenant).estado,
  };
}

async function buscarTenantRegistro(registro, tenantId) {
  return registro.tenant.findUnique({
    where: { id: String(tenantId) },
    include: { dominios: true, tema: true, modulos: true },
  });
}

function invalidarCacheDominios(tenant) {
  for (const dominio of tenant?.dominios || []) {
    invalidarCacheTenant(dominio.host);
  }
}

const esquemaLogin = z.object({
  email: z.string().email("E-mail inválido."),
  senha: z.string().min(1, "Informe a senha."),
});

export async function loginPainel(request, response) {
  const validacao = esquemaLogin.safeParse(request.body);

  if (!validacao.success) {
    return responderErroValidacao(response, validacao.error);
  }

  const registro = await obterClienteRegistro();

  if (!registro) {
    return response.status(500).json({
      erro: "REGISTRO não configurado (REGISTRO_DATABASE_URL).",
    });
  }

  const { email, senha } = validacao.data;

  const usuario = await registro.usuarioPainel.findUnique({
    where: { email: email.trim().toLowerCase() },
  });

  // Mensagem genérica: não revela se o e-mail existe.
  if (!usuario || !usuario.ativo) {
    return response.status(401).json({
      erro: "E-mail ou senha inválidos.",
    });
  }

  const senhaCorreta = await compararSenha(senha, usuario.senha);

  if (!senhaCorreta) {
    return response.status(401).json({
      erro: "E-mail ou senha inválidos.",
    });
  }

  return response.json({
    token: assinarTokenPainel(usuario),
    usuario: { id: usuario.id, nome: usuario.nome, email: usuario.email },
  });
}

export async function listarTenants(request, response) {
  const registro = await obterClienteRegistro();

  if (!registro) {
    return response.status(500).json({
      erro: "REGISTRO não configurado (REGISTRO_DATABASE_URL).",
    });
  }

  const tenants = await registro.tenant.findMany({
    include: { dominios: true, tema: true, modulos: true },
    orderBy: { createdAt: "desc" },
  });

  return response.json(tenants.map(comEstadoAcesso));
}

const esquemaCriarTenant = z.object({
  slug: z.string().min(3).max(41),
  nome: z.string().min(2).max(120),
  nomeSistema: z.string().min(2).max(120),
  host: z.string().min(3).max(253),
  tipoDominio: z.enum(["SUBDOMINIO", "PERSONALIZADO"]).default("SUBDOMINIO"),
  adminNome: z.string().min(2).max(120),
  adminEmail: z.string().email("E-mail do administrador inválido."),
  senhaTemporaria: z.string().min(8, "A senha temporária precisa de ao menos 8 caracteres."),
  modulosOpcionais: z.array(z.string()).default(MODULOS_OPCIONAIS),
});

export async function criarTenant(request, response) {
  const validacao = esquemaCriarTenant.safeParse(request.body);

  if (!validacao.success) {
    return responderErroValidacao(response, validacao.error);
  }

  const dados = validacao.data;

  if (!validarSlug(dados.slug)) {
    return response.status(400).json({
      erro: "Slug inválido: use apenas letras minúsculas, números e hífen.",
    });
  }

  const desconhecidos = dados.modulosOpcionais.filter(
    (modulo) => !TODOS_MODULOS.includes(modulo) || moduloBase(modulo),
  );

  if (desconhecidos.length > 0) {
    return response.status(400).json({
      erro: `Módulos opcionais inválidos: ${desconhecidos.join(", ")}.`,
    });
  }

  try {
    const tenant = await provisionarClinica(dados);

    // Limpa qualquer ausência cacheada deste host (ex.: alguém abriu o
    // endereço da clínica antes dela existir): sem isso o login caía em
    // tenant_nao_encontrado até o cache expirar.
    invalidarCacheDominios(tenant);

    return response.status(201).json(comEstadoAcesso(tenant));
  } catch (error) {
    console.error("Falha ao provisionar clínica:", error);

    return response.status(400).json({
      erro: error.message || "Não foi possível criar a clínica.",
    });
  }
}

export async function obterTenant(request, response) {
  const registro = await obterClienteRegistro();

  if (!registro) {
    return response.status(500).json({
      erro: "REGISTRO não configurado (REGISTRO_DATABASE_URL).",
    });
  }

  const tenant = await registro.tenant.findUnique({
    where: { id: String(request.params.id) },
    include: { dominios: true, tema: true, modulos: true },
  });

  if (!tenant) {
    return response.status(404).json({ erro: "Clínica não encontrada." });
  }

  return response.json(comEstadoAcesso(tenant));
}

export async function listarLogsTenant(request, response) {
  const registro = await obterClienteRegistro();

  if (!registro) {
    return response.status(500).json({
      erro: "REGISTRO não configurado (REGISTRO_DATABASE_URL).",
    });
  }

  const logs = await registro.provisionamentoLog.findMany({
    where: { tenantId: String(request.params.id) },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return response.json(logs);
}

const esquemaStatus = z.object({
  status: z.enum(["ATIVO", "SUSPENSO", "DESATIVADO"]),
});

export async function alterarStatusTenant(request, response) {
  const validacao = esquemaStatus.safeParse(request.body);

  if (!validacao.success) {
    return responderErroValidacao(response, validacao.error);
  }

  const registro = await obterClienteRegistro();

  if (!registro) {
    return response.status(500).json({
      erro: "REGISTRO não configurado (REGISTRO_DATABASE_URL).",
    });
  }

  const tenantId = String(request.params.id);

  const tenant = await registro.tenant.update({
    where: { id: tenantId },
    data: { status: validacao.data.status },
    include: { dominios: true, tema: true, modulos: true },
  }).catch(() => null);

  if (!tenant) {
    return response.status(404).json({ erro: "Clínica não encontrada." });
  }

  // Tenant suspenso/desativado: desconecta o cliente Prisma em cache e
  // invalida o cache de resolução por host imediatamente.
  if (validacao.data.status !== "ATIVO") {
    await desconectarClientePrisma(tenantId);
  }

  for (const dominio of tenant.dominios) {
    invalidarCacheTenant(dominio.host);
  }

  return response.json(comEstadoAcesso(tenant));
}

const esquemaTema = z.object({
  corPrimaria: z.string().regex(COR_HEX, "Cor primária inválida (use #RRGGBB).").optional(),
  corFundo: z.string().regex(COR_HEX, "Cor de fundo inválida (use #RRGGBB).").optional(),
  corTexto: z.string().regex(COR_HEX, "Cor de texto inválida (use #RRGGBB).").optional(),
  fonteTitulo: z.string().min(1).max(60).optional(),
  fonteTexto: z.string().min(1).max(60).optional(),
  logoUrl: z.string().url("URL do logo inválida.").nullable().optional(),
  nomeExibicao: z.string().min(1).max(120).nullable().optional(),
});

export async function atualizarTemaTenant(request, response) {
  const validacao = esquemaTema.safeParse(request.body);

  if (!validacao.success) {
    return responderErroValidacao(response, validacao.error);
  }

  const registro = await obterClienteRegistro();

  if (!registro) {
    return response.status(500).json({
      erro: "REGISTRO não configurado (REGISTRO_DATABASE_URL).",
    });
  }

  const tenantId = String(request.params.id);

  const tema = await registro.tema.upsert({
    where: { tenantId },
    update: validacao.data,
    create: { tenantId, ...validacao.data },
  }).catch(() => null);

  if (!tema) {
    return response.status(404).json({ erro: "Clínica não encontrada." });
  }

  const tenant = await registro.tenant.findUnique({
    where: { id: tenantId },
    include: { dominios: true },
  });

  for (const dominio of tenant?.dominios || []) {
    invalidarCacheTenant(dominio.host);
  }

  return response.json(tema);
}

const esquemaModulos = z.object({
  modulos: z.array(z.string()).min(1),
});

export async function atualizarModulosTenant(request, response) {
  const validacao = esquemaModulos.safeParse(request.body);

  if (!validacao.success) {
    return responderErroValidacao(response, validacao.error);
  }

  const registro = await obterClienteRegistro();

  if (!registro) {
    return response.status(500).json({
      erro: "REGISTRO não configurado (REGISTRO_DATABASE_URL).",
    });
  }

  const tenantId = String(request.params.id);
  const desejados = [...new Set(validacao.data.modulos)];

  const desconhecidos = desejados.filter(
    (modulo) => !TODOS_MODULOS.includes(modulo),
  );

  if (desconhecidos.length > 0) {
    return response.status(400).json({
      erro: `Módulos desconhecidos: ${desconhecidos.join(", ")}.`,
    });
  }

  const validacaoConjunto = validarConjuntoModulos(desejados);

  if (!validacaoConjunto.valido) {
    return response.status(400).json({ erro: validacaoConjunto.erro });
  }

  const tenant = await registro.tenant.findUnique({
    where: { id: tenantId },
    include: { modulos: true, dominios: true },
  });

  if (!tenant) {
    return response.status(404).json({ erro: "Clínica não encontrada." });
  }

  // Bloqueio extra: não desligar um módulo do qual outro habilitado depende.
  // A checagem é contra o conjunto DESEJADO (não o atual): desligar um
  // módulo junto com os dependentes dele, na mesma requisição, é válido.
  const atuais = tenant.modulos
    .filter((modulo) => modulo.habilitado)
    .map((modulo) => modulo.modulo);

  for (const modulo of atuais) {
    if (desejados.includes(modulo)) continue;

    const bloqueio = podeDesligarModulo(desejados, modulo);

    if (!bloqueio.pode) {
      return response.status(400).json({ erro: bloqueio.erro });
    }
  }

  // Persiste uma linha para TODOS os módulos do catálogo (e não só para os
  // desejados): a resolução de módulos ("resolverModulosTenant", em
  // lib/registro.js) trata "módulo do catálogo sem linha" como habilitado
  // por padrão — é assim que clínicas antigas ganham módulos novos sem
  // backfill. Se o desligamento não virasse uma linha com
  // habilitado=false, o painel desligaria o módulo e a resolução o
  // religaria sozinha na próxima requisição.
  await registro.$transaction([
    registro.tenantModulo.deleteMany({ where: { tenantId } }),
    ...TODOS_MODULOS.map((modulo) =>
      registro.tenantModulo.create({
        data: {
          tenantId,
          modulo,
          habilitado: desejados.includes(modulo),
        },
      }),
    ),
  ]);

  for (const dominio of tenant.dominios) {
    invalidarCacheTenant(dominio.host);
  }

  const atualizado = await registro.tenant.findUnique({
    where: { id: tenantId },
    include: { dominios: true, tema: true, modulos: true },
  });

  return response.json(comEstadoAcesso(atualizado));
}

const esquemaDominio = z.object({
  host: z.string().min(3).max(253),
  tipo: z.enum(["SUBDOMINIO", "PERSONALIZADO"]).default("PERSONALIZADO"),
  principal: z.boolean().default(false),
});

export async function adicionarDominio(request, response) {
  const validacao = esquemaDominio.safeParse(request.body);

  if (!validacao.success) {
    return responderErroValidacao(response, validacao.error);
  }

  const registro = await obterClienteRegistro();

  if (!registro) {
    return response.status(500).json({
      erro: "REGISTRO não configurado (REGISTRO_DATABASE_URL).",
    });
  }

  const tenantId = String(request.params.id);

  // Mesmo canônico da criação da clínica: aceita porta, esquema, barra
  // e maiúsculas (`marcella.localhost:8080`, `https://x.com.br/`) e guarda
  // só o hostname — senão o domínio fica inalcançável na resolução por
  // Host. Com tipo SUBDOMINIO e DOMINIO_BASE definido, só o rótulo
  // digitado é completado com o domínio base.
  const host = resolverHostDominio(
    validacao.data.host,
    validacao.data.tipo,
  );

  if (!validarHost(host)) {
    return response.status(400).json({
      erro: "Domínio inválido: informe só o endereço (ex.: clinica.exemplo.com.br ou marcella.localhost).",
    });
  }

  const dominio = await registro.dominio.create({
    data: { tenantId, ...validacao.data, host },
  }).catch(() => null);

  if (!dominio) {
    return response.status(400).json({
      erro: "Não foi possível adicionar o domínio (clínica inexistente ou domínio já em uso).",
    });
  }

  return response.status(201).json(dominio);
}

export async function removerDominio(request, response) {
  const registro = await obterClienteRegistro();

  if (!registro) {
    return response.status(500).json({
      erro: "REGISTRO não configurado (REGISTRO_DATABASE_URL).",
    });
  }

  const dominio = await registro.dominio.delete({
    where: { id: String(request.params.dominioId) },
  }).catch(() => null);

  if (!dominio) {
    return response.status(404).json({ erro: "Domínio não encontrado." });
  }

  invalidarCacheTenant(dominio.host);

  return response.status(204).send();
}

// ---------------------------------------------------------------------------
// Modelo da clínica (ConfiguracaoClinica do banco da clínica) e acesso
// (assinatura / vitalício, no REGISTRO). Só o painel do dono grava aqui:
// a rota PUT /api/configuracao-clinica da clínica responde 403.
// ---------------------------------------------------------------------------

const esquemaModeloClinica = z.object({
  modoClinica: z.enum(["HARMONIZACAO", "ODONTOLOGIA", "AMBOS"]),
  nomeSistema: z.string().min(2).max(80).optional(),
  // Identidade real p/ documentos (varredura 8): opcionais, vazio limpa.
  nomeClinica: z.string().max(120).nullable().optional(),
  endereco: z.string().max(200).nullable().optional(),
  telefone: z.string().max(40).nullable().optional(),
  cnpj: z.string().max(30).nullable().optional(),
  cidade: z.string().max(80).nullable().optional(),
  estado: z.string().max(2).nullable().optional(),
});

export async function obterConfiguracaoTenant(request, response) {
  const registro = await obterClienteRegistro();

  if (!registro) {
    return response.status(500).json({
      erro: "REGISTRO não configurado (REGISTRO_DATABASE_URL).",
    });
  }

  const tenant = await buscarTenantRegistro(registro, request.params.id);

  if (!tenant) {
    return response.status(404).json({ erro: "Clínica não encontrada." });
  }

  try {
    const clienteClinica = obterClientePrisma(tenant);
    const configuracao = await obterOuCriarConfiguracao(clienteClinica);

    return response.json({ configuracao });
  } catch (error) {
    console.error("Falha ao ler configuração da clínica:", error);

    return response.status(500).json({
      erro: "Não foi possível acessar o banco da clínica.",
    });
  }
}

export async function atualizarConfiguracaoTenant(request, response) {
  const validacao = esquemaModeloClinica.safeParse(request.body);

  if (!validacao.success) {
    return responderErroValidacao(response, validacao.error);
  }

  const registro = await obterClienteRegistro();

  if (!registro) {
    return response.status(500).json({
      erro: "REGISTRO não configurado (REGISTRO_DATABASE_URL).",
    });
  }

  const tenant = await buscarTenantRegistro(registro, request.params.id);

  if (!tenant) {
    return response.status(404).json({ erro: "Clínica não encontrada." });
  }

  try {
    const clienteClinica = obterClientePrisma(tenant);
    const configuracao = await atualizarConfiguracaoClinica(
      clienteClinica,
      validacao.data,
    );

    invalidarCacheDominios(tenant);

    return response.json({
      mensagem: "Modelo da clínica atualizado com sucesso.",
      configuracao,
    });
  } catch (error) {
    console.error("Falha ao atualizar modelo da clínica:", error);

    if (error.message === "MODO_CLINICA_INVALIDO") {
      return response.status(400).json({ erro: "Modo da clínica inválido." });
    }

    if (error.message === "NOME_SISTEMA_INVALIDO") {
      return response.status(400).json({
        erro: "O nome do sistema deve possuir pelo menos 2 caracteres.",
      });
    }

    if (error.message === "NOME_SISTEMA_LONGO") {
      return response.status(400).json({
        erro: "O nome do sistema deve possuir no máximo 80 caracteres.",
      });
    }

    return response.status(500).json({
      erro: "Não foi possível atualizar o modelo da clínica.",
    });
  }
}

const esquemaAcesso = z.object({
  modeloAcesso: z.enum(["ASSINATURA", "VITALICIO"]),
  // Datas no formato YYYY-MM-DD (input date) ou ISO; null = sem período.
  // ASSINATURA sem período válido deixa a clínica suspensa (regra única
  // em lib/acesso-tenant.js) — por isso as datas são opcionais aqui.
  assinaturaInicio: z.string().nullable().optional(),
  assinaturaFim: z.string().nullable().optional(),
});

function parseDataAcesso(valor) {
  if (valor === undefined || valor === null || String(valor).trim() === "") {
    return null;
  }

  const data = new Date(String(valor).trim());

  return Number.isNaN(data.getTime()) ? undefined : data;
}

export async function atualizarAcessoTenant(request, response) {
  const validacao = esquemaAcesso.safeParse(request.body);

  if (!validacao.success) {
    return responderErroValidacao(response, validacao.error);
  }

  const inicio = parseDataAcesso(validacao.data.assinaturaInicio);
  const fim = parseDataAcesso(validacao.data.assinaturaFim);

  if (inicio === undefined || fim === undefined) {
    return response.status(400).json({
      erro: "Datas da assinatura inválidas.",
    });
  }

  if (inicio && fim && fim <= inicio) {
    return response.status(400).json({
      erro: "A data de fim da assinatura precisa ser depois do início.",
    });
  }

  const registro = await obterClienteRegistro();

  if (!registro) {
    return response.status(500).json({
      erro: "REGISTRO não configurado (REGISTRO_DATABASE_URL).",
    });
  }

  const tenant = await buscarTenantRegistro(registro, request.params.id);

  if (!tenant) {
    return response.status(404).json({ erro: "Clínica não encontrada." });
  }

  const atualizado = await registro.tenant.update({
    where: { id: tenant.id },
    data: {
      modeloAcesso: validacao.data.modeloAcesso,
      assinaturaInicio: inicio,
      assinaturaFim: fim,
    },
    include: { dominios: true, tema: true, modulos: true },
  }).catch(() => null);

  if (!atualizado) {
    return response.status(404).json({ erro: "Clínica não encontrada." });
  }

  // O cache de resolução por host guarda a linha do tenant (inclusive
  // modelo de acesso e período): invalida para o bloqueio valer na hora.
  invalidarCacheDominios(atualizado);

  return response.json(comEstadoAcesso(atualizado));
}

export async function executarMigrations(request, response) {
  try {
    const relatorio = await executarMigrationsTodosTenants();

    return response.json({ relatorio });
  } catch (error) {
    console.error("Falha no runner de migrations:", error);

    return response.status(500).json({
      erro: error.message || "Não foi possível executar as migrations.",
    });
  }
}

// ---------------------------------------------------------------------------
// Backup da clínica no Google Drive (pasta individual por clínica,
// gerada pelo script diário da VPS). Só o dono consulta e restaura;
// a clínica não vê esta opção.
// ---------------------------------------------------------------------------

export async function obterBackupTenant(request, response) {
  const registro = await obterClienteRegistro();

  if (!registro) {
    return response.status(500).json({
      erro: "REGISTRO não configurado (REGISTRO_DATABASE_URL).",
    });
  }

  const tenant = await buscarTenantRegistro(registro, request.params.id);

  if (!tenant) {
    return response.status(404).json({ erro: "Clínica não encontrada." });
  }

  try {
    const ultimoBackup = await obterUltimoBackup(tenant);
    return response.json({ ultimoBackup });
  } catch (error) {
    if (error.codigo === "BACKUP_NAO_ENCONTRADO") {
      return response.json({ ultimoBackup: null });
    }
    return response.status(error.statusCode || 500).json({
      erro: error.message || "Não foi possível consultar o backup no Drive.",
    });
  }
}

const esquemaRestaurarBackup = z.object({
  confirmacaoNome: z.string().min(1, "Digite o nome da clínica para confirmar."),
});

export async function restaurarBackupTenant(request, response) {
  const validacao = esquemaRestaurarBackup.safeParse(request.body);

  if (!validacao.success) {
    return responderErroValidacao(response, validacao.error);
  }

  const registro = await obterClienteRegistro();

  if (!registro) {
    return response.status(500).json({
      erro: "REGISTRO não configurado (REGISTRO_DATABASE_URL).",
    });
  }

  const tenant = await buscarTenantRegistro(registro, request.params.id);

  if (!tenant) {
    return response.status(404).json({ erro: "Clínica não encontrada." });
  }

  try {
    const resultado = await restaurarUltimoBackup(tenant, {
      confirmacaoNome: validacao.data.confirmacaoNome,
      usuarioEmail: request.usuarioPainel?.email,
    });
    return response.json(resultado);
  } catch (error) {
    return response.status(error.statusCode || 500).json({
      erro: error.message || "Não foi possível restaurar o backup.",
    });
  }
}

// ---------------------------------------------------------------------------
// Atualização da base da clínica (migrations pendentes no banco dela).
// O código é um só para todas; o que é por base é a estrutura do banco.
// Só o dono consulta e atualiza; a clínica não vê esta opção.
// ---------------------------------------------------------------------------

export async function obterEstadoBaseTenant(request, response) {
  const registro = await obterClienteRegistro();

  if (!registro) {
    return response.status(500).json({
      erro: "REGISTRO não configurado (REGISTRO_DATABASE_URL).",
    });
  }

  const tenant = await buscarTenantRegistro(registro, request.params.id);

  if (!tenant) {
    return response.status(404).json({ erro: "Clínica não encontrada." });
  }

  try {
    const estado = await estadoAtualizacaoBase(tenant);
    return response.json({ estado });
  } catch (error) {
    return response.status(error.statusCode || 500).json({
      erro: error.message || "Não foi possível consultar o estado da base.",
    });
  }
}

export async function atualizarBaseTenant(request, response) {
  const registro = await obterClienteRegistro();

  if (!registro) {
    return response.status(500).json({
      erro: "REGISTRO não configurado (REGISTRO_DATABASE_URL).",
    });
  }

  const tenant = await buscarTenantRegistro(registro, request.params.id);

  if (!tenant) {
    return response.status(404).json({ erro: "Clínica não encontrada." });
  }

  try {
    const resultado = await atualizarBaseClinica(tenant, {
      usuarioEmail: request.usuarioPainel?.email,
    });
    return response.json(resultado);
  } catch (error) {
    return response.status(error.statusCode || 500).json({
      erro: error.message || "Não foi possível atualizar a base.",
      backupSeguranca: error.backupSeguranca || null,
    });
  }
}

export async function atualizarTodasBasesPainel(request, response) {
  try {
    const resultados = await atualizarTodasBases({
      usuarioEmail: request.usuarioPainel?.email,
    });
    return response.json({ resultados });
  } catch (error) {
    return response.status(error.statusCode || 500).json({
      erro: error.message || "Não foi possível atualizar as bases.",
    });
  }
}

// ---------------------------------------------------------------------------
// Exclusão definitiva da clínica (banco + arquivos + registro), com
// backup de segurança automático antes e confirmação pelo nome exato.
// Só o dono exclui; a clínica não vê esta opção.
// ---------------------------------------------------------------------------

const esquemaExcluirClinica = z.object({
  confirmacaoNome: z.string().min(1, "Digite o nome da clínica para confirmar."),
});

export async function excluirTenant(request, response) {
  const validacao = esquemaExcluirClinica.safeParse(request.body);

  if (!validacao.success) {
    return responderErroValidacao(response, validacao.error);
  }

  const registro = await obterClienteRegistro();

  if (!registro) {
    return response.status(500).json({
      erro: "REGISTRO não configurado (REGISTRO_DATABASE_URL).",
    });
  }

  const tenant = await buscarTenantRegistro(registro, request.params.id);

  if (!tenant) {
    return response.status(404).json({ erro: "Clínica não encontrada." });
  }

  try {
    const resultado = await excluirClinica(tenant, {
      confirmacaoNome: validacao.data.confirmacaoNome,
      usuarioEmail: request.usuarioPainel?.email,
    });
    return response.json(resultado);
  } catch (error) {
    return response.status(error.statusCode || 500).json({
      erro: error.message || "Não foi possível excluir a clínica.",
      backupSeguranca: error.backupSeguranca || null,
      removido: error.removido || null,
    });
  }
}
