// Varredura 12, frente 3 (financeiro/recibos/parcelas/estoque).
// Rodar: node --test src/utils/varredura12-frente3.test.mjs
// (a partir de frontend/). Sem rede/banco: lógica pura + leitura
// dos arquivos-fonte para travar o componente único e os textos.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { criarControladorAvisos } from "./avisos.ts";
import { validarBaixaParcela } from "./baixa-parcela.ts";
import { detalhesCancelamentoEvolucao } from "./evolucao-vinculo-cancelamento.ts";
import { erroDataNascimento } from "./busca-e-datas.ts";

const ler = (caminho) =>
  readFileSync(new URL(caminho, import.meta.url), "utf8").replace(
    /\r\n/g,
    "\n",
  );

test("toast: sucesso antigo não permanece junto com erro (e vice-versa)", () => {
  let sucesso = "";
  let erro = "";
  const avisos = criarControladorAvisos(
    (texto) => { sucesso = texto; },
    (texto) => { erro = texto; },
  );
  avisos.mostrarSucesso("Pagamento registrado com sucesso.");
  assert.equal(sucesso, "Pagamento registrado com sucesso.");
  assert.equal(erro, "");
  // Erro seguinte apaga o sucesso antigo na hora.
  avisos.mostrarErro("Não foi possível registrar o pagamento.");
  assert.equal(sucesso, "");
  assert.equal(erro, "Não foi possível registrar o pagamento.");
  // Sucesso seguinte apaga o erro antigo.
  avisos.mostrarSucesso("Recibo gerado com sucesso.");
  assert.equal(erro, "");
  assert.equal(sucesso, "Recibo gerado com sucesso.");
  // Limpar só um lado com texto vazio não apaga o outro à toa.
  avisos.mostrarErro("");
  assert.equal(sucesso, "Recibo gerado com sucesso.");
  avisos.limparAvisos();
  assert.equal(sucesso, "");
  assert.equal(erro, "");
});

test("telas do território usam o controlador de avisos (sem set direto)", () => {
  const telas = [
    "../pages/PacienteDetalhes/FinanceiroPaciente/index.tsx",
    "../pages/PacienteDetalhes/RecibosPaciente/index.tsx",
    "../components/FluxoModulos/ContasReceberGestao.tsx",
    "../pages/Pacientes/index.tsx",
    "../pages/Agenda/index.tsx",
    "../pages/Orcamentos/index.tsx",
  ];
  for (const tela of telas) {
    const fonte = ler(tela);
    assert.match(fonte, /criarControladorAvisos\(/, tela);
    assert.doesNotMatch(fonte, /\bsetMensagem\(/, tela);
    assert.doesNotMatch(fonte, /\bsetSucesso\(/, tela);
    assert.doesNotMatch(fonte, /\bsetErro\(/, tela);
  }
});

test("baixa única: validações iguais na ficha e na Gestão", () => {
  const base = {
    valorTexto: "150.00",
    formaPagamento: "Pix",
    dataPagamento: "2026-12-15",
    saldoCentavos: 15000,
    temFormasCadastradas: true,
  };
  assert.equal(validarBaixaParcela(base), null);
  // Acima do saldo: a Gestão antiga não travava na tela.
  assert.match(
    validarBaixaParcela({ ...base, valorTexto: "150.01" }),
    /maior que o saldo de R\$\s?150,00/,
  );
  assert.match(
    validarBaixaParcela({ ...base, valorTexto: "0" }),
    /maior que zero/,
  );
  assert.match(
    validarBaixaParcela({ ...base, formaPagamento: "" }),
    /Selecione a forma/,
  );
  assert.match(
    validarBaixaParcela({
      ...base,
      formaPagamento: "",
      temFormasCadastradas: false,
    }),
    /Nenhuma forma de pagamento ativa/,
  );
  assert.match(
    validarBaixaParcela({ ...base, dataPagamento: "" }),
    /data do pagamento/,
  );
  // Parcial válido e centavos exatos (111,11 de 222,22).
  assert.equal(
    validarBaixaParcela({
      ...base,
      valorTexto: "111.11",
      saldoCentavos: 22222,
    }),
    null,
  );
});

test("baixa de parcela é um componente só (ficha + Gestão), sem modal capado", () => {
  const ficha = ler("../pages/PacienteDetalhes/FinanceiroPaciente/index.tsx");
  const gestao = ler("../components/FluxoModulos/ContasReceberGestao.tsx");
  const modal = ler("../components/FluxoModulos/BaixaParcelaReceberModal.tsx");
  assert.match(ficha, /<BaixaParcelaReceberModal/);
  assert.match(gestao, /<BaixaParcelaReceberModal/);
  // Capacidades completas no componente único.
  for (const capacidade of [
    "Saldo total",
    "Documento ou autorização",
    "Observações",
    "Forma de pagamento",
    "validarBaixaParcela",
  ]) {
    assert.match(modal, new RegExp(capacidade.replace("/", "\\/")), capacidade);
  }
  // Nenhum dos dois mantém formulário de baixa próprio.
  assert.doesNotMatch(ficha, /formularioPagamento/);
  assert.doesNotMatch(gestao, /valorBaixa|formaBaixa|dataBaixa/);
  // Gestão envia documento/observações como a ficha.
  assert.match(gestao, /numeroDocumento: dados\.numeroDocumento/);
  assert.match(gestao, /observacoes: dados\.observacoes/);
});

test("recibo: Financeiro reusa ações completas e atalho para aba Recibos", () => {
  const ficha = ler("../pages/PacienteDetalhes/FinanceiroPaciente/index.tsx");
  assert.match(ficha, /<ReciboDocumentoAcoes/);
  assert.match(ficha, /Abrir na aba Recibos/);
  assert.match(ficha, /onAbrirRecibos/);
  const odonto = ler("../pages/PacienteDetalhes/OdontologiaPaciente/index.tsx");
  const harm = ler("../pages/PacienteDetalhes/PacienteDetalhesHarmonizacao.tsx");
  assert.match(odonto, /onAbrirRecibos=\{\(\) => setAbaSelecionada\("recibos"\)\}/);
  assert.match(harm, /onAbrirRecibos=\{\(\) => setAbaAtiva\("recibos"\)\}/);
});

test("saldo restante exibido é o da conta nas duas áreas (ficha compartilhada)", () => {
  const ficha = ler("../pages/PacienteDetalhes/FinanceiroPaciente/index.tsx");
  assert.match(ficha, /Saldo restante da conta/);
  // Varredura 16: parágrafo didático fora; rótulo já diz "da conta".
  assert.doesNotMatch(ficha, /saldo restante é o da conta inteira/);
});

test("nascimento futuro: mensagem existe e erro renderiza dentro do drawer", () => {
  const anoQueVem = new Date().getFullYear() + 1;
  assert.match(
    erroDataNascimento(`${anoQueVem}-01-01`),
    /não pode estar no futuro/,
  );
  const pacientes = ler("../pages/Pacientes/index.tsx");
  // Erro da página só com o drawer fechado...
  assert.match(pacientes, /\{erro && !formularioAberto && \(/);
  // ...e dentro do drawer (acima do backdrop) quando aberto.
  const dentroDrawer = pacientes.slice(
    pacientes.indexOf('className="patient-form-card"'),
  );
  assert.match(dentroDrawer, /\{erro && \(/);
  assert.match(dentroDrawer, /role="alert"/);
});

test("seletor de paciente não mistura busca anterior (agenda e orçamento)", () => {
  const seletor = ler("../components/SeletorBuscavel.tsx");
  // Digitar busca nova limpa a seleção anterior na hora.
  assert.match(seletor, /texto !== \(selecionada\?\.rotulo \?\? ""\)/);
  assert.match(seletor, /valorAnteriorRef/);
  const orcamento = ler("../components/FluxoModulos/NovoOrcamentoModal.tsx");
  // Só resultados do termo atual; durante a busca, "Buscando...".
  assert.match(orcamento, /termoPacientesBuscado === termoAtualPacientes/);
  assert.match(orcamento, /Buscando pacientes\.\.\./);
  assert.match(orcamento, /sequenciaBuscaPaciente\.current \+= 1/);
});

test("cancelar evolução de orçamento: conta permanece pendente, item reaberto", () => {
  const linhas = detalhesCancelamentoEvolucao({
    titulo: "Restauração",
    orcamentoItemId: "item-1",
    cancelamentoPreview: {
      contas: [
        {
          id: "conta-orc",
          origem: "ORCAMENTO",
          seraCancelada: false,
          status: "PENDENTE",
          valorTotal: 450,
          recebido: 0,
          saldo: 450,
        },
      ],
      producao: { valorCobrado: 450 },
      repasse: { valor: 180 },
    },
  }).join("\n");
  assert.match(linhas, /Conta do orçamento.*NÃO será cancelada/);
  assert.match(linhas, /permanece pendente/);
  assert.match(linhas, /item do orçamento volta a ficar aberto \(reaberto\)/);
  assert.doesNotMatch(linhas, /(?<!NÃO )será (cancelada|estornada)/);
});

test("cancelar evolução avulsa: conta gerada por ela é cancelada", () => {
  const linhas = detalhesCancelamentoEvolucao({
    titulo: "Limpeza",
    cancelamentoPreview: {
      contas: [
        {
          id: "conta-evol",
          origem: "EVOLUCAO",
          seraCancelada: true,
          status: "PENDENTE",
          valorTotal: 200,
          recebido: 0,
          saldo: 200,
        },
      ],
    },
  }).join("\n");
  assert.match(linhas, /Conta a receber desta evolução.*será cancelada/);
});

test("cancelar com recebido continua bloqueado no diálogo (provado)", () => {
  const linhas = detalhesCancelamentoEvolucao({
    titulo: "Restauração",
    cancelamentoPreview: {
      contas: [
        {
          id: "conta-orc",
          origem: "ORCAMENTO",
          seraCancelada: false,
          status: "PARCIAL",
          valorTotal: 450,
          recebido: 150,
          saldo: 300,
        },
      ],
    },
  }).join("\n");
  assert.match(linhas, /Já há R\$\s?150,00 recebido/);
  assert.match(linhas, /cancelamento será recusado até estornar/);
  assert.doesNotMatch(linhas, /será cancelada/);
});

test("estoque mínimo: fonte única dita na tela de Produtos", () => {
  const produtos = ler("../pages/Produtos/index.tsx");
  // Varredura 16: subtítulo didático fora; campo Estoque mínimo fica.
  assert.doesNotMatch(produtos, /Fonte única do mínimo/);
  assert.match(produtos, /Estoque mínimo/);
});
