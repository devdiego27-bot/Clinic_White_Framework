import {
  especificacaoModuloSchema,
} from "../schemas/modulo.schema.js";

const rotasReservadas =
  new Set([
    "auth",
    "usuarios",
    "auditorias",
    "pacientes",
    "agenda",
    "agendamentos",
    "financeiro",
    "orcamentos",
    "anamneses",
    "evolucoes",
    "fotos",
    "construtor-ia",
  ]);

const modelosReservados =
  new Set([
    "Usuario",
    "Paciente",
    "Agendamento",
    "BloqueioAgenda",
    "Anamnese",
    "Evolucao",
    "FotoPaciente",
    "Orcamento",
    "ContaReceber",
    "ParcelaReceber",
    "PagamentoReceber",
    "CategoriaFinanceira",
    "Fornecedor",
    "Auditoria",
    "ConstrutorIaGeracao",
  ]);

const tabelasReservadas =
  new Set([
    "usuarios",
    "pacientes",
    "agendamentos",
    "bloqueios_agenda",
    "anamneses",
    "evolucoes",
    "fotos_pacientes",
    "orcamentos",
    "contas_receber",
    "parcelas_receber",
    "pagamentos_receber",
    "categorias_financeiras",
    "fornecedores",
    "auditorias",
    "construtor_ia_geracoes",
  ]);

function formatarCaminhoErro(
  caminho,
) {
  if (
    !Array.isArray(
      caminho,
    ) ||
    caminho.length ===
      0
  ) {
    return "especificacao";
  }

  return caminho.join(
    ".",
  );
}

function formatarErrosZod(
  erro,
) {
  return erro.issues.map(
    (
      problema,
    ) => ({
      caminho:
        formatarCaminhoErro(
          problema.path,
        ),

      codigo:
        problema.code,

      mensagem:
        problema.message,
    }),
  );
}

function validarConflitosReservados(
  especificacao,
) {
  const erros = [];

  if (
    rotasReservadas.has(
      especificacao.rota,
    )
  ) {
    erros.push({
      caminho:
        "rota",

      codigo:
        "rota_reservada",

      mensagem:
        "Esta rota já pertence a um módulo existente do Marcella ERP.",
    });
  }

  if (
    modelosReservados.has(
      especificacao.modelo
        .nome,
    )
  ) {
    erros.push({
      caminho:
        "modelo.nome",

      codigo:
        "modelo_reservado",

      mensagem:
        "Este modelo já pertence a uma funcionalidade existente.",
    });
  }

  if (
    tabelasReservadas.has(
      especificacao.modelo
        .tabela,
    )
  ) {
    erros.push({
      caminho:
        "modelo.tabela",

      codigo:
        "tabela_reservada",

      mensagem:
        "Esta tabela já pertence a uma funcionalidade existente.",
    });
  }

  return erros;
}

export function validarEspecificacaoModulo(
  entrada,
) {
  const resultado =
    especificacaoModuloSchema
      .safeParse(
        entrada,
      );

  if (
    !resultado.success
  ) {
    return {
      sucesso:
        false,

      valida:
        false,

      especificacao:
        null,

      erros:
        formatarErrosZod(
          resultado.error,
        ),
    };
  }

  const conflitos =
    validarConflitosReservados(
      resultado.data,
    );

  if (
    conflitos.length >
    0
  ) {
    return {
      sucesso:
        false,

      valida:
        false,

      especificacao:
        null,

      erros:
        conflitos,
    };
  }

  return {
    sucesso:
      true,

    valida:
      true,

    especificacao:
      resultado.data,

    erros: [],
  };
}