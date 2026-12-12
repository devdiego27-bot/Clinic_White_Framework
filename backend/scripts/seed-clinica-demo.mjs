// Seed de demonstração da clínica Demo (Dm Clinic).
//
// Preenche uma clínica RECÉM-CRIADA no painel do dono com dados fictícios
// realistas, como se tivessem sido lançados pelas telas: 20 casos de
// odontologia + 20 de harmonização (paciente -> agendamento -> confirmação
// -> anamnese/prontuário/evolução -> orçamento -> conta a receber ->
// pagamento/recibo), mais laboratório de prótese (com a conta a pagar
// gerada pela regra oficial), ortodontia, estoque com movimentações,
// compras, contas a pagar, mensagens de WhatsApp registradas e produção
// profissional. Datas distribuídas nos últimos ~60 dias e próximos ~15
// dias, para dashboard/agenda/financeiro mostrarem movimento.
//
// Uso (dentro do container backend na VPS):
//   node scripts/seed-clinica-demo.mjs --slug demo
//
// Proteções (não remover):
// - exige --slug e resolve a clínica pelo REGISTRO (nunca por DATABASE_URL);
// - recusa se a clínica não existir ou não estiver ATIVA;
// - recusa se slug e nome não contiverem "demo" (proteção contra rodar na
//   clínica real); --permitir-nome-diferente libera conscientemente;
// - recusa se já houver qualquer paciente cadastrado (não duplica e não
//   apaga nada: para refazer, exclua a clínica Demo no painel e crie outra);
// - tudo roda numa única transação: ou entra tudo, ou não entra nada.
// - nenhum dado real: nomes, CPFs (com dígito verificador, mas fictícios),
//   telefones e e-mails @demo.local são inventados para demonstração.

import "dotenv/config";
import { randomBytes } from "node:crypto";

import { PrismaClient } from "@prisma/client";

import { obterClienteRegistro, desconectarRegistro } from "../src/lib/registro.js";
import { sincronizarContaPagarPedidoProtese } from "../src/services/laboratorio-protese-financeiro.service.js";
import { criarHashSenha } from "../src/utils/senha.js";

// ---------- argumentos ----------
const args = process.argv.slice(2);
function argValor(nome) {
  const i = args.indexOf(nome);
  return i >= 0 ? args[i + 1] : null;
}
const slug = String(argValor("--slug") || "").trim().toLowerCase();
const permitirNomeDiferente = args.includes("--permitir-nome-diferente");
const dryRun = args.includes("--dry-run");

if (!slug) {
  console.error("Uso: node scripts/seed-clinica-demo.mjs --slug demo");
  process.exit(1);
}

// ---------- utilidades determinísticas ----------
let semente = 20261212;
function aleatorio() {
  semente |= 0;
  semente = (semente + 0x6d2b79f5) | 0;
  let t = Math.imul(semente ^ (semente >>> 15), 1 | semente);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const inteiro = (min, max) => min + Math.floor(aleatorio() * (max - min + 1));
const escolher = (lista) => lista[Math.floor(aleatorio() * lista.length)];
const arredondar = (v) => Math.round(v * 100) / 100;

const AGORA = new Date();
function dias(offset, hora = 10, minuto = 0) {
  const d = new Date(AGORA);
  d.setDate(d.getDate() + offset);
  d.setHours(hora, minuto, 0, 0);
  return d;
}
const somarDias = (data, n) => new Date(data.getTime() + n * 86400000);

// CPF fictício com dígitos verificadores válidos (formato aceito nas telas).
function gerarCpf(base) {
  const digitos = String(base).padStart(9, "0").slice(-9).split("").map(Number);
  const dv = (nums, pesoInicial) => {
    const soma = nums.reduce((acc, n, i) => acc + n * (pesoInicial - i), 0);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  digitos.push(dv(digitos, 10));
  digitos.push(dv(digitos, 11));
  const s = digitos.join("");
  return `${s.slice(0, 3)}.${s.slice(3, 6)}.${s.slice(6, 9)}-${s.slice(9)}`;
}
const telefone = (i) => `(61) 9${String(81000000 + i * 137913).slice(0, 8)}`;

// ---------- catálogos ----------
const PROCEDIMENTOS_ODONTO = [
  ["Avaliação odontológica", "Avaliação", 150, 40],
  ["Limpeza e profilaxia", "Prevenção", 220, 50],
  ["Restauração em resina", "Dentística", 380, 60],
  ["Tratamento de canal", "Endodontia", 1200, 90],
  ["Clareamento dental", "Estética", 1400, 80],
  ["Implante dentário", "Implantodontia", 3800, 120],
  ["Coroa de porcelana", "Prótese", 2200, 60],
  ["Prótese total", "Prótese", 3200, 60],
  ["Faceta de porcelana", "Estética", 1800, 60],
  ["Extração de siso", "Cirurgia", 650, 60],
  ["Manutenção ortodôntica", "Ortodontia", 280, 40],
  ["Instalação de aparelho fixo", "Ortodontia", 900, 90],
];
const PROCEDIMENTOS_HARM = [
  ["Avaliação de harmonização", "Avaliação", 200, 40],
  ["Toxina botulínica (botox)", "Toxina", 1400, 45],
  ["Preenchimento labial", "Preenchimento", 1600, 60],
  ["Preenchimento de malar", "Preenchimento", 1900, 60],
  ["Bioestimulador de colágeno", "Bioestimulador", 2400, 60],
  ["Skinbooster", "Hidratação", 950, 45],
  ["Fios de PDO", "Fios", 2100, 75],
  ["Harmonização de mandíbula", "Preenchimento", 2600, 75],
  ["Rinomodelação", "Preenchimento", 2200, 60],
  ["Peeling químico", "Pele", 480, 50],
  ["Microagulhamento", "Pele", 650, 60],
  ["Lipo de papada enzimática", "Contorno", 1100, 45],
];

const NOMES_ODONTO = [
  "Carlos Eduardo Mendes", "Fernanda Lima Rocha", "Roberto Alves Pinto",
  "Juliana Castro Freitas", "Marcos Vinícius Prado", "Patrícia Gomes Vieira",
  "André Luiz Ferreira", "Camila Duarte Ramos", "Felipe Augusto Nogueira",
  "Larissa Monteiro Silva", "Gustavo Henrique Sales", "Beatriz Carvalho Luz",
  "Thiago Rafael Moraes", "Aline Cristina Barros", "Vinícius Paulo Teixeira",
  "Renata Aparecida Farias", "Bruno César Almeida", "Daniela Ribeiro Costa",
  "Eduardo Santos Peixoto", "Mariana Lopes Cardoso",
];
const NOMES_HARM = [
  "Amanda Ferreira Dias", "Carolina Mendes Azevedo", "Vanessa Rocha Lima",
  "Tatiane Oliveira Prado", "Priscila Santos Vieira", "Natália Costa Ribeiro",
  "Débora Almeida Freitas", "Rafaela Martins Gomes", "Cíntia Barbosa Nunes",
  "Letícia Cardoso Pinto", "João Pedro Vasques", "Bruna Helena Duarte",
  "Gabriela Farias Monteiro", "Sabrina Lopes Teixeira", "Michelle Prado Sales",
  "Andressa Vieira Ramos", "Karen Cristina Moraes", "Paula Renata Barros",
  "Isabela Duarte Ferreira", "Fernanda Cristina Luz",
];
// Tratamento principal de cada caso (índice do procedimento + valor cobrado).
const CASOS_ODONTO = [
  [5, 7600, 2], [10, 3360, 12], [6, 2200, 1], [3, 1200, 1], [4, 1400, 1],
  [1, 220, 1], [2, 760, 2], [7, 3200, 1], [8, 7200, 4], [9, 1300, 2],
  [10, 3360, 12], [2, 380, 1], [6, 4400, 2], [5, 3800, 1], [1, 440, 2],
  [3, 2400, 2], [4, 1400, 1], [6, 2200, 1], [10, 3360, 12], [2, 1140, 3],
];
const CASOS_HARM = [
  [1, 1400, 1], [2, 1600, 1], [4, 2400, 1], [6, 2100, 1], [5, 1900, 2],
  [7, 2600, 1], [1, 1400, 1], [3, 1900, 1], [8, 2200, 1], [9, 1440, 3],
  [4, 4800, 2], [2, 1600, 1], [10, 1300, 2], [1, 1400, 1], [11, 3300, 3],
  [3, 3800, 2], [5, 950, 1], [7, 2600, 1], [6, 4200, 2], [1, 1400, 1],
];
const FORMAS = ["PIX", "CARTAO_CREDITO", "CARTAO_DEBITO", "DINHEIRO", "TRANSFERENCIA"];

// ---------- resolução da clínica e proteções ----------
const registro = await obterClienteRegistro();
if (!registro) {
  console.error("REGISTRO_DATABASE_URL não configurada: rode dentro do container backend.");
  process.exit(1);
}
const tenant = await registro.tenant.findUnique({ where: { slug } });
if (!tenant) {
  console.error(`Clínica com slug "${slug}" não encontrada no registro. Crie a clínica Demo no painel do dono antes.`);
  await desconectarRegistro();
  process.exit(1);
}
if (tenant.status !== "ATIVO") {
  console.error(`Clínica "${tenant.nome}" está com status ${tenant.status}; seed exige clínica ATIVA.`);
  await desconectarRegistro();
  process.exit(1);
}
const pareceDemo = /demo/i.test(slug) || /demo/i.test(tenant.nome || "");
if (!pareceDemo && !permitirNomeDiferente) {
  console.error(
    `Recusado: slug "${slug}" / nome "${tenant.nome}" não contêm "demo". ` +
      "Proteção contra semear a clínica real. Se for mesmo a clínica de demonstração, rode com --permitir-nome-diferente.",
  );
  await desconectarRegistro();
  process.exit(1);
}

const prisma = new PrismaClient({ datasourceUrl: tenant.databaseUrl });
try {
  const pacientesExistentes = await prisma.paciente.count();
  if (pacientesExistentes > 0) {
    console.error(
      `Recusado: a clínica "${tenant.nome}" já tem ${pacientesExistentes} paciente(s). ` +
        "O seed só roda em clínica vazia, para não duplicar nem apagar dados. " +
        "Para refazer a demonstração, exclua a clínica Demo no painel e crie outra.",
    );
    process.exit(1);
  }
  console.log(`Clínica alvo: ${tenant.nome} (slug ${slug}). Banco vazio confirmado.`);
  if (dryRun) {
    console.log("Dry-run: nenhuma alteração feita.");
    process.exit(0);
  }

  const contagens = {};
  const contar = (chave, n = 1) => { contagens[chave] = (contagens[chave] || 0) + n; };

  await prisma.$transaction(async (tx) => {
    // ---------- equipe (usuários de demonstração, sem login conhecido) ----------
    const senhaInutilizavel = await criarHashSenha(randomBytes(24).toString("hex"));
    const equipeDef = [
      ["Dra. Helena Prado", "helena.prado@demo.local", "PROFISSIONAL", "DENTISTA", "ODONTOLOGIA", "Implantodontia e prótese", "#B38B49"],
      ["Dr. Rafael Nogueira", "rafael.nogueira@demo.local", "PROFISSIONAL", "DENTISTA", "ODONTOLOGIA", "Ortodontia", "#4A7C9B"],
      ["Dra. Camila Ferraz", "camila.ferraz@demo.local", "PROFISSIONAL", "HARMONIZADOR", "HARMONIZACAO", "Harmonização facial", "#9B4A6B"],
      ["Juliana Recepção", "recepcao@demo.local", "RECEPCAO", "RECEPCIONISTA", "ODONTOLOGIA", null, "#5B8C5A"],
      ["Marcos Financeiro", "financeiro@demo.local", "FINANCEIRO", "FINANCEIRO", "HARMONIZACAO", null, "#7B746A"],
    ];
    const equipe = {};
    for (const [nome, email, perfil, profissao, area, especialidade, cor] of equipeDef) {
      equipe[email] = await tx.usuario.create({
        data: {
          nome, email, senha: senhaInutilizavel, perfil, profissao,
          areaInicial: area, areasPermitidas: ["ODONTOLOGIA", "HARMONIZACAO"],
          especialidadeProfissional: especialidade, corPrincipal: cor,
          conselhoProfissional: profissao === "DENTISTA" ? "CRO" : null,
          numeroRegistroProfissional: profissao === "DENTISTA" ? String(inteiro(10000, 29999)) : null,
          ufRegistroProfissional: profissao === "DENTISTA" ? "GO" : null,
          ativo: true, exigirTrocaSenha: true,
        },
      });
      contar("usuariosEquipe");
    }
    const dentista = equipe["helena.prado@demo.local"];
    const ortodontista = equipe["rafael.nogueira@demo.local"];
    const harmonizadora = equipe["camila.ferraz@demo.local"];
    const recepcao = equipe["recepcao@demo.local"];

    // ---------- cadastros-base ----------
    const origens = {};
    for (const [nome, grupo, canal] of [
      ["Instagram", "Digital", "Instagram"], ["Indicação de paciente", "Indicação", null],
      ["Google", "Digital", "Google"], ["WhatsApp", "Digital", "WhatsApp"],
      ["Passou na porta", "Presencial", null],
    ]) {
      origens[nome] = await tx.origemPaciente.create({
        data: { nome, grupo, canal, permiteCampanha: grupo === "Digital" },
      });
      contar("origensPaciente");
    }
    const salas = [];
    for (const [nome, tipo, cor] of [
      ["Consultório 1 — Odontologia", "ODONTOLOGIA", "#B38B49"],
      ["Consultório 2 — Harmonização", "HARMONIZACAO", "#9B4A6B"],
      ["Sala de avaliação", "AVALIACAO", "#4A7C9B"],
    ]) {
      salas.push(await tx.salaAtendimento.create({
        data: { nome, tipo, capacidade: 2, permiteAgendamento: true, corAgenda: cor },
      }));
      contar("salas");
    }
    for (const [nome, tipo, taxa, prazo] of [
      ["Pix", "PIX", 0, 0], ["Cartão de crédito", "CARTAO_CREDITO", 3.49, 30],
      ["Cartão de débito", "CARTAO_DEBITO", 1.49, 1], ["Dinheiro", "DINHEIRO", 0, 0],
      ["Transferência bancária", "TRANSFERENCIA", 0, 0], ["Boleto", "BOLETO", 1.99, 2],
    ]) {
      await tx.formaPagamento.create({
        data: { nome, tipo, taxaPercentual: taxa, prazoRecebimentoDias: prazo },
      });
      contar("formasPagamento");
    }
    const categorias = {};
    for (const [nome, tipo, natureza] of [
      ["Procedimentos odontológicos", "RECEITA", "VARIAVEL"],
      ["Procedimentos de harmonização", "RECEITA", "VARIAVEL"],
      ["Aluguel", "DESPESA", "FIXA"], ["Energia e água", "DESPESA", "FIXA"],
      ["Internet e telefone", "DESPESA", "FIXA"], ["Materiais e insumos", "DESPESA", "ESTOQUE"],
      ["Folha de pagamento", "DESPESA", "FOLHA"], ["Impostos e taxas", "DESPESA", "IMPOSTO"],
      ["Marketing", "DESPESA", "VARIAVEL"], ["Manutenção de equipamentos", "DESPESA", "VARIAVEL"],
    ]) {
      categorias[nome] = await tx.categoriaFinanceira.create({
        data: { nome, tipo, natureza },
      });
      contar("categoriasFinanceiras");
    }
    const fornecedores = {};
    for (const [nome, contato] of [
      ["Dental Prime Distribuidora", "Vendas — (62) 4002-1000"],
      ["Laboratório Sorriso Perfeito", "Protético responsável"],
      ["Laboratório Arte Dental", "Atendimento ao dentista"],
      ["Estética Supply Brasil", "Consultora comercial"],
      ["Imobiliária Central", "Administração de aluguéis"],
    ]) {
      fornecedores[nome] = await tx.fornecedor.create({
        data: { nomeFantasia: nome, contatoResponsavel: contato, cidade: "Goiânia", estado: "GO" },
      });
      contar("fornecedores");
    }
    await tx.convenio.createMany({
      data: [
        { nome: "OdontoVida Convênios", areaSistema: "ODONTOLOGIA", percentualRepasse: 70 },
        { nome: "Saúde Total Dental", areaSistema: "ODONTOLOGIA", percentualRepasse: 75 },
      ],
    });
    contar("convenios", 2);
    await tx.equipamento.createMany({
      data: [
        { nome: "Cadeira odontológica", tipo: "ODONTOLOGIA", marca: "Gnatus", statusEquipamento: "ATIVO", salaAtual: "Consultório 1 — Odontologia", exigeManutencao: true, periodicidadeManutencaoDias: 180, ultimaManutencao: dias(-40), proximaManutencao: dias(140) },
        { nome: "Autoclave 21L", tipo: "ESTERILIZACAO", marca: "Cristófoli", statusEquipamento: "ATIVO", exigeManutencao: true, periodicidadeManutencaoDias: 365, ultimaManutencao: dias(-90), proximaManutencao: dias(275) },
        { nome: "Fotopolimerizador LED", tipo: "ODONTOLOGIA", statusEquipamento: "ATIVO", salaAtual: "Consultório 1 — Odontologia" },
      ],
    });
    contar("equipamentos", 3);

    // Procedimentos com preço, duração e repasse.
    async function criarProcedimentos(lista, area, repasse) {
      const criados = [];
      for (const [nome, categoria, valor, duracao] of lista) {
        criados.push(await tx.procedimento.create({
          data: {
            nome, categoria, areaSistema: area, valorPadrao: valor,
            custoEstimado: arredondar(valor * 0.35), duracaoMinutos: duracao,
            prazoRetornoDias: area === "ODONTOLOGIA" ? 30 : 15,
            tipoRepasseProfissional: "PERCENTUAL",
            percentualRepasseProfissional: repasse,
            baseCalculoRepasseProfissional: "VALOR_COBRADO",
          },
        }));
        contar("procedimentos");
      }
      return criados;
    }
    const procOdonto = await criarProcedimentos(PROCEDIMENTOS_ODONTO, "ODONTOLOGIA", 30);
    const procHarm = await criarProcedimentos(PROCEDIMENTOS_HARM, "HARMONIZACAO", 40);

    // ---------- casos (paciente -> ... -> recebimento) ----------
    let sequencialRecibo = 0;
    const anoRecibo = AGORA.getFullYear();
    const pacientesCriados = { ODONTOLOGIA: [], HARMONIZACAO: [] };

    async function criarCaso({ nome, area, indice, procedimento, valorTotal, quantidade }) {
      const odonto = area === "ODONTOLOGIA";
      const profissional = odonto
        ? (procedimento.nome.includes("ortodôntica") || procedimento.nome.includes("aparelho") ? ortodontista : dentista)
        : harmonizadora;
      const cadastroEm = dias(-inteiro(18, 58), inteiro(8, 17), escolher([0, 15, 30, 45]));
      const nascimento = new Date(inteiro(1968, 2004), inteiro(0, 11), inteiro(1, 28));
      const origem = escolher(Object.values(origens));
      const paciente = await tx.paciente.create({
        data: {
          nome,
          cpf: gerarCpf(390000000 + (odonto ? indice : 100 + indice) * 7919),
          dataNascimento: nascimento,
          sexo: /^(Carlos|Roberto|Marcos|André|Felipe|Gustavo|Thiago|Vinícius|Bruno|Eduardo|João)/.test(nome) ? "M" : "F",
          telefone: telefone((odonto ? 0 : 50) + indice),
          whatsapp: telefone((odonto ? 0 : 50) + indice),
          email: `${nome.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z]+/g, ".")}@demo.local`,
          profissao: escolher(["Professora", "Empresário", "Enfermeira", "Advogado", "Comerciante", "Servidora pública", "Engenheiro", "Designer"]),
          cidade: escolher(["Formosa", "Brasília", "Planaltina", "Luziânia"]),
          estado: "GO",
          statusPaciente: indice === 17 ? "INATIVO" : "ATIVO",
          classificacaoPaciente: escolher(["PADRAO", "PADRAO", "BRONZE", "PRATA", "OURO", "VIP"]),
          origemPacienteId: origem.id,
          responsavelAtendimentoId: recepcao.id,
          dataUltimoContato: dias(-inteiro(1, 12)),
          dataPrevistaRetorno: dias(inteiro(5, 40)),
          observacoes: "Paciente fictício da clínica de demonstração.",
          createdAt: cadastroEm,
        },
      });
      contar(odonto ? "pacientesOdonto" : "pacientesHarmonizacao");
      await tx.pacienteArea.create({
        data: { pacienteId: paciente.id, areaSistema: area, createdAt: cadastroEm },
      });
      // Dois pacientes usam as duas áreas, como acontece na prática.
      if (indice === 4 || indice === 13) {
        await tx.pacienteArea.create({
          data: { pacienteId: paciente.id, areaSistema: odonto ? "HARMONIZACAO" : "ODONTOLOGIA", createdAt: cadastroEm },
        });
      }

      // Agenda: avaliação (passado, atendida) -> procedimento -> retorno.
      const sala = odonto ? salas[0].nome : salas[1].nome;
      const cor = odonto ? "#B38B49" : "#9B4A6B";
      const avaliacaoEm = somarDias(cadastroEm, inteiro(1, 4));
      await tx.agendamento.create({
        data: {
          pacienteId: paciente.id, profissionalId: profissional.id, areaSistema: area,
          titulo: `Avaliação — ${nome.split(" ")[0]}`,
          procedimento: odonto ? "Avaliação odontológica" : "Avaliação de harmonização",
          tipo: "AVALIACAO", status: "ATENDIDO", origem: escolher(["WHATSAPP", "INSTAGRAM", "TELEFONE", "MANUAL"]),
          inicio: avaliacaoEm, fim: new Date(avaliacaoEm.getTime() + 40 * 60000),
          sala: salas[2].nome, cor, confirmadoEm: somarDias(avaliacaoEm, -1),
          atendidoEm: avaliacaoEm, confirmacaoEnviadaEm: somarDias(avaliacaoEm, -1),
          createdAt: cadastroEm,
        },
      });
      contar("agendamentos");
      const procedimentoEm = somarDias(avaliacaoEm, inteiro(3, 14));
      const faltou = indice % 9 === 6; // alguns casos de falta, para a agenda mostrar
      const agProcedimento = await tx.agendamento.create({
        data: {
          pacienteId: paciente.id, profissionalId: profissional.id, areaSistema: area,
          titulo: `${procedimento.nome} — ${nome.split(" ")[0]}`,
          procedimento: procedimento.nome, tipo: "PROCEDIMENTO",
          status: faltou ? "FALTOU" : "ATENDIDO", origem: "MANUAL",
          inicio: procedimentoEm,
          fim: new Date(procedimentoEm.getTime() + procedimento.duracaoMinutos * 60000),
          sala, cor, confirmadoEm: somarDias(procedimentoEm, -1),
          atendidoEm: faltou ? null : procedimentoEm,
          confirmacaoEnviadaEm: somarDias(procedimentoEm, -1),
          lembreteEnviadoEm: somarDias(procedimentoEm, -1),
          createdAt: avaliacaoEm,
        },
      });
      contar("agendamentos");
      // Retorno futuro (confirmado ou aguardando confirmação) para a maioria.
      let agRetorno = null;
      if (indice % 5 !== 4) {
        const retornoEm = dias(inteiro(1, 14), inteiro(8, 17), escolher([0, 30]));
        const confirmado = indice % 2 === 0;
        agRetorno = await tx.agendamento.create({
          data: {
            pacienteId: paciente.id, profissionalId: profissional.id, areaSistema: area,
            titulo: `Retorno — ${nome.split(" ")[0]}`,
            procedimento: procedimento.nome, tipo: "RETORNO",
            status: confirmado ? "CONFIRMADO" : "AGENDADO", origem: "WHATSAPP",
            inicio: retornoEm, fim: new Date(retornoEm.getTime() + 30 * 60000),
            sala, cor, confirmadoEm: confirmado ? dias(-1) : null,
            confirmacaoEnviadaEm: dias(-1), createdAt: procedimentoEm,
          },
        });
        contar("agendamentos");
        // Registro da mensagem de confirmação (envio manual pelo WhatsApp).
        await tx.mensagemWhatsApp.create({
          data: {
            pacienteId: paciente.id, agendamentoId: agRetorno.id, tipo: "CONFIRMACAO",
            telefone: paciente.whatsapp,
            conteudo: `Olá, ${nome.split(" ")[0]}! Passando para confirmar seu retorno na clínica. Podemos confirmar?`,
            status: "ENVIADO", modoEnvio: "manual", enviadoEm: dias(-1, 9, 15),
            createdAt: dias(-1, 9, 15),
          },
        });
        contar("mensagensWhatsApp");
      }
      if (indice % 11 === 7) { // um cancelamento com motivo
        const canceladoEm = dias(inteiro(2, 9), 14, 0);
        await tx.agendamento.create({
          data: {
            pacienteId: paciente.id, profissionalId: profissional.id, areaSistema: area,
            titulo: `Consulta — ${nome.split(" ")[0]}`, tipo: "CONSULTA",
            status: "CANCELADO", origem: "TELEFONE",
            inicio: canceladoEm, fim: new Date(canceladoEm.getTime() + 30 * 60000),
            sala, cor, canceladoEm: dias(-1), motivoCancelamento: "Paciente remarcou por compromisso de trabalho.",
            createdAt: dias(-3),
          },
        });
        contar("agendamentos");
      }

      // Anamnese finalizada da área.
      if (odonto) {
        await tx.anamneseOdontologica.create({
          data: {
            pacienteId: paciente.id, status: "FINALIZADA",
            dataPreenchimento: avaliacaoEm, finalizadaEm: avaliacaoEm,
            queixaPrincipal: `Procurou a clínica para ${procedimento.nome.toLowerCase()}.`,
            historicoOdontologico: "Tratamentos anteriores sem intercorrências relatadas.",
            hipertensao: indice % 6 === 2, diabetes: indice % 8 === 3,
            usaFioDental: indice % 2 === 0, frequenciaEscovacao: "3x ao dia",
            observacoesSaude: "Sem alergias medicamentosas relatadas.",
            createdAt: avaliacaoEm,
          },
        });
        contar("anamnesesOdontologicas");
      } else {
        await tx.anamnese.create({
          data: {
            pacienteId: paciente.id, status: "FINALIZADA",
            dataPreenchimento: avaliacaoEm, finalizadaEm: avaliacaoEm,
            herpes: indice % 7 === 3, tabagismo: indice % 9 === 4,
            procedimentosEsteticos: indice % 3 === 0 ? "Já realizou toxina botulínica anteriormente." : "Primeiro procedimento estético.",
            observacoes: "Expectativas alinhadas em consulta; termo de consentimento apresentado.",
            fototipo: escolher(["II", "III", "IV"]), createdAt: avaliacaoEm,
          },
        });
        contar("anamneses");
      }

      // Evoluções: avaliação + procedimento (se não faltou).
      await tx.evolucaoClinica.create({
        data: {
          pacienteId: paciente.id, areaSistema: area, data: avaliacaoEm, tipo: "AVALIACAO",
          titulo: "Avaliação inicial",
          descricao: odonto
            ? "Exame clínico realizado, queixa principal registrada e plano de tratamento apresentado ao paciente."
            : "Avaliação facial completa, registro fotográfico e plano de harmonização apresentado à paciente.",
          status: "FINALIZADA", profissionalId: profissional.id, profissionalNome: profissional.nome,
          finalizadaEm: avaliacaoEm, createdAt: avaliacaoEm,
        },
      });
      contar("evolucoes");
      let evolucaoProcedimento = null;
      if (!faltou) {
        evolucaoProcedimento = await tx.evolucaoClinica.create({
          data: {
            pacienteId: paciente.id, areaSistema: area, data: procedimentoEm, tipo: "PROCEDIMENTO",
            procedimentoId: procedimento.id, quantidadeRealizada: quantidade,
            titulo: procedimento.nome,
            descricao: odonto
              ? `${procedimento.nome} realizado(a) sem intercorrências. Orientações pós-procedimento entregues e retorno agendado.`
              : `${procedimento.nome} realizado(a) conforme planejamento. Orientações de cuidados e retorno agendados.`,
            produtosUtilizados: odonto ? "Materiais de uso clínico conforme protocolo." : "Produto registrado em estoque com lote anotado.",
            proximoRetorno: agRetorno ? agRetorno.inicio : somarDias(procedimentoEm, 30),
            status: "FINALIZADA", profissionalId: profissional.id, profissionalNome: profissional.nome,
            finalizadaEm: procedimentoEm, createdAt: procedimentoEm,
          },
        });
        contar("evolucoes");
      }

      // Orçamento + financeiro em estados variados.
      const padrao = indice % 5; // 0 pago à vista, 1 parcelado parcial, 2 pendente, 3 atrasado, 4 pago parcelado
      const statusOrcamento = indice === 15 ? "ENVIADO" : indice === 16 ? "RECUSADO" : padrao === 4 || padrao === 0 ? "CONCLUIDO" : "APROVADO";
      const orcamento = await tx.orcamento.create({
        data: {
          pacienteId: paciente.id, areaSistema: area, data: avaliacaoEm,
          validade: somarDias(avaliacaoEm, 30), status: statusOrcamento,
          titulo: `Tratamento — ${procedimento.nome}`,
          formaPagamento: escolher(["Pix", "Cartão de crédito", "Boleto"]),
          parcelas: padrao === 0 ? 1 : inteiro(2, 6),
          observacoes: "Orçamento apresentado e explicado em consulta.",
          itens: {
            create: [{
              ordem: 1, procedimento: procedimento.nome,
              descricao: quantidade > 1 ? `${quantidade} sessões/unidades previstas no plano.` : "Sessão única prevista no plano.",
              quantidade, valorUnitario: arredondar(valorTotal / quantidade),
            }],
          },
          createdAt: avaliacaoEm,
        },
      });
      contar("orcamentos");

      let contaReceber = null;
      if (statusOrcamento === "APROVADO" || statusOrcamento === "CONCLUIDO") {
        const numeroParcelas = orcamento.parcelas;
        const valorParcela = arredondar(valorTotal / numeroParcelas);
        const primeiroVencimento = padrao === 3 ? dias(-inteiro(8, 25)) : somarDias(procedimentoEm, 2);
        const parcelas = [];
        let totalPago = 0;
        for (let n = 1; n <= numeroParcelas; n++) {
          const vencimento = somarDias(primeiroVencimento, (n - 1) * 30);
          const valor = n === numeroParcelas ? arredondar(valorTotal - valorParcela * (numeroParcelas - 1)) : valorParcela;
          let status = "PENDENTE", valorPago = 0, dataQuitacao = null;
          if (padrao === 0 || padrao === 4) { status = "PAGA"; valorPago = valor; dataQuitacao = somarDias(vencimento, inteiro(0, 3)); }
          else if (padrao === 1 && n === 1) { status = "PAGA"; valorPago = valor; dataQuitacao = vencimento; }
          else if (padrao === 3 && vencimento < AGORA) { status = "ATRASADA"; }
          totalPago += valorPago;
          parcelas.push({ numero: n, vencimento, valor, valorPago, status, dataQuitacao, createdAt: avaliacaoEm });
        }
        const statusConta = totalPago >= valorTotal ? "PAGA"
          : padrao === 3 ? "ATRASADA" : totalPago > 0 ? "PARCIAL" : "PENDENTE";
        contaReceber = await tx.contaReceber.create({
          data: {
            pacienteId: paciente.id, orcamentoId: orcamento.id, areaSistema: area,
            descricao: `${procedimento.nome} — ${nome}`,
            dataCompetencia: procedimentoEm, valorTotal, numeroParcelas,
            status: statusConta, parcelas: { create: parcelas }, createdAt: avaliacaoEm,
          },
          include: { parcelas: { orderBy: { numero: "asc" } } },
        });
        contar("contasReceber");
        contar("parcelasReceber", parcelas.length);
        // Pagamentos das parcelas baixadas + recibo em parte deles.
        for (const parcela of contaReceber.parcelas) {
          if (parcela.status !== "PAGA") continue;
          const forma = escolher(FORMAS);
          const pagamento = await tx.pagamentoReceber.create({
            data: {
              contaReceberId: contaReceber.id, parcelaId: parcela.id,
              dataPagamento: parcela.dataQuitacao, valor: parcela.valorPago,
              formaPagamento: forma, createdAt: parcela.dataQuitacao,
            },
          });
          contar("pagamentosReceber");
          if (sequencialRecibo < 18) {
            sequencialRecibo += 1;
            await tx.reciboPagamento.create({
              data: {
                areaSistema: area, numero: `${anoRecibo}/${String(sequencialRecibo).padStart(4, "0")}`,
                ano: anoRecibo, sequencial: sequencialRecibo, tipo: "PAGAMENTO", status: "EMITIDO",
                pacienteId: paciente.id, pagamentoReceberId: pagamento.id,
                valor: parcela.valorPago, dataPagamento: parcela.dataQuitacao,
                formaPagamento: forma,
                referenteA: `Pagamento de ${procedimento.nome} (parcela ${parcela.numero}/${numeroParcelas}).`,
                criadoPorId: recepcao.id, emitidoEm: parcela.dataQuitacao,
                createdAt: parcela.dataQuitacao,
              },
            });
            contar("recibos");
          }
        }
      }

      // Produção profissional com repasse (alimenta o módulo de repasses).
      if (evolucaoProcedimento && contaReceber) {
        const percentual = odonto ? 30 : 40;
        const valorRepasse = arredondar(valorTotal * percentual / 100);
        await tx.producaoProfissional.create({
          data: {
            areaSistema: area, pacienteId: paciente.id, pacienteNome: nome,
            profissionalId: profissional.id, profissionalNome: profissional.nome,
            procedimentoId: procedimento.id, procedimentoNome: procedimento.nome,
            origem: odonto ? "MANUAL" : "HARMONIZACAO_EVOLUCAO",
            origemRegistroId: evolucaoProcedimento.id, contaReceberId: contaReceber.id,
            valorTabela: valorTotal, valorCobrado: valorTotal,
            tipoRepasseAplicado: "PERCENTUAL", percentualRepasseAplicado: percentual,
            baseCalculoRepasseAplicada: "VALOR_COBRADO", valorBaseRepasse: valorTotal,
            valorRepasse, valorRepasseLiquido: valorRepasse,
            statusRepasse: padrao === 0 || padrao === 4 ? "LIBERADO" : "PREVISTO",
            produzidoEm: procedimentoEm,
            liberadoEm: padrao === 0 || padrao === 4 ? somarDias(procedimentoEm, 5) : null,
            createdAt: procedimentoEm,
          },
        });
        contar("producoesProfissionais");
      }

      const registroCaso = { paciente, profissional, procedimento, avaliacaoEm, procedimentoEm, agProcedimento, contaReceber };
      pacientesCriados[area].push(registroCaso);
      return registroCaso;
    }

    for (let i = 0; i < 20; i++) {
      const [procIdx, valor, qtd] = CASOS_ODONTO[i];
      await criarCaso({ nome: NOMES_ODONTO[i], area: "ODONTOLOGIA", indice: i, procedimento: procOdonto[procIdx], valorTotal: valor, quantidade: qtd });
    }
    for (let i = 0; i < 20; i++) {
      const [procIdx, valor, qtd] = CASOS_HARM[i];
      await criarCaso({ nome: NOMES_HARM[i], area: "HARMONIZACAO", indice: i, procedimento: procHarm[procIdx], valorTotal: valor, quantidade: qtd });
    }
    if (sequencialRecibo > 0) {
      await tx.reciboPagamentoSequencia.upsert({
        where: { ano: anoRecibo },
        update: { ultimoNumero: sequencialRecibo },
        create: { ano: anoRecibo, ultimoNumero: sequencialRecibo },
      });
    }

    // ---------- prontuário, plano, odontograma e prescrições (odonto) ----------
    for (const [i, caso] of pacientesCriados.ODONTOLOGIA.entries()) {
      const prontuario = await tx.prontuarioOdontologico.create({
        data: {
          pacienteId: caso.paciente.id, profissionalResponsavelId: caso.profissional.id,
          status: "ATIVO", dataAbertura: caso.avaliacaoEm,
          observacoesGerais: "Prontuário aberto na avaliação inicial.",
          alertasClinicos: i % 6 === 2 ? "Hipertensão controlada — aferir pressão antes de cirurgias." : null,
          createdAt: caso.avaliacaoEm,
        },
      });
      contar("prontuariosOdontologicos");
      const valorPlano = Number(caso.contaReceber?.valorTotal || caso.procedimento.valorPadrao);
      const plano = await tx.planoTratamentoOdontologico.create({
        data: {
          prontuarioId: prontuario.id, profissionalResponsavelId: caso.profissional.id,
          criadoPorId: caso.profissional.id,
          status: i % 5 === 0 || i % 5 === 4 ? "CONCLUIDO" : "EM_EXECUCAO",
          titulo: `Plano — ${caso.procedimento.nome}`,
          objetivoClinico: "Reabilitar função e estética conforme avaliação.",
          dataPlano: caso.avaliacaoEm, validadeAte: somarDias(caso.avaliacaoEm, 90),
          aprovadoEm: caso.avaliacaoEm, iniciadoEm: caso.procedimentoEm,
          concluidoEm: i % 5 === 0 || i % 5 === 4 ? caso.procedimentoEm : null,
          valorTotal: valorPlano, createdAt: caso.avaliacaoEm,
        },
      });
      contar("planosTratamento");
      await tx.planoTratamentoOdontologicoItem.create({
        data: {
          planoId: plano.id, procedimentoId: caso.procedimento.id,
          profissionalResponsavelId: caso.profissional.id,
          profissionalResponsavelNome: caso.profissional.nome,
          ordem: 1, etapa: 1, procedimentoNome: caso.procedimento.nome,
          quantidade: 1, valorUnitario: valorPlano, valorTotal: valorPlano,
          status: plano.status === "CONCLUIDO" ? "CONCLUIDO" : "EM_ANDAMENTO",
          dataPrevista: caso.procedimentoEm, iniciadoEm: caso.procedimentoEm,
          concluidoEm: plano.status === "CONCLUIDO" ? caso.procedimentoEm : null,
          createdAt: caso.avaliacaoEm,
        },
      });
      contar("itensPlanoTratamento");
      if (i < 12) { // odontograma com dentes marcados
        const odontograma = await tx.odontograma.create({
          data: {
            prontuarioId: prontuario.id, profissionalId: caso.profissional.id,
            status: "ATIVO", titulo: "Odontograma inicial", dataAvaliacao: caso.avaliacaoEm,
            createdAt: caso.avaliacaoEm,
          },
        });
        contar("odontogramas");
        const dentes = [
          ["16", "SUPERIOR", "DIREITO", i % 3 === 0 ? "RESTAURADO" : "SAUDAVEL"],
          ["26", "SUPERIOR", "ESQUERDO", "SAUDAVEL"],
          ["36", "INFERIOR", "ESQUERDO", i % 4 === 1 ? "CARIE" : "SAUDAVEL"],
          ["46", "INFERIOR", "DIREITO", i % 5 === 2 ? "AUSENTE" : "SAUDAVEL"],
          ["11", "SUPERIOR", "DIREITO", "SAUDAVEL"],
          ["21", "SUPERIOR", "ESQUERDO", i % 6 === 3 ? "FRATURADO" : "SAUDAVEL"],
        ];
        for (const [numero, arcada, lado, condicao] of dentes) {
          await tx.odontogramaDente.create({
            data: {
              odontogramaId: odontograma.id, numero, tipoDente: "PERMANENTE",
              arcada, lado, condicaoGeral: condicao, ausente: condicao === "AUSENTE",
              statusTratamento: condicao === "SAUDAVEL" ? "NAO_INICIADO" : "EM_ANDAMENTO",
              tratamentoIndicado: condicao === "CARIE" ? "Restauração em resina" : condicao === "AUSENTE" ? "Implante ou prótese" : null,
              createdAt: caso.avaliacaoEm,
            },
          });
          contar("dentesOdontograma");
        }
      }
      if ([0, 3, 9, 13, 15, 17].includes(i)) { // prescrições emitidas
        const prescricao = await tx.prescricaoOdontologica.create({
          data: {
            pacienteId: caso.paciente.id, profissionalId: caso.profissional.id,
            tipo: "RECEITA", status: "EMITIDA", titulo: "Receita pós-procedimento",
            emitidaEm: caso.procedimentoEm, createdAt: caso.procedimentoEm,
            itens: {
              create: [
                { tipo: "MEDICAMENTO", ordem: 1, nome: "Dipirona 500 mg", posologia: "1 comprimido de 6/6h se dor, por até 3 dias.", quantidade: "1 caixa" },
                { tipo: "MEDICAMENTO", ordem: 2, nome: "Nimesulida 100 mg", posologia: "1 comprimido de 12/12h por 3 dias, após as refeições.", quantidade: "1 caixa" },
              ],
            },
          },
        });
        contar("prescricoes");
        void prescricao;
      }
    }

    // ---------- ortodontia (4 tratamentos) ----------
    const casosOrto = [1, 10, 18, 4]; // índices odonto com manutenção/aparelho
    const tiposOrto = ["APARELHO_FIXO", "ALINHADORES", "APARELHO_FIXO", "ALINHADORES"];
    const statusOrto = ["ATIVO", "ATIVO", "PAUSADO", "FINALIZADO"];
    for (const [k, idx] of casosOrto.entries()) {
      const caso = pacientesCriados.ODONTOLOGIA[idx];
      const inicio = dias(-inteiro(120, 300));
      const tratamento = await tx.tratamentoOrtodontico.create({
        data: {
          pacienteId: caso.paciente.id, tipo: tiposOrto[k], dataInicio: inicio,
          profissionalId: ortodontista.id, status: statusOrto[k],
          previsaoAlta: dias(inteiro(120, 420)),
          finalizadoEm: statusOrto[k] === "FINALIZADO" ? dias(-20) : null,
          motivoPausa: statusOrto[k] === "PAUSADO" ? "Pausa solicitada pelo paciente por viagem de trabalho." : null,
          observacoes: tiposOrto[k] === "ALINHADORES" ? "Troca de alinhadores a cada 14 dias." : "Manutenções mensais de arco e ligaduras.",
          createdAt: inicio,
        },
      });
      contar("tratamentosOrtodonticos");
      for (let m = 0; m < 5; m++) {
        const dataManut = somarDias(inicio, 30 * (m + 1));
        if (dataManut > AGORA) break;
        await tx.manutencaoOrtodontica.create({
          data: {
            tratamentoId: tratamento.id, data: dataManut,
            procedimento: tiposOrto[k] === "ALINHADORES" ? "Revisão de alinhadores" : "Troca de arco e ligaduras",
            profissionalId: ortodontista.id,
            status: m === 3 && k === 0 ? "FALTOU" : "REALIZADA",
            createdAt: dataManut,
          },
        });
        contar("manutencoesOrtodonticas");
      }
      if (statusOrto[k] === "ATIVO") {
        const proxima = dias(inteiro(3, 20), 15, 0);
        const ag = await tx.agendamento.create({
          data: {
            pacienteId: caso.paciente.id, profissionalId: ortodontista.id, areaSistema: "ODONTOLOGIA",
            titulo: `Manutenção ortodôntica — ${caso.paciente.nome.split(" ")[0]}`,
            procedimento: "Manutenção ortodôntica", tipo: "MANUTENCAO", status: "CONFIRMADO",
            origem: "WHATSAPP", inicio: proxima, fim: new Date(proxima.getTime() + 40 * 60000),
            sala: salas[0].nome, cor: "#4A7C9B", confirmadoEm: dias(-1), createdAt: dias(-10),
          },
        });
        contar("agendamentos");
        await tx.manutencaoOrtodontica.create({
          data: {
            tratamentoId: tratamento.id, data: proxima, procedimento: "Manutenção mensal",
            profissionalId: ortodontista.id, status: "AGENDADA", agendamentoId: ag.id,
            createdAt: dias(-10),
          },
        });
        contar("manutencoesOrtodonticas");
      }
      if (tiposOrto[k] === "ALINHADORES") {
        for (let n = 1; n <= 8; n++) {
          await tx.trocaAlinhador.create({
            data: {
              tratamentoId: tratamento.id, numero: n,
              dataTroca: somarDias(inicio, 14 * n),
              observacoes: n === 8 ? "Uso de elásticos iniciado." : null,
              createdAt: somarDias(inicio, 14 * n),
            },
          });
          contar("trocasAlinhador");
        }
      }
    }

    // ---------- laboratório de prótese (todos os status) ----------
    const pedidosDef = [
      // [índice odonto, tipo, dentes, laboratório, status, custo, envio há, prazo em, recebimento há, instalação há]
      [2, "COROA", "36", "Laboratório Sorriso Perfeito", "INSTALADO", 650, -40, -28, -27, -25],
      [12, "COROA", "16 e 26", "Laboratório Arte Dental", "EM_PRODUCAO", 1300, -18, -3, null, null], // atrasado
      [7, "PROTESE_TOTAL", "arcada superior", "Laboratório Sorriso Perfeito", "RECEBIDO", 980, -22, -8, -6, null],
      [8, "FACETA_LENTE", "11, 12, 21 e 22", "Laboratório Arte Dental", "ENVIADO", 2400, -4, 6, null, null],
      [17, "COROA", "46", "Laboratório Sorriso Perfeito", "AGUARDANDO_ENVIO", 650, null, 12, null, null],
      [0, "PROTESE_SOBRE_IMPLANTE", "36 e 46", "Laboratório Arte Dental", "EM_PRODUCAO", 2100, -10, 5, null, null],
      [13, "PONTE_FIXA", "24 a 26", "Laboratório Sorriso Perfeito", "REFEITO", 1450, -30, -12, -14, null],
      [5, "PROTESE_PARCIAL_REMOVIVEL", "arcada inferior", "Laboratório Arte Dental", "CANCELADO", 870, -35, -20, null, null],
      [18, "APARELHO", "contenção superior", "Laboratório Sorriso Perfeito", "INSTALADO", 320, -50, -42, -41, -40],
    ];
    const fluxoStatus = ["AGUARDANDO_ENVIO", "ENVIADO", "EM_PRODUCAO", "RECEBIDO", "INSTALADO"];
    for (const [idx, tipo, dentes, laboratorio, status, custo, envio, prazo, recebimento, instalacao] of pedidosDef) {
      const caso = pacientesCriados.ODONTOLOGIA[idx];
      const criadoEm = dias((envio ?? -2) - 2, 11, 0);
      const pedido = await tx.pedidoProtese.create({
        data: {
          pacienteId: caso.paciente.id, tipo, dentes, laboratorio,
          descricao: `Trabalho protético referente ao plano de tratamento (${dentes}).`,
          profissionalId: dentista.id, status,
          dataEnvio: envio === null ? null : dias(envio, 16, 0),
          prazoEntrega: dias(prazo, 18, 0),
          dataRecebimento: recebimento === null ? null : dias(recebimento, 10, 0),
          dataInstalacao: instalacao === null ? null : dias(instalacao, 14, 0),
          custoLaboratorio: custo,
          observacoes: status === "EM_PRODUCAO" && prazo < 0 ? "Laboratório avisado do atraso; cobrança registrada." : null,
          createdAt: criadoEm,
        },
        include: { paciente: { select: { nome: true } } },
      });
      contar("pedidosProtese");
      // Histórico de transições até o status atual.
      const caminho = status === "CANCELADO" ? ["AGUARDANDO_ENVIO", "ENVIADO", "CANCELADO"]
        : status === "REFEITO" ? ["AGUARDANDO_ENVIO", "ENVIADO", "EM_PRODUCAO", "RECEBIDO", "REFEITO"]
        : fluxoStatus.slice(0, fluxoStatus.indexOf(status) + 1);
      let anterior = null;
      for (const [passo, statusNovo] of caminho.entries()) {
        await tx.historicoStatusPedidoProtese.create({
          data: {
            pedidoId: pedido.id, statusAnterior: anterior, statusNovo,
            usuarioId: recepcao.id,
            observacoes: passo === 0 ? "Pedido criado a partir do plano de tratamento." : null,
            createdAt: somarDias(criadoEm, passo * 4),
          },
        });
        contar("historicoPedidosProtese");
        anterior = statusNovo;
      }
      // Conta a pagar pela regra oficial (cancelado não gera; os demais sim).
      const { conta } = await sincronizarContaPagarPedidoProtese(tx, pedido);
      if (conta) {
        contar("contasPagarLaboratorio");
        // Trabalhos já instalados: conta do laboratório baixada.
        if (status === "INSTALADO") {
          const completa = await tx.contaPagar.findUnique({
            where: { id: conta.id }, include: { parcelas: true },
          });
          const parcela = completa.parcelas[0];
          const pagoEm = somarDias(parcela.vencimento, 2);
          await tx.parcelaPagar.update({
            where: { id: parcela.id },
            data: { status: "PAGA", valorPago: parcela.valor, dataQuitacao: pagoEm },
          });
          await tx.contaPagar.update({ where: { id: conta.id }, data: { status: "PAGA" } });
          await tx.pagamentoPagar.create({
            data: {
              contaPagarId: conta.id, parcelaId: parcela.id, dataPagamento: pagoEm,
              valor: parcela.valor, formaPagamento: "TRANSFERENCIA",
              registradoPorId: equipe["financeiro@demo.local"].id, createdAt: pagoEm,
            },
          });
          contar("pagamentosPagar");
        }
      }
    }

    // ---------- estoque e compras ----------
    const categoriaProduto = await tx.categoriaProduto.create({
      data: { nome: "Insumos clínicos", codigo: "INSUMOS", grupo: "Clínico", controlaLote: true, controlaValidade: true },
    });
    const unidade = await tx.unidadeMedida.create({
      data: { nome: "Unidade", sigla: "UN", tipo: "UNIDADE", casasDecimais: 0 },
    });
    const produtosDef = [
      // [nome, categoria, área, custo, entrada, saídas, mínimo, validade em dias]
      ["Resina composta A2", "Dentística", "ODONTOLOGIA", 145, 20, 13, 5, 300],
      ["Anestésico lidocaína 2% (caixa c/ 50)", "Anestesia", "ODONTOLOGIA", 118, 12, 9, 4, 240], // abaixo do mínimo
      ["Implante titânio 4.1x10mm", "Implantodontia", "ODONTOLOGIA", 890, 10, 6, 3, 720],
      ["Luvas de procedimento (caixa)", "Descartáveis", "ODONTOLOGIA", 32, 40, 26, 10, 500],
      ["Máscaras cirúrgicas (caixa)", "Descartáveis", "ODONTOLOGIA", 18, 30, 12, 8, 500],
      ["Fio de sutura 4-0", "Cirurgia", "ODONTOLOGIA", 24, 25, 14, 6, 400],
      ["Clareador peróxido 35%", "Estética", "ODONTOLOGIA", 210, 8, 5, 2, 45], // validade próxima
      ["Toxina botulínica 100U", "Toxina", "HARMONIZACAO", 720, 15, 10, 4, 365],
      ["Ácido hialurônico 1ml", "Preenchimento", "HARMONIZACAO", 640, 18, 12, 5, 540],
      ["Bioestimulador PLLA", "Bioestimulador", "HARMONIZACAO", 980, 9, 7, 3, 480], // abaixo do mínimo
      ["Skinbooster 2ml", "Hidratação", "HARMONIZACAO", 430, 12, 7, 4, 420],
      ["Fios de PDO (pacote)", "Fios", "HARMONIZACAO", 560, 10, 6, 3, 600],
      ["Cânula 25G (caixa)", "Descartáveis", "HARMONIZACAO", 95, 14, 8, 5, 700],
      ["Álcool 70% 1L", "Higiene", "HARMONIZACAO", 12, 24, 15, 6, 365],
    ];
    const produtosCriados = [];
    for (const [nome, categoria, area, custo, entrada, saidas, minimo, validadeDias] of produtosDef) {
      const saldo = entrada - saidas;
      const produto = await tx.produto.create({
        data: {
          nome, categoria, unidadeMedida: "UN", custoUnitario: custo,
          estoqueAtual: saldo, estoqueMinimo: minimo, controlaValidade: true,
          dataValidade: dias(validadeDias), lote: `L${inteiro(1000, 9999)}`,
          categoriaId: categoriaProduto.id, unidadeMedidaId: unidade.id,
          areaSistema: area,
          localizacao: area === "ODONTOLOGIA" ? "Almoxarifado odonto" : "Almoxarifado harmonização",
          createdAt: dias(-55),
        },
      });
      contar("produtos");
      await tx.produtoEstoque.create({
        data: {
          produtoId: produto.id, saldoAtual: saldo, estoqueMinimo: minimo,
          custoMedio: custo, areaSistema: area, ultimaMovimentacaoEm: dias(-inteiro(1, 9)),
          createdAt: dias(-55),
        },
      });
      // Lote com o mesmo saldo da área: sem ele a soma dos lotes
      // divergia do saldo e a baixa automática falhava.
      await tx.produtoLote.create({
        data: {
          produtoId: produto.id, numeroLote: produto.lote,
          dataValidade: produto.dataValidade, saldoAtual: saldo,
          custoUnitario: custo, recebidoEm: dias(-55),
          ultimaMovimentacaoEm: dias(-inteiro(1, 9)), ativo: true,
          areaSistema: area, createdAt: dias(-55),
        },
      });
      // Entrada inicial + saídas de uso, com saldos coerentes.
      await tx.movimentacaoEstoque.create({
        data: {
          produtoId: produto.id, tipoMovimentacao: "ENTRADA", quantidade: entrada,
          saldoAnterior: 0, saldoPosterior: entrada, custoUnitario: custo,
          custoTotal: arredondar(custo * entrada), numeroLote: produto.lote,
          dataValidade: produto.dataValidade, origem: "COMPRA",
          responsavel: recepcao.nome, observacao: "Entrada por compra de reposição.",
          areaSistema: area, createdAt: dias(-55, 9, 30),
        },
      });
      contar("movimentacoesEstoque");
      let saldoAtual = entrada;
      const partes = saidas > 6 ? [Math.ceil(saidas / 2), saidas - Math.ceil(saidas / 2)] : [saidas];
      for (const [p, qtd] of partes.entries()) {
        await tx.movimentacaoEstoque.create({
          data: {
            produtoId: produto.id, tipoMovimentacao: "SAIDA", quantidade: qtd,
            saldoAnterior: saldoAtual, saldoPosterior: saldoAtual - qtd,
            custoUnitario: custo, custoTotal: arredondar(custo * qtd),
            numeroLote: produto.lote, origem: "USO_CLINICO",
            responsavel: area === "ODONTOLOGIA" ? dentista.nome : harmonizadora.nome,
            observacao: "Consumo em atendimentos do período.",
            areaSistema: area, createdAt: dias(-40 + p * 22, 17, 0),
          },
        });
        contar("movimentacoesEstoque");
        saldoAtual -= qtd;
      }
      produtosCriados.push({ produto, area, custo, entrada });
    }

    // Pedido de compra recebido (com conta a pagar) + um aprovado aguardando.
    async function criarPedidoCompra({ numero, fornecedorNome, area, itens, status, dataPedido }) {
      const subtotal = arredondar(itens.reduce((acc, it) => acc + it.qtd * it.custo, 0));
      const pedido = await tx.pedidoCompra.create({
        data: {
          numero, fornecedorId: fornecedores[fornecedorNome].id, areaSistema: area,
          status, dataPedido, previsaoEntrega: somarDias(dataPedido, 7),
          subtotal, valorTotal: subtotal, numeroParcelas: 2,
          primeiroVencimento: somarDias(dataPedido, 15),
          criadoPorId: recepcao.id,
          aprovadoPorId: dentista.id, aprovadoEm: somarDias(dataPedido, 1),
          recebidoEm: status === "RECEBIDO" ? somarDias(dataPedido, 6) : null,
          createdAt: dataPedido,
        },
      });
      contar("pedidosCompra");
      const itensCriados = [];
      for (const it of itens) {
        itensCriados.push(await tx.pedidoCompraItem.create({
          data: {
            pedidoCompraId: pedido.id, produtoId: it.produto.id, quantidade: it.qtd,
            quantidadeRecebida: status === "RECEBIDO" ? it.qtd : 0,
            valorUnitario: it.custo, valorTotal: arredondar(it.qtd * it.custo),
            createdAt: dataPedido,
          },
        }));
        contar("itensPedidoCompra");
      }
      if (status === "RECEBIDO") {
        const recebimento = await tx.recebimentoCompra.create({
          data: {
            pedidoCompraId: pedido.id, chaveIdempotencia: `demo-${numero}`,
            areaSistema: area, criadoPorId: recepcao.id,
            recebidoEm: somarDias(dataPedido, 6), createdAt: somarDias(dataPedido, 6),
          },
        });
        contar("recebimentosCompra");
        for (const [k, it] of itens.entries()) {
          const mov = await tx.movimentacaoEstoque.create({
            data: {
              produtoId: it.produto.id, tipoMovimentacao: "ENTRADA", quantidade: it.qtd,
              saldoAnterior: Number(it.produto.estoqueAtual),
              saldoPosterior: Number(it.produto.estoqueAtual) + it.qtd,
              custoUnitario: it.custo, custoTotal: arredondar(it.custo * it.qtd),
              origem: "COMPRA", responsavel: recepcao.nome,
              observacao: `Recebimento do pedido ${numero}.`,
              areaSistema: area, createdAt: somarDias(dataPedido, 6),
            },
          });
          contar("movimentacoesEstoque");
          await tx.recebimentoCompraItem.create({
            data: {
              recebimentoCompraId: recebimento.id, pedidoCompraItemId: itensCriados[k].id,
              quantidade: it.qtd, valorUnitario: it.custo, movimentacaoEstoqueId: mov.id,
              createdAt: somarDias(dataPedido, 6),
            },
          });
          // Atualiza saldos para bater com a movimentação de recebimento.
          const novoSaldo = Number(it.produto.estoqueAtual) + it.qtd;
          await tx.produto.update({ where: { id: it.produto.id }, data: { estoqueAtual: novoSaldo } });
          await tx.produtoEstoque.updateMany({
            where: { produtoId: it.produto.id },
            data: { saldoAtual: novoSaldo, ultimaMovimentacaoEm: somarDias(dataPedido, 6) },
          });
          await tx.produtoLote.updateMany({
            where: { produtoId: it.produto.id },
            data: { saldoAtual: novoSaldo, ultimaMovimentacaoEm: somarDias(dataPedido, 6) },
          });
          it.produto.estoqueAtual = novoSaldo;
        }
        // Conta a pagar da compra, 1ª parcela paga e 2ª pendente.
        const metade = arredondar(subtotal / 2);
        const conta = await tx.contaPagar.create({
          data: {
            areaSistema: area, categoriaId: categorias["Materiais e insumos"].id,
            fornecedorId: fornecedores[fornecedorNome].id,
            descricao: `Compra de materiais — pedido ${numero}`,
            dataCompetencia: somarDias(dataPedido, 6), valorTotal: subtotal,
            numeroParcelas: 2, status: "PARCIAL", origem: "COMPRA",
            pedidoCompraId: pedido.id, recebimentoCompraId: recebimento.id,
            createdAt: somarDias(dataPedido, 6),
            parcelas: {
              create: [
                { numero: 1, vencimento: somarDias(dataPedido, 15), valor: metade, valorPago: metade, status: "PAGA", dataQuitacao: somarDias(dataPedido, 15) },
                { numero: 2, vencimento: somarDias(dataPedido, 45), valor: arredondar(subtotal - metade), status: "PENDENTE" },
              ],
            },
          },
          include: { parcelas: { orderBy: { numero: "asc" } } },
        });
        contar("contasPagar");
        await tx.pagamentoPagar.create({
          data: {
            contaPagarId: conta.id, parcelaId: conta.parcelas[0].id,
            dataPagamento: conta.parcelas[0].dataQuitacao, valor: metade,
            formaPagamento: "BOLETO", registradoPorId: equipe["financeiro@demo.local"].id,
            createdAt: conta.parcelas[0].dataQuitacao,
          },
        });
        contar("pagamentosPagar");
      }
      return pedido;
    }
    await criarPedidoCompra({
      numero: "PC-DEMO-001", fornecedorNome: "Dental Prime Distribuidora", area: "ODONTOLOGIA",
      status: "RECEBIDO", dataPedido: dias(-32),
      itens: [
        { produto: produtosCriados[1].produto, qtd: 6, custo: produtosCriados[1].custo },
        { produto: produtosCriados[3].produto, qtd: 10, custo: produtosCriados[3].custo },
      ],
    });
    await criarPedidoCompra({
      numero: "PC-DEMO-002", fornecedorNome: "Estética Supply Brasil", area: "HARMONIZACAO",
      status: "APROVADO", dataPedido: dias(-3),
      itens: [
        { produto: produtosCriados[7].produto, qtd: 5, custo: produtosCriados[7].custo },
        { produto: produtosCriados[9].produto, qtd: 4, custo: produtosCriados[9].custo },
      ],
    });

    // ---------- contas a pagar do dia a dia ----------
    const contasDef = [
      // [descrição, categoria, fornecedor|null, valor, vencimento offset, estado]
      ["Aluguel do imóvel", "Aluguel", "Imobiliária Central", 4500, -20, "PAGA"],
      ["Aluguel do imóvel", "Aluguel", "Imobiliária Central", 4500, 10, "PENDENTE"],
      ["Energia elétrica", "Energia e água", null, 860, -15, "PAGA"],
      ["Água e esgoto", "Energia e água", null, 240, -12, "PAGA"],
      ["Internet fibra + telefonia", "Internet e telefone", null, 399, 5, "PENDENTE"],
      ["Folha de pagamento — equipe", "Folha de pagamento", null, 12800, -8, "PAGA"],
      ["Pró-labore", "Folha de pagamento", null, 8000, -8, "PAGA"],
      ["DAS — Simples Nacional", "Impostos e taxas", null, 3150, -6, "ATRASADA"],
      ["Anúncios Instagram/Google", "Marketing", null, 1200, -18, "PAGA"],
      ["Anúncios Instagram/Google", "Marketing", null, 1200, 12, "PENDENTE"],
      ["Manutenção da autoclave", "Manutenção de equipamentos", null, 650, 18, "PENDENTE"],
      ["Material de limpeza e copa", "Materiais e insumos", null, 430, -25, "PAGA"],
      ["Seguro do imóvel", "Aluguel", null, 290, -3, "ATRASADA"],
    ];
    for (const [descricao, categoriaNome, fornecedorNome, valor, vencOffset, estado] of contasDef) {
      const vencimento = dias(vencOffset, 12, 0);
      const conta = await tx.contaPagar.create({
        data: {
          areaSistema: "ODONTOLOGIA", categoriaId: categorias[categoriaNome].id,
          fornecedorId: fornecedorNome ? fornecedores[fornecedorNome].id : null,
          descricao, dataCompetencia: somarDias(vencimento, -15),
          valorTotal: valor, numeroParcelas: 1, status: estado,
          origem: categoriaNome === "Folha de pagamento" ? "FOLHA"
            : categoriaNome === "Impostos e taxas" ? "IMPOSTO"
            : categoriaNome === "Manutenção de equipamentos" ? "MANUTENCAO" : "MANUAL",
          periodicidade: ["Aluguel", "Energia e água", "Marketing"].includes(categoriaNome) ? "MENSAL" : "NAO_RECORRENTE",
          createdAt: somarDias(vencimento, -15),
          parcelas: {
            create: [{
              numero: 1, vencimento, valor,
              valorPago: estado === "PAGA" ? valor : 0,
              status: estado, dataQuitacao: estado === "PAGA" ? vencimento : null,
            }],
          },
        },
        include: { parcelas: true },
      });
      contar("contasPagar");
      if (estado === "PAGA") {
        await tx.pagamentoPagar.create({
          data: {
            contaPagarId: conta.id, parcelaId: conta.parcelas[0].id,
            dataPagamento: vencimento, valor, formaPagamento: escolher(["PIX", "BOLETO", "TRANSFERENCIA"]),
            registradoPorId: equipe["financeiro@demo.local"].id, createdAt: vencimento,
          },
        });
        contar("pagamentosPagar");
      }
    }

    // ---------- modelos de WhatsApp e bloqueios de agenda ----------
    await tx.modeloMensagemWhatsApp.createMany({
      data: [
        { nome: "Confirmação de consulta", tipo: "CONFIRMACAO", conteudo: "Olá, {nome}! Passando para confirmar seu horário na clínica. Podemos confirmar?", sistema: true },
        { nome: "Lembrete de retorno", tipo: "LEMBRETE", conteudo: "Olá, {nome}! Seu retorno está chegando. Qualquer dúvida, estamos por aqui.", sistema: true },
        { nome: "Reagendamento", tipo: "REAGENDAMENTO", conteudo: "Olá, {nome}! Precisamos remarcar seu horário. Qual o melhor dia para você?" },
      ],
    });
    contar("modelosWhatsApp", 3);
    await tx.bloqueioAgenda.createMany({
      data: [
        { titulo: "Feriado — clínica fechada", inicio: dias(9, 0, 0), fim: dias(9, 23, 59), diaInteiro: true, motivo: "Feriado municipal." },
        { profissionalId: dentista.id, titulo: "Congresso de implantodontia", inicio: dias(12, 8, 0), fim: dias(13, 18, 0), motivo: "Atualização profissional." },
        { profissionalId: harmonizadora.id, titulo: "Curso de bioestimuladores", inicio: dias(6, 8, 0), fim: dias(6, 18, 0), motivo: "Capacitação." },
      ],
    });
    contar("bloqueiosAgenda", 3);
  }, { maxWait: 30000, timeout: 240000 });

  console.log("Seed da clínica Demo concluído. Contagens:");
  for (const [chave, valor] of Object.entries(contagens).sort()) {
    console.log(`  ${chave}: ${valor}`);
  }
} finally {
  await prisma.$disconnect();
  await desconectarRegistro();
}
