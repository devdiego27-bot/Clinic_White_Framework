// Varredura 13 — parte 3 (visual/duplicidades), adversarial sem banco.
// Cobre: saúde geral da anamnese entre áreas (sincroniza o alterado,
// criação em branco não apaga, finalizada diverge sinalizada),
// desconto de 100% (cortesia sem conta, orçamento e plano),
// zero/negativos, paciente duplicado por CPF com máscara e os
// contratos de editar-pago / item-consumido (comportamento completo
// já provado em varredura11-frente-a e financeiro-critico).

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  anexarDivergenciasSaudeGeral,
  divergenciasSaudeGeral,
  sincronizarSaudeGeralEntreAreas,
} from "../src/services/anamnese-saude-geral.service.js";
import {
  aprovarOrcamentoUnificado,
  aprovarPlanoLegadoUnificado,
  gerarParcelasReceber,
  totalOrcamentoCentavos,
} from "../src/services/orcamento-unificado.service.js";
import { pacientePareceDuplicado } from "../src/controllers/paciente.controller.js";

// ---------- anamnese: saúde geral entre áreas ----------

function clienteAnamneses({ harmonizacao = null, odontologica = null } = {}) {
  const estado = { harmonizacao, odontologica };
  const montar = (chave) => ({
    findFirst: async () => estado[chave],
    update: async ({ data }) => Object.assign(estado[chave], data),
  });
  return {
    estado,
    anamnese: montar("harmonizacao"),
    anamneseOdontologica: montar("odontologica"),
  };
}

const registroH = (extra = {}) => ({
  id: "anamnese-h",
  pacienteId: "pac-1",
  areaSistema: "HARMONIZACAO",
  status: "RASCUNHO",
  diabetes: false,
  hipertensao: false,
  alergias: false,
  medicamentosUso: null,
  ...extra,
});
const registroO = (extra = {}) => ({
  id: "anamnese-o",
  pacienteId: "pac-1",
  areaSistema: "ODONTOLOGIA",
  status: "RASCUNHO",
  diabetes: false,
  hipertensao: false,
  possuiAlergias: false,
  medicamentosUso: null,
  ...extra,
});

test("anamnese: salvar na Harmonização sincroniza campo alterado no rascunho da Odontologia (alergias -> possuiAlergias)", async () => {
  const cliente = clienteAnamneses({ odontologica: registroO() });
  const resultado = await sincronizarSaudeGeralEntreAreas({
    cliente,
    pacienteId: "pac-1",
    areaOrigem: "HARMONIZACAO",
    registroAnterior: registroH(),
    registroAtual: registroH({ diabetes: true, alergias: true, medicamentosUso: "Losartana" }),
  });
  assert.equal(resultado.sincronizada, true);
  assert.equal(cliente.estado.odontologica.diabetes, true);
  assert.equal(cliente.estado.odontologica.possuiAlergias, true);
  assert.equal(cliente.estado.odontologica.medicamentosUso, "Losartana");
  assert.deepEqual(resultado.divergencias, []);
});

test("anamnese: corrigir sim->não na edição propaga; campo não alterado divergente continua sinalizado", async () => {
  const cliente = clienteAnamneses({
    harmonizacao: registroH({ diabetes: true, hipertensao: true }),
  });
  const resultado = await sincronizarSaudeGeralEntreAreas({
    cliente,
    pacienteId: "pac-1",
    areaOrigem: "ODONTOLOGIA",
    registroAnterior: registroO({ diabetes: true }),
    registroAtual: registroO({ diabetes: false }),
  });
  assert.equal(resultado.sincronizada, true);
  assert.equal(cliente.estado.harmonizacao.diabetes, false);
  // Hipertensão não foi alterada nesta gravação: não sobrescreve em
  // silêncio, volta como divergência explícita.
  assert.equal(cliente.estado.harmonizacao.hipertensao, true);
  assert.deepEqual(
    resultado.divergencias.map((item) => item.campo),
    ["hipertensao"],
  );
});

test("anamnese: criar em branco NÃO apaga a saúde geral da outra área", async () => {
  const cliente = clienteAnamneses({
    harmonizacao: registroH({ diabetes: true, medicamentosUso: "Metformina" }),
  });
  const resultado = await sincronizarSaudeGeralEntreAreas({
    cliente,
    pacienteId: "pac-1",
    areaOrigem: "ODONTOLOGIA",
    registroAnterior: null,
    registroAtual: registroO(),
  });
  assert.equal(resultado.sincronizada, false);
  assert.equal(cliente.estado.harmonizacao.diabetes, true);
  assert.equal(cliente.estado.harmonizacao.medicamentosUso, "Metformina");
  assert.deepEqual(
    resultado.divergencias.map((item) => item.campo).sort(),
    ["diabetes", "medicamentosUso"],
  );
});

test("anamnese: outra área finalizada nunca muda em silêncio — divergência sinalizada campo a campo", async () => {
  const cliente = clienteAnamneses({
    odontologica: registroO({ status: "FINALIZADA", diabetes: false }),
  });
  const resultado = await sincronizarSaudeGeralEntreAreas({
    cliente,
    pacienteId: "pac-1",
    areaOrigem: "HARMONIZACAO",
    registroAnterior: registroH(),
    registroAtual: registroH({ diabetes: true }),
  });
  assert.equal(resultado.sincronizada, false);
  assert.equal(resultado.motivo, "OUTRA_AREA_FINALIZADA");
  assert.equal(cliente.estado.odontologica.diabetes, false);
  assert.deepEqual(resultado.divergencias, [{
    campo: "diabetes",
    rotulo: "Diabetes",
    valorAtual: true,
    valorOutraArea: false,
    areaOutra: "ODONTOLOGIA",
  }]);
});

test("anamnese: listagem anexa divergências para a tela avisar ao abrir", async () => {
  const cliente = clienteAnamneses({
    odontologica: registroO({ hipertensao: true }),
  });
  const [registro] = await anexarDivergenciasSaudeGeral([registroH()], {
    cliente,
    pacienteId: "pac-1",
    areaAtual: "HARMONIZACAO",
  });
  assert.deepEqual(
    registro.divergenciasSaudeGeral.map((item) => item.campo),
    ["hipertensao"],
  );
  assert.deepEqual(
    divergenciasSaudeGeral("HARMONIZACAO", registroH(), registroO()),
    [],
  );
});

// ---------- desconto 100%, zero e negativos ----------

function clienteOrcamento({ desconto = 0, valorUnitario = 500 } = {}) {
  const estado = { contasCriadas: 0, orcamentoAtualizado: null };
  return {
    estado,
    orcamento: {
      findUnique: async () => ({
        id: "orc-1",
        pacienteId: "pac-1",
        areaSistema: "HARMONIZACAO",
        status: "RASCUNHO",
        titulo: "Tratamento",
        desconto,
        acrescimo: 0,
        parcelas: 1,
        formaPagamento: null,
        primeiroVencimento: new Date("2026-12-20T12:00:00Z"),
        itens: [{
          id: "item-1",
          procedimentoId: "proc-1",
          procedimento: "Botox",
          quantidade: 1,
          valorUnitario,
        }],
        paciente: { id: "pac-1", nome: "Paciente" },
      }),
      update: async ({ data }) => {
        estado.orcamentoAtualizado = data;
        return { id: "orc-1", ...data };
      },
    },
    formaPagamento: { findMany: async () => [] },
    producaoProfissional: { findMany: async () => [] },
    contaReceber: {
      findFirst: async () => null,
      findMany: async () => [],
      create: async () => {
        estado.contasCriadas += 1;
        throw new Error("cortesia não pode criar conta");
      },
    },
  };
}

test("desconto de 100%: orçamento aprova como cortesia, sem conta de R$ 0,00", async () => {
  const cliente = clienteOrcamento({ desconto: 500 });
  const resultado = await aprovarOrcamentoUnificado({
    cliente,
    orcamentoId: "orc-1",
  });
  assert.equal(resultado.cortesia, true);
  assert.equal(resultado.conta, null);
  assert.equal(cliente.estado.contasCriadas, 0);
  assert.equal(cliente.estado.orcamentoAtualizado.status, "APROVADO");
  assert.match(resultado.avisoCobrancaUnica, /cortesia/);
});

test("desconto de 100% no plano: não cobra a soma cheia dos itens", async () => {
  const estado = { contasCriadas: 0 };
  const plano = {
    id: "plano-1",
    areaSistema: "ODONTOLOGIA",
    status: "RASCUNHO",
    titulo: "Plano",
    desconto: 500,
    acrescimo: 0,
    valorTotal: 0,
    dataPlano: new Date("2026-12-15T12:00:00Z"),
    itens: [{
      id: "item-1",
      procedimentoId: "proc-1",
      procedimentoNome: "Clareamento",
      quantidade: 1,
      valorUnitario: 500,
      valorTotal: 500,
      status: "PENDENTE",
    }],
    prontuario: { pacienteId: "pac-1", paciente: { id: "pac-1", nome: "Paciente" } },
    profissionalResponsavel: null,
  };
  const cliente = {
    planoTratamentoOdontologico: {
      findUnique: async () => plano,
      update: async ({ data }) => ({ ...plano, ...data, itens: plano.itens }),
    },
    formaPagamento: { findMany: async () => [] },
    producaoProfissional: { findMany: async () => [] },
    contaReceber: {
      findFirst: async () => null,
      create: async () => {
        estado.contasCriadas += 1;
        throw new Error("cortesia não pode criar conta");
      },
    },
  };
  const resultado = await aprovarPlanoLegadoUnificado({
    cliente,
    planoId: "plano-1",
  });
  assert.equal(resultado.cortesia, true);
  assert.equal(resultado.conta, null);
  assert.equal(estado.contasCriadas, 0);
});

test("zero/negativos: desconto negativo, subtotal negativo e total negativo são erro claro; parcela zero não nasce", () => {
  const item = { procedimentoId: "p", procedimento: "X", quantidade: 1, valorUnitario: 100 };
  assert.equal(totalOrcamentoCentavos({ itens: [item], desconto: 100 }), 0);
  assert.throws(
    () => totalOrcamentoCentavos({ itens: [item], desconto: -10 }),
    (erro) => erro.codigo === "DESCONTO_OU_ACRESCIMO_NEGATIVO",
  );
  assert.throws(
    () => totalOrcamentoCentavos({ itens: [{ ...item, desconto: 150 }] }),
    (erro) => erro.codigo === "SUBTOTAL_NEGATIVO",
  );
  assert.throws(
    () => gerarParcelasReceber({
      valorTotalCentavos: 0,
      numeroParcelas: 1,
      primeiroVencimento: "2026-12-20",
    }),
    /muito baixo/,
  );
  assert.throws(
    () => gerarParcelasReceber({
      valorTotalCentavos: -100,
      numeroParcelas: 1,
      primeiroVencimento: "2026-12-20",
    }),
    /muito baixo/,
  );
});

// ---------- paciente duplicado ----------

test("paciente duplicado: mesmo CPF com e sem máscara é duplicado mesmo com nome/telefone diferentes", () => {
  assert.equal(
    pacientePareceDuplicado(
      { nome: "Maria Silva", cpf: "123.456.789-09", telefone: "61999990000" },
      { nome: "M. Silva", cpf: "12345678909", telefone: "61888880000" },
    ),
    true,
  );
  assert.equal(
    pacientePareceDuplicado(
      { nome: "Maria Silva", cpf: "123.456.789-09", telefone: "61999990000" },
      { nome: "Outra Pessoa", cpf: "98765432100", telefone: "61777770000" },
    ),
    false,
  );
});

// ---------- contratos já provados em comportamento ----------

test("editar pago: atualizar conta com pagamento ativo bloqueia antes de mexer em valor/parcelas", () => {
  const fonte = readFileSync(
    new URL("../src/controllers/financeiro.controller.js", import.meta.url),
    "utf8",
  );
  assert.match(fonte, /pagamentosAtivos >\s*0/);
  assert.match(
    fonte,
    /Não é possível alterar valor ou parcelas porque esta conta possui pagamentos ativos/,
  );
});

test("vincular item consumido: guarda de quantidade restante com 409 ITEM_VINCULADO_JA_CONSUMIDO", () => {
  const fonte = readFileSync(
    new URL("../src/services/producao-profissional.service.js", import.meta.url),
    "utf8",
  );
  assert.match(fonte, /vinculo\.quantidadeRestante < quantidade/);
  assert.match(fonte, /ITEM_VINCULADO_JA_CONSUMIDO/);
  // Comportamento completo: varredura11-frente-a
  // ("item já totalmente consumido não aceita novo vínculo").
});
