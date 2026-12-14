// Varredura 6 — escopo C (separação/padrões/contadores/diversos) +
// regressão adversarial das varreduras 1–5 no mesmo escopo:
// clínica só Odonto, só Harmonização, ambas, sem permissão da área,
// legado Ambas, contadores zerados, atraso virando mês, contas à mão.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import {
  comSeloEscopoArea,
  escopoVisivelNaArea,
  registroLegadoDeOutraArea,
  resolverEscopoArea,
} from "../src/lib/escopo-area.js";
import {
  escolherProfissionalPadrao,
  filtrarProfissionaisDaArea,
  profissionalPodeSerPadrao,
  resolverProfissionalEfetivo,
  validarProfissionalDaArea,
} from "../src/lib/profissionais-area.js";
import {
  auditoriaVisivelNaArea,
  modulosAuditoriaDaArea,
} from "../src/controllers/auditoria.controller.js";
import { ordenarContasPagar } from "../src/controllers/contas-pagar.controller.js";
import {
  calcularResumoContasPagarGestao,
  calcularResumoContasReceberGestao,
} from "../src/services/resumo-financeiro-gestao.service.js";
import { validarProfissionalOrcamento } from "../src/services/orcamento-unificado.service.js";

const ler = (caminho) => readFileSync(new URL(caminho, import.meta.url), "utf8");
const front = (caminho) => ler(`../../frontend/src/${caminho}`);

// ---------- Separação / legado Ambas (varreduras 1–6) ----------

test("escopo: só Odonto, só Harmonização, ambas e legado com selo", () => {
  assert.equal(escopoVisivelNaArea("ODONTOLOGIA", "ODONTOLOGIA"), true);
  assert.equal(escopoVisivelNaArea("ODONTOLOGIA", "HARMONIZACAO"), false);
  assert.equal(escopoVisivelNaArea("HARMONIZACAO", "ODONTOLOGIA"), false);
  assert.equal(escopoVisivelNaArea(null, "ODONTOLOGIA"), true);
  assert.equal(escopoVisivelNaArea(null, "HARMONIZACAO"), true);
  // Legado Ambas nunca fica sem selo.
  assert.equal(comSeloEscopoArea({ id: "1", areaSistema: null }, "HARMONIZACAO").areaSistemaRotulo, "Ambas");
  assert.equal(comSeloEscopoArea({ id: "2", areaSistema: "ODONTOLOGIA" }, "ODONTOLOGIA").areaSistemaRotulo, "Odontologia");
  // Vazio não vira Ambas; outra área é rejeitada.
  assert.equal(
    resolverEscopoArea({ entrada: {}, areaAtiva: "HARMONIZACAO", criacao: true }),
    "HARMONIZACAO",
  );
  assert.throws(
    () => resolverEscopoArea({ entrada: { areaSistema: "ODONTOLOGIA" }, areaAtiva: "HARMONIZACAO", criacao: true }),
    /outra|área/i,
  );
});

test("legado inequívoco de outra área não vaza; genérico continua Ambas", () => {
  assert.equal(
    registroLegadoDeOutraArea({ areaSistema: null, nome: "Receituário odontológico" }, "HARMONIZACAO"),
    true,
  );
  assert.equal(
    registroLegadoDeOutraArea({ areaSistema: null, nome: "Termo de toxina botulínica" }, "ODONTOLOGIA"),
    true,
  );
  assert.equal(
    registroLegadoDeOutraArea({ areaSistema: null, nome: "Fornecedor de materiais" }, "ODONTOLOGIA"),
    false,
  );
});

// ---------- Profissional padrão: nunca logado/demo/OUTRO ----------

const dentista = { id: "d1", nome: "Dra. Ana", perfil: "PROFISSIONAL", profissao: "DENTISTA", ativo: true, areasPermitidas: ["ODONTOLOGIA"] };
const harmonizador = { id: "h1", nome: "Dr. Bruno", perfil: "PROFISSIONAL", profissao: "HARMONIZADOR", ativo: true, areasPermitidas: ["HARMONIZACAO"] };
const demoOutro = { id: "x1", nome: "Demo", perfil: "ADMIN", profissao: "OUTRO", ativo: true, areasPermitidas: ["ODONTOLOGIA", "HARMONIZACAO"] };

test("padrão: logado clínico nunca; responsável/agendamento válido sim", () => {
  assert.equal(escolherProfissionalPadrao({ areaSistema: "ODONTOLOGIA", usuarioLogado: dentista }), null);
  assert.equal(
    escolherProfissionalPadrao({ areaSistema: "ODONTOLOGIA", usuarioLogado: dentista, responsavelPaciente: dentista }),
    dentista,
  );
  assert.equal(
    escolherProfissionalPadrao({ areaSistema: "HARMONIZACAO", responsavelPaciente: harmonizador, doAgendamento: harmonizador }),
    harmonizador,
  );
  // Responsável demo/OUTRO ou de outra área não vira padrão.
  assert.equal(escolherProfissionalPadrao({ areaSistema: "ODONTOLOGIA", responsavelPaciente: demoOutro }), null);
  assert.equal(escolherProfissionalPadrao({ areaSistema: "HARMONIZACAO", responsavelPaciente: dentista }), null);
  assert.equal(profissionalPodeSerPadrao(demoOutro, "ODONTOLOGIA"), false);
  // Sem permissão da área: fora do seletor, mesmo ADMIN.
  const adminSemArea = { ...demoOutro, profissao: "DENTISTA", areasPermitidas: ["HARMONIZACAO"] };
  assert.deepEqual(filtrarProfissionaisDaArea([dentista, adminSemArea], "ODONTOLOGIA"), [dentista]);
});

test("resolverProfissionalEfetivo: informado outra área 422; sem candidato null", async () => {
  const cliente = {
    usuario: { findFirst: async ({ where }) => [dentista, harmonizador].find((u) => u.id === where.id) || null },
    paciente: { findFirst: async () => ({ responsavelAtendimento: demoOutro }) },
  };
  await assert.rejects(
    () => validarProfissionalDaArea(cliente, "h1", "ODONTOLOGIA"),
    (erro) => erro.statusCode === 422,
  );
  assert.equal(
    await resolverProfissionalEfetivo(cliente, { areaSistema: "ODONTOLOGIA", pacienteId: "p1", usuarioLogado: dentista }),
    null,
  );
});

test("orçamento: vazio+logado = null; responsável válido entra; OUTRO não", async () => {
  const usuarios = { d1: dentista, x1: demoOutro, h1: harmonizador };
  const cliente = {
    usuario: { findFirst: async ({ where }) => usuarios[where.id] || null },
    paciente: { findFirst: async () => ({ responsavelAtendimentoId: "d1" }) },
    agendamento: { findFirst: async () => ({ profissionalId: "h1" }) },
  };
  assert.equal(await validarProfissionalOrcamento(cliente, "", { areaSistema: "ODONTOLOGIA" }), null);
  assert.deepEqual(
    await validarProfissionalOrcamento(cliente, "", { areaSistema: "ODONTOLOGIA", pacienteId: "p1" }),
    { id: "d1", nome: "Dra. Ana" },
  );
  const clienteOutro = { ...cliente, paciente: { findFirst: async () => ({ responsavelAtendimentoId: "x1" }) } };
  assert.equal(
    await validarProfissionalOrcamento(clienteOutro, "", { areaSistema: "ODONTOLOGIA", pacienteId: "p1" }),
    null,
  );
  await assert.rejects(
    () => validarProfissionalOrcamento(cliente, "h1", { areaSistema: "ODONTOLOGIA" }),
    (erro) => erro.statusCode === 422,
  );
});

// ---------- Auditoria por área ----------

test("auditoria: Harmonização sem Ortodontia/Laboratório; Odonto com ambos", () => {
  const harm = modulosAuditoriaDaArea("HARMONIZACAO");
  assert.equal(harm.includes("ORTODONTIA"), false);
  assert.equal(harm.includes("LABORATORIO_PROTESE"), false);
  const odonto = modulosAuditoriaDaArea("ODONTOLOGIA");
  assert.equal(odonto.includes("ORTODONTIA"), true);
  assert.equal(odonto.includes("LABORATORIO_PROTESE"), true);
  for (const modulo of ["ANAMNESES", "EVOLUCOES", "FOTOS", "WHATSAPP"]) {
    assert.equal(harm.includes(modulo), true, modulo);
  }
  assert.equal(auditoriaVisivelNaArea({ modulo: "ORTODONTIA", areaSistema: null }, "HARMONIZACAO"), false);
  assert.equal(auditoriaVisivelNaArea({ modulo: "AGENDA", areaSistema: "ODONTOLOGIA" }, "HARMONIZACAO"), false);
  assert.equal(auditoriaVisivelNaArea({ modulo: "AGENDA", areaSistema: null, dadosNovos: { areaSistema: "ODONTOLOGIA" } }, "HARMONIZACAO"), false);
});

// ---------- Contadores conferidos à mão ----------

test("resumo gestão: 4 pendentes + 5 atraso fecham; saldo/atraso à mão", () => {
  const contas = [
    ...Array.from({ length: 4 }, () => ({ status: "PENDENTE", valorTotal: 100, pagamentos: [], parcelas: [{ status: "PENDENTE", valor: 100, valorPago: 0 }] })),
    ...Array.from({ length: 5 }, () => ({ status: "ATRASADA", valorTotal: 200, pagamentos: [], parcelas: [{ status: "ATRASADA", valor: 200, valorPago: 50 }] })),
    { status: "PARCIAL", valorTotal: 300, pagamentos: [{ valor: 100 }], parcelas: [{ status: "PENDENTE", valor: 200, valorPago: 0 }] },
    { status: "PAGA", valorTotal: 400, pagamentos: [{ valor: 400 }], parcelas: [] },
    { status: "CANCELADA", valorTotal: 999, pagamentos: [{ valor: 10, estornado: true }], parcelas: [{ status: "ATRASADA", valor: 999, valorPago: 0 }] },
  ];
  const resumo = calcularResumoContasReceberGestao(contas);
  assert.equal(resumo.quantidade, 12);
  const somaStatus = Object.values(resumo.porStatus).reduce((a, b) => a + b, 0);
  assert.equal(somaStatus, resumo.quantidade);
  assert.equal(resumo.porStatus.pendentes, 4);
  assert.equal(resumo.porStatus.atrasadas, 5);
  // Saldo: 4×100 + 5×200 + 200 (parcial) + 0 paga; cancelada fora.
  assert.equal(resumo.totalPendente, 400 + 1000 + 200);
  // Atraso: só parcelas atrasadas não canceladas: 5×(200−50).
  assert.equal(resumo.totalVencido, 750);
  // Estornado fora do recebido: 100 parcial + 400 paga.
  assert.equal(resumo.totalRecebido, 500);
  assert.ok(resumo.definicoes.pendentes.includes("não inclui"));
  const pagar = calcularResumoContasPagarGestao(contas);
  assert.equal(pagar.saldoAberto, resumo.totalPendente);
  assert.equal(pagar.valorAtrasado, 750);
});

test("resumo zerado e atraso virando mês continua atraso", () => {
  const zero = calcularResumoContasPagarGestao([]);
  assert.equal(zero.quantidade, 0);
  assert.equal(zero.saldoAberto, 0);
  assert.equal(Object.values(zero.porStatus).reduce((a, b) => a + b, 0), 0);
  // Parcela vencida no mês anterior: status ATRASADA segue no resumo
  // do mês seguinte (sem corte de competência no saldo atual).
  const virada = calcularResumoContasPagarGestao([
    { status: "ATRASADA", valorTotal: 150, pagamentos: [], parcelas: [{ status: "ATRASADA", valor: 150, valorPago: 0 }] },
  ]);
  assert.equal(virada.valorAtrasado, 150);
  assert.equal(virada.porStatus.atrasadas, 1);
  assert.equal(virada.porStatus.pendentes, 0);
});

test("contas a pagar: abertas por vencimento, pagas/canceladas por último", () => {
  const conta = (id, status, vencimento) => ({
    id, status, competencia: "2026-12-01", createdAt: "2026-12-01",
    parcelas: vencimento ? [{ status: status === "PAGA" ? "PAGA" : "PENDENTE", vencimento }] : [],
  });
  const ordenadas = ordenarContasPagar([
    conta("paga", "PAGA", "2026-01-01"),
    conta("futura", "PENDENTE", "2027-02-01"),
    conta("cancelada", "CANCELADA", "2026-01-01"),
    conta("atrasada-antiga", "ATRASADA", "2026-11-05"),
    conta("aberta-proxima", "PENDENTE", "2026-12-20"),
  ]).map((c) => c.id);
  assert.deepEqual(ordenadas, ["atrasada-antiga", "aberta-proxima", "futura", "paga", "cancelada"]);
  assert.deepEqual(ordenarContasPagar([]), []);
});

// ---------- Estrutural frontend (padrões/selos/token) ----------

test("frontend: padrões neutros e selos nos dropdowns do escopo C", () => {
  const formas = front("pages/FormasPagamento/index.tsx");
  assert.equal(/tipo:\s*\n?\s*"PIX"/.test(formas), false, "forma nova não nasce PIX");
  assert.ok(formas.includes("Selecione o tipo"));

  const registrar = front("pages/GestaoFinanceira/RegistrarPagamentoModal/index.tsx");
  assert.equal(registrar.includes("primeiraOpcao"), false, "pagamento não força 1ª opção (Boleto)");

  const crud = front("components/ModuloCrudGenerico/index.tsx");
  assert.equal(crud.includes("Todas as situações"), false);
  assert.equal(/valorPadrao[^\n]*opcoes\[0\]/.test(crud), false, "seleção genérica não nasce na 1ª opção");

  for (const arquivo of [
    "pages/GestaoFinanceira/NovaContaPagarModal/index.tsx",
    "pages/GestaoFinanceira/EditarContaPagarModal/index.tsx",
    "pages/PedidosCompra/index.tsx",
    "pages/Pacientes/index.tsx",
    "pages/Relatorios/index.tsx",
  ]) {
    assert.ok(front(arquivo).includes("rotuloOpcaoArea"), arquivo);
  }

  const marketing = front("pages/Marketing/index.tsx");
  assert.ok(marketing.includes('type="password"'));
  assert.ok(marketing.includes('autoComplete="new-password"'));
  assert.equal(/mostrarToken|showToken|type=\{[^}]*text/.test(marketing), false, "sem botão mostrar token");

  const auditoria = front("pages/Auditoria/index.tsx");
  assert.ok(auditoria.includes("modulosDaApi"));
  assert.ok(auditoria.includes("areasPermitidas"));

  const documentos = front("pages/PacienteDetalhes/DocumentosPaciente/index.tsx");
  assert.equal(documentos.includes("texto(usuario?.nome)"), false, "preview sem logado como profissional");
  assert.ok(documentos.includes("Selecione o profissional responsável"));

  const relatorios = front("pages/Relatorios/index.tsx");
  assert.ok(relatorios.includes("A receber até"));
  assert.ok(relatorios.includes("despesas gerais"));

  const estoque = front("pages/ProdutoEstoque/index.tsx");
  assert.equal(estoque.includes("obterIndicadorRegistro"), false, "sem STATUS duplicada");
  assert.ok(estoque.includes("Situação do saldo"));
});

test("frontend: placeholders cruzados fora das telas do escopo", () => {
  const produtos = front("pages/Produtos/index.tsx");
  assert.ok(produtos.includes("exemplosPorArea"));
  const pedidos = front("pages/PedidosCompra/index.tsx");
  assert.equal(pedidos.includes('placeholder="Ex.: resina"'), false);
  assert.ok(pedidos.includes("entrega em atraso"));
  const movimentacao = front("pages/MovimentacaoEstoque/index.tsx");
  assert.equal(movimentacao.includes("resina, entrada"), false);
  const modelos = front("pages/ModelosDocumentos/index.tsx");
  assert.equal(modelos.includes('placeholder="Ex.: Termo de consentimento para preenchimento"'), false);
});
