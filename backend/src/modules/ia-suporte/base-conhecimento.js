export const BASE_CONHECIMENTO_MARCELLAERP = [
  {
    id: "visao-geral",
    titulo: "Visão geral do MarcellaERP",
    areas: ["GLOBAL", "ODONTOLOGIA", "HARMONIZACAO"],
    rotas: ["/dashboard"],
    palavrasChave: [
      "marcellaerp",
      "sistema",
      "conhecer",
      "começar",
      "comecar",
      "tour",
      "ajuda",
    ],
    conteudo: `
O MarcellaERP é um sistema de gestão para Odontologia e Harmonização.
Ele reúne pacientes, agenda, prontuários, procedimentos, financeiro,
estoque, produção profissional, repasses, relatórios, usuários e configurações.

O sistema possui dois ambientes principais:
- ODONTOLOGIA
- HARMONIZACAO

A área ativa altera os dados e funcionalidades apresentados ao usuário.
O acesso também depende das permissões do perfil conectado.
`.trim(),
  },

  {
    id: "pacientes",
    titulo: "Pacientes",
    areas: ["ODONTOLOGIA", "HARMONIZACAO"],
    rotas: [
      "/pacientes",
      "/dashboard-pacientes",
    ],
    palavrasChave: [
      "paciente",
      "pacientes",
      "cadastro",
      "cadastrar",
      "vip",
      "retorno",
      "contato",
      "inativo",
    ],
    conteudo: `
O módulo Pacientes permite cadastrar, localizar, editar e acompanhar pacientes.

Existe um cadastro mestre de paciente.
Um mesmo paciente pode estar vinculado à Odontologia, à Harmonização
ou às duas áreas sem necessidade de duplicar o cadastro.

A listagem de pacientes respeita a área atualmente ativa.
No cadastro e edição é possível definir as áreas de atendimento.
`.trim(),
  },

  {
    id: "agenda",
    titulo: "Agenda",
    areas: ["ODONTOLOGIA", "HARMONIZACAO"],
    rotas: [
      "/agenda",
      "/confirmacoes",
    ],
    palavrasChave: [
      "agenda",
      "agendar",
      "consulta",
      "atendimento",
      "horario",
      "horário",
      "remarcar",
      "cancelar",
    ],
    conteudo: `
A Agenda é usada para organizar os atendimentos da clínica.

Ao criar um agendamento, os pacientes disponíveis devem respeitar
a área ativa do sistema.

O acesso às funções da agenda depende das permissões do usuário.
`.trim(),
  },

  {
    id: "odontologia-paciente",
    titulo: "Perfil odontológico do paciente",
    areas: ["ODONTOLOGIA"],
    rotas: ["/pacientes/"],
    palavrasChave: [
      "odontograma",
      "prontuario",
      "prontuário",
      "anamnese odontologica",
      "anamnese odontológica",
      "plano de tratamento",
      "receituario",
      "receituário",
    ],
    conteudo: `
No ambiente Odontologia, o perfil do paciente possui recursos específicos.

Entre eles:
- Prontuário e odontograma
- Anamnese odontológica
- Plano de tratamento
- Financeiro
- Receituário e documentos

O plano de tratamento organiza os procedimentos planejados para o paciente.
`.trim(),
  },

  {
    id: "harmonizacao-paciente",
    titulo: "Perfil de Harmonização do paciente",
    areas: ["HARMONIZACAO"],
    rotas: ["/pacientes/"],
    palavrasChave: [
      "harmonizacao",
      "harmonização",
      "evolucao",
      "evolução",
      "foto",
      "fotos",
      "orcamento",
      "orçamento",
    ],
    conteudo: `
No ambiente Harmonização, o perfil do paciente possui recursos como:

- Dados
- Anamnese
- Prontuário
- Fotos
- Orçamentos
- Documentos
- Financeiro

Evoluções clínicas podem registrar procedimentos realizados
e, quando configurado, gerar consumo de insumos.
`.trim(),
  },

  {
    id: "procedimentos",
    titulo: "Procedimentos",
    areas: ["ODONTOLOGIA", "HARMONIZACAO"],
    rotas: ["/procedimentos"],
    palavrasChave: [
      "procedimento",
      "procedimentos",
      "valor",
      "duracao",
      "duração",
      "repasse",
      "insumo",
    ],
    conteudo: `
O cadastro de Procedimentos define serviços oferecidos pela clínica.

Um procedimento pode possuir:
- Valor padrão
- Duração
- Regra de repasse profissional
- Controle de estoque
- Insumos relacionados

As configurações podem variar de acordo com a área do sistema.
`.trim(),
  },

  {
    id: "financeiro",
    titulo: "Financeiro",
    areas: ["ODONTOLOGIA", "HARMONIZACAO"],
    rotas: ["/financeiro"],
    palavrasChave: [
      "financeiro",
      "conta",
      "pagar",
      "receber",
      "pagamento",
      "estorno",
      "fornecedor",
      "categoria financeira",
    ],
    conteudo: `
O módulo Financeiro gerencia contas a pagar e receber.

Também possui recursos relacionados a:
- Categorias financeiras
- Fornecedores
- Pagamentos
- Estornos
- Controle financeiro da clínica

Informações financeiras não devem ser fornecidas a usuários
que não possuem permissão para acessar o módulo Financeiro.
`.trim(),
  },

  {
    id: "estoque",
    titulo: "Estoque",
    areas: ["ODONTOLOGIA", "HARMONIZACAO"],
    rotas: [
      "/produtos",
      "/produto-estoque",
      "/produto-lote",
      "/movimentacoes-estoque",
      "/compras/pedidos",
    ],
    palavrasChave: [
      "estoque",
      "produto",
      "produtos",
      "lote",
      "validade",
      "movimentacao",
      "movimentação",
      "compra",
      "insumo",
    ],
    conteudo: `
O estoque possui produtos, saldos, lotes, movimentações e compras.

Produtos podem possuir controle de validade e estoque mínimo.

Procedimentos configurados com controle de estoque podem consumir
insumos durante os fluxos clínicos.
`.trim(),
  },

  {
    id: "producao-repasses",
    titulo: "Produção e Repasses",
    areas: ["ODONTOLOGIA", "HARMONIZACAO"],
    rotas: ["/producao-repasse"],
    palavrasChave: [
      "producao",
      "produção",
      "repasse",
      "profissional",
      "fechamento",
      "liquidado",
      "compensado",
    ],
    conteudo: `
Produção e Repasses acompanha os valores produzidos pelos profissionais.

O módulo trabalha com:
- Produção profissional
- Valores de repasse
- Custos profissionais
- Liberação de produção
- Fechamento de repasse
- Pagamento
- Compensações
- Histórico de fechamentos
`.trim(),
  },

  {
    id: "relatorios",
    titulo: "Relatórios",
    areas: ["ODONTOLOGIA", "HARMONIZACAO"],
    rotas: ["/relatorios"],
    palavrasChave: [
      "relatorio",
      "relatório",
      "relatorios",
      "relatórios",
      "pdf",
      "excel",
      "exportar",
    ],
    conteudo: `
O módulo Relatórios consolida informações gerenciais do MarcellaERP.

Existem relatórios relacionados à produção e aos repasses profissionais.
Os resultados respeitam a área ativa.

Quando disponível no relatório, os dados podem ser exportados
em PDF ou Excel.
`.trim(),
  },

  {
    id: "usuarios-permissoes",
    titulo: "Usuários e permissões",
    areas: ["GLOBAL"],
    rotas: ["/usuarios"],
    palavrasChave: [
      "usuario",
      "usuário",
      "usuarios",
      "usuários",
      "permissao",
      "permissão",
      "perfil",
      "recepcao",
      "recepção",
      "profissional",
      "financeiro",
      "primeiro acesso",
    ],
    conteudo: `
O MarcellaERP possui controle de usuários, perfis e permissões.

Entre os perfis usados pelo sistema estão:
- ADMIN
- RECEPCAO
- PROFISSIONAL
- FINANCEIRO

O usuário pode possuir áreas permitidas e área inicial.

Novos usuários podem ser configurados para realizar troca obrigatória
da senha no primeiro acesso.
`.trim(),
  },

  {
    id: "ambientes",
    titulo: "Odontologia e Harmonização",
    areas: ["GLOBAL"],
    rotas: [],
    palavrasChave: [
      "odontologia",
      "harmonizacao",
      "harmonização",
      "ambiente",
      "area",
      "área",
      "trocar",
    ],
    conteudo: `
O MarcellaERP trabalha com dois ambientes clínicos:
ODONTOLOGIA e HARMONIZACAO.

A troca de ambiente altera os dados exibidos de acordo com a área ativa.

Um usuário somente pode acessar as áreas autorizadas para seu perfil.
Pacientes podem estar vinculados a uma ou às duas áreas.
`.trim(),
  },
];

export function normalizarTexto(valor = "") {
  return String(valor)
    .normalize("NFD")
    .replace(
      /[\u0300-\u036f]/g,
      "",
    )
    .toLowerCase()
    .trim();
}

export function selecionarConhecimento({
  mensagem = "",
  rota = "",
  area = "",
  limite = 5,
} = {}) {
  const texto =
    normalizarTexto(mensagem);

  const rotaAtual =
    String(rota || "");

  const areaAtual =
    String(area || "")
      .trim()
      .toUpperCase();

  return BASE_CONHECIMENTO_MARCELLAERP
    .map(
      (item) => {
        let pontuacao =
          0;

        if (
          item.areas.includes(
            "GLOBAL",
          ) ||
          item.areas.includes(
            areaAtual,
          )
        ) {
          pontuacao +=
            1;
        } else {
          return {
            ...item,
            pontuacao:
              -1000,
          };
        }

        for (
          const rotaItem
          of item.rotas
        ) {
          if (
            rotaItem &&
            rotaAtual.startsWith(
              rotaItem,
            )
          ) {
            pontuacao +=
              8;
          }
        }

        for (
          const palavra
          of item.palavrasChave
        ) {
          const termo =
            normalizarTexto(
              palavra,
            );

          if (
            termo &&
            texto.includes(
              termo,
            )
          ) {
            pontuacao +=
              4;
          }
        }

        return {
          ...item,
          pontuacao,
        };
      },
    )
    .filter(
      (item) =>
        item.pontuacao > 0,
    )
    .sort(
      (a, b) =>
        b.pontuacao -
        a.pontuacao,
    )
    .slice(
      0,
      limite,
    );
}
