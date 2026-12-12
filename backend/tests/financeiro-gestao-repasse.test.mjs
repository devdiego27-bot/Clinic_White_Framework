import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import {
  calcularResumoContasPagarGestao,
  calcularResumoContasReceberGestao,
} from "../src/services/resumo-financeiro-gestao.service.js";
import { motivoExclusaoRepasse } from "../src/services/fechamento-repasse-profissional.service.js";

async function ler(caminho) {
  return readFile(new URL(caminho, import.meta.url), "utf8");
}

const contas = [
  {
    // Parcial com parcela vencida e parcela futura.
    status: "PARCIAL",
    valorTotal: 1000,
    pagamentos: [
      { valor: 300, estornado: false },
      { valor: 50, estornado: true },
    ],
    parcelas: [
      { valor: 500, valorPago: 300, status: "ATRASADA" },
      { valor: 500, valorPago: 0, status: "PENDENTE" },
    ],
  },
  {
    status: "PAGA",
    valorTotal: 200,
    pagamentos: [{ valor: 200, estornado: false }],
    parcelas: [{ valor: 200, valorPago: 200, status: "PAGA" }],
  },
  {
    // Cancelada depois de pagamento parcial: historico conta,
    // total/saldo/atraso nao.
    status: "CANCELADA",
    valorTotal: 400,
    pagamentos: [{ valor: 100, estornado: false }],
    parcelas: [{ valor: 400, valorPago: 100, status: "ATRASADA" }],
  },
];

test("resumo receber: cancelada fora do total/saldo/vencido, historico sem estorno", () => {
  const resumo = calcularResumoContasReceberGestao(contas);
  assert.equal(resumo.quantidade, 3);
  assert.equal(resumo.total, 1200);
  assert.equal(resumo.totalRecebido, 600);
  assert.equal(resumo.totalPendente, 700);
  // So a parcela vencida (500-300), nao a futura nem a cancelada.
  assert.equal(resumo.totalVencido, 200);
  assert.deepEqual(resumo.porStatus, {
    pendentes: 0,
    parciais: 1,
    pagas: 1,
    atrasadas: 0,
    canceladas: 1,
  });
});

test("resumo receber filtrando canceladas: total e o delas, saldo zero", () => {
  const resumo = calcularResumoContasReceberGestao([contas[2]], {
    filtroCanceladas: true,
  });
  assert.equal(resumo.total, 400);
  assert.equal(resumo.totalRecebido, 100);
  assert.equal(resumo.totalPendente, 0);
  assert.equal(resumo.totalVencido, 0);
});

test("resumo pagar: mesma regra, saldo conta a conta sem abater outra", () => {
  const resumo = calcularResumoContasPagarGestao([
    ...contas,
    {
      status: "PAGA",
      valorTotal: 100,
      pagamentos: [{ valor: 150, estornado: false }],
      parcelas: [{ valor: 100, valorPago: 150, status: "PAGA" }],
    },
  ]);
  assert.equal(resumo.valorTotal, 1300);
  assert.equal(resumo.valorPago, 750);
  assert.equal(resumo.saldoAberto, 700);
  assert.equal(resumo.valorAtrasado, 200);
});

const periodo = {
  inicio: new Date("2026-12-01T00:00:00.000Z"),
  fim: new Date("2026-12-31T23:59:59.999Z"),
};

test("motivo de exclusao do repasse item a item", () => {
  assert.equal(
    motivoExclusaoRepasse(
      { statusRepasse: "PREVISTO", contaReceber: null },
      periodo,
    ).codigo,
    "SEM_CONTA_RECEBER",
  );
  assert.equal(
    motivoExclusaoRepasse(
      {
        statusRepasse: "PREVISTO",
        contaReceber: {
          status: "PARCIAL",
          valorTotal: 1000,
          pagamentos: [
            { valor: 400, estornado: false },
            { valor: 600, estornado: true },
          ],
        },
      },
      periodo,
    ).codigo,
    "PACIENTE_NAO_QUITOU",
  );
  assert.equal(
    motivoExclusaoRepasse(
      {
        statusRepasse: "PREVISTO",
        contaReceber: {
          status: "PAGA",
          valorTotal: 1000,
          pagamentos: [{ valor: 1000, estornado: false }],
        },
      },
      periodo,
    ).codigo,
    "AGUARDANDO_LIBERACAO",
  );
  assert.equal(
    motivoExclusaoRepasse(
      {
        statusRepasse: "LIBERADO",
        liberadoEm: "2026-11-15T12:00:00.000Z",
        fechamentoRepasseId: null,
      },
      periodo,
    ).codigo,
    "LIBERADO_FORA_DO_PERIODO",
  );
  assert.equal(
    motivoExclusaoRepasse(
      { statusRepasse: "EM_FECHAMENTO", fechamentoRepasseId: "f1" },
      periodo,
    ).codigo,
    "JA_EM_FECHAMENTO",
  );
  assert.equal(
    motivoExclusaoRepasse({ statusRepasse: "CANCELADO" }, periodo).codigo,
    "CANCELADO",
  );
});

test("contratos: cards por aba, dialogo acima do modal e profissional ativo", async () => {
  const gestao = await ler(
    "../../frontend/src/pages/GestaoFinanceira/index.tsx",
  );
  assert.match(gestao, /abaAtiva === "CONTAS_RECEBER"/);
  assert.match(gestao, /resumoReceber\.totalRecebido/);
  assert.match(gestao, /aoAtualizarResumo=\{setResumoReceber\}/);

  const css = await ler(
    "../../frontend/src/pages/GestaoFinanceira/gestao-financeira.css",
  );
  assert.match(css, /\.swal2-container \{\s*z-index: 3000 !important;/);
  assert.match(css, /\.swal2-popup \{[^}]*opacity: 1 !important;/);

  const fechamento = await ler(
    "../../frontend/src/pages/PacienteDetalhes/FinanceiroPaciente/FechamentoProcedimentos/index.tsx",
  );
  assert.match(fechamento, /Profissional ativo \*/);
  assert.match(fechamento, /profissionalId:\s*formulario\.profissionalId/);
  // Modal fecha de verdade apos salvar (fecharModal era no-op).
  assert.match(fechamento, /setItemSelecionado\(null\);/);

  const service = await ler(
    "../src/services/fechamento-financeiro-procedimento.service.js",
  );
  assert.match(service, /profissionaisAtivos/);
  assert.match(service, /profissionalIdInformado:\s*dados\.profissionalId/);
  assert.match(service, /REPASSE_JA_LIBERADO_OUTRO_PROFISSIONAL/);

  const repasse = await ler(
    "../../frontend/src/pages/ProducaoRepasse/FechamentosRepasseAdmin.tsx",
  );
  assert.match(repasse, /Produções excluídas deste fechamento/);
  assert.match(repasse, /producao\.motivo/);
  assert.match(repasse, /Itens do fechamento/);
});
