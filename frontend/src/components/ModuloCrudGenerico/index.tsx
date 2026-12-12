import axios from "axios";

import {
  type FormEvent,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  useAuth,
} from "../../contexts/AuthContext";

import api from "../../services/api";

import "./modulo-crud-generico.css";

export type PerfilModuloCrud =
  | "ADMIN"
  | "RECEPCAO"
  | "PROFISSIONAL"
  | "FINANCEIRO";

export type TipoCampoModuloCrud =
  | "texto"
  | "texto_longo"
  | "email"
  | "telefone"
  | "cpf"
  | "cnpj"
  | "data"
  | "data_hora"
  | "inteiro"
  | "decimal"
  | "moeda"
  | "booleano"
  | "selecao"
  | "relacao";

export interface OpcaoCampoModuloCrud {
  valor: string;
  rotulo: string;
}

export interface RegraVisibilidadeCampoModuloCrud {
  campo: string;
  valores: string[];
}

export interface CampoModuloCrud {
  nome: string;
  rotulo: string;
  tipo: TipoCampoModuloCrud;
  obrigatorio: boolean;
  unico: boolean;
  exibirNaListagem: boolean;
  permitirFiltro: boolean;
  permitirPesquisa: boolean;
  precisao?: number;
  escala?: number;
  placeholder?: string;
  somenteLeitura?: boolean;
  relacao?: {
    modelo: string;
    campoValor: string;
    campoRotulo: string;
    rota?: string;
  };

  ignorarCadastroRapido?: boolean;

  opcoes?: Array<
    string |
    OpcaoCampoModuloCrud
  >;

  exibirQuando?:
    RegraVisibilidadeCampoModuloCrud;

  // Formatação só de exibição na listagem (ex.: esconder o ID
  // interno do responsável). Não altera o valor salvo nem o
  // enviado à API.
  formatarValorListagem?:
    (valor: unknown) => string;
}

export interface CampoAcaoModuloCrud {
  nome: string;
  rotulo: string;
  tipo: TipoCampoModuloCrud;
  obrigatorio: boolean;
  placeholder?: string;
  opcoes?: Array<string | OpcaoCampoModuloCrud>;
  relacao?: CampoModuloCrud["relacao"];
}

function obterValorOpcao(
  opcao:
    string |
    OpcaoCampoModuloCrud,
) {
  return typeof opcao ===
    "string"
    ? opcao
    : opcao.valor;
}

function obterRotuloOpcao(
  opcao:
    string |
    OpcaoCampoModuloCrud,
) {
  return typeof opcao ===
    "string"
    ? opcao
    : opcao.rotulo;
}

function campoDeveSerExibido(
  campo:
    CampoModuloCrud,
  formulario:
    FormularioModulo,
) {
  const regra =
    campo.exibirQuando;

  if (!regra) {
    return true;
  }

  const valorAtual =
    String(
      formulario[
        regra.campo
      ] ??
      "",
    );

  return regra
    .valores
    .includes(
      valorAtual,
    );
}

export interface PermissoesModuloCrud {
  visualizar: PerfilModuloCrud[];
  criar: PerfilModuloCrud[];
  editar: PerfilModuloCrud[];
  excluir: PerfilModuloCrud[];
}

export interface RecursosModuloCrud {
  listagem: boolean;
  cadastro: boolean;
  edicao: boolean;
  exclusao: boolean;
  filtros: boolean;
  paginacao: boolean;
  auditoria: boolean;
  exclusaoLogica: boolean;
}

export interface ConfiguracaoModuloCrud {
  titulo: string;
  descricao: string;
  rota: string;

  secao:
    | "GESTAO"
    | "CLINICA"
    | "FINANCEIRO"
    | "ADMINISTRACAO";

  campos: CampoModuloCrud[];
  permissoes: PermissoesModuloCrud;
  recursos: RecursosModuloCrud;
  obterIndicadorRegistro?: (
    registro: RegistroModulo,
  ) => IndicadorRegistroModulo | null;
  acoes?: Array<{
    nome: string;
    rotulo: string;
    metodo: "POST" | "PUT" | "PATCH" | "DELETE";
    rota: string;
    perfis: PerfilModuloCrud[];
    campos: CampoAcaoModuloCrud[];
    confirmacao?: string;
    visivelNoFrontend: boolean;
  }>;
}

export interface IndicadorRegistroModulo {
  rotulo: string;
  tom: "danger" | "warning" | "success" | "neutral";
}

export interface RegistroModulo {
  id: string;

  createdAt?: string;
  updatedAt?: string;
  deletedAt?: string | null;

  [campo: string]:
    unknown;
}

interface PaginacaoModulo {
  pagina: number;
  limite: number;
  total: number;
  totalPaginas: number;
}

interface RespostaListaModulo {
  itens: RegistroModulo[];
  paginacao: PaginacaoModulo;
}

function CampoRelacaoAutocomplete({ campo, rota, valor, alterar }: {
  campo: Pick<CampoModuloCrud, "nome" | "rotulo" | "obrigatorio" | "placeholder" | "relacao">;
  rota: string;
  valor: string;
  alterar: (valor: string) => void;
}) {
  const [busca, setBusca] = useState("");
  const [opcoes, setOpcoes] = useState<OpcaoCampoModuloCrud[]>([]);

  useEffect(() => {
    const termo = busca.trim();
    if (termo.length < 2) { setOpcoes([]); return; }
    const temporizador = window.setTimeout(() => {
      void api.get<{ itens: OpcaoCampoModuloCrud[] }>(
        `/${rota}/relacoes/${campo.nome}/opcoes`,
        { params: { busca: termo, limite: 20 } },
      ).then((resposta) => setOpcoes(resposta.data.itens)).catch(() => setOpcoes([]));
    }, 250);
    return () => window.clearTimeout(temporizador);
  }, [busca, campo.nome, rota]);

  return (
    <div className="modulo-crud-relation">
      <input
        type="search"
        required={campo.obrigatorio}
        value={busca}
        onChange={(event) => { setBusca(event.target.value); alterar(""); }}
        placeholder={campo.placeholder ?? `Busque ${campo.rotulo.toLowerCase()}`}
        autoComplete="off"
      />
      {opcoes.length > 0 && (
        <div className="modulo-crud-relation-options">
          {opcoes.map((opcao) => (
            <button key={opcao.valor} type="button" onClick={() => { alterar(opcao.valor); setBusca(opcao.rotulo); setOpcoes([]); }}>
              {opcao.rotulo}
            </button>
          ))}
        </div>
      )}
      <input type="hidden" value={valor} />
    </div>
  );
}

type ValorFormulario =
  | string
  | boolean;

type FormularioModulo =
  Record<
    string,
    ValorFormulario
  >;

type FiltrosModulo =
  Record<
    string,
    string
  >;

const paginacaoInicial:
  PaginacaoModulo = {
    pagina:
      1,

    limite:
      10,

    total:
      0,

    totalPaginas:
      1,
  };

const nomesSecoes = {
  GESTAO:
    "Gestão",

  CLINICA:
    "Clínica",

  FINANCEIRO:
    "Financeiro",

  ADMINISTRACAO:
    "Administração",
};

function criarFormularioInicial(
  campos:
    CampoModuloCrud[],
): FormularioModulo {
  const formulario:
    FormularioModulo = {};

  for (
    const campo of
    campos
  ) {
    if (campo.somenteLeitura) {
      continue;
    }
    if (
      campo.tipo ===
      "booleano"
    ) {
      formulario[
        campo.nome
      ] =
        campo.nome ===
        "ativo";

      continue;
    }

    if (
      campo.tipo ===
        "selecao" &&
      campo.opcoes?.length
    ) {
      formulario[
        campo.nome
      ] =
        obterValorOpcao(
          campo.opcoes[
            0
          ],
        );

      continue;
    }

    formulario[
      campo.nome
    ] =
      "";
  }

  return formulario;
}

function criarFiltrosIniciais(
  campos:
    CampoModuloCrud[],
): FiltrosModulo {
  const filtros:
    FiltrosModulo = {};

  for (
    const campo of
    campos
  ) {
    if (
      campo.permitirFiltro
    ) {
      filtros[
        campo.nome
      ] =
        "";
    }
  }

  return filtros;
}

function usuarioPossuiPermissao(
  perfil:
    string |
    undefined,
  perfis:
    PerfilModuloCrud[],
) {
  if (
    !perfil
  ) {
    return false;
  }

  return perfis.includes(
    perfil as
      PerfilModuloCrud,
  );
}

function obterMensagemErro(
  error:
    unknown,
  mensagemPadrao:
    string,
) {
  if (
    axios.isAxiosError(
      error,
    )
  ) {
    const dadosErro =
      error.response
        ?.data as
        | {
            erro?: unknown;
            mensagem?: unknown;
            message?: unknown;
            detalhes?: unknown;
          }
        | undefined;

    // A mensagem do backend (ex.: duplicidade de categoria ou de
    // unidade) precisa chegar clara ao usuário, qualquer que seja
    // o campo em que a API a devolveu.
    for (
      const candidata of [
        dadosErro?.erro,
        dadosErro?.mensagem,
        dadosErro?.message,
        dadosErro?.detalhes,
      ]
    ) {
      if (
        typeof candidata ===
          "string" &&
        candidata.trim()
      ) {
        return candidata;
      }

      if (
        Array.isArray(
          candidata,
        )
      ) {
        const textos =
          candidata.filter(
            (
              item,
            ): item is string =>
              typeof item ===
                "string" &&
              Boolean(
                item.trim(),
              ),
          );

        if (
          textos.length >
          0
        ) {
          return textos.join(
            " ",
          );
        }
      }
    }

    if (
      error.response
        ?.status ===
      409
    ) {
      return "Já existe um registro com esses dados. Verifique se não é uma duplicidade (por exemplo, categoria ou unidade já cadastrada) e tente novamente.";
    }

    if (
      error.response
        ?.status ===
      403
    ) {
      return "Você não possui permissão para realizar esta ação.";
    }

    if (
      error.response
        ?.status ===
      404
    ) {
      return "O registro solicitado não foi encontrado.";
    }
  }

  return mensagemPadrao;
}

function converterDataParaFormulario(
  valor:
    unknown,
  tipo:
    TipoCampoModuloCrud,
) {
  if (
    valor === null ||
    valor === undefined ||
    valor === ""
  ) {
    return "";
  }

  const texto =
    String(
      valor,
    );

  if (
    tipo ===
    "data"
  ) {
    return texto.slice(
      0,
      10,
    );
  }

  if (
    tipo ===
    "data_hora"
  ) {
    return texto.slice(
      0,
      16,
    );
  }

  return texto;
}

function formatarData(
  valor:
    unknown,
  incluirHorario:
    boolean,
) {
  if (
    valor === null ||
    valor === undefined ||
    valor === ""
  ) {
    return "Não informado";
  }

  const data =
    new Date(
      String(
        valor,
      ),
    );

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    return String(
      valor,
    );
  }

  return data.toLocaleString(
    "pt-BR",
    incluirHorario
      ? {
          dateStyle:
            "short",

          timeStyle:
            "short",
        }
      : {
          dateStyle:
            "short",
        },
  );
}

function formatarNumero(
  valor:
    unknown,
  moeda:
    boolean,
) {
  if (
    valor === null ||
    valor === undefined ||
    valor === ""
  ) {
    return "Não informado";
  }

  const numero =
    Number(
      valor,
    );

  if (
    Number.isNaN(
      numero,
    )
  ) {
    return String(
      valor,
    );
  }

  if (
    moeda
  ) {
    return new Intl.NumberFormat(
      "pt-BR",
      {
        style:
          "currency",

        currency:
          "BRL",
      },
    ).format(
      numero,
    );
  }

  return numero.toLocaleString(
    "pt-BR",
    {
      maximumFractionDigits:
        4,
    },
  );
}

function formatarValorListagem(
  campo:
    CampoModuloCrud,
  valor:
    unknown,
) {
  if (campo.formatarValorListagem) {
    return campo.formatarValorListagem(valor);
  }
  if (campo.tipo === "relacao" && valor && typeof valor === "object") {
    const rotulo = (valor as Record<string, unknown>)[campo.relacao?.campoRotulo ?? "nome"];
    return rotulo === null || rotulo === undefined || rotulo === "" ? "Não informado" : String(rotulo);
  }
  if (
    campo.tipo ===
    "booleano"
  ) {
    const ativo =
      Boolean(
        valor,
      );

    return (
      <span
        className={
          ativo
            ? "modulo-crud-status modulo-crud-status--ativo"
            : "modulo-crud-status modulo-crud-status--inativo"
        }
      >
        {campo.nome ===
        "ativo"
          ? ativo
            ? "Ativo"
            : "Inativo"
          : ativo
            ? "Sim"
            : "Não"}
      </span>
    );
  }

  if (
    campo.tipo ===
    "data"
  ) {
    return formatarData(
      valor,
      false,
    );
  }

  if (
    campo.tipo ===
    "data_hora"
  ) {
    return formatarData(
      valor,
      true,
    );
  }

  if (
    campo.tipo ===
    "moeda"
  ) {
    return formatarNumero(
      valor,
      true,
    );
  }

  if (
    campo.tipo ===
      "inteiro" ||
    campo.tipo ===
      "decimal"
  ) {
    return formatarNumero(
      valor,
      false,
    );
  }

  if (
    campo.tipo ===
      "selecao" &&
    campo.opcoes?.length
  ) {
    const valorTexto =
      String(
        valor ??
        "",
      );

    const opcaoEncontrada =
      campo
        .opcoes
        .find(
          (
            opcao,
          ) =>
            obterValorOpcao(
              opcao,
            ) ===
            valorTexto,
        );

    if (opcaoEncontrada) {
      return obterRotuloOpcao(
        opcaoEncontrada,
      );
    }
  }

  if (
    valor === null ||
    valor === undefined ||
    valor === ""
  ) {
    return "Não informado";
  }

  return String(
    valor,
  );
}

function obterTipoInput(
  tipo:
    TipoCampoModuloCrud,
) {
  if (
    tipo ===
    "email"
  ) {
    return "email";
  }

  if (
    tipo ===
    "telefone"
  ) {
    return "tel";
  }

  if (
    tipo ===
    "data"
  ) {
    return "date";
  }

  if (
    tipo ===
    "data_hora"
  ) {
    return "datetime-local";
  }

  if (
    tipo ===
      "inteiro" ||
    tipo ===
      "decimal" ||
    tipo ===
      "moeda"
  ) {
    return "number";
  }

  return "text";
}

function obterPassoInput(
  tipo:
    TipoCampoModuloCrud,
) {
  if (
    tipo ===
    "inteiro"
  ) {
    return "1";
  }

  if (
    tipo ===
      "decimal" ||
    tipo ===
      "moeda"
  ) {
    return "0.01";
  }

  return undefined;
}

function criarPayload(
  campos:
    CampoModuloCrud[],
  formulario:
    FormularioModulo,
) {
  const payload:
    Record<
      string,
      unknown
    > = {};

  for (
    const campo of
    campos
  ) {
    const valor =
      formulario[
        campo.nome
      ];

    if (
      campo.tipo ===
      "booleano"
    ) {
      payload[
        campo.nome
      ] =
        Boolean(
          valor,
        );

      continue;
    }

    const texto =
      String(
        valor ??
        "",
      ).trim();

    if (
      campo.tipo ===
        "inteiro" ||
      campo.tipo ===
        "decimal" ||
      campo.tipo ===
        "moeda"
    ) {
      if (
        !texto
      ) {
        payload[
          campo.nome
        ] =
          null;

        continue;
      }

      payload[
        campo.nome
      ] =
        Number(
          texto.replace(
            ",",
            ".",
          ),
        );

      continue;
    }

    if (
      campo.tipo ===
        "data" ||
      campo.tipo ===
        "data_hora"
    ) {
      payload[
        campo.nome
      ] =
        texto ||
        null;

      continue;
    }

    payload[
      campo.nome
    ] =
      texto ||
      (
        campo.obrigatorio
          ? ""
          : null
      );
  }

  return payload;
}

interface PropriedadesModuloCrudGenerico {
  configuracao:
    ConfiguracaoModuloCrud;
}

function ModuloCrudGenerico({
  configuracao,
}: PropriedadesModuloCrudGenerico) {
  const {
    usuario,
  } =
    useAuth();

  const perfil =
    usuario?.perfil;

  const podeVisualizar =
    usuarioPossuiPermissao(
      perfil,
      configuracao
        .permissoes
        .visualizar,
    );

  const podeCadastrar =
    configuracao
      .recursos
      .cadastro &&
    usuarioPossuiPermissao(
      perfil,
      configuracao
        .permissoes
        .criar,
    );

  const podeEditar =
    configuracao
      .recursos
      .edicao &&
    usuarioPossuiPermissao(
      perfil,
      configuracao
        .permissoes
        .editar,
    );

  const podeExcluir =
    configuracao
      .recursos
      .exclusao &&
    usuarioPossuiPermissao(
      perfil,
      configuracao
        .permissoes
        .excluir,
    );

  const camposListagem =
    useMemo(
      () => {
        const campos =
          configuracao
            .campos
            .filter(
              (
                campo,
              ) =>
                campo
                  .exibirNaListagem,
            );

        if (
          campos.length >
          0
        ) {
          return campos;
        }

        return configuracao
          .campos;
      },
      [
        configuracao
          .campos,
      ],
    );

  const camposFiltro =
    useMemo(
      () =>
        configuracao
          .campos
          .filter(
            (
              campo,
            ) =>
              campo
                .permitirFiltro,
          ),
      [
        configuracao
          .campos,
      ],
    );

  const possuiPesquisa =
    configuracao
      .campos
      .some(
        (
          campo,
        ) =>
          campo
            .permitirPesquisa,
      );

  const [
    itens,
    setItens,
  ] =
    useState<
      RegistroModulo[]
    >(
      [],
    );

  const [
    formulario,
    setFormulario,
  ] =
    useState<FormularioModulo>(
      () =>
        criarFormularioInicial(
          configuracao
            .campos,
        ),
    );

  const [
    filtros,
    setFiltros,
  ] =
    useState<FiltrosModulo>(
      () =>
        criarFiltrosIniciais(
          configuracao
            .campos,
        ),
    );

  const [
    filtrosAplicados,
    setFiltrosAplicados,
  ] =
    useState<FiltrosModulo>(
      () =>
        criarFiltrosIniciais(
          configuracao
            .campos,
        ),
    );

  const [
    pesquisa,
    setPesquisa,
  ] =
    useState(
      "",
    );

  const [
    buscaAplicada,
    setBuscaAplicada,
  ] =
    useState(
      "",
    );

  const [
    pagina,
    setPagina,
  ] =
    useState(
      1,
    );

  const [
    paginacao,
    setPaginacao,
  ] =
    useState<PaginacaoModulo>(
      paginacaoInicial,
    );

  const [
    registroEmEdicao,
    setRegistroEmEdicao,
  ] =
    useState<string | null>(
      null,
    );

  const [
    carregando,
    setCarregando,
  ] =
    useState(
      true,
    );

  const [
    salvando,
    setSalvando,
  ] =
    useState(
      false,
    );

  const [
    excluindoId,
    setExcluindoId,
  ] =
    useState<string | null>(
      null,
    );

  const [
    mensagem,
    setMensagem,
  ] =
    useState(
      "",
    );

  const [
    erro,
    setErro,
  ] =
    useState(
      "",
    );

  type AcaoModulo = NonNullable<ConfiguracaoModuloCrud["acoes"]>[number];
  const [acaoAberta, setAcaoAberta] = useState<AcaoModulo | null>(null);
  const [formularioAcao, setFormularioAcao] = useState<FormularioModulo>({});
  const [executandoAcao, setExecutandoAcao] = useState(false);

  function abrirAcao(acao: AcaoModulo) {
    setAcaoAberta(acao);
    setFormularioAcao(Object.fromEntries(acao.campos.map((campo) => [campo.nome, campo.tipo === "booleano" ? false : ""])));
    limparAvisos();
  }

  function fecharAcao() {
    if (executandoAcao) return;
    setAcaoAberta(null);
    setFormularioAcao({});
  }

  async function executarAcaoModulo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const acao = acaoAberta;
    if (!acao || executandoAcao) return;
    const entrada: Record<string, unknown> = {};
    for (const campo of acao.campos) {
      const valor = formularioAcao[campo.nome];
      if (campo.obrigatorio && campo.tipo !== "booleano" && !String(valor ?? "").trim()) {
        setErro(`Informe o campo "${campo.rotulo}".`);
        return;
      }
      if (campo.tipo === "selecao" && valor && !campo.opcoes?.some((opcao) => obterValorOpcao(opcao) === String(valor))) {
        setErro(`Selecione uma opção válida para "${campo.rotulo}".`);
        return;
      }
      if (["inteiro", "decimal", "moeda"].includes(campo.tipo) && valor !== "" && !Number.isFinite(Number(String(valor).replace(",", ".")))) {
        setErro(`O campo "${campo.rotulo}" deve possuir um número válido.`);
        return;
      }
      if (valor !== "" && valor !== null && valor !== undefined) entrada[campo.nome] = valor;
    }
    if (acao.confirmacao && !window.confirm(acao.confirmacao)) return;
    try {
      setExecutandoAcao(true);
      limparAvisos();
      await api.request({ method: acao.metodo, url: `/${configuracao.rota}/acoes/${acao.rota}`, data: entrada });
      setMensagem(`${acao.rotulo} executada com sucesso.`);
      setAcaoAberta(null);
      setFormularioAcao({});
      if (configuracao.recursos.listagem) await recarregarPrimeiraPagina();
    } catch (error) {
      setErro(obterMensagemErro(error, `Não foi possível executar ${acao.rotulo.toLowerCase()}.`));
    } finally {
      setExecutandoAcao(false);
    }
  }

  function limparAvisos() {
    setMensagem(
      "",
    );

    setErro(
      "",
    );
  }

  function limparFormulario() {
    setFormulario(
      criarFormularioInicial(
        configuracao
          .campos,
      ),
    );

    setRegistroEmEdicao(
      null,
    );
  }

  async function carregarRegistros(
    paginaSolicitada:
      number,
    buscaSolicitada:
      string,
    filtrosSolicitados:
      FiltrosModulo,
  ) {
    try {
      setCarregando(
        true,
      );

      setErro(
        "",
      );

      const params:
        Record<
          string,
          string |
          number
        > = {
          pagina:
            paginaSolicitada,

          limite:
            10,
        };

      if (
        buscaSolicitada
      ) {
        params.busca =
          buscaSolicitada;
      }

      for (
        const [
          campo,
          valor,
        ] of Object.entries(
          filtrosSolicitados,
        )
      ) {
        if (
          valor !==
          ""
        ) {
          params[
            campo
          ] =
            valor;
        }
      }

      const resposta =
        await api.get<RespostaListaModulo>(
          `/${configuracao.rota}`,
          {
            params,
          },
        );

      setItens(
        resposta
          .data
          .itens,
      );

      setPaginacao(
        resposta
          .data
          .paginacao,
      );
    } catch (error) {
      console.error(
        `Erro ao carregar ${configuracao.titulo}:`,
        error,
      );

      setErro(
        obterMensagemErro(
          error,
          `Não foi possível carregar ${configuracao.titulo.toLowerCase()}.`,
        ),
      );
    } finally {
      setCarregando(
        false,
      );
    }
  }

  useEffect(
    () => {
      if (
        !podeVisualizar ||
        !configuracao.recursos.listagem
      ) {
        setCarregando(
          false,
        );

        return;
      }

      void carregarRegistros(
        pagina,
        buscaAplicada,
        filtrosAplicados,
      );
    },
    [
      pagina,
      buscaAplicada,
      filtrosAplicados,
      podeVisualizar,
      configuracao.recursos.listagem,
    ],
  );

  function alterarCampo(
    campo:
      string,
    valor:
      ValorFormulario,
  ) {
    setFormulario(
      (
        estadoAtual,
      ) => ({
        ...estadoAtual,

        [campo]:
          valor,
      }),
    );
  }

  function alterarFiltro(
    campo:
      string,
    valor:
      string,
  ) {
    setFiltros(
      (
        estadoAtual,
      ) => ({
        ...estadoAtual,

        [campo]:
          valor,
      }),
    );
  }

  function validarFormulario() {
    for (
      const campo of
      configuracao
        .campos
    ) {
      if (campo.somenteLeitura) {
        continue;
      }
      const valor =
        formulario[
          campo.nome
        ];

      if (
        campo.obrigatorio &&
        campo.tipo !==
          "booleano" &&
        !String(
          valor ??
          "",
        ).trim()
      ) {
        return `Informe o campo “${campo.rotulo}”.`;
      }

      if (
        [
          "inteiro",
          "decimal",
          "moeda",
        ].includes(
          campo.tipo,
        )
      ) {
        const texto =
          String(
            valor ??
            "",
          )
            .trim()
            .replace(
              ",",
              ".",
            );

        if (
          texto &&
          !Number.isFinite(
            Number(
              texto,
            ),
          )
        ) {
          return `O campo “${campo.rotulo}” deve possuir um número válido.`;
        }
      }
    }

    return "";
  }

  async function recarregarPrimeiraPagina() {
    if (
      pagina ===
      1
    ) {
      await carregarRegistros(
        1,
        buscaAplicada,
        filtrosAplicados,
      );

      return;
    }

    setPagina(
      1,
    );
  }

  async function salvarRegistro(
    event:
      FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (
      registroEmEdicao &&
      !podeEditar
    ) {
      setErro(
        "Você não possui permissão para editar este registro.",
      );

      return;
    }

    if (
      !registroEmEdicao &&
      !podeCadastrar
    ) {
      setErro(
        "Você não possui permissão para cadastrar registros.",
      );

      return;
    }

    const erroValidacao =
      validarFormulario();

    if (
      erroValidacao
    ) {
      setErro(
        erroValidacao,
      );

      return;
    }

    try {
      setSalvando(
        true,
      );

      limparAvisos();

      const payload =
        criarPayload(
          configuracao
            .campos,
          formulario,
        );

      if (
        registroEmEdicao
      ) {
        await api.put(
          `/${configuracao.rota}/${encodeURIComponent(
            registroEmEdicao,
          )}`,
          payload,
        );

        setMensagem(
          "Registro atualizado com sucesso.",
        );
      } else {
        await api.post(
          `/${configuracao.rota}`,
          payload,
        );

        setMensagem(
          "Registro cadastrado com sucesso.",
        );
      }

      limparFormulario();

      await recarregarPrimeiraPagina();
    } catch (error) {
      console.error(
        `Erro ao salvar ${configuracao.titulo}:`,
        error,
      );

      setErro(
        obterMensagemErro(
          error,
          "Não foi possível salvar o registro.",
        ),
      );
    } finally {
      setSalvando(
        false,
      );
    }
  }

  function editarRegistro(
    registro:
      RegistroModulo,
  ) {
    if (
      !podeEditar
    ) {
      return;
    }

    const novoFormulario:
      FormularioModulo = {};

    for (
      const campo of
      configuracao
        .campos
    ) {
      const valor =
        registro[
          campo.nome
        ];

      if (
        campo.tipo ===
        "booleano"
      ) {
        novoFormulario[
          campo.nome
        ] =
          Boolean(
            valor,
          );

        continue;
      }

      novoFormulario[
        campo.nome
      ] =
        converterDataParaFormulario(
          valor,
          campo.tipo,
        );
    }

    limparAvisos();

    setRegistroEmEdicao(
      registro.id,
    );

    setFormulario(
      novoFormulario,
    );

    window.setTimeout(
      () => {
        document
          .getElementById(
            "modulo-crud-formulario",
          )
          ?.scrollIntoView({
            behavior:
              "smooth",

            block:
              "start",
          });
      },
      50,
    );
  }

  async function excluirRegistro(
    registro:
      RegistroModulo,
  ) {
    if (
      !podeExcluir
    ) {
      setErro(
        "Você não possui permissão para excluir este registro.",
      );

      return;
    }

    const campoPrincipal =
      camposListagem[
        0
      ];

    const identificacao =
      campoPrincipal
        ? String(
            registro[
              campoPrincipal
                .nome
            ] ??
            "este registro",
          )
        : "este registro";

    const confirmou =
      window.confirm(
        `Tem certeza que deseja excluir “${identificacao}”?`,
      );

    if (
      !confirmou
    ) {
      return;
    }

    try {
      setExcluindoId(
        registro.id,
      );

      limparAvisos();

      await api.delete(
        `/${configuracao.rota}/${encodeURIComponent(
          registro.id,
        )}`,
      );

      setMensagem(
        "Registro excluído com sucesso.",
      );

      if (
        registroEmEdicao ===
        registro.id
      ) {
        limparFormulario();
      }

      if (
        itens.length ===
          1 &&
        pagina >
          1
      ) {
        setPagina(
          (
            paginaAtual,
          ) =>
            Math.max(
              1,
              paginaAtual -
                1,
            ),
        );
      } else {
        await carregarRegistros(
          pagina,
          buscaAplicada,
          filtrosAplicados,
        );
      }
    } catch (error) {
      console.error(
        `Erro ao excluir ${configuracao.titulo}:`,
        error,
      );

      setErro(
        obterMensagemErro(
          error,
          "Não foi possível excluir o registro.",
        ),
      );
    } finally {
      setExcluindoId(
        null,
      );
    }
  }

  function aplicarFiltros(
    event:
      FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    limparAvisos();

    setPagina(
      1,
    );

    setBuscaAplicada(
      pesquisa.trim(),
    );

    setFiltrosAplicados({
      ...filtros,
    });
  }

  function limparFiltros() {
    const filtrosVazios =
      criarFiltrosIniciais(
        configuracao
          .campos,
      );

    setPesquisa(
      "",
    );

    setBuscaAplicada(
      "",
    );

    setFiltros(
      filtrosVazios,
    );

    setFiltrosAplicados(
      filtrosVazios,
    );

    setPagina(
      1,
    );

    limparAvisos();
  }

  function renderizarCampoFormulario(
    campo:
      CampoModuloCrud,
  ) {
    const valor =
      formulario[
        campo.nome
      ];

    if (campo.somenteLeitura) {
      return <input value={String(valor ?? "")} readOnly disabled />;
    }

    if (campo.tipo === "relacao") {
      return (
        <CampoRelacaoAutocomplete
          campo={campo}
          rota={configuracao.rota}
          valor={String(valor ?? "")}
          alterar={(novoValor) => alterarCampo(campo.nome, novoValor)}
        />
      );
    }

    if (
      campo.tipo ===
      "texto_longo"
    ) {
      return (
        <textarea
          rows={
            4
          }
          required={
            campo.obrigatorio
          }
          value={
            String(
              valor ??
              "",
            )
          }
          onChange={(
            event,
          ) =>
            alterarCampo(
              campo.nome,
              event.target
                .value,
            )
          }
          placeholder={
            campo.placeholder
          }
        />
      );
    }

    if (
      campo.tipo ===
      "selecao"
    ) {
      return (
        <select
          data-cadastro-rapido-ignorar={
            campo.ignorarCadastroRapido
              ? "true"
              : undefined
          }
          required={
            campo.obrigatorio
          }
          value={
            String(
              valor ??
              "",
            )
          }
          onChange={(
            event,
          ) =>
            alterarCampo(
              campo.nome,
              event.target
                .value,
            )
          }
        >
          {!campo.obrigatorio && (
            <option value="">
              Selecione
            </option>
          )}

          {campo.opcoes?.map(
            (
              opcao,
            ) => {
              const valorOpcao =
                obterValorOpcao(
                  opcao,
                );

              return (
                <option
                  key={
                    valorOpcao
                  }
                  value={
                    valorOpcao
                  }
                >
                  {obterRotuloOpcao(
                    opcao,
                  )}
                </option>
              );
            },
          )}
        </select>
      );
    }

    if (
      campo.tipo ===
      "booleano"
    ) {
      return (
        <select
          data-cadastro-rapido-ignorar="true"
          value={
            Boolean(
              valor,
            )
              ? "true"
              : "false"
          }
          onChange={(
            event,
          ) =>
            alterarCampo(
              campo.nome,
              event.target
                .value ===
                "true",
            )
          }
        >
          <option value="true">
            {campo.nome ===
            "ativo"
              ? "Ativo"
              : "Sim"}
          </option>

          <option value="false">
            {campo.nome ===
            "ativo"
              ? "Inativo"
              : "Não"}
          </option>
        </select>
      );
    }

    return (
      <input
        type={
          obterTipoInput(
            campo.tipo,
          )
        }
        step={
          obterPassoInput(
            campo.tipo,
          )
        }
        required={
          campo.obrigatorio
        }
        value={
          String(
            valor ??
            "",
          )
        }
        onChange={(
          event,
        ) =>
          alterarCampo(
            campo.nome,
            event.target
              .value,
          )
        }
        placeholder={
          campo.placeholder
        }
      />
    );
  }

  function renderizarCampoAcao(campo: CampoAcaoModuloCrud) {
    const valor = formularioAcao[campo.nome];
    const alterar = (novoValor: ValorFormulario) => setFormularioAcao((atual) => ({ ...atual, [campo.nome]: novoValor }));
    if (campo.tipo === "relacao") {
      return <CampoRelacaoAutocomplete campo={campo} rota={configuracao.rota} valor={String(valor ?? "")} alterar={alterar} />;
    }
    if (campo.tipo === "texto_longo") {
      return <textarea rows={4} required={campo.obrigatorio} value={String(valor ?? "")} onChange={(event) => alterar(event.target.value)} placeholder={campo.placeholder} />;
    }
    if (campo.tipo === "selecao") {
      return (
        <select required={campo.obrigatorio} value={String(valor ?? "")} onChange={(event) => alterar(event.target.value)}>
          <option value="">Selecione</option>
          {campo.opcoes?.map((opcao) => <option key={obterValorOpcao(opcao)} value={obterValorOpcao(opcao)}>{obterRotuloOpcao(opcao)}</option>)}
        </select>
      );
    }
    if (campo.tipo === "booleano") {
      return <select value={Boolean(valor) ? "true" : "false"} onChange={(event) => alterar(event.target.value === "true")}><option value="true">Sim</option><option value="false">Não</option></select>;
    }
    return <input type={obterTipoInput(campo.tipo)} step={obterPassoInput(campo.tipo)} required={campo.obrigatorio} value={String(valor ?? "")} onChange={(event) => alterar(event.target.value)} placeholder={campo.placeholder} />;
  }

  function renderizarCampoFiltro(
    campo:
      CampoModuloCrud,
  ) {
    const valor =
      filtros[
        campo.nome
      ] ??
      "";

    if (
      campo.tipo ===
      "booleano"
    ) {
      return (
        <select
          value={
            valor
          }
          onChange={(
            event,
          ) =>
            alterarFiltro(
              campo.nome,
              event.target
                .value,
            )
          }
        >
          <option value="">
            Todas as situações
          </option>

          <option value="true">
            {campo.nome ===
            "ativo"
              ? "Ativos"
              : "Sim"}
          </option>

          <option value="false">
            {campo.nome ===
            "ativo"
              ? "Inativos"
              : "Não"}
          </option>
        </select>
      );
    }

    if (
      campo.tipo ===
      "selecao"
    ) {
      return (
        <select
          value={
            valor
          }
          onChange={(
            event,
          ) =>
            alterarFiltro(
              campo.nome,
              event.target
                .value,
            )
          }
        >
          <option value="">
            Todos: {campo.rotulo}
          </option>

          {campo.opcoes?.map(
            (
              opcao,
            ) => {
              const valorOpcao =
                obterValorOpcao(
                  opcao,
                );

              return (
                <option
                  key={
                    valorOpcao
                  }
                  value={
                    valorOpcao
                  }
                >
                  {obterRotuloOpcao(
                    opcao,
                  )}
                </option>
              );
            },
          )}
        </select>
      );
    }

    return (
      <input
        type={
          obterTipoInput(
            campo.tipo,
          )
        }
        step={
          obterPassoInput(
            campo.tipo,
          )
        }
        value={
          valor
        }
        onChange={(
          event,
        ) =>
          alterarFiltro(
            campo.nome,
            event.target
              .value,
          )
        }
        placeholder={
          campo.rotulo
        }
      />
    );
  }

  if (
    !podeVisualizar
  ) {
    return (
      <main className="modulo-crud-page">
        <div className="modulo-crud-alert modulo-crud-alert--error">
          Você não possui permissão para visualizar este módulo.
        </div>
      </main>
    );
  }

  const exibirFormulario =
    (
      podeCadastrar &&
      !registroEmEdicao
    ) ||
    (
      podeEditar &&
      Boolean(
        registroEmEdicao,
      )
    );

  return (
    <main className="modulo-crud-page">
      <header className="modulo-crud-header">
        <div>
          <span className="modulo-crud-eyebrow">
            {
              nomesSecoes[
                configuracao
                  .secao
              ]
            }
          </span>

          <h1>
            {configuracao.titulo}
          </h1>

          <p>
            {configuracao.descricao}
          </p>
        </div>

        <div className="modulo-crud-counter">
          <strong>
            {paginacao.total}
          </strong>

          <span>
            {paginacao.total ===
            1
              ? "registro encontrado"
              : "registros encontrados"}
          </span>
        </div>
      </header>

      {configuracao.acoes?.some((acao) => acao.visivelNoFrontend && usuarioPossuiPermissao(perfil, acao.perfis)) && (
        <div className="modulo-crud-actions">
          {configuracao.acoes.filter((acao) => acao.visivelNoFrontend && usuarioPossuiPermissao(perfil, acao.perfis)).map((acao) => (
            <button key={acao.nome} type="button" className="modulo-crud-button modulo-crud-button--primary" onClick={() => abrirAcao(acao)}>
              {acao.rotulo}
            </button>
          ))}
        </div>
      )}

      {acaoAberta && (
        <div className="modulo-crud-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) fecharAcao(); }}>
          <section className="modulo-crud-modal" role="dialog" aria-modal="true" aria-labelledby="modulo-crud-action-title">
            <div className="modulo-crud-section-title">
              <div><h2 id="modulo-crud-action-title">{acaoAberta.rotulo}</h2><p>Preencha os dados necessários para executar esta ação.</p></div>
              <button type="button" className="modulo-crud-button modulo-crud-button--secondary" disabled={executandoAcao} onClick={fecharAcao}>Fechar</button>
            </div>
            {erro && (
              <div className="modulo-crud-alert modulo-crud-alert--error" role="alert">
                {erro}
              </div>
            )}
            <form onSubmit={executarAcaoModulo}>
              <div className="modulo-crud-form-grid">
                {acaoAberta.campos.map((campo) => (
                  <label key={campo.nome} className={campo.tipo === "texto_longo" ? "modulo-crud-field modulo-crud-field--full" : "modulo-crud-field"}>
                    <span>{campo.rotulo}{campo.obrigatorio ? " *" : ""}</span>
                    {renderizarCampoAcao(campo)}
                  </label>
                ))}
              </div>
              <div className="modulo-crud-form-actions">
                <button type="button" className="modulo-crud-button modulo-crud-button--secondary" disabled={executandoAcao} onClick={fecharAcao}>Cancelar</button>
                <button type="submit" className="modulo-crud-button modulo-crud-button--primary" disabled={executandoAcao}>{executandoAcao ? "Executando..." : acaoAberta.rotulo}</button>
              </div>
            </form>
          </section>
        </div>
      )}

      {mensagem && (
        <div className="modulo-crud-alert modulo-crud-alert--success">
          {mensagem}
        </div>
      )}

      {erro && (
        <div
          className="modulo-crud-alert modulo-crud-alert--error"
          role="alert"
        >
          {erro}
        </div>
      )}

      {exibirFormulario && (
        <section
          id="modulo-crud-formulario"
          className="modulo-crud-card"
        >
          <div className="modulo-crud-section-title">
            <div>
              <h2>
                {registroEmEdicao
                  ? "Editar registro"
                  : "Novo registro"}
              </h2>

              <p>
                Preencha os dados abaixo para salvar o registro.
              </p>
            </div>

            {registroEmEdicao && (
              <button
                type="button"
                className="modulo-crud-button modulo-crud-button--secondary"
                onClick={() => {
                  limparFormulario();
                  limparAvisos();
                }}
              >
                Cancelar edição
              </button>
            )}
          </div>

          <form
            onSubmit={
              salvarRegistro
            }
          >
            <div className="modulo-crud-form-grid">
              {configuracao
                .campos
                .filter(
                  (
                    campo,
                  ) =>
                    campoDeveSerExibido(
                      campo,
                      formulario,
                    ),
                )
                .map(
                  (
                    campo,
                  ) => (
                  <label
                    key={
                      campo.nome
                    }
                    className={
                      campo.tipo ===
                      "texto_longo"
                        ? "modulo-crud-field modulo-crud-field--full"
                        : "modulo-crud-field"
                    }
                  >
                    <span>
                      {campo.rotulo}

                      {campo.obrigatorio
                        ? " *"
                        : ""}
                    </span>

                    {renderizarCampoFormulario(
                      campo,
                    )}
                  </label>
                ),
              )}
            </div>

            {erro && (
              <div
                className="modulo-crud-alert modulo-crud-alert--error"
                role="alert"
              >
                {erro}
              </div>
            )}

            <div className="modulo-crud-form-actions">
              <button
                type="button"
                className="modulo-crud-button modulo-crud-button--secondary"
                onClick={() => {
                  limparFormulario();
                  limparAvisos();
                }}
              >
                Limpar
              </button>

              <button
                type="submit"
                className="modulo-crud-button modulo-crud-button--primary"
                disabled={
                  salvando
                }
              >
                {salvando
                  ? "Salvando..."
                  : registroEmEdicao
                    ? "Atualizar registro"
                    : "Cadastrar registro"}
              </button>
            </div>
          </form>
        </section>
      )}

      {configuracao
        .recursos
        .listagem && (
        <section className="modulo-crud-card">
          <div className="modulo-crud-section-title">
            <div>
              <h2>
                Registros cadastrados
              </h2>

              <p>
                Consulte e gerencie os registros deste módulo.
              </p>
            </div>

            {!podeCadastrar &&
              !podeEditar &&
              !podeExcluir && (
                <span className="modulo-crud-readonly">
                  Acesso somente para consulta
                </span>
              )}
          </div>

          {configuracao
            .recursos
            .filtros &&
            (
              possuiPesquisa ||
              camposFiltro.length >
                0
            ) && (
              <form
                className="modulo-crud-search"
                onSubmit={
                  aplicarFiltros
                }
              >
                {possuiPesquisa && (
                  <input
                    value={
                      pesquisa
                    }
                    onChange={(
                      event,
                    ) =>
                      setPesquisa(
                        event.target
                          .value,
                      )
                    }
                    placeholder="Pesquisar registros"
                  />
                )}

                {camposFiltro.map(
                  (
                    campo,
                  ) => (
                    <div
                      key={
                        campo.nome
                      }
                    >
                      {renderizarCampoFiltro(
                        campo,
                      )}
                    </div>
                  ),
                )}

                <button
                  type="submit"
                  className="modulo-crud-button modulo-crud-button--primary"
                >
                  Filtrar
                </button>

                <button
                  type="button"
                  className="modulo-crud-button modulo-crud-button--secondary"
                  onClick={
                    limparFiltros
                  }
                >
                  Limpar
                </button>
              </form>
            )}

          {carregando ? (
            <div className="modulo-crud-empty">
              Carregando registros...
            </div>
          ) : itens.length ===
            0 ? (
            <div className="modulo-crud-empty">
              Nenhum registro encontrado.
            </div>
          ) : (
            <>
              <div className="modulo-crud-table-wrapper">
                <table
                  className="modulo-crud-table"
                  style={{
                    minWidth:
                      `${Math.max(
                        900,
                        camposListagem.length *
                          160,
                      )}px`,
                  }}
                >
                  <thead>
                    <tr>
                      {camposListagem.map(
                        (
                          campo,
                        ) => (
                          <th
                            key={
                              campo.nome
                            }
                          >
                            {campo.rotulo}
                          </th>
                        ),
                      )}

                      {(podeEditar ||
                        podeExcluir) && (
                        <th>
                          Ações
                        </th>
                      )}
                      {configuracao.obterIndicadorRegistro && (
                        <th>Status</th>
                      )}
                    </tr>
                  </thead>

                  <tbody>
                    {itens.map(
                      (
                        registro,
                      ) => (
                        <tr
                          key={
                            registro.id
                          }
                          className={
                            configuracao.obterIndicadorRegistro?.(registro)?.tom === "danger"
                              ? "modulo-crud-row--alerta"
                              : undefined
                          }
                        >
                          {camposListagem.map(
                            (
                              campo,
                            ) => (
                              <td
                                key={
                                  campo.nome
                                }
                              >
                                {formatarValorListagem(
                                  campo,
                                  campo.tipo === "relacao"
                                    ? registro[campo.nome.endsWith("Id") ? campo.nome.slice(0, -2) : `${campo.nome}Relacao`] ?? registro[campo.nome]
                                    : registro[campo.nome],
                                )}
                              </td>
                            ),
                          )}

                          {(podeEditar ||
                            podeExcluir) && (
                            <td>
                              <div className="modulo-crud-actions">
                                {podeEditar && (
                                  <button
                                    type="button"
                                    className="modulo-crud-action modulo-crud-action--edit"
                                    onClick={() =>
                                      editarRegistro(
                                        registro,
                                      )
                                    }
                                  >
                                    Editar
                                  </button>
                                )}

                                {podeExcluir && (
                                  <button
                                    type="button"
                                    className="modulo-crud-action modulo-crud-action--delete"
                                    disabled={
                                      excluindoId ===
                                      registro.id
                                    }
                                    onClick={() =>
                                      void excluirRegistro(
                                        registro,
                                      )
                                    }
                                  >
                                    {excluindoId ===
                                    registro.id
                                      ? "Excluindo..."
                                      : "Excluir"}
                                  </button>
                                )}
                              </div>
                            </td>
                          )}
                          {configuracao.obterIndicadorRegistro && (
                            <td>
                              {(() => {
                                const indicador = configuracao.obterIndicadorRegistro?.(registro);
                                return indicador ? (
                                  <span className={`modulo-crud-indicator modulo-crud-indicator--${indicador.tom}`}>
                                    {indicador.rotulo}
                                  </span>
                                ) : null;
                              })()}
                            </td>
                          )}
                        </tr>
                      ),
                    )}
                  </tbody>
                </table>
              </div>

              {configuracao
                .recursos
                .paginacao && (
                <footer className="modulo-crud-pagination">
                  <span>
                    Página{" "}
                    <strong>
                      {paginacao.pagina}
                    </strong>{" "}
                    de{" "}
                    <strong>
                      {paginacao.totalPaginas}
                    </strong>
                  </span>

                  <div>
                    <button
                      type="button"
                      className="modulo-crud-button modulo-crud-button--secondary"
                      disabled={
                        pagina <=
                        1
                      }
                      onClick={() =>
                        setPagina(
                          (
                            paginaAtual,
                          ) =>
                            Math.max(
                              1,
                              paginaAtual -
                                1,
                            ),
                        )
                      }
                    >
                      Anterior
                    </button>

                    <button
                      type="button"
                      className="modulo-crud-button modulo-crud-button--secondary"
                      disabled={
                        pagina >=
                        paginacao
                          .totalPaginas
                      }
                      onClick={() =>
                        setPagina(
                          (
                            paginaAtual,
                          ) =>
                            Math.min(
                              paginacao
                                .totalPaginas,
                              paginaAtual +
                                1,
                            ),
                        )
                      }
                    >
                      Próxima
                    </button>
                  </div>
                </footer>
              )}
            </>
          )}
        </section>
      )}
    </main>
  );
}

export default ModuloCrudGenerico;
