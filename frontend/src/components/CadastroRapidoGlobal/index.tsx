import axios from "axios";

import {
  useEffect,
  useRef,
  useState,
} from "react";

import type {
  FormEvent,
} from "react";

import {
  FiExternalLink,
  FiSave,
  FiX,
} from "react-icons/fi";

import api from "../../services/api";
import { obterAreaAtivaArmazenada } from "../../services/auth-storage";
import { exemplosPorArea } from "../../utils/area-sistema";

import "./cadastro-rapido-global.css";

type CadastroRapidoId =
  | "categoria-produto"
  | "marca-produto"
  | "unidade-medida"
  | "fornecedor"
  | "categoria-financeira"
  | "paciente"
  | "forma-pagamento"
  | "convenio"
  | "produto"
  | "procedimento"
  | "profissional";

type TipoCampoCadastroRapido =
  | "texto"
  | "email"
  | "telefone"
  | "numero"
  | "selecao"
  | "booleano";

interface CampoCadastroRapido {
  nome: string;
  rotulo: string;
  tipo: TipoCampoCadastroRapido;

  obrigatorio?: boolean;
  placeholder?: string;

  valorInicial?:
    | string
    | number
    | boolean;

  opcoes?: Array<{
    valor: string;
    rotulo: string;
  }>;
}

interface ConfiguracaoCadastroRapido {
  id: CadastroRapidoId;

  titulo: string;
  textoBotao: string;

  endpoint: string | null;
  rotaCadastroCompleto: string;

  campoRotulo: string;
  camposCorrespondencia: string[];

  campos: CampoCadastroRapido[];

  montarPayload?: (
    valores: Record<string, unknown>,
  ) => Record<string, unknown>;
}

interface CadastroAberto {
  configuracao: ConfiguracaoCadastroRapido;
  select: HTMLSelectElement;
}

interface OpcaoExtra {
  id: string;
  rotulo: string;
  // Área em que foi criada: extra de uma área não é injetado no
  // select da outra (marca/fornecedor "voltava outra").
  areaSistema?: string | null;
}

type RegistroApi =
  Record<string, unknown>;

const chaveOpcoesExtras =
  "@ClinicaFramework:cadastros-rapidos:v3";

const chavesAntigas = [
  "@ClinicaFramework:cadastrosRapidos",
  "@ClinicaFramework:cadastros-rapidos",
];

const configuracoes: Record<
  CadastroRapidoId,
  ConfiguracaoCadastroRapido
> = {
  "categoria-produto": {
    id:
      "categoria-produto",

    titulo:
      "Nova categoria de produto",

    textoBotao:
      "Nova categoria",

    endpoint:
      "/categorias-produtos",

    rotaCadastroCompleto:
      "/categorias-produtos",

    campoRotulo:
      "nome",

    camposCorrespondencia: [
      "codigo",
      "nome",
    ],

    campos: [
      {
        nome:
          "nome",

        rotulo:
          "Nome da categoria",

        tipo:
          "texto",

        obrigatorio:
          true,

        placeholder:
          "Ex.: Preenchedores",
      },

      {
        nome:
          "codigo",

        rotulo:
          "Código interno",

        tipo:
          "texto",

        placeholder:
          "Ex.: PRE",
      },

      {
        nome:
          "grupo",

        rotulo:
          "Grupo principal",

        tipo:
          "selecao",

        obrigatorio:
          true,

        valorInicial:
          "Harmonização facial",

        opcoes: [
          {
            valor:
              "Harmonização facial",

            rotulo:
              "Harmonização facial",
          },

          {
            valor:
              "Odontologia",

            rotulo:
              "Odontologia",
          },

          {
            valor:
              "Medicamentos",

            rotulo:
              "Medicamentos",
          },

          {
            valor:
              "Materiais descartáveis",

            rotulo:
              "Materiais descartáveis",
          },

          {
            valor:
              "Equipamentos",

            rotulo:
              "Equipamentos",
          },

          {
            valor:
              "Higiene e limpeza",

            rotulo:
              "Higiene e limpeza",
          },

          {
            valor:
              "Administrativo",

            rotulo:
              "Administrativo",
          },

          {
            valor:
              "Outro",

            rotulo:
              "Outro",
          },
        ],
      },

      {
        nome:
          "controlaLote",

        rotulo:
          "Controla lote",

        tipo:
          "booleano",

        valorInicial:
          false,
      },

      {
        nome:
          "controlaValidade",

        rotulo:
          "Controla validade",

        tipo:
          "booleano",

        valorInicial:
          false,
      },

      {
        nome:
          "permiteEstoqueNegativo",

        rotulo:
          "Permite estoque negativo",

        tipo:
          "booleano",

        valorInicial:
          false,
      },
    ],

    montarPayload:
      (
        valores,
      ) => ({
        nome:
          valores.nome,

        codigo:
          valores.codigo ||
          null,

        grupo:
          valores.grupo,

        controlaLote:
          Boolean(
            valores.controlaLote,
          ),

        controlaValidade:
          Boolean(
            valores.controlaValidade,
          ),

        permiteEstoqueNegativo:
          Boolean(
            valores.permiteEstoqueNegativo,
          ),

        descricao:
          null,

        ativo:
          true,
      }),
  },

  "marca-produto": {
    id:
      "marca-produto",

    titulo:
      "Nova marca de produto",

    textoBotao:
      "Nova marca",

    endpoint:
      "/marcas-produtos",

    rotaCadastroCompleto:
      "/marcas-produtos",

    campoRotulo:
      "nome",

    camposCorrespondencia: [
      "codigo",
      "nome",
    ],

    campos: [
      {
        nome:
          "nome",

        rotulo:
          "Nome da marca",

        tipo:
          "texto",

        obrigatorio:
          true,

        placeholder:
          "Ex.: Allergan",
      },

      {
        nome:
          "codigo",

        rotulo:
          "Código interno",

        tipo:
          "texto",

        placeholder:
          "Ex.: ALL",
      },

      {
        nome:
          "fabricante",

        rotulo:
          "Fabricante",

        tipo:
          "texto",

        placeholder:
          "Nome do fabricante",
      },

      {
        nome:
          "paisOrigem",

        rotulo:
          "País de origem",

        tipo:
          "texto",

        placeholder:
          "Ex.: Brasil",
      },
    ],

    montarPayload:
      (
        valores,
      ) => ({
        nome:
          valores.nome,

        codigo:
          valores.codigo ||
          null,

        fabricante:
          valores.fabricante ||
          null,

        paisOrigem:
          valores.paisOrigem ||
          null,

        telefone:
          null,

        email:
          null,

        site:
          null,

        descricao:
          null,

        ativo:
          true,
      }),
  },

  "unidade-medida": {
    id:
      "unidade-medida",

    titulo:
      "Nova unidade de medida",

    textoBotao:
      "Nova unidade",

    endpoint:
      "/unidades-medida",

    rotaCadastroCompleto:
      "/unidades-medida",

    campoRotulo:
      "nome",

    camposCorrespondencia: [
      "sigla",
      "nome",
    ],

    campos: [
      {
        nome:
          "nome",

        rotulo:
          "Nome da unidade",

        tipo:
          "texto",

        obrigatorio:
          true,

        placeholder:
          "Ex.: Mililitro",
      },

      {
        nome:
          "sigla",

        rotulo:
          "Sigla",

        tipo:
          "texto",

        obrigatorio:
          true,

        placeholder:
          "Ex.: ML",
      },

      {
        nome:
          "tipo",

        rotulo:
          "Tipo de medida",

        tipo:
          "selecao",

        obrigatorio:
          true,

        opcoes: [
          {
            valor:
              "Quantidade",

            rotulo:
              "Quantidade",
          },

          {
            valor:
              "Peso",

            rotulo:
              "Peso",
          },

          {
            valor:
              "Volume",

            rotulo:
              "Volume",
          },

          {
            valor:
              "Comprimento",

            rotulo:
              "Comprimento",
          },

          {
            valor:
              "Área",

            rotulo:
              "Área",
          },

          {
            valor:
              "Tempo",

            rotulo:
              "Tempo",
          },

          {
            valor:
              "Outro",

            rotulo:
              "Outro",
          },
        ],
      },

      {
        nome:
          "permiteFracionamento",

        rotulo:
          "Permitir fracionamento",

        tipo:
          "booleano",

        valorInicial:
          false,
      },

      {
        nome:
          "casasDecimais",

        rotulo:
          "Casas decimais",

        tipo:
          "numero",

        obrigatorio:
          true,

        valorInicial:
          0,
      },
    ],

    montarPayload:
      (
        valores,
      ) => ({
        nome:
          valores.nome,

        sigla:
          String(
            valores.sigla ||
            "",
          )
            .trim()
            .toUpperCase(),

        tipo:
          valores.tipo,

        permiteFracionamento:
          Boolean(
            valores.permiteFracionamento,
          ),

        casasDecimais:
          Number(
            valores.casasDecimais ||
            0,
          ),

        descricao:
          null,

        ativo:
          true,
      }),
  },

  fornecedor: {
    id:
      "fornecedor",

    titulo:
      "Novo fornecedor",

    textoBotao:
      "Novo fornecedor",

    endpoint:
      "/financeiro/fornecedores",

    rotaCadastroCompleto:
      "/financeiro",

    campoRotulo:
      "nomeFantasia",

    camposCorrespondencia: [
      "cpfCnpj",
      "email",
      "nomeFantasia",
      "razaoSocial",
    ],

    campos: [
      {
        nome:
          "nomeFantasia",

        rotulo:
          "Nome fantasia ou nome",

        tipo:
          "texto",

        obrigatorio:
          true,

        placeholder:
          "Ex.: Distribuidora Saúde",
      },

      {
        nome:
          "razaoSocial",

        rotulo:
          "Razão social",

        tipo:
          "texto",
      },

      {
        nome:
          "cpfCnpj",

        rotulo:
          "CPF ou CNPJ",

        tipo:
          "texto",
      },

      {
        nome:
          "telefone",

        rotulo:
          "Telefone",

        tipo:
          "telefone",
      },

      {
        nome:
          "whatsapp",

        rotulo:
          "WhatsApp",

        tipo:
          "telefone",
      },

      {
        nome:
          "email",

        rotulo:
          "E-mail",

        tipo:
          "email",
      },

      {
        nome: "areaSistema",
        rotulo: "Área do fornecedor",
        tipo: "selecao",
        obrigatorio: true,
        opcoes: [
          { valor: "ODONTOLOGIA", rotulo: "Somente Odontologia" },
          { valor: "HARMONIZACAO", rotulo: "Somente Harmonização" },
          { valor: "AMBAS", rotulo: "Ambas as áreas (compartilhado)" },
        ],
      },
    ],

    montarPayload:
      (
        valores,
      ) => ({
        nomeFantasia:
          valores.nomeFantasia,

        razaoSocial:
          valores.razaoSocial ||
          null,

        cpfCnpj:
          valores.cpfCnpj ||
          null,

        telefone:
          valores.telefone ||
          null,

        whatsapp:
          valores.whatsapp ||
          null,

        email:
          valores.email ||
          null,

        ativo:
          true,

        areaSistema:
          valores.areaSistema,
      }),
  },

  "categoria-financeira": {
    id:
      "categoria-financeira",

    titulo:
      "Nova categoria financeira",

    textoBotao:
      "Nova categoria",

    endpoint:
      "/financeiro/categorias",

    rotaCadastroCompleto:
      "/financeiro",

    campoRotulo:
      "nome",

    camposCorrespondencia: [
      "nome",
    ],

    campos: [
      {
        nome:
          "nome",

        rotulo:
          "Nome da categoria",

        tipo:
          "texto",

        obrigatorio:
          true,
      },

      {
        nome:
          "tipo",

        rotulo:
          "Tipo",

        tipo:
          "selecao",

        obrigatorio:
          true,

        opcoes: [
          {
            valor:
              "DESPESA",

            rotulo:
              "Despesa",
          },

          {
            valor:
              "RECEITA",

            rotulo:
              "Receita",
          },
        ],
      },

      {
        nome:
          "natureza",

        rotulo:
          "Natureza",

        tipo:
          "selecao",

        obrigatorio:
          true,

        opcoes: [
          {
            valor:
              "FIXA",

            rotulo:
              "Fixa",
          },

          {
            valor:
              "VARIAVEL",

            rotulo:
              "Variável",
          },

          {
            valor:
              "ESTOQUE",

            rotulo:
              "Estoque",
          },

          {
            valor:
              "IMPOSTO",

            rotulo:
              "Imposto",
          },

          {
            valor:
              "FOLHA",

            rotulo:
              "Folha",
          },

          {
            valor:
              "INVESTIMENTO",

            rotulo:
              "Investimento",
          },

          {
            valor:
              "OUTRA",

            rotulo:
              "Outra",
          },
        ],
      },
    ],

    montarPayload:
      (
        valores,
      ) => ({
        nome:
          valores.nome,

        tipo:
          valores.tipo,

        natureza:
          valores.natureza,

        categoriaPaiId:
          null,

        ativa:
          true,
      }),
  },

  paciente: {
    id:
      "paciente",

    titulo:
      "Novo paciente",

    textoBotao:
      "Novo paciente",

    endpoint:
      "/pacientes",

    rotaCadastroCompleto:
      "/pacientes",

    campoRotulo:
      "nome",

    camposCorrespondencia: [
      "cpf",
      "email",
      "whatsapp",
      "telefone",
      "nome",
    ],

    campos: [
      {
        nome:
          "nome",

        rotulo:
          "Nome do paciente",

        tipo:
          "texto",

        obrigatorio:
          true,
      },

      {
        nome:
          "telefone",

        rotulo:
          "Telefone",

        tipo:
          "telefone",
      },

      {
        nome:
          "whatsapp",

        rotulo:
          "WhatsApp",

        tipo:
          "telefone",
      },

      {
        nome:
          "email",

        rotulo:
          "E-mail",

        tipo:
          "email",
      },
    ],

    montarPayload:
      (
        valores,
      ) => ({
        nome:
          valores.nome,

        telefone:
          valores.telefone ||
          null,

        whatsapp:
          valores.whatsapp ||
          null,

        email:
          valores.email ||
          null,
      }),
  },

  "forma-pagamento": {
    id:
      "forma-pagamento",

    titulo:
      "Nova forma de pagamento",

    textoBotao:
      "Nova forma",

    endpoint:
      "/formas-pagamento",

    rotaCadastroCompleto:
      "/formas-pagamento",

    campoRotulo:
      "nome",

    camposCorrespondencia: [
      "nome",
    ],

    campos: [
      {
        nome:
          "nome",

        rotulo:
          "Nome",

        tipo:
          "texto",

        obrigatorio:
          true,
      },

      {
        nome:
          "tipo",

        rotulo:
          "Tipo",

        tipo:
          "selecao",

        obrigatorio:
          true,

        opcoes: [
          {
            valor:
              "Dinheiro",

            rotulo:
              "Dinheiro",
          },

          {
            valor:
              "Pix",

            rotulo:
              "Pix",
          },

          {
            valor:
              "Cartão de crédito",

            rotulo:
              "Cartão de crédito",
          },

          {
            valor:
              "Cartão de débito",

            rotulo:
              "Cartão de débito",
          },

          {
            valor:
              "Boleto",

            rotulo:
              "Boleto",
          },

          {
            valor:
              "Transferência",

            rotulo:
              "Transferência",
          },

          {
            valor:
              "Outro",

            rotulo:
              "Outro",
          },
        ],
      },

      {
        nome:
          "taxaPercentual",

        rotulo:
          "Taxa percentual",

        tipo:
          "numero",

        valorInicial:
          0,
      },

      {
        nome:
          "prazoRecebimentoDias",

        rotulo:
          "Prazo em dias",

        tipo:
          "numero",

        valorInicial:
          0,
      },
    ],

    montarPayload:
      (
        valores,
      ) => ({
        nome:
          valores.nome,

        tipo:
          valores.tipo,

        taxaPercentual:
          Number(
            valores.taxaPercentual ||
            0,
          ),

        prazoRecebimentoDias:
          Number(
            valores.prazoRecebimentoDias ||
            0,
          ),

        observacoes:
          null,

        ativo:
          true,
      }),
  },

  convenio: {
    id:
      "convenio",

    titulo:
      "Cadastrar convênio",

    textoBotao:
      "Novo convênio",

    endpoint:
      null,

    rotaCadastroCompleto:
      "/convenios",

    campoRotulo:
      "nome",

    camposCorrespondencia: [
      "nome",
    ],

    campos:
      [],
  },

  produto: {
    id:
      "produto",

    titulo:
      "Cadastrar produto",

    textoBotao:
      "Novo produto",

    endpoint:
      null,

    rotaCadastroCompleto:
      "/produtos",

    campoRotulo:
      "nome",

    camposCorrespondencia: [
      "nome",
    ],

    campos:
      [],
  },

  procedimento: {
    id:
      "procedimento",

    titulo:
      "Cadastrar procedimento",

    textoBotao:
      "Novo procedimento",

    endpoint:
      null,

    rotaCadastroCompleto:
      "/procedimentos",

    campoRotulo:
      "nome",

    camposCorrespondencia: [
      "nome",
    ],

    campos:
      [],
  },

  profissional: {
    id:
      "profissional",

    titulo:
      "Cadastrar profissional",

    textoBotao:
      "Novo profissional",

    endpoint:
      null,

    rotaCadastroCompleto:
      "/usuarios",

    campoRotulo:
      "nome",

    camposCorrespondencia: [
      "email",
      "nome",
    ],

    campos:
      [],
  },
};

function normalizarTexto(
  valor: unknown,
) {
  return String(
    valor ??
    "",
  )
    .normalize(
      "NFD",
    )
    .replace(
      /[\u0300-\u036f]/g,
      "",
    )
    .toLowerCase()
    .replace(
      /\s+/g,
      " ",
    )
    .trim();
}

function normalizarComparacao(
  valor: unknown,
) {
  return normalizarTexto(
    valor,
  ).replace(
    /[^a-z0-9]/g,
    "",
  );
}

function obterTextoCampo(
  select: HTMLSelectElement,
) {
  const partes: string[] = [];

  if (
    select.name
  ) {
    partes.push(
      select.name,
    );
  }

  if (
    select.id
  ) {
    partes.push(
      select.id,
    );
  }

  const ariaLabel =
    select.getAttribute(
      "aria-label",
    );

  if (
    ariaLabel
  ) {
    partes.push(
      ariaLabel,
    );
  }

  const label =
    select.closest(
      "label",
    );

  if (
    label
  ) {
    const spans =
      Array.from(
        label.children,
      ).filter(
        (
          elemento,
        ) =>
          elemento.tagName ===
          "SPAN",
      );

    for (
      const span of
      spans
    ) {
      if (
        span.textContent
      ) {
        partes.push(
          span.textContent,
        );
      }
    }
  }


  return normalizarTexto(
    partes.join(
      " ",
    ),
  );
}

function estaDentroDeFiltro(
  select: HTMLSelectElement,
) {
  let elemento: HTMLElement | null =
    select.parentElement;

  for (
    let nivel = 0;
    nivel < 7 &&
    elemento;
    nivel += 1
  ) {
    const classes =
      normalizarTexto(
        typeof elemento.className ===
          "string"
          ? elemento.className
          : "",
      );

    if (
      classes.includes(
        "filtro",
      ) ||
      classes.includes(
        "filter",
      ) ||
      classes.includes(
        "pesquisa",
      ) ||
      classes.includes(
        "search",
      )
    ) {
      return true;
    }

    elemento =
      elemento.parentElement;
  }

  return false;
}

function campoFixo(
  texto: string,
) {
  const termos = [
    "area",
    "area do fornecedor",
    "area de utilizacao",
    "situacao",
    "status",
    "ativo",
    "sexo",
    "genero",
    "estado civil",
    "uf",
    "perfil",
    "periodicidade",
    "tipo de pessoa",
    "controle de validade",
    "controla validade",
    "controla lote",
    "fracionamento",
  ];

  return termos.some(
    (
      termo,
    ) =>
      texto ===
        termo ||
      texto.startsWith(
        `${termo} `,
      ),
  );
}

function resolverCadastro(
  select: HTMLSelectElement,
): CadastroRapidoId | null {
  const cadastroDeclarado =
    select.dataset
      .cadastroRapido as
      | CadastroRapidoId
      | undefined;

  if (
    cadastroDeclarado &&
    cadastroDeclarado in
      configuracoes
  ) {
    return cadastroDeclarado;
  }

  const texto =
    obterTextoCampo(
      select,
    );

  if (
    !texto ||
    campoFixo(
      texto,
    )
  ) {
    return null;
  }

  // Campo de área (ex.: "Área do fornecedor") é seleção fixa de
  // área, nunca cadastro de fornecedor: sem isso o cadastro rápido
  // injetava fornecedores/opções dentro do select de área.
  if (texto.startsWith("area ") || texto === "area") return null;

  const rota =
    normalizarTexto(
      window.location
        .pathname,
    );

  if (
    texto.includes(
      "categoria",
    ) &&
    rota.includes(
      "produto",
    )
  ) {
    return "categoria-produto";
  }

  if (
    texto.includes(
      "categoria",
    ) &&
    (
      rota.includes(
        "financeiro",
      ) ||
      rota.includes(
        "contas-pagar",
      ) ||
      rota.includes(
        "contas-receber",
      )
    )
  ) {
    return "categoria-financeira";
  }

  if (
    texto.includes(
      "marca",
    ) ||
    texto.includes(
      "fabricante",
    )
  ) {
    return "marca-produto";
  }

  if (
    texto.includes(
      "unidade de medida",
    ) ||
    texto.includes(
      "unidademedida",
    ) ||
    texto.includes(
      "unidade medida",
    )
  ) {
    return "unidade-medida";
  }

  if (
    texto.includes(
      "fornecedor",
    )
  ) {
    return "fornecedor";
  }

  if (
    texto.includes(
      "paciente",
    ) ||
    texto.includes(
      "cliente",
    )
  ) {
    return "paciente";
  }

  if (
    texto.includes(
      "forma de pagamento",
    ) ||
    texto.includes(
      "formapagamento",
    )
  ) {
    return "forma-pagamento";
  }

  if (
    texto.includes(
      "convenio",
    )
  ) {
    return "convenio";
  }

  if (
    texto.includes(
      "procedimento",
    )
  ) {
    return "procedimento";
  }

  if (
    texto.includes(
      "profissional",
    ) ||
    texto.includes(
      "dentista",
    )
  ) {
    return "profissional";
  }

  if (
    texto.includes(
      "produto",
    ) ||
    texto.includes(
      "material",
    )
  ) {
    return "produto";
  }

  return null;
}

function extrairRegistro(
  dados: unknown,
): RegistroApi | undefined {
  if (
    !dados ||
    typeof dados !==
      "object"
  ) {
    return undefined;
  }

  const objeto =
    dados as
      RegistroApi;

  const candidatos = [
    objeto.item,
    objeto.registro,
    objeto.fornecedor,
    objeto.paciente,
    objeto.categoria,
    objeto.formaPagamento,
    objeto.dados,
    objeto,
  ];

  return candidatos.find(
    (
      candidato,
    ) =>
      Boolean(
        candidato &&
        typeof candidato ===
          "object" &&
        "id" in
          (
            candidato as
              RegistroApi
          ),
      ),
  ) as
    | RegistroApi
    | undefined;
}

function extrairLista(
  dados: unknown,
): RegistroApi[] {
  if (
    Array.isArray(
      dados,
    )
  ) {
    return dados.filter(
      (
        item,
      ): item is RegistroApi =>
        Boolean(
          item &&
          typeof item ===
            "object",
        ),
    );
  }

  if (
    !dados ||
    typeof dados !==
      "object"
  ) {
    return [];
  }

  const objeto =
    dados as
      RegistroApi;

  const chaves = [
    "itens",
    "fornecedores",
    "categorias",
    "pacientes",
    "formasPagamento",
    "convenios",
    "registros",
    "dados",
  ];

  for (
    const chave of
    chaves
  ) {
    const valor =
      objeto[
        chave
      ];

    if (
      Array.isArray(
        valor,
      )
    ) {
      return valor.filter(
        (
          item,
        ): item is RegistroApi =>
          Boolean(
            item &&
            typeof item ===
              "object",
          ),
      );
    }
  }

  return [];
}

function registroAtivo(
  registro: RegistroApi,
) {
  return (
    registro.ativo !==
      false &&
    registro.ativa !==
      false &&
    !registro.deletedAt
  );
}

function erroDuplicado(
  erro: unknown,
) {
  if (
    !axios.isAxiosError(
      erro,
    )
  ) {
    return false;
  }

  const dados =
    erro.response
      ?.data as
      | {
          erro?: string;
          mensagem?: string;
          codigo?: string;
        }
      | undefined;

  const texto =
    normalizarTexto(
      [
        dados?.erro,
        dados?.mensagem,
        dados?.codigo,
        erro.message,
      ]
        .filter(
          Boolean,
        )
        .join(
          " ",
        ),
    );

  return (
    erro.response
      ?.status ===
      409 ||
    texto.includes(
      "duplic",
    ) ||
    texto.includes(
      "ja existe",
    ) ||
    texto.includes(
      "registro com estes dados",
    )
  );
}

function obterMensagemErro(
  erro: unknown,
) {
  if (
    axios.isAxiosError(
      erro,
    )
  ) {
    const dados =
      erro.response
        ?.data as
        | {
            erro?: string;
            mensagem?: string;
          }
        | undefined;

    return (
      dados?.erro ||
      dados?.mensagem ||
      erro.message
    );
  }

  if (
    erro instanceof
    Error
  ) {
    return erro.message;
  }

  return "Não foi possível concluir o cadastro.";
}

function lerOpcoesExtras() {
  try {
    const conteudo =
      sessionStorage.getItem(
        chaveOpcoesExtras,
      );

    if (
      !conteudo
    ) {
      return {};
    }

    return JSON.parse(
      conteudo,
    ) as Partial<
      Record<
        CadastroRapidoId,
        OpcaoExtra[]
      >
    >;
  }
  catch {
    return {};
  }
}

function CadastroRapidoGlobal() {
  const [
    cadastroAberto,
    setCadastroAberto,
  ] =
    useState<CadastroAberto | null>(
      null,
    );

  const [
    valores,
    setValores,
  ] =
    useState<
      Record<string, unknown>
    >(
      {},
    );

  const [
    erro,
    setErro,
  ] =
    useState(
      "",
    );

  const [
    salvando,
    setSalvando,
  ] =
    useState(
      false,
    );

  const opcoesExtras =
    useRef<
      Partial<
        Record<
          CadastroRapidoId,
          OpcaoExtra[]
        >
      >
    >(
      lerOpcoesExtras(),
    );

  function persistirOpcoes() {
    try {
      sessionStorage.setItem(
        chaveOpcoesExtras,
        JSON.stringify(
          opcoesExtras.current,
        ),
      );
    }
    catch {
      // O navegador pode bloquear o armazenamento.
    }
  }

  function garantirOpcao(
    select: HTMLSelectElement,
    opcao: OpcaoExtra,
  ) {
    // Casamento SÓ por id (varredura 6): casar por rótulo fazia a
    // marca selecionada "voltar outra" quando havia homônimas de
    // áreas/fabricantes diferentes. E nunca remover opção que o
    // React renderizou — só extras injetados por este componente.
    const vistos = new Set<string>();
    Array.from(select.options).forEach((item) => {
      if (item.dataset.cadastroRapido !== "true") return;
      if (item.value && vistos.has(item.value)) item.remove();
      else vistos.add(item.value);
    });
    const opcaoExistente = Array.from(select.options).find(
      (item) => item.value === opcao.id,
    );

    if (opcaoExistente) {
      if (
        opcaoExistente.value === opcao.id &&
        opcaoExistente.textContent !== opcao.rotulo
      ) {
        opcaoExistente.textContent = opcao.rotulo;
      }
      return;
    }

    const elemento =
      document.createElement(
        "option",
      );

    elemento.value =
      opcao.id;

    elemento.textContent =
      opcao.rotulo;

    elemento.dataset
      .cadastroRapido =
      "true";

    select.appendChild(
      elemento,
    );
  }

  function aplicarOpcoesExtras(
    select: HTMLSelectElement,
    cadastroId: CadastroRapidoId,
  ) {
    const areaAtiva = obterAreaAtivaArmazenada();
    const opcoes = (
      opcoesExtras.current[cadastroId] || []
    ).filter(
      (opcao) =>
        !opcao.areaSistema ||
        opcao.areaSistema === "AMBAS" ||
        !areaAtiva ||
        opcao.areaSistema === areaAtiva,
    );

    for (const opcao of opcoes) {
      garantirOpcao(select, opcao);
    }
  }

  function selecionarValor(
    select: HTMLSelectElement,
    valor: string,
  ) {
    const descritor =
      Object.getOwnPropertyDescriptor(
        HTMLSelectElement.prototype,
        "value",
      );

    if (
      descritor?.set
    ) {
      descritor.set.call(
        select,
        valor,
      );
    }
    else {
      select.value =
        valor;
    }

    select.dispatchEvent(
      new Event(
        "input",
        {
          bubbles:
            true,
        },
      ),
    );

    select.dispatchEvent(
      new Event(
        "change",
        {
          bubbles:
            true,
        },
      ),
    );
  }

  function registrarOpcao(
    cadastroId: CadastroRapidoId,
    opcao: OpcaoExtra,
    selectAlvo: HTMLSelectElement,
  ) {
    const atuais =
      opcoesExtras
        .current[
          cadastroId
        ] ||
      [];

    opcoesExtras
      .current[
        cadastroId
      ] = [
        ...atuais.filter(
          (
            item,
          ) =>
            item.id !==
            opcao.id,
        ),

        opcao,
      ];

    persistirOpcoes();

    const selects =
      document.querySelectorAll<HTMLSelectElement>(
        `select[data-cadastro-rapido-tipo="${cadastroId}"]`,
      );

    for (
      const select of
      selects
    ) {
      garantirOpcao(
        select,
        opcao,
      );
    }

    garantirOpcao(
      selectAlvo,
      opcao,
    );

    requestAnimationFrame(
      () => {
        selecionarValor(
          selectAlvo,
          opcao.id,
        );
      },
    );
  }

  function abrirCadastro(
    configuracao: ConfiguracaoCadastroRapido,
    select: HTMLSelectElement,
  ) {
    if (
      !configuracao.endpoint
    ) {
      // CORRECAO_NAVEGACAO_PROCEDIMENTO_V3
      if (
        configuracao.id ===
          "procedimento"
      ) {
        // CORRECAO_NAVEGACAO_PROCEDIMENTO_V4
        // Altera a rota sem recarregar o sistema,
        // Mantem o ambiente Odontologia ativo durante a navegacao.
        window.history.pushState(
          {},
          "",
          configuracao
            .rotaCadastroCompleto,
        );

        window.dispatchEvent(
          new PopStateEvent(
            "popstate",
          ),
        );

        return;
      }

      window.open(
        configuracao
          .rotaCadastroCompleto,
        "_blank",
        "noopener,noreferrer",
      );

      return;
    }

    const iniciais:
      Record<string, unknown> =
        {};

    for (
      const campo of
      configuracao.campos
    ) {
      iniciais[
        campo.nome
      ] =
        // Grupo padrão da categoria = área ativa.
        configuracao.id === "fornecedor" && campo.nome === "areaSistema"
          ? obterAreaAtivaArmazenada() || ""
          : configuracao.id === "categoria-produto" && campo.nome === "grupo"
          ? obterAreaAtivaArmazenada() === "ODONTOLOGIA"
            ? "Odontologia"
            : obterAreaAtivaArmazenada() === "HARMONIZACAO"
              ? "Harmonização facial"
              : ""
          : campo.valorInicial ??
            (
              campo.tipo ===
              "booleano"
                ? false
                : ""
            );
    }

    setValores(
      iniciais,
    );

    setErro(
      "",
    );

    setCadastroAberto({
      configuracao,
      select,
    });
  }

  useEffect(
    () => {
      for (
        const chaveAntiga of
        chavesAntigas
      ) {
        sessionStorage.removeItem(
          chaveAntiga,
        );
      }

      function prepararSelect(
        select: HTMLSelectElement,
      ) {
        if (
          select.dataset
            .cadastroRapidoIgnorar ===
          "true"
        ) {
          return;
        }

        const tipoExistente =
          select.dataset
            .cadastroRapidoTipo as
            | CadastroRapidoId
            | undefined;

        if (
          tipoExistente
        ) {
          aplicarOpcoesExtras(
            select,
            tipoExistente,
          );

          return;
        }

        if (
          select.disabled ||
          estaDentroDeFiltro(
            select,
          )
        ) {
          return;
        }

        const cadastroId =
          resolverCadastro(
            select,
          );

        if (
          !cadastroId
        ) {
          return;
        }

        const configuracao =
          configuracoes[
            cadastroId
          ];

        select.dataset
          .cadastroRapidoTipo =
          cadastroId;

        aplicarOpcoesExtras(
          select,
          cadastroId,
        );

        const botaoExistente =
          select.parentElement
            ?.querySelector(
              `button[data-cadastro-rapido-botao="${cadastroId}"]`,
            );

        if (
          botaoExistente
        ) {
          return;
        }

        const botao =
          document.createElement(
            "button",
          );

        botao.type =
          "button";

        botao.className =
          "cadastro-rapido-global__gatilho";

        botao.dataset
          .cadastroRapidoBotao =
          cadastroId;

        botao.textContent =
          `+ ${configuracao.textoBotao}`;

        botao.addEventListener(
          "click",
          (
            evento,
          ) => {
            evento.preventDefault();
            evento.stopPropagation();

            abrirCadastro(
              configuracao,
              select,
            );
          },
        );

        select.insertAdjacentElement(
          "afterend",
          botao,
        );

        select.parentElement
          ?.classList.add(
            "cadastro-rapido-global__campo",
          );
      }

      function examinarTela() {
        const selects =
          document.querySelectorAll<HTMLSelectElement>(
            "select",
          );

        for (
          const select of
          selects
        ) {
          prepararSelect(
            select,
          );
        }
      }

      examinarTela();

      const observador =
        new MutationObserver(
          () => {
            examinarTela();
          },
        );

      observador.observe(
        document.body,
        {
          childList:
            true,

          subtree:
            true,
        },
      );

      return () => {
        observador.disconnect();

        document
          .querySelectorAll(
            ".cadastro-rapido-global__gatilho",
          )
          .forEach(
            (
              elemento,
            ) => {
              elemento.remove();
            },
          );
      };
    },
    [],
  );

  async function procurarRegistroExistente(
    configuracao: ConfiguracaoCadastroRapido,
  ) {
    if (
      !configuracao.endpoint
    ) {
      return undefined;
    }

    let termoBusca =
      "";

    for (
      const campo of
      configuracao.camposCorrespondencia
    ) {
      const valor =
        String(
          valores[
            campo
          ] ??
          "",
        ).trim();

      if (
        valor
      ) {
        termoBusca =
          valor;

        break;
      }
    }

    const resposta =
      await api.get(
        configuracao.endpoint,
        {
          params: {
            pagina:
              1,

            limite:
              100,

            busca:
              termoBusca,
          },
        },
      );

    const registros =
      extrairLista(
        resposta.data,
      );

    for (
      const campo of
      configuracao.camposCorrespondencia
    ) {
      const valorInformado =
        normalizarComparacao(
          valores[
            campo
          ],
        );

      if (
        !valorInformado
      ) {
        continue;
      }

      const encontrado =
        registros.find(
          (
            registro,
          ) =>
            normalizarComparacao(
              registro[
                campo
              ],
            ) ===
              valorInformado &&
            registroAtivo(
              registro,
            ),
        );

      if (
        encontrado
      ) {
        return encontrado;
      }
    }

    return undefined;
  }

  function obterRotuloRegistro(
    configuracao: ConfiguracaoCadastroRapido,
    registro: RegistroApi,
  ) {
    return String(
      registro[
        configuracao
          .campoRotulo
      ] ||
      registro.nome ||
      registro.nomeFantasia ||
      registro.sigla ||
      "Novo registro",
    );
  }

  function fecharModal() {
    if (
      salvando
    ) {
      return;
    }

    setCadastroAberto(
      null,
    );

    setErro(
      "",
    );
  }

  function abrirCadastroCompleto() {
    if (
      !cadastroAberto
    ) {
      return;
    }

    window.open(
      cadastroAberto
        .configuracao
        .rotaCadastroCompleto,
      "_blank",
      "noopener,noreferrer",
    );
  }

  async function salvarCadastro(
    evento: FormEvent<HTMLFormElement>,
  ) {
    evento.preventDefault();

    if (
      !cadastroAberto
    ) {
      return;
    }

    const configuracao =
      cadastroAberto
        .configuracao;

    if (
      !configuracao.endpoint
    ) {
      abrirCadastroCompleto();

      return;
    }

    for (
      const campo of
      configuracao.campos
    ) {
      if (
        !campo.obrigatorio
      ) {
        continue;
      }

      const valor =
        valores[
          campo.nome
        ];

      if (
        valor ===
          undefined ||
        valor ===
          null ||
        String(
          valor,
        ).trim() ===
          ""
      ) {
        setErro(
          `Preencha o campo ${campo.rotulo}.`,
        );

        return;
      }
    }

    try {
      setSalvando(
        true,
      );

      setErro(
        "",
      );

      const payload =
        configuracao
          .montarPayload
          ? configuracao
              .montarPayload(
                valores,
              )
          : valores;

      const resposta =
        await api.post(
          configuracao.endpoint,
          payload,
        );

      const registro =
        extrairRegistro(
          resposta.data,
        );

      if (
        !registro
      ) {
        throw new Error(
          "O servidor não retornou o registro criado.",
        );
      }

      const id =
        String(
          registro.id ||
          "",
        );

      if (
        !id
      ) {
        throw new Error(
          "O servidor não retornou o identificador do registro.",
        );
      }

      registrarOpcao(
        configuracao.id,
        {
          id,

          rotulo: (() => {
            const base = obterRotuloRegistro(configuracao, registro);
            const area =
              typeof registro.areaSistema === "string"
                ? registro.areaSistema
                : obterAreaAtivaArmazenada();
            const selo =
              area === "ODONTOLOGIA"
                ? "Odontologia"
                : area === "HARMONIZACAO"
                  ? "Harmonização"
                  : area === "AMBAS" || registro.areaSistema === null
                    ? "Ambas"
                    : null;
            return selo && !base.includes(selo) ? `${base} · ${selo}` : base;
          })(),

          areaSistema:
            typeof registro.areaSistema === "string"
              ? registro.areaSistema
              : obterAreaAtivaArmazenada(),
        },
        cadastroAberto
          .select,
      );

      window.dispatchEvent(
        new CustomEvent(
          "clinica:cadastro-rapido-criado",
          {
            detail: {
              tipo:
                configuracao.id,

              registro,
            },
          },
        ),
      );

      setCadastroAberto(
        null,
      );
    }
    catch (
      erroCadastro
    ) {
      console.error(
        erroCadastro,
      );

      if (
        erroDuplicado(
          erroCadastro,
        )
      ) {
        try {
          const existente =
            await procurarRegistroExistente(
              configuracao,
            );

          if (
            existente
          ) {
            const id =
              String(
                existente.id ||
                "",
              );

            if (
              id
            ) {
              registrarOpcao(
                configuracao.id,
                {
                  id,

                  rotulo:
                    obterRotuloRegistro(
                      configuracao,
                      existente,
                    ),
                },
                cadastroAberto
                  .select,
              );

              setCadastroAberto(
                null,
              );

              return;
            }
          }
        }
        catch (
          erroPesquisa
        ) {
          console.error(
            "Não foi possível localizar o cadastro existente.",
            erroPesquisa,
          );
        }
      }

      setErro(
        obterMensagemErro(
          erroCadastro,
        ),
      );
    }
    finally {
      setSalvando(
        false,
      );
    }
  }

  if (
    !cadastroAberto
  ) {
    return null;
  }

  const configuracao =
    cadastroAberto
      .configuracao;

  return (
    <div
      className="cadastro-rapido-global__overlay"
      role="presentation"
      onMouseDown={(
        evento,
      ) => {
        if (
          evento.target ===
          evento.currentTarget
        ) {
          fecharModal();
        }
      }}
    >
      <section
        className="cadastro-rapido-global__modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cadastro-rapido-global-titulo"
      >
        <header className="cadastro-rapido-global__cabecalho">
          <div>
            <span>
              Cadastro rápido
            </span>

            <h2 id="cadastro-rapido-global-titulo">
              {configuracao.titulo}
            </h2>

            <p>
              Cadastre sem perder os dados preenchidos na tela atual.
            </p>
          </div>

          <button
            type="button"
            className="cadastro-rapido-global__fechar"
            onClick={
              fecharModal
            }
            aria-label="Fechar"
            disabled={
              salvando
            }
          >
            <FiX />
          </button>
        </header>

        {erro && (
          <div
            className="cadastro-rapido-global__erro"
            role="alert"
          >
            {erro}
          </div>
        )}

        <form
          onSubmit={
            salvarCadastro
          }
        >
          <div className="cadastro-rapido-global__grade">
            {configuracao.campos.map(
              (
                campo,
              ) => {
                if (
                  campo.tipo ===
                  "booleano"
                ) {
                  return (
                    <label
                      key={
                        campo.nome
                      }
                      className="cadastro-rapido-global__checkbox"
                    >
                      <input
                        type="checkbox"
                        checked={
                          Boolean(
                            valores[
                              campo.nome
                            ],
                          )
                        }
                        onChange={(
                          eventoCampo,
                        ) => {
                          setValores(
                            (
                              atual,
                            ) => ({
                              ...atual,

                              [campo.nome]:
                                eventoCampo
                                  .target
                                  .checked,
                            }),
                          );
                        }}
                      />

                      <span>
                        {campo.rotulo}
                      </span>
                    </label>
                  );
                }

                return (
                  <label
                    key={
                      campo.nome
                    }
                  >
                    <span>
                      {campo.rotulo}

                      {campo.obrigatorio
                        ? " *"
                        : ""}
                    </span>

                    {campo.tipo ===
                    "selecao" ? (
                      <select
                        data-cadastro-rapido-ignorar="true"
                        value={
                          String(
                            valores[
                              campo.nome
                            ] ??
                            "",
                          )
                        }
                        onChange={(
                          eventoCampo,
                        ) => {
                          setValores(
                            (
                              atual,
                            ) => ({
                              ...atual,

                              [campo.nome]:
                                eventoCampo
                                  .target
                                  .value,
                            }),
                          );
                        }}
                        required={
                          campo.obrigatorio
                        }
                      >
                        <option value="">Selecione</option>
                        {campo.opcoes
                          ?.filter(
                            (opcao) =>
                              campo.nome !== "grupo" ||
                              (obterAreaAtivaArmazenada() === "ODONTOLOGIA"
                                ? opcao.valor !== "Harmonização facial"
                                : obterAreaAtivaArmazenada() === "HARMONIZACAO"
                                  ? opcao.valor !== "Odontologia"
                                  : true),
                          )
                          .map(
                          (
                            opcao,
                          ) => (
                            <option
                              key={
                                opcao.valor
                              }
                              value={
                                opcao.valor
                              }
                            >
                              {opcao.rotulo}
                            </option>
                          ),
                        )}
                      </select>
                    ) : (
                      <input
                        type={
                          campo.tipo ===
                          "email"
                            ? "email"
                            : campo.tipo ===
                                "numero"
                              ? "number"
                              : campo.tipo ===
                                  "telefone"
                                ? "tel"
                                : "text"
                        }
                        value={
                          String(
                            valores[
                              campo.nome
                            ] ??
                            "",
                          )
                        }
                        onChange={(
                          eventoCampo,
                        ) => {
                          setValores(
                            (
                              atual,
                            ) => ({
                              ...atual,

                              [campo.nome]:
                                eventoCampo
                                  .target
                                  .value,
                            }),
                          );
                        }}
                        placeholder={
                          // Exemplo da área ativa, nunca da outra.
                          cadastroAberto.configuracao.id === "categoria-produto" && campo.nome === "nome"
                            ? exemplosPorArea.categoriaProduto(obterAreaAtivaArmazenada())
                            : cadastroAberto.configuracao.id === "categoria-produto" && campo.nome === "codigo"
                              ? exemplosPorArea.codigoCategoriaProduto(obterAreaAtivaArmazenada())
                              : cadastroAberto.configuracao.id === "marca-produto" && campo.nome === "nome"
                                ? exemplosPorArea.marca(obterAreaAtivaArmazenada())
                                : cadastroAberto.configuracao.id === "marca-produto" && campo.nome === "codigo"
                                  ? exemplosPorArea.codigoMarca(obterAreaAtivaArmazenada())
                                  : campo.placeholder
                        }
                        required={
                          campo.obrigatorio
                        }
                        step={
                          campo.tipo ===
                          "numero"
                            ? "any"
                            : undefined
                        }
                      />
                    )}
                  </label>
                );
              },
            )}
          </div>

          <footer className="cadastro-rapido-global__acoes">
            <button
              type="button"
              className="cadastro-rapido-global__secundario"
              onClick={
                abrirCadastroCompleto
              }
              disabled={
                salvando
              }
            >
              <FiExternalLink />

              Abrir cadastro completo
            </button>

            <button
              type="submit"
              className="cadastro-rapido-global__salvar"
              disabled={
                salvando
              }
            >
              {!salvando && (
                <FiSave />
              )}

              {salvando
                ? "Salvando..."
                : "Salvar e selecionar"}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}

export default CadastroRapidoGlobal;