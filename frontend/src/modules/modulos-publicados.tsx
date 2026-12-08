import {
  lazy,
} from "react";

import type {
  ComponentType,
  LazyExoticComponent,
} from "react";

import type {
  IconType,
} from "react-icons";

import * as FeatherIcons from "react-icons/fi";

import type {
  PerfilUsuario,
} from "../types/auth";

export type SecaoModuloPublicado =
  | "GESTAO"
  | "CLINICA"
  | "FINANCEIRO"
  | "ADMINISTRACAO";

interface DefinicaoModuloPublicado {
  recurso: string;
  rota: string;
  titulo: string;
  descricao: string;
  secao: SecaoModuloPublicado;
  ordem: number;
  icone: string;

  perfisVisualizar:
    readonly PerfilUsuario[];

  Componente:
    LazyExoticComponent<
      ComponentType
    >;
}

export interface ModuloPublicado
  extends DefinicaoModuloPublicado {
  Icone: IconType;
}

const definicoesModulosPublicados = [
  // CONSTRUTOR_IA_MODULOS_PUBLICADOS_INICIO

  // CONSTRUTOR_IA_MODULO_CONVENIOS_INICIO
  {
    recurso:
      "CONVENIOS",

    rota:
      "/convenios",

    titulo:
      "Convênios",

    descricao:
      "Cadastro de convênios odontológicos e condições comerciais de atendimento.",

    secao:
      "ADMINISTRACAO",

    ordem:
      30,

    icone:
      "FiBriefcase",

    perfisVisualizar: [
      "ADMIN",
      "RECEPCAO",
    ],

    Componente:
      lazy(
        () =>
          import(
            "../pages/Convenios"
          ),
      ),
  },
  // CONSTRUTOR_IA_MODULO_CONVENIOS_FIM

  // CONSTRUTOR_IA_MODULO_FORMAS_PAGAMENTO_INICIO
  {
    recurso:
      "FORMAS_PAGAMENTO",

    rota:
      "/formas-pagamento",

    titulo:
      "Formas de Pagamento",

    descricao:
      "Cadastro das formas de pagamento utilizadas nos recebimentos e movimentações financeiras da clínica.",

    secao:
      "FINANCEIRO",

    ordem:
      40,

    icone:
      "FiCreditCard",

    perfisVisualizar: [
      "ADMIN",
      "FINANCEIRO",
    ],

    Componente:
      lazy(
        () =>
          import(
            "../pages/FormasPagamento"
          ),
      ),
  },
  // CONSTRUTOR_IA_MODULO_FORMAS_PAGAMENTO_FIM

  // CONSTRUTOR_IA_MODULO_PROCEDIMENTOS_INICIO
  {
    recurso:
      "PROCEDIMENTOS",

    rota:
      "/procedimentos",

    titulo:
      "Procedimentos",

    descricao:
      "Cadastro dos procedimentos realizados pela clínica, incluindo preços, custos estimados, duração, retorno e controle de estoque.",

    secao:
      "CLINICA",

    ordem:
      40,

    icone:
      "FiClipboard",

    perfisVisualizar: [
      "ADMIN",
      "RECEPCAO",
      "PROFISSIONAL",
      "FINANCEIRO",
    ],

    Componente:
      lazy(
        () =>
          import(
            "../pages/Procedimentos"
          ),
      ),
  },
  // CONSTRUTOR_IA_MODULO_PROCEDIMENTOS_FIM

  // CONSTRUTOR_IA_MODULO_PRODUTOS_INICIO
  {
    recurso:
      "PRODUTOS",

    rota:
      "/produtos",

    titulo:
      "Produtos e materiais",

    descricao:
      "Cadastro dos produtos e materiais utilizados pela clínica, com controle de custos, validade, estoque mínimo e localização.",

    secao:
      "CLINICA",

    ordem:
      50,

    icone:
      "FiPackage",

    perfisVisualizar: [
      "ADMIN",
      "RECEPCAO",
      "PROFISSIONAL",
      "FINANCEIRO",
    ],

    Componente:
      lazy(
        () =>
          import(
            "../pages/Produtos"
          ),
      ),
  },
  // CONSTRUTOR_IA_MODULO_PRODUTOS_FIM

  // CONSTRUTOR_IA_MODULO_CATEGORIAS_PRODUTOS_INICIO
  {
    recurso:
      "CATEGORIAS_PRODUTOS",

    rota:
      "/categorias-produtos",

    titulo:
      "Categorias de Produtos",

    descricao:
      "Cadastro das categorias utilizadas para organizar produtos, materiais, medicamentos e insumos da clínica.",

    secao:
      "CLINICA",

    ordem:
      41,

    icone:
      "FiTag",

    perfisVisualizar: [
      "ADMIN",
      "RECEPCAO",
      "PROFISSIONAL",
      "FINANCEIRO",
    ],

    Componente:
      lazy(
        () =>
          import(
            "../pages/CategoriasProdutos"
          ),
      ),
  },
  // CONSTRUTOR_IA_MODULO_CATEGORIAS_PRODUTOS_FIM

  // CONSTRUTOR_IA_MODULO_MARCAS_PRODUTOS_INICIO
  {
    recurso:
      "MARCAS_PRODUTOS",

    rota:
      "/marcas-produtos",

    titulo:
      "Marcas de Produtos",

    descricao:
      "Cadastro das marcas e fabricantes dos produtos, materiais, medicamentos e insumos utilizados pela clínica.",

    secao:
      "CLINICA",

    ordem:
      42,

    icone:
      "FiLayers",

    perfisVisualizar: [
      "ADMIN",
      "RECEPCAO",
      "PROFISSIONAL",
      "FINANCEIRO",
    ],

    Componente:
      lazy(
        () =>
          import(
            "../pages/MarcasProdutos"
          ),
      ),
  },
  // CONSTRUTOR_IA_MODULO_MARCAS_PRODUTOS_FIM

  // CONSTRUTOR_IA_MODULO_UNIDADES_MEDIDA_INICIO
  {
    recurso:
      "UNIDADES_MEDIDA",

    rota:
      "/unidades-medida",

    titulo:
      "Unidades de Medida",

    descricao:
      "Cadastro das unidades utilizadas para controlar produtos, materiais, medicamentos e insumos da clínica.",

    secao:
      "CLINICA",

    ordem:
      43,

    icone:
      "FiBox",

    perfisVisualizar: [
      "ADMIN",
      "RECEPCAO",
      "PROFISSIONAL",
      "FINANCEIRO",
    ],

    Componente:
      lazy(
        () =>
          import(
            "../pages/UnidadesMedida"
          ),
      ),
  },
  // CONSTRUTOR_IA_MODULO_UNIDADES_MEDIDA_FIM

  // CONSTRUTOR_IA_MODULO_SALAS_ATENDIMENTO_INICIO
  {
    recurso:
      "SALAS_ATENDIMENTO",

    rota:
      "/salas-atendimento",

    titulo:
      "Salas de Atendimento",

    descricao:
      "Cadastro das salas, consultórios e ambientes utilizados nos atendimentos, procedimentos, avaliações e atividades administrativas da clínica.",

    secao:
      "ADMINISTRACAO",

    ordem:
      31,

    icone:
      "FiMapPin",

    perfisVisualizar: [
      "ADMIN",
      "RECEPCAO",
      "PROFISSIONAL",
    ],

    Componente:
      lazy(
        () =>
          import(
            "../pages/SalasAtendimento"
          ),
      ),
  },
  // CONSTRUTOR_IA_MODULO_SALAS_ATENDIMENTO_FIM

  // CONSTRUTOR_IA_MODULO_EQUIPAMENTOS_INICIO
  {
    recurso:
      "EQUIPAMENTOS",

    rota:
      "/equipamentos",

    titulo:
      "Equipamentos",

    descricao:
      "Cadastro e controle dos equipamentos, aparelhos, mobiliários e bens utilizados pela clínica, incluindo patrimônio, manutenção, garantia, localização e disponibilidade.",

    secao:
      "ADMINISTRACAO",

    ordem:
      32,

    icone:
      "FiTool",

    perfisVisualizar: [
      "ADMIN",
      "RECEPCAO",
      "PROFISSIONAL",
    ],

    Componente:
      lazy(
        () =>
          import(
            "../pages/Equipamentos"
          ),
      ),
  },
  // CONSTRUTOR_IA_MODULO_EQUIPAMENTOS_FIM

  // CONSTRUTOR_IA_MODULO_ORIGENS_PACIENTES_INICIO
  {
    recurso:
      "ORIGENS_PACIENTES",

    rota:
      "/origens-pacientes",

    titulo:
      "Origens de Pacientes",

    descricao:
      "Cadastro dos canais, campanhas, indicações e meios pelos quais os pacientes conheceram a clínica, permitindo análises de marketing, conversão, faturamento e retorno por origem.",

    secao:
      "ADMINISTRACAO",

    ordem:
      33,

    icone:
      "FiShare2",

    perfisVisualizar: [
      "ADMIN",
      "RECEPCAO",
      "PROFISSIONAL",
      "FINANCEIRO",
    ],

    Componente:
      lazy(
        () =>
          import(
            "../pages/OrigensPacientes"
          ),
      ),
  },
  // CONSTRUTOR_IA_MODULO_ORIGENS_PACIENTES_FIM

  // CONSTRUTOR_IA_MODULO_TIPOS_DOCUMENTOS_INICIO
  {
    recurso:
      "TIPOS_DOCUMENTOS",

    rota:
      "/tipos-documentos",

    titulo:
      "Tipos de Documentos",

    descricao:
      "Cadastro dos tipos de documentos utilizados pela clínica em pacientes, prontuários, procedimentos, orçamentos, contratos, exames, fotografias e assinaturas digitais.",

    secao:
      "ADMINISTRACAO",

    ordem:
      34,

    icone:
      "FiFileText",

    perfisVisualizar: [
      "ADMIN",
      "RECEPCAO",
      "PROFISSIONAL",
      "FINANCEIRO",
    ],

    Componente:
      lazy(
        () =>
          import(
            "../pages/TiposDocumentos"
          ),
      ),
  },
  // CONSTRUTOR_IA_MODULO_TIPOS_DOCUMENTOS_FIM


  // MODULO_PERSONALIZADO_MODELOS_DOCUMENTOS_INICIO
  {
    recurso:
      "MODELOS_DOCUMENTOS",

    rota:
      "/modelos-documentos",

    titulo:
      "Modelos de Documentos",

    descricao:
      "Editor de contratos, termos, receitas, atestados e documentos clínicos.",

    secao:
      "CLINICA",

    ordem:
      60,

    icone:
      "FiFileText",

    perfisVisualizar: [
      "ADMIN",
      "RECEPCAO",
      "PROFISSIONAL",
      "FINANCEIRO",
    ],

    Componente:
      lazy(
        () =>
          import(
            "../pages/ModelosDocumentos"
          ),
      ),
  },
  // MODULO_PERSONALIZADO_MODELOS_DOCUMENTOS_FIM

  // CONSTRUTOR_IA_MODULO_PRODUTO_ESTOQUE_INICIO
  {
    recurso:
      "PRODUTO_ESTOQUE",

    rota:
      "/produto-estoque",

    titulo:
      "Estoque por Área",

    descricao:
      "Saldo operacional dos produtos separado por área do sistema.",

    secao:
      "GESTAO",

    ordem:
      60,

    icone:
      "FiPackage",

    perfisVisualizar: [
      "ADMIN",
      "RECEPCAO",
      "FINANCEIRO",
    ],

    Componente:
      lazy(
        () =>
          import(
            "../pages/ProdutoEstoque"
          ),
      ),
  },
  // CONSTRUTOR_IA_MODULO_PRODUTO_ESTOQUE_FIM

  // CONSTRUTOR_IA_MODULO_MOVIMENTACAO_ESTOQUE_INICIO
  {
    recurso:
      "MOVIMENTACAO_ESTOQUE",

    rota:
      "/movimentacoes-estoque",

    titulo:
      "Movimentações de Estoque",

    descricao:
      "Histórico imutável das movimentações de estoque separado por área do sistema.",

    secao:
      "GESTAO",

    ordem:
      61,

    icone:
      "FiActivity",

    perfisVisualizar: [
      "ADMIN",
      "RECEPCAO",
      "FINANCEIRO",
    ],

    Componente:
      lazy(
        () =>
          import(
            "../pages/MovimentacaoEstoque"
          ),
      ),
  },
  // CONSTRUTOR_IA_MODULO_MOVIMENTACAO_ESTOQUE_FIM

  // CONSTRUTOR_IA_MODULO_PRODUTO_LOTE_INICIO
  {
    recurso:
      "PRODUTO_LOTE",

    rota:
      "/produto-lote",

    titulo:
      "Lotes de Estoque",

    descricao:
      "Saldos operacionais por lote de produto, separados pela área ativa do sistema.",

    secao:
      "GESTAO",

    ordem:
      62,

    icone:
      "FiArchive",

    perfisVisualizar: [
      "ADMIN",
      "RECEPCAO",
      "FINANCEIRO",
    ],

    Componente:
      lazy(
        () =>
          import(
            "../pages/ProdutoLote"
          ),
      ),
  },
  // CONSTRUTOR_IA_MODULO_PRODUTO_LOTE_FIM

// CONSTRUTOR_IA_MODULOS_PUBLICADOS_FIM
  {
    recurso: "PEDIDOS_COMPRA",
    rota: "/compras/pedidos",
    titulo: "Pedidos de Compra",
    descricao: "Reposição, aprovação e recebimento integrado ao estoque.",
    secao: "GESTAO",
    ordem: 65,
    icone: "FiShoppingCart",
    perfisVisualizar: ["ADMIN", "RECEPCAO", "FINANCEIRO"],
    Componente: lazy(() => import("../pages/PedidosCompra")),
  },
] as const satisfies
  readonly DefinicaoModuloPublicado[];

export type RecursoModuloPublicado =
  (
    typeof definicoesModulosPublicados
  )[number]["recurso"];

const iconesFeather =
  FeatherIcons as unknown as
    Record<
      string,
      IconType
    >;

export const modulosPublicados:
  readonly ModuloPublicado[] =
  definicoesModulosPublicados
    .map(
      (
        modulo,
      ) => ({
        ...modulo,

        Icone:
          iconesFeather[
            modulo.icone
          ] ||
          FeatherIcons.FiGrid,
      }),
    )
    .sort(
      (
        primeiro,
        segundo,
      ) =>
        primeiro.ordem -
        segundo.ordem,
    );

export function obterPerfisModuloPublicado(
  recurso:
    string,
) {
  const modulo =
    modulosPublicados.find(
      (
        item,
      ) =>
        item.recurso ===
        recurso,
    );

  return modulo
    ?.perfisVisualizar ??
    null;
}

export function usuarioPodeAcessarModuloPublicado(
  perfil:
    PerfilUsuario,
  recurso:
    string,
) {
  const perfis =
    obterPerfisModuloPublicado(
      recurso,
    );

  return (
    perfis?.includes(
      perfil,
    ) ??
    false
  );
}

export function obterModulosPublicadosPorSecao(
  secao:
    SecaoModuloPublicado,
) {
  return modulosPublicados.filter(
    (
      modulo,
    ) =>
      modulo.secao ===
      secao,
  );
}

export function obterPrimeiroModuloPublicadoPermitido(
  perfil:
    PerfilUsuario,
) {
  return (
    modulosPublicados.find(
      (
        modulo,
      ) => {
        const perfis =
          modulo
            .perfisVisualizar as
            readonly PerfilUsuario[];

        return perfis.includes(
          perfil,
        );
      },
    ) ??
    null
  );
}
