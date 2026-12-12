// Varredura 2 (itens 1,2,3,6,7,8) — anamnese, aceite, recibo,
// plano/orçamento sem NaN, evolução sem cobrança duplicada e mapa
// só na harmonização. Cliente Prisma fake, sem banco.
import assert from "node:assert/strict";
import test from "node:test";

import { executarComContextoArea } from "../src/lib/contexto-area-requisicao.js";
import { finalizarAnamneseOdontologica } from "../src/services/anamnese-odontologica.service.js";
import { registrarAceitePlanoTratamentoOdontologico } from "../src/services/aceite-plano-tratamento-odontologico.service.js";
import { mapearPlanoLegado } from "../src/services/orcamento-unificado.service.js";
import {
  cancelarFinanceiroEProducaoHarmonizacao,
  registrarFinanceiroEProducaoHarmonizacao,
} from "../src/services/producao-profissional.service.js";

const naOdonto = (fn) => executarComContextoArea("ODONTOLOGIA", fn);

// ------------------------------------------------------------- anamnese
function clienteAnamneseOdonto(registro) {
  return {
    anamneseOdontologica: {
      findFirst: async () => registro,
      update: async ({ data }) => Object.assign(registro, data),
    },
  };
}

test("finalizar anamnese odonto salva campos atuais, finaliza e é idempotente", async () => {
  const registro = {
    id: "ana-1", status: "RASCUNHO", queixaPrincipal: null,
    paciente: { id: "pac-1", nome: "Paciente" }, versoes: [],
  };
  const cliente = clienteAnamneseOdonto(registro);
  const finalizada = await naOdonto(() =>
    finalizarAnamneseOdontologica({
      id: "ana-1",
      dados: { queixaPrincipal: "Dor no molar" },
      usuario: { id: "u1", nome: "Diego" },
      cliente,
    }));
  assert.equal(finalizada.status, "FINALIZADA");
  assert.equal(finalizada.queixaPrincipal, "Dor no molar");
  assert.ok(finalizada.finalizadaEm instanceof Date);
  assert.ok(finalizada.hashDocumento);
  const deNovo = await naOdonto(() =>
    finalizarAnamneseOdontologica({ id: "ana-1", cliente }));
  assert.equal(deNovo.status, "FINALIZADA");
  assert.equal(deNovo.hashDocumento, finalizada.hashDocumento);
});

test("finalizar anamnese odonto sem queixa principal lista o faltante", async () => {
  const registro = {
    id: "ana-2", status: "RASCUNHO", queixaPrincipal: "  ",
    paciente: { id: "pac-1" }, versoes: [],
  };
  await assert.rejects(
    naOdonto(() =>
      finalizarAnamneseOdontologica({
        id: "ana-2", cliente: clienteAnamneseOdonto(registro),
      })),
    (erro) =>
      erro.codigo === "ANAMNESE_INCOMPLETA"
      && erro.detalhes.faltantes.includes("queixa principal")
      && /queixa principal/.test(erro.message),
  );
  assert.equal(registro.status, "RASCUNHO");
});

// ---------------------------------------------------------------- aceite
function clientePlano(plano) {
  return {
    planoTratamentoOdontologico: {
      findFirst: async () => plano,
      update: async ({ data }) => Object.assign(plano, data),
    },
  };
}

test("aceite registra data/hora e repetir não duplica nem muda a data", async () => {
  const plano = {
    id: "plano-1", status: "RASCUNHO", titulo: "Plano",
    desconto: 0, acrescimo: 0, valorTotal: 150,
    aceitePacienteEm: null,
    prontuario: { pacienteId: "pac-1", paciente: { id: "pac-1", nome: "Paciente", cpf: "123" } },
    profissionalResponsavel: null,
    itens: [{ id: "item-1", ordem: 1, procedimentoNome: "Limpeza", quantidade: 1, valorUnitario: 150, valorTotal: 150, status: "PENDENTE" }],
  };
  const cliente = clientePlano(plano);
  const dados = { confirmado: true, nome: "Paciente", metodo: "CONFIRMACAO_PRESENCIAL" };
  const aceito = await naOdonto(() =>
    registrarAceitePlanoTratamentoOdontologico({
      pacienteId: "pac-1", planoId: "plano-1", dados,
      usuario: { id: "u1", nome: "Diego" }, cliente,
    }));
  assert.equal(aceito.status, "APROVADO");
  assert.ok(aceito.aceitePacienteEm instanceof Date);
  const dataOriginal = aceito.aceitePacienteEm;
  const repetido = await naOdonto(() =>
    registrarAceitePlanoTratamentoOdontologico({
      pacienteId: "pac-1", planoId: "plano-1", dados,
      usuario: { id: "u1", nome: "Diego" }, cliente,
    }));
  assert.equal(repetido.aceitePacienteEm, dataOriginal);
});

// ------------------------------------------------------------- NaN plano
test("plano legado mapeado tem subtotal, parcelas e valorParcela sem NaN", () => {
  const mapeado = mapearPlanoLegado({
    id: "plano-1", areaSistema: "ODONTOLOGIA", status: "APROVADO",
    titulo: "Plano", desconto: "0", acrescimo: null, valorTotal: "150.00",
    dataPlano: new Date(), validadeAte: null, aprovadoEm: null,
    prontuario: { pacienteId: "pac-1", paciente: { id: "pac-1", nome: "Paciente" } },
    profissionalResponsavelId: null, profissionalResponsavel: null,
    itens: [{
      id: "item-1", ordem: 1, procedimentoId: "proc-1",
      procedimentoNome: "Limpeza", descricao: null,
      quantidade: "1", valorUnitario: "150.00", status: "PENDENTE",
    }],
    contaReceberUnificada: null,
    createdAt: new Date(), updatedAt: new Date(),
  });
  assert.equal(mapeado.total, 150);
  assert.equal(mapeado.subtotal, 150);
  assert.equal(mapeado.parcelas, 1);
  assert.equal(mapeado.valorParcela, 150);
  assert.deepEqual(mapeado.pontosAplicacao, []);
  for (const valor of [mapeado.total, mapeado.subtotal, mapeado.valorParcela]) {
    assert.ok(Number.isFinite(valor));
  }
  // Valores quebrados/ausentes também não viram NaN.
  const quebrado = mapearPlanoLegado({
    id: "plano-2", areaSistema: "ODONTOLOGIA", status: "RASCUNHO",
    desconto: undefined, acrescimo: "abc", valorTotal: undefined,
    prontuario: { pacienteId: "pac-1", paciente: null },
    itens: [{ id: "i", quantidade: undefined, valorUnitario: undefined }],
  });
  assert.ok(Number.isFinite(quebrado.total));
  assert.ok(Number.isFinite(quebrado.valorParcela));
  assert.equal(quebrado.parcelas, 1);
});

// ------------------------------------------- evolução x orçamento aprovado
function cenarioEvolucao({ comOrcamento = true, quantidadeItem = 2 } = {}) {
  const estado = {
    contas: comOrcamento
      ? [{ id: "conta-orcamento", orcamentoId: "orc-1", status: "PENDENTE", valorTotal: 300 }]
      : [],
    producoes: [],
  };
  const cliente = {
    producaoProfissional: {
      findUnique: async ({ where }) =>
        estado.producoes.find(
          (p) => p.origemRegistroId === where.origem_origemRegistroId.origemRegistroId,
        ) || null,
      findMany: async () => estado.producoes.filter((p) => p.statusRepasse !== "CANCELADO"),
      create: async ({ data }) => {
        const producao = { id: `prod-${estado.producoes.length + 1}`, ...data };
        estado.producoes.push(producao);
        return producao;
      },
      update: async ({ where, data }) => {
        const producao = estado.producoes.find((p) => p.id === where.id);
        return Object.assign(producao, data);
      },
    },
    procedimento: {
      findFirst: async () => ({
        id: "proc-1", nome: "Botox", valorPadrao: 200,
        tipoRepasseProfissional: "NENHUM",
      }),
    },
    usuario: {
      findFirst: async () => ({ id: "prof-1", nome: "Marcella" }),
    },
    orcamento: {
      findMany: async () => (comOrcamento
        ? [{
            id: "orc-1", status: "APROVADO",
            contaReceber: estado.contas[0],
            itens: [{
              procedimentoId: "proc-1", procedimento: "Botox",
              quantidade: quantidadeItem, valorUnitario: 150,
            }],
          }]
        : []),
    },
    contaReceber: {
      create: async ({ data }) => {
        const conta = { id: `conta-${estado.contas.length + 1}`, ...data };
        estado.contas.push(conta);
        return conta;
      },
      update: async ({ where, data }) => {
        const conta = estado.contas.find((c) => c.id === where.id);
        return Object.assign(conta, data);
      },
    },
    parcelaReceber: { updateMany: async () => ({ count: 1 }) },
  };
  const evolucao = (id) => ({
    id, pacienteId: "pac-1", paciente: { nome: "Paciente" },
    procedimentoId: "proc-1", quantidadeRealizada: 1,
  });
  return { estado, cliente, evolucao };
}

test("evolução dentro do orçamento aprovado não gera conta nova (idempotente)", async () => {
  const { estado, cliente, evolucao } = cenarioEvolucao();
  const profissional = { id: "prof-1", nome: "Marcella" };

  const primeira = await registrarFinanceiroEProducaoHarmonizacao({
    cliente, evolucao: evolucao("evo-1"), profissional,
  });
  assert.equal(primeira.contaReutilizada, true);
  assert.equal(primeira.orcamentoVinculadoId, "orc-1");
  assert.equal(primeira.contaReceberId, "conta-orcamento");
  assert.equal(primeira.valorCobrado, 150); // valor do orçamento, não tabela
  assert.equal(estado.contas.length, 1);

  // Repetir a mesma evolução não duplica produção nem conta.
  const repetida = await registrarFinanceiroEProducaoHarmonizacao({
    cliente, evolucao: evolucao("evo-1"), profissional,
  });
  assert.equal(repetida.idempotente, true);
  assert.equal(estado.producoes.length, 1);
  assert.equal(estado.contas.length, 1);

  // Segunda sessão ainda dentro da quantidade do item (2): mesma conta.
  const segunda = await registrarFinanceiroEProducaoHarmonizacao({
    cliente, evolucao: evolucao("evo-2"), profissional,
  });
  assert.equal(segunda.contaReutilizada, true);
  assert.equal(estado.contas.length, 1);

  // Terceira sessão além do orçamento: aí sim gera conta nova.
  const terceira = await registrarFinanceiroEProducaoHarmonizacao({
    cliente, evolucao: evolucao("evo-3"), profissional,
  });
  assert.equal(terceira.contaReutilizada, false);
  assert.equal(estado.contas.length, 2);
});

test("cancelar evolução vinculada não cancela a conta do orçamento", async () => {
  const { estado, cliente, evolucao } = cenarioEvolucao();
  await registrarFinanceiroEProducaoHarmonizacao({
    cliente, evolucao: evolucao("evo-1"),
    profissional: { id: "prof-1", nome: "Marcella" },
  });
  // findUnique do cancelamento inclui conta com pagamentos.
  const original = cliente.producaoProfissional.findUnique;
  cliente.producaoProfissional.findUnique = async (args) => {
    const producao = await original(args);
    return producao
      ? { ...producao, contaReceber: { ...estado.contas[0], pagamentos: [] } }
      : null;
  };
  await cancelarFinanceiroEProducaoHarmonizacao({
    cliente, evolucaoId: "evo-1", motivo: "Registro duplicado",
  });
  assert.equal(estado.contas[0].status, "PENDENTE");
  assert.equal(estado.producoes[0].statusRepasse, "CANCELADO");
});

test("evolução sem orçamento aprovado gera a conta dela uma única vez", async () => {
  const { estado, cliente, evolucao } = cenarioEvolucao({ comOrcamento: false });
  const profissional = { id: "prof-1", nome: "Marcella" };
  const primeira = await registrarFinanceiroEProducaoHarmonizacao({
    cliente, evolucao: evolucao("evo-1"), profissional,
  });
  assert.equal(primeira.contaReutilizada, false);
  assert.equal(estado.contas.length, 1);
  await registrarFinanceiroEProducaoHarmonizacao({
    cliente, evolucao: evolucao("evo-1"), profissional,
  });
  assert.equal(estado.contas.length, 1);
  assert.equal(estado.producoes.length, 1);
});
