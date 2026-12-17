// Varredura 15 — frente 3 (auditoria): reversão de
// produção/repasse ao cancelar conta precisa ser nomeada e
// buscável. Na Demo a busca por módulo Produção/repasse retornava
// 0 e a tela mostrava só "cancelou a conta a receber" genérico:
// a entrada única mora no módulo da conta (CONTAS_RECEBER) e a
// descrição com "Produção/repasse" era reconstruída como genérica
// no frontend (teste frontend varredura15-parte3). Aqui: 1 entrada
// nomeando 450/180, filtro por módulo PRODUCAO_REPASSE encontra,
// busca por texto encontra, sem duplicar a de cancelamento.
import assert from "node:assert/strict";
import test from "node:test";

import {
  registroAuditoriaCorrespondeModulo,
  registroAuditoriaTemReversaoProducaoRepasse,
} from "../src/controllers/auditoria.controller.js";
import {
  deveAuditarOperacaoGeral,
  montarDescricaoAuditoriaGeral,
} from "../src/middlewares/auditoria-geral.middleware.js";
import { filtrarPorBuscaSemAcento } from "../src/utils/normalizacao-texto.js";

const corpoResposta = {
  id: "conta-1",
  descricao: "Procedimento",
  status: "CANCELADA",
  producoesRevertidas: {
    quantidade: 1,
    valorProducao: 450,
    valorRepasse: 180,
  },
};

function entradaCancelamento() {
  const montada = montarDescricaoAuditoriaGeral({
    caminho: "/api/contas-receber/conta-1/cancelar",
    metodo: "PATCH",
    usuarioNome: "Diego",
    corpoResposta,
    corpoRequisicao: { motivo: "Estorno do parcial" },
  });
  // Registro como gravado: módulo da conta, detalhe em dadosNovos.
  return {
    ...montada,
    dadosNovos: { ...montada.dadosResumo },
  };
}

test("auditoria varredura 15: uma entrada nomeia produção 450 e repasse 180 revertidos", () => {
  const entrada = entradaCancelamento();
  assert.equal(entrada.acao, "CANCELAR");
  assert.match(entrada.descricao, /cancelou conta a receber/);
  assert.match(entrada.descricao, /Produção\/repasse revertidos junto: 1/);
  assert.match(entrada.descricao, /450,00/);
  assert.match(entrada.descricao, /180,00/);
  assert.equal(entrada.dadosNovos.producoesRevertidas.quantidade, 1);
  assert.equal(entrada.dadosNovos.producoesRevertidas.valorProducao, 450);
  assert.equal(entrada.dadosNovos.producoesRevertidas.valorRepasse, 180);
  assert.equal(
    deveAuditarOperacaoGeral({
      request: { usuario: { nome: "Diego" } },
      statusCode: 200,
      corpoResposta,
    }),
    true,
  );
});

test("auditoria varredura 15/17: filtro específico isola — reversão fica em Contas receber, detalhe 450/180 preservado", () => {
  const entrada = entradaCancelamento();
  assert.equal(entrada.modulo, "CONTAS_RECEBER");
  assert.equal(registroAuditoriaTemReversaoProducaoRepasse(entrada), true);
  // Varredura 17 supersede a 15: filtro específico isola
  // exatamente o módulo; a reversão não vaza para Produção
  // repasse (achado médio da 17). Detalhe/busca 450/180 seguem.
  assert.equal(
    registroAuditoriaCorrespondeModulo(entrada, "PRODUCAO_REPASSE"),
    false,
  );
  // Continua no módulo dela e no pai FINANCEIRO, sem duplicar.
  assert.equal(
    registroAuditoriaCorrespondeModulo(entrada, "CONTAS_RECEBER"),
    true,
  );
  assert.equal(
    registroAuditoriaCorrespondeModulo(entrada, "FINANCEIRO"),
    true,
  );
  // Cancelamento sem reversão NÃO entra em Produção/repasse.
  const semReversao = {
    modulo: "CONTAS_RECEBER",
    descricao: "Diego cancelou conta a receber.",
    dadosNovos: {},
  };
  assert.equal(
    registroAuditoriaCorrespondeModulo(semReversao, "PRODUCAO_REPASSE"),
    false,
  );
  // Legado genérico sem rota: fica no pai FINANCEIRO, não vaza
  // para o específico Produção repasse (varredura 17).
  const legado = {
    modulo: "FINANCEIRO",
    descricao:
      "Diego cancelou conta a receber. Produção/repasse revertidos junto: 1 produção(ões) de R$ 450,00, repasse de R$ 180,00 cancelado(s) (fora dos totais).",
    dadosNovos: null,
  };
  assert.equal(
    registroAuditoriaCorrespondeModulo(legado, "PRODUCAO_REPASSE"),
    false,
  );
  assert.equal(
    registroAuditoriaCorrespondeModulo(legado, "FINANCEIRO"),
    true,
  );
});

test("auditoria varredura 15: busca por texto encontra a reversão (producao repasse, 450, 180)", () => {
  const entrada = {
    ...entradaCancelamento(),
    usuarioNome: "Diego",
    usuarioEmail: null,
    entidade: "conta a receber",
  };
  const campos = [
    "usuarioNome", "usuarioEmail", "descricao", "modulo", "acao", "entidade",
    (registro) => (registroAuditoriaTemReversaoProducaoRepasse(registro)
      ? `producao repasse revertidos ${JSON.stringify(
        registro.dadosNovos?.producoesRevertidas || {},
      )}`
      : ""),
  ];
  for (const busca of ["producao repasse", "Produção/repasse", "450", "180", "revertidos"]) {
    assert.equal(
      filtrarPorBuscaSemAcento([entrada], busca, campos).length,
      1,
      `busca "${busca}" deveria encontrar a entrada`,
    );
  }
});
