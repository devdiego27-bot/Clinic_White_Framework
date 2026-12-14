// Varredura 9 — Frente A: evolução/plano Odontologia, baixa
// automática ficha x pontos e auditoria do recibo.
// Cada teste aqui teria pego o defeito correspondente:
// 1) enum de produção sem ODONTOLOGIA_EVOLUCAO (finalizar Odonto
//    morria com erro genérico; fake sem enum não pegava);
// 2) plano de paciente sem prontuário odontológico (404 em
//    planos/opções -> "nenhum profissional ativo" + salvar mudo);
// 3) baixa somando ficha 2 + pontos 2 da mesma aplicação (= 4);
// 4) documento do recibo auditado a cada clique de baixar PDF.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { Prisma } from "@prisma/client";

import { executarComContextoArea } from "../src/lib/contexto-area-requisicao.js";
import {
  consumirEstoqueDoProcedimento,
  estornarEstoqueDoProcedimento,
} from "../src/services/consumo-procedimento.service.js";
import {
  listarOpcoesPlanoTratamentoOdontologico,
  listarPlanosTratamentoOdontologico,
  atualizarPlanoTratamentoOdontologico,
} from "../src/services/plano-tratamento-odontologico.service.js";
import { origemEvolucaoArea } from "../src/services/producao-profissional.service.js";
import { deveAuditarOperacaoGeral } from "../src/middlewares/auditoria-geral.middleware.js";

const ler = (caminho) => readFile(new URL(caminho, import.meta.url), "utf8");

test("enum OrigemProducaoProfissional contém toda origem que o código grava", async () => {
  const schema = await ler("../prisma/schema.prisma");
  const bloco = schema.match(/enum OrigemProducaoProfissional \{([^}]+)\}/);
  assert.ok(bloco, "enum OrigemProducaoProfissional não encontrado no schema");
  const valores = bloco[1].split(/\s+/).filter(Boolean);
  for (const area of ["ODONTOLOGIA", "HARMONIZACAO"]) {
    assert.ok(
      valores.includes(origemEvolucaoArea(area)),
      `origem ${origemEvolucaoArea(area)} gravada pelo código não existe no enum`,
    );
  }
  const migration = await ler(
    "../prisma/migrations/20261214_varredura9_evolucao_odonto_producao/migration.sql",
  );
  assert.match(migration, /ADD VALUE IF NOT EXISTS 'ODONTOLOGIA_EVOLUCAO'/);
});

// --- Baixa automática: ficha x pontos da mesma aplicação ---

function cenarioBaixa({ saldoInicial = "10" } = {}) {
  const estado = {
    saldo: new Prisma.Decimal(saldoInicial),
    consumos: [],
    vinculos: [],
    chamadas: [],
    estornos: [],
  };
  const cliente = {
    consumoEstoqueProcedimento: {
      findFirst: async ({ where, include }) => {
        const consumo = estado.consumos.find(
          (item) =>
            item.areaSistema === where.areaSistema &&
            item.origemTipo === where.origemTipo &&
            item.origemRegistroId === where.origemRegistroId,
        );
        if (!consumo) return null;
        return {
          ...consumo,
          construtorIaConsumoEstoqueProcedimentoMovimentacaoConsumoEstoqueProcedimentoId:
            include
              ? estado.vinculos
                  .filter((v) => v.consumoEstoqueProcedimentoId === consumo.id)
                  .map((vinculo) => ({
                  ...vinculo,
                  movimentacaoEstoque: {
                    id: vinculo.movimentacaoEstoqueId,
                    produtoId: vinculo.produtoId,
                    tipoMovimentacao: "CONSUMO",
                    areaSistema: where.areaSistema,
                  },
                }))
              : [],
        };
      },
      create: async ({ data }) => {
        const item = { id: `c${estado.consumos.length + 1}`, ...data };
        estado.consumos.push(item);
        return item;
      },
      update: async ({ where, data }) =>
        Object.assign(estado.consumos.find((item) => item.id === where.id), data),
    },
    procedimento: {
      findFirst: async ({ where }) => ({
        id: where.id,
        nome: "Aplicação",
        construtorIaProcedimentoInsumoProcedimentoId: [
          {
            produtoId: "toxina",
            quantidadePrevista: new Prisma.Decimal("2.000"),
            produto: { nome: "Toxina" },
          },
        ],
      }),
    },
    produtoEstoque: {
      findFirst: async () => ({ saldoAtual: estado.saldo }),
    },
    consumoEstoqueProcedimentoMovimentacao: {
      create: async ({ data }) => {
        const chamada = estado.chamadas.at(-1);
        estado.vinculos.push({ ...data, produtoId: chamada.produtoId });
        return data;
      },
    },
  };
  const registrarConsumo = async ({ entrada }) => {
    if (entrada.quantidade.greaterThan(estado.saldo)) {
      const erro = new Error("Estoque insuficiente.");
      erro.codigo = "estoque_insuficiente";
      throw erro;
    }
    estado.saldo = estado.saldo.minus(entrada.quantidade);
    estado.chamadas.push({
      produtoId: entrada.produtoId,
      quantidade: entrada.quantidade.toFixed(3),
    });
    return { movimentacao: { id: `m${estado.chamadas.length}` } };
  };
  const estornarMovimentacao = async ({ entrada }) => {
    estado.estornos.push(entrada.movimentacaoId);
    const chamada = estado.chamadas[Number(entrada.movimentacaoId.slice(1)) - 1];
    estado.saldo = estado.saldo.plus(chamada.quantidade);
    return { movimentacao: { id: `e-${entrada.movimentacaoId}` } };
  };
  return { estado, cliente, registrarConsumo, estornarMovimentacao };
}

const entradaBaixa = (fake, origemRegistroId, extra = {}) => ({
  cliente: fake.cliente,
  areaSistema: "HARMONIZACAO",
  usuario: { id: "u1" },
  procedimentoId: "proc-1",
  quantidadeRealizada: 1,
  origemTipo: "HARMONIZACAO_EVOLUCAO",
  origemRegistroId,
  pacienteId: "pac-1",
  registrarConsumo: fake.registrarConsumo,
  ...extra,
});

test("baixa: ficha 2 + pontos 2 da mesma aplicação baixa 2 (10→8→6, sem ajuste manual)", async () => {
  const fake = cenarioBaixa();
  const detalhado = [
    { produtoId: "toxina", produtoNome: "Toxina", quantidade: "2.000" },
  ];
  const primeira = await consumirEstoqueDoProcedimento(
    entradaBaixa(fake, "ev-1", { consumosDetalhados: detalhado }),
  );
  assert.equal(primeira.idempotente, false);
  assert.deepEqual(fake.estado.chamadas, [
    { produtoId: "toxina", quantidade: "2.000" },
  ]);
  assert.equal(fake.estado.saldo.toFixed(3), "8.000");

  // Mesmo lançamento repetido: idempotente, não baixa de novo.
  const repetida = await consumirEstoqueDoProcedimento(
    entradaBaixa(fake, "ev-1", { consumosDetalhados: detalhado }),
  );
  assert.equal(repetida.idempotente, true);
  assert.equal(fake.estado.saldo.toFixed(3), "8.000");

  // Lançamento novo: baixa de novo, uma vez.
  await consumirEstoqueDoProcedimento(
    entradaBaixa(fake, "ev-2", { consumosDetalhados: detalhado }),
  );
  assert.equal(fake.estado.saldo.toFixed(3), "6.000");
  assert.equal(fake.estado.chamadas.length, 2);

  // Cancelamento reverte a baixa do lançamento.
  const estorno = await estornarEstoqueDoProcedimento({
    cliente: fake.cliente,
    areaSistema: "HARMONIZACAO",
    usuario: { id: "u1" },
    origemTipo: "HARMONIZACAO_EVOLUCAO",
    origemRegistroId: "ev-2",
    estornarMovimentacao: fake.estornarMovimentacao,
  });
  assert.equal(estorno.idempotente, false);
  assert.equal(fake.estado.saldo.toFixed(3), "8.000");
});

test("baixa: pontos vencem a ficha (real menor/maior), ajuste da conferência manda, zero não baixa", async () => {
  const fake = cenarioBaixa();
  await consumirEstoqueDoProcedimento(
    entradaBaixa(fake, "ev-menor", {
      consumosDetalhados: [{ produtoId: "toxina", quantidade: "1.500" }],
    }),
  );
  assert.equal(fake.estado.chamadas.at(-1).quantidade, "1.500");

  await consumirEstoqueDoProcedimento(
    entradaBaixa(fake, "ev-maior", {
      consumosDetalhados: [{ produtoId: "toxina", quantidade: "3.000" }],
    }),
  );
  assert.equal(fake.estado.chamadas.at(-1).quantidade, "3.000");

  // Conferência editada pelo usuário é o total final.
  await consumirEstoqueDoProcedimento(
    entradaBaixa(fake, "ev-ajuste", {
      consumosDetalhados: [{ produtoId: "toxina", quantidade: "2.000" }],
      quantidadesAjustadas: [{ produtoId: "toxina", quantidade: 4 }],
    }),
  );
  assert.equal(fake.estado.chamadas.at(-1).quantidade, "4.000");

  const antes = fake.estado.chamadas.length;
  const zero = await consumirEstoqueDoProcedimento(
    entradaBaixa(fake, "ev-zero", {
      consumosDetalhados: [{ produtoId: "toxina", quantidade: "2.000" }],
      quantidadesAjustadas: [{ produtoId: "toxina", quantidade: 0 }],
    }),
  );
  assert.equal(zero.movimentacoes.length, 0);
  assert.equal(fake.estado.chamadas.length, antes);
});

test("baixa: saldo insuficiente baixa parcial + pendência, sem travar a evolução", async () => {
  const fake = cenarioBaixa({ saldoInicial: "1" });
  const resultado = await consumirEstoqueDoProcedimento(
    entradaBaixa(fake, "ev-sem-saldo", {
      consumosDetalhados: [{ produtoId: "toxina", quantidade: "2.000" }],
    }),
  );
  assert.equal(resultado.idempotente, false);
  assert.equal(fake.estado.saldo.toFixed(3), "0.000");
  assert.equal(resultado.pendencias.length, 1);
  assert.equal(resultado.pendencias[0].quantidadeNecessaria, "2.000");
  assert.equal(resultado.pendencias[0].quantidadeBaixada, "1.000");
  assert.equal(resultado.pendencias[0].quantidadeFaltante, "1.000");
});

// --- Plano Odontologia sem prontuário prévio ---

function cenarioPlano() {
  const estado = { prontuarios: [], planos: [] };
  const cliente = {
    prontuarioOdontologico: {
      findFirst: async ({ where }) =>
        estado.prontuarios.find((p) => p.pacienteId === where.pacienteId) || null,
      create: async ({ data }) => {
        const item = { id: `pront-${estado.prontuarios.length + 1}`, ...data };
        estado.prontuarios.push(item);
        return item;
      },
    },
    paciente: {
      findFirst: async ({ where }) =>
        where.id === "pac-1" ? { id: "pac-1" } : null,
    },
    procedimento: { findMany: async () => [] },
    odontograma: { findMany: async () => [] },
    usuario: {
      findMany: async () => [
        {
          id: "dentista-1",
          nome: "Dra. Odonto",
          email: "dra@clinica.local",
          perfil: "PROFISSIONAL",
          profissao: "DENTISTA",
          ativo: true,
          acessoSistema: false,
          areasPermitidas: ["ODONTOLOGIA"],
          areaInicial: "ODONTOLOGIA",
        },
      ],
      findFirst: async ({ where }) =>
        where.id === "dentista-1"
          ? {
              id: "dentista-1",
              perfil: "PROFISSIONAL",
              profissao: "DENTISTA",
              ativo: true,
              acessoSistema: false,
              areasPermitidas: ["ODONTOLOGIA"],
            }
          : null,
    },
    planoTratamentoOdontologico: {
      findMany: async () => estado.planos,
      findFirst: async ({ where }) => {
        const plano = estado.planos.find((p) => p.id === where.id);
        return plano ? { ...plano, itens: plano.itens || [] } : null;
      },
      update: async ({ where, data }) =>
        Object.assign(estado.planos.find((p) => p.id === where.id), data),
    },
  };
  return { estado, cliente };
}

test("plano: paciente sem prontuário lista planos e opções com profissional ativo", async () => {
  const fake = cenarioPlano();
  await executarComContextoArea("ODONTOLOGIA", async () => {
    const planos = await listarPlanosTratamentoOdontologico({
      pacienteId: "pac-1",
      usuario: { id: "admin-1" },
      cliente: fake.cliente,
    });
    assert.deepEqual(planos, []);

    const opcoes = await listarOpcoesPlanoTratamentoOdontologico({
      pacienteId: "pac-1",
      usuario: { id: "admin-1" },
      cliente: fake.cliente,
    });
    assert.deepEqual(
      opcoes.profissionais.map((p) => p.id),
      ["dentista-1"],
    );
  });
  // Prontuário aberto uma única vez, reaproveitado nas duas chamadas.
  assert.equal(fake.estado.prontuarios.length, 1);
  assert.equal(fake.estado.prontuarios[0].areaSistema, "ODONTOLOGIA");
});

test("plano: paciente inexistente continua 404 claro", async () => {
  const fake = cenarioPlano();
  await executarComContextoArea("ODONTOLOGIA", async () => {
    await assert.rejects(
      listarOpcoesPlanoTratamentoOdontologico({
        pacienteId: "pac-inexistente",
        cliente: fake.cliente,
      }),
      (erro) => erro.codigo === "PACIENTE_NAO_ENCONTRADO" && erro.status === 404,
    );
  });
  assert.equal(fake.estado.prontuarios.length, 0);
});

test("plano: salvar alterações grava título/status/descrição e relê igual", async () => {
  const fake = cenarioPlano();
  fake.estado.planos.push({
    id: "plano-1",
    areaSistema: "ODONTOLOGIA",
    prontuarioId: "pront-1",
    titulo: "Original",
    status: "RASCUNHO",
    descricao: "antes",
    desconto: 0,
    acrescimo: 0,
    valorTotal: 0,
    aceitePacienteEm: null,
    itens: [],
  });
  await executarComContextoArea("ODONTOLOGIA", async () => {
    const atualizado = await atualizarPlanoTratamentoOdontologico({
      pacienteId: "pac-1",
      planoId: "plano-1",
      dados: {
        titulo: "Alterado",
        status: "EM_ANALISE",
        descricao: "depois",
        profissionalResponsavelId: "dentista-1",
      },
      usuario: { id: "admin-1" },
      cliente: fake.cliente,
    });
    assert.equal(atualizado.titulo, "Alterado");
    assert.equal(atualizado.status, "EM_ANALISE");
    assert.equal(atualizado.descricao, "depois");
    assert.equal(atualizado.profissionalResponsavelId, "dentista-1");
  });
});

// --- Auditoria do recibo: uma entrada por ação ---

test("auditoria: documento do recibo audita só na criação, idempotente suprime", async () => {
  const controller = await ler("../src/controllers/recibos-documentos.controller.js");
  assert.match(controller, /if \(resultado\.criado\) \{[\s\S]*registrarAuditoria/);
  assert.match(controller, /PREPARAR_DOCUMENTO/);
  assert.match(controller, /request\.auditoriaSuprimida = true/);

  const middleware = await ler("../src/middlewares/auditoria-geral.middleware.js");
  assert.match(middleware, /PREPARAR_DOCUMENTO", "preparou o documento de"/);

  const usuario = { id: "u1", nome: "Admin" };
  assert.equal(
    deveAuditarOperacaoGeral({ request: { usuario, auditoriaSuprimida: true }, statusCode: 200 }),
    false,
  );
  assert.equal(
    deveAuditarOperacaoGeral({
      request: { usuario, auditoriaExplicitaRegistrada: true },
      statusCode: 201,
    }),
    false,
  );
});

// --- Frontend mínimo do plano/conferência (regressão de texto) ---

test("frontend plano: novo plano confirma descarte e salvar nunca é mudo", async () => {
  const plano = await ler(
    "../../frontend/src/pages/PacienteDetalhes/OdontologiaPaciente/PlanoTratamentoOdontologico.tsx",
  );
  assert.match(plano, /async function iniciarNovoPlano\(\) \{\s*if \(!\(await confirmarDescartarAlteracoes\(\)\)\)/);
  assert.match(plano, /Descartar alterações não salvas\?/);
  assert.match(plano, /Nenhum plano está carregado para salvar/);
  assert.match(plano, /NÃO foram salvas/);
  assert.match(plano, /opcoes !== null &&\s*opcoes\.profissionais\.length === 0/);
});

test("frontend conferência: pontos substituem a ficha, sem somar", async () => {
  const prontuario = await ler(
    "../../frontend/src/pages/PacienteDetalhes/ProntuarioPaciente/index.tsx",
  );
  assert.match(prontuario, /quantidade real; ficha não soma/);
  assert.doesNotMatch(prontuario, /Ficha de insumos \+ pontos/);
});
