import test from "node:test";
import assert from "node:assert/strict";
import {
  readFile,
} from "node:fs/promises";

import {
  registrarProducaoOdontologiaPlanoItem,
} from "../src/services/producao-profissional.service.js";

import {
  garantirContaReceberPlanoOdontologico,
} from "../src/services/recebimento-producao.service.js";

import {
  sincronizarFechamentoRepassePorContaPagar,
} from "../src/services/sincronizacao-fechamento-repasse.service.js";

async function lerArquivo(
  caminho,
) {
  return readFile(
    new URL(
      caminho,
      import.meta.url,
    ),
    "utf8",
  );
}

function indiceObrigatorio(
  fonte,
  texto,
  descricao,
) {
  const indice =
    fonte.indexOf(
      texto,
    );

  assert.ok(
    indice >= 0,
    `${descricao} nao encontrado.`,
  );

  return indice;
}

/*
 * ==========================================================
 * 1. PRODUCAO ODONTOLOGICA
 * ==========================================================
 */

test(
  "producao odontologica e idempotente e incorpora custos profissionais",
  async () => {
    const estado = {
      producao:
        null,

      criacoes:
        0,

      custosVinculados:
        0,
    };

    const profissional = {
      id:
        "profissional-1",

      nome:
        "Profissional Teste",

      perfil:
        "PROFISSIONAL",

      ativo:
        true,
    };

    const item = {
      id:
        "item-1",

      status:
        "CONCLUIDO",

      concluidoEm:
        new Date(
          "2026-08-10T12:00:00.000Z",
        ),

      procedimentoId:
        "procedimento-1",

      procedimentoNome:
        "Procedimento Teste",

      profissionalResponsavelId:
        profissional.id,

      profissionalResponsavelNome:
        profissional.nome,

      contaReceber: {
        id:
          "conta-receber-1",
      },

      quantidade:
        1,

      valorUnitario:
        1000,

      desconto:
        0,

      acrescimo:
        0,

      valorTotal:
        1000,

      denteNumero:
        null,

      faceDentaria:
        null,

      procedimento: {
        id:
          "procedimento-1",

        nome:
          "Procedimento Teste",

        valorPadrao:
          1000,

        tipoRepasseProfissional:
          "PERCENTUAL",

        percentualRepasseProfissional:
          50,

        valorFixoRepasseProfissional:
          null,

        baseCalculoRepasseProfissional:
          "VALOR_COBRADO",
      },

      plano: {
        id:
          "plano-1",

        profissionalResponsavelId:
          profissional.id,

        profissionalResponsavel:
          profissional,

        prontuario: {
          paciente: {
            id:
              "paciente-1",

            nome:
              "Paciente Teste",
          },
        },
      },
    };

    const cliente = {
      planoTratamentoOdontologicoItem: {
        async findFirst() {
          return item;
        },
      },

      usuario: {
        async findFirst() {
          return profissional;
        },
      },

      custoProfissionalProcedimento: {
        async findMany() {
          return [
            {
              id:
                "custo-1",

              valor:
                100,
            },
          ];
        },

        async updateMany() {
          estado
            .custosVinculados +=
            1;

          return {
            count:
              1,
          };
        },
      },

      producaoProfissional: {
        async findUnique() {
          return estado.producao;
        },

        async create({
          data,
        }) {
          estado.criacoes +=
            1;

          estado.producao = {
            id:
              "producao-1",

            ...data,
          };

          return estado.producao;
        },
      },
    };

    const primeira =
      await registrarProducaoOdontologiaPlanoItem({
        cliente,

        pacienteId:
          "paciente-1",

        planoId:
          "plano-1",

        itemId:
          "item-1",
      });

    const segunda =
      await registrarProducaoOdontologiaPlanoItem({
        cliente,

        pacienteId:
          "paciente-1",

        planoId:
          "plano-1",

        itemId:
          "item-1",
      });

    assert.equal(
      estado.criacoes,
      1,
    );

    assert.equal(
      estado
        .custosVinculados,
      1,
    );

    assert.equal(
      primeira.id,
      segunda.id,
    );

    assert.equal(
      primeira
        .statusRepasse,
      "PREVISTO",
    );

    assert.equal(
      Number(
        primeira
          .valorRepasse,
      ),
      500,
    );

    assert.equal(
      Number(
        primeira
          .valorCustosProfissionais,
      ),
      100,
    );

    assert.equal(
      Number(
        primeira
          .valorRepasseLiquido,
      ),
      400,
    );
  },
);

/*
 * ==========================================================
 * 2. FLUXO FINANCEIRO INDIVIDUAL
 * ==========================================================
 */

test(
  "fluxo financeiro individual nao cria conta global duplicada do plano",
  async () => {
    const estado = {
      contasGlobaisCriadas:
        0,

      producoes: [
        {
          id:
            "producao-individual-1",

          origemRegistroId:
            "item-individual-1",

          contaReceberId:
            null,

          valorCobrado:
            800,
        },
      ],
    };

    const plano = {
      id:
        "plano-individual-1",

      titulo:
        "Plano Individual",

      valorTotal:
        800,

      concluidoEm:
        new Date(
          "2026-08-10T13:00:00.000Z",
        ),

      prontuario: {
        pacienteId:
          "paciente-individual-1",

        paciente: {
          id:
            "paciente-individual-1",

          nome:
            "Paciente Individual",
        },
      },

      itens: [
        {
          id:
            "item-individual-1",

          status:
            "CONCLUIDO",

          valorTotal:
            800,

          statusFechamentoFinanceiro:
            "FECHADO",

          contaReceber: {
            id:
              "conta-individual-1",
          },
        },
      ],
    };

    const cliente = {
      planoTratamentoOdontologico: {
        async findFirst() {
          return plano;
        },
      },

      producaoProfissional: {
        async findMany() {
          return estado
            .producoes
            .map(
              (
                item,
              ) => ({
                ...item,
              }),
            );
        },

        async updateMany({
          where,
          data,
        }) {
          let count =
            0;

          for (
            const producao
            of estado.producoes
          ) {
            if (
              producao
                .origemRegistroId ===
                where
                  .origemRegistroId &&
              producao
                .contaReceberId ===
                null
            ) {
              Object.assign(
                producao,
                data,
              );

              count +=
                1;
            }
          }

          return {
            count,
          };
        },
      },

      contaReceber: {
        async create() {
          estado
            .contasGlobaisCriadas +=
            1;

          throw new Error(
            "Conta global nao deveria ser criada.",
          );
        },

        async findUnique() {
          return null;
        },
      },
    };

    const resultado =
      await garantirContaReceberPlanoOdontologico({
        cliente,

        pacienteId:
          "paciente-individual-1",

        planoId:
          "plano-individual-1",
      });

    assert.equal(
      resultado.criada,
      false,
    );

    assert.equal(
      resultado.conta,
      null,
    );

    assert.equal(
      resultado.motivo,
      "FLUXO_FINANCEIRO_INDIVIDUAL",
    );

    assert.equal(
      estado
        .contasGlobaisCriadas,
      0,
    );

    assert.equal(
      estado
        .producoes[0]
        .contaReceberId,
      "conta-individual-1",
    );
  },
);

/*
 * ==========================================================
 * 3. GUARDA CLINICA X FINANCEIRO
 *
 * Correcao importante da V1:
 * o codigo de erro pertence a funcao auxiliar da guarda.
 * Dentro de concluirPlano verificamos somente:
 *
 * guarda ANTES do primeiro update clinico.
 * ==========================================================
 */

test(
  "conclusao clinica exige fechamento financeiro antes do primeiro update do item",
  async () => {
    const fonte =
      await lerArquivo(
        "../src/services/plano-tratamento-odontologico.service.js",
      );

    assert.match(
      fonte,
      /async function garantirFechamentoFinanceiroParaConclusao\s*\(/,
    );

    assert.match(
      fonte,
      /FECHAMENTO_FINANCEIRO_OBRIGATORIO_PARA_CONCLUSAO/,
    );

    const inicio =
      indiceObrigatorio(
        fonte,
        "export async function concluirPlanoTratamentoOdontologico",
        "Funcao concluirPlanoTratamentoOdontologico",
      );

    const fimEncontrado =
      fonte.indexOf(
        "export async function removerItemPlanoTratamentoOdontologico",
        inicio,
      );

    const fim =
      fimEncontrado >=
        0
        ? fimEncontrado
        : fonte.length;

    const concluir =
      fonte.slice(
        inicio,
        fim,
      );

    const indiceGuarda =
      indiceObrigatorio(
        concluir,
        "await garantirFechamentoFinanceiroParaConclusao({",
        "Guarda financeira do plano",
      );

    const indiceUpdateItem =
      indiceObrigatorio(
        concluir,
        ".planoTratamentoOdontologicoItem",
        "Primeiro acesso ao item para update",
      );

    assert.ok(
      indiceGuarda <
        indiceUpdateItem,
      "A guarda financeira deve executar antes do update clinico.",
    );

    assert.match(
      concluir,
      /PROTECAO_CONCLUSAO_PLANO/,
    );
  },
);

/*
 * ==========================================================
 * 4. LIBERACAO DE REPASSE
 * ==========================================================
 */

test(
  "liberacao de repasse exige quitacao e preserva atomicidade",
  async () => {
    const fonte =
      await lerArquivo(
        "../src/services/gestao-repasse-profissional.service.js",
      );

    assert.match(
      fonte,
      /PACIENTE_NAO_QUITOU/,
    );

    assert.match(
      fonte,
      /!contaEstaQuitada\s*\(/,
    );

    assert.match(
      fonte,
      /statusRepasse:\s*"PREVISTO"/,
    );

    assert.match(
      fonte,
      /statusRepasse:\s*"LIBERADO"/,
    );

    assert.match(
      fonte,
      /\.updateMany\s*\(/,
    );

    assert.match(
      fonte,
      /alteracao\.count\s*===\s*0/,
    );

    assert.match(
      fonte,
      /jaLiberada:\s*true/,
    );

    const indiceQuitacao =
      indiceObrigatorio(
        fonte,
        "!contaEstaQuitada(",
        "Validacao de quitacao",
      );

    const indiceUpdate =
      indiceObrigatorio(
        fonte,
        ".updateMany({",
        "Update atomico da liberacao",
      );

    assert.ok(
      indiceQuitacao <
        indiceUpdate,
      "Quitacao deve ser validada antes da liberacao.",
    );
  },
);

/*
 * ==========================================================
 * 5. FECHAMENTO POSITIVO
 * ==========================================================
 */

test(
  "fechamento positivo gera ContaPagar unica sem criar pagamento automatico",
  async () => {
    const fonte =
      await lerArquivo(
        "../src/services/fechamento-repasse-profissional.service.js",
      );

    assert.match(
      fonte,
      /statusProducaoFechamento/,
    );

    assert.match(
      fonte,
      /"EM_FECHAMENTO"/,
    );

    assert.match(
      fonte,
      /\.contaPagar\s*\.create\s*\(/,
    );

    assert.match(
      fonte,
      /origem:\s*"REPASSE_PROFISSIONAL"/,
    );

    assert.match(
      fonte,
      /numeroParcelas:\s*1/,
    );

    assert.match(
      fonte,
      /parcelas:\s*\{\s*create:/,
    );

    assert.doesNotMatch(
      fonte,
      /\.pagamentoPagar\s*\.create\s*\(/,
    );

    assert.match(
      fonte,
      /pagamentoCriado:\s*false/,
    );
  },
);

/*
 * ==========================================================
 * 6. SALDO NEGATIVO / COMPENSACAO
 * ==========================================================
 */

test(
  "saldo negativo e transportado e producao e compensada sem pagamento negativo",
  async () => {
    const fonte =
      await lerArquivo(
        "../src/services/fechamento-repasse-profissional.service.js",
      );

    assert.match(
      fonte,
      /Math\.max\s*\(\s*saldoFechamentoCentavos,\s*0/,
    );

    assert.match(
      fonte,
      /Math\.min\s*\(\s*saldoFechamentoCentavos,\s*0/,
    );

    assert.match(
      fonte,
      /"COMPENSADO"/,
    );

    assert.match(
      fonte,
      /geraContaPagar:\s*valorPagarCentavos\s*>\s*0/,
    );

    assert.match(
      fonte,
      /valorPagarCentavos\s*>\s*0\s*\?\s*"AGUARDANDO_PAGAMENTO"\s*:\s*"LIQUIDADO"/,
    );
  },
);

/*
 * ==========================================================
 * 7. CONCORRENCIA DO FECHAMENTO
 * ==========================================================
 */

test(
  "fechamento protege contra uso concorrente das mesmas producoes",
  async () => {
    const fonte =
      await lerArquivo(
        "../src/services/fechamento-repasse-profissional.service.js",
      );

    assert.match(
      fonte,
      /vinculacao\.count\s*!==/,
    );

    assert.match(
      fonte,
      /simulacao\s*\.quantidadeProducoes/,
    );

    assert.match(
      fonte,
      /CONCORRENCIA_FECHAMENTO_REPASSE/,
    );

    assert.match(
      fonte,
      /isolationLevel:\s*"Serializable"/,
    );
  },
);

/*
 * ==========================================================
 * 8. PAGAMENTO E ESTORNO DO REPASSE
 * ==========================================================
 */

test(
  "pagamento liquida repasse e estorno reabre fechamento e producoes",
  async () => {
    const dataPagamento =
      new Date(
        "2026-08-10T15:30:00.000Z",
      );

    const estado = {
      fechamento: {
        id:
          "fechamento-sync-1",

        numero:
          1,

        profissionalId:
          "profissional-sync-1",

        profissionalNome:
          "Profissional Sync",

        quantidadeProducoes:
          2,

        valorPagar:
          500,

        status:
          "AGUARDANDO_PAGAMENTO",

        liquidadoEm:
          null,

        contaPagarId:
          "conta-pagar-sync-1",
      },

      conta: {
        id:
          "conta-pagar-sync-1",

        descricao:
          "Repasse profissional",

        status:
          "PAGA",

        origem:
          "REPASSE_PROFISSIONAL",

        valorTotal:
          500,

        pagamentos: [
          {
            id:
              "pagamento-sync-1",

            valor:
              500,

            dataPagamento,

            estornado:
              false,
          },
        ],

        parcelas: [
          {
            id:
              "parcela-sync-1",

            numero:
              1,

            valor:
              500,

            valorPago:
              500,

            status:
              "PAGA",

            dataQuitacao:
              dataPagamento,
          },
        ],
      },

      producoes: [
        {
          id:
            "producao-sync-1",

          fechamentoRepasseId:
            "fechamento-sync-1",

          statusRepasse:
            "EM_FECHAMENTO",

          pagoEm:
            null,
        },

        {
          id:
            "producao-sync-2",

          fechamentoRepasseId:
            "fechamento-sync-1",

          statusRepasse:
            "EM_FECHAMENTO",

          pagoEm:
            null,
        },
      ],
    };

    const cliente = {
      fechamentoRepasseProfissional: {
        async findUnique() {
          return {
            ...estado
              .fechamento,
          };
        },

        async update({
          data,
        }) {
          Object.assign(
            estado.fechamento,
            data,
          );

          return estado
            .fechamento;
        },
      },

      contaPagar: {
        async findUnique() {
          return {
            ...estado.conta,

            pagamentos:
              estado
                .conta
                .pagamentos
                .map(
                  (
                    item,
                  ) => ({
                    ...item,
                  }),
                ),

            parcelas:
              estado
                .conta
                .parcelas
                .map(
                  (
                    item,
                  ) => ({
                    ...item,
                  }),
                ),
          };
        },

        async findFirst() {
          return this.findUnique();
        },
      },

      producaoProfissional: {
        async findMany() {
          return estado
            .producoes
            .map(
              (
                item,
              ) => ({
                ...item,
              }),
            );
        },

        async updateMany({
          where,
          data,
        }) {
          let count =
            0;

          for (
            const producao
            of estado.producoes
          ) {
            if (
              producao
                .fechamentoRepasseId ===
                where
                  .fechamentoRepasseId &&
              producao
                .statusRepasse ===
                where
                  .statusRepasse
            ) {
              Object.assign(
                producao,
                data,
              );

              count +=
                1;
            }
          }

          return {
            count,
          };
        },
      },

      pagamentoPagar: {
        async findFirst() {
          const pagamentosAtivos =
            estado
              .conta
              .pagamentos
              .filter(
                (
                  pagamento,
                ) =>
                  !pagamento.estornado,
              );

          if (
            pagamentosAtivos.length ===
            0
          ) {
            return null;
          }

          return {
            dataPagamento:
              pagamentosAtivos[0]
                .dataPagamento,
          };
        },
      },
    };

    const liquidado =
      await sincronizarFechamentoRepassePorContaPagar({
        cliente,

        contaPagarId:
          estado
            .conta
            .id,
      });

    assert.equal(
      liquidado
        .statusFechamento,
      "LIQUIDADO",
    );

    assert.equal(
      estado
        .fechamento
        .status,
      "LIQUIDADO",
    );

    assert.equal(
      estado
        .fechamento
        .liquidadoEm,
      dataPagamento,
    );

    assert.ok(
      estado
        .producoes
        .every(
          (
            producao,
          ) =>
            producao
              .statusRepasse ===
              "PAGO",
        ),
    );

    /*
     * Estado financeiro apos estorno.
     */
    estado
      .conta
      .pagamentos[0]
      .estornado =
      true;

    estado
      .conta
      .status =
      "PENDENTE";

    estado
      .conta
      .parcelas[0]
      .valorPago =
      0;

    estado
      .conta
      .parcelas[0]
      .status =
      "PENDENTE";

    estado
      .conta
      .parcelas[0]
      .dataQuitacao =
      null;

    const reaberto =
      await sincronizarFechamentoRepassePorContaPagar({
        cliente,

        contaPagarId:
          estado
            .conta
            .id,
      });

    assert.equal(
      reaberto
        .statusFechamento,
      "AGUARDANDO_PAGAMENTO",
    );

    assert.equal(
      estado
        .fechamento
        .status,
      "AGUARDANDO_PAGAMENTO",
    );

    assert.equal(
      estado
        .fechamento
        .liquidadoEm,
      null,
    );

    assert.ok(
      estado
        .producoes
        .every(
          (
            producao,
          ) =>
            producao
              .statusRepasse ===
              "EM_FECHAMENTO" &&
            producao
              .pagoEm ===
              null,
        ),
    );
  },
);

/*
 * ==========================================================
 * 9. UNICIDADE DA PRODUCAO
 * ==========================================================
 */

test(
  "schema preserva unicidade entre origem e origemRegistroId",
  async () => {
    const schema =
      await lerArquivo(
        "../prisma/schema.prisma",
      );

    assert.match(
      schema,
      /@@unique\(\[origem,\s*origemRegistroId\]\)/,
    );
  },
);