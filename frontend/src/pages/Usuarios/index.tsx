import {
  useEffect,
  useRef,
  useState,
} from "react";

import type {
  FormEvent,
} from "react";

import axios from "axios";
import Swal from "sweetalert2";

import {
  FiCheck,
  FiCheckCircle,
  FiEdit3,
  FiKey,
  FiPlus,
  FiRefreshCw,
  FiSave,
  FiSearch,
  FiShield,
  FiToggleLeft,
  FiToggleRight,
  FiUserCheck,
  FiUsers,
  FiX,
} from "react-icons/fi";

import api from "../../services/api";
import { textoCorrespondeBusca } from "../../utils/busca-e-datas";

import {
  useAuth,
} from "../../contexts/AuthContext";

import {
  filtrarModulosPermitidosUsuario,
  obterModulosConfiguraveisUsuario,
  obterModulosPadraoUsuario,
  possuiModuloSelecionadoNaArea,
} from "../../utils/permissoes-usuario";

import type {
  AreaSistema,
  PerfilUsuario,
  ProfissaoUsuario,
  RespostaUsuarioAutenticado,
} from "../../types/auth";

import type {
  DadosAtualizarUsuario,
  DadosCriarUsuario,
  RespostaListaUsuarios,
  RespostaRedefinirSenha,
  RespostaStatusUsuario,
  ResumoUsuarios,
  UsuarioSistema,
} from "../../types/usuarios";

import { placeholdersRegistroProfissional } from "../../utils/area-sistema";
import {
  confirmarDescartarAlteracoes,
  formularioAlterado,
  useAlteracoesNaoSalvas,
} from "../../utils/use-alteracoes-nao-salvas";
import "./usuarios.css";

type FiltroPerfil =
  | "TODOS"
  | PerfilUsuario;

type FiltroProfissao =
  | "TODAS"
  | ProfissaoUsuario;

type FiltroArea =
  | "TODAS"
  | AreaSistema;

type FiltroStatus =
  | "TODOS"
  | "true"
  | "false";

interface FiltrosUsuarios {
  busca: string;
  perfil:
    FiltroPerfil;
  profissao:
    FiltroProfissao;
  area:
    FiltroArea;
  ativo:
    FiltroStatus;
}

interface FormularioUsuario {
  nome: string;
  email: string;
  senha: string;
  confirmarSenha: string;

  // "" = ainda não escolhido (cadastro novo sem presumir
  // perfil/profissão/área, varredura 8).
  perfil:
    PerfilUsuario | "";

  profissao:
    ProfissaoUsuario | "";

  conselhoProfissional: string;
  numeroRegistroProfissional: string;
  ufRegistroProfissional: string;
  especialidadeProfissional: string;

  areaInicial:
    AreaSistema | "";

  areasPermitidas:
    AreaSistema[];

  modulosPermitidos:
    string[];

  ativo: boolean;
  semAcesso: boolean;
}

interface ErroApi {
  erro?: string;
}

const filtrosIniciais:
  FiltrosUsuarios = {
    busca:
      "",

    perfil:
      "TODOS",

    profissao:
      "TODAS",

    area:
      "TODAS",

    ativo:
      "TODOS",
  };

const resumoInicial:
  ResumoUsuarios = {
    total:
      0,

    ativos:
      0,

    inativos:
      0,

    administradores:
      0,

    recepcao:
      0,

    profissionais:
      0,

    financeiro:
      0,

    dentistas:
      0,

    biomedicos:
      0,

    harmonizadores:
      0,

    acessoHarmonizacao:
      0,

    acessoOdontologia:
      0,
  };

const nomesPerfil:
  Record<
    PerfilUsuario,
    string
  > = {
    ADMIN:
      "Administrador",

    RECEPCAO:
      "Recepção",

    PROFISSIONAL:
      "Profissional",

    FINANCEIRO:
      "Financeiro",
  };

const nomesProfissao:
  Record<
    ProfissaoUsuario,
    string
  > = {
    ADMINISTRADOR:
      "Administrador",

    DENTISTA:
      "Dentista",

    BIOMEDICO:
      "Biomédico",

    HARMONIZADOR:
      "Harmonizador",

    RECEPCIONISTA:
      "Recepcionista",

    FINANCEIRO:
      "Financeiro",

    OUTRO:
      "Outro",
  };

const nomesArea:
  Record<
    AreaSistema,
    string
  > = {
    HARMONIZACAO:
      "Harmonização",

    ODONTOLOGIA:
      "Odontologia",
  };

const todasProfissoes:
  ProfissaoUsuario[] = [
    "ADMINISTRADOR",
    "DENTISTA",
    "BIOMEDICO",
    "HARMONIZADOR",
    "RECEPCIONISTA",
    "FINANCEIRO",
    "OUTRO",
  ];

const todasAreas:
  AreaSistema[] = [
    "HARMONIZACAO",
    "ODONTOLOGIA",
  ];

// E-mail interno gerado para profissional sem login: nunca aparece
// na tela (lista nem formulário de edição).
function emailInternoSemLogin(email: string | null | undefined) {
  return /@interno\.local$/i.test(String(email ?? "").trim());
}

function usuarioTemLogin(usuario: {
  email: string;
  acessoSistema?: boolean;
}) {
  return usuario.acessoSistema !== false && !emailInternoSemLogin(usuario.email);
}

function emailExibicaoUsuario(usuario: {
  email: string;
  acessoSistema?: boolean;
}) {
  return usuario.acessoSistema === false ||
    emailInternoSemLogin(usuario.email)
    ? "Profissional sem login"
    : usuario.email;
}

function obterProfissoesPerfil(
  perfil:
    PerfilUsuario,
):
  ProfissaoUsuario[] {
  if (
    perfil ===
    "ADMIN"
  ) {
    return [
      "ADMINISTRADOR",
    ];
  }

  if (
    perfil ===
    "RECEPCAO"
  ) {
    return [
      "RECEPCIONISTA",
    ];
  }

  if (
    perfil ===
    "FINANCEIRO"
  ) {
    return [
      "FINANCEIRO",
    ];
  }

  return [
    "DENTISTA",
    "BIOMEDICO",
    "HARMONIZADOR",
    "OUTRO",
  ];
}

function obterProfissaoPadrao(
  perfil: PerfilUsuario,
  areaAtiva?: string | null,
): ProfissaoUsuario {
  if (
    perfil ===
    "ADMIN"
  ) {
    return "ADMINISTRADOR";
  }

  if (
    perfil ===
    "RECEPCAO"
  ) {
    return "RECEPCIONISTA";
  }

  if (
    perfil ===
    "FINANCEIRO"
  ) {
    return "FINANCEIRO";
  }

  // Profissional novo nasce na profissão da área ativa, nunca
  // Harmonizador dentro da Odontologia.
  return areaAtiva === "ODONTOLOGIA" ? "DENTISTA" : "HARMONIZADOR";
}

function obterAreasPadrao(
  perfil: PerfilUsuario,
  profissao: ProfissaoUsuario,
  areaAtiva?: string | null,
): AreaSistema[] {
  if (
    perfil ===
    "ADMIN"
  ) {
    return [
      "HARMONIZACAO",
      "ODONTOLOGIA",
    ];
  }

  if (
    profissao ===
    "DENTISTA"
  ) {
    return [
      "ODONTOLOGIA",
    ];
  }

  if (profissao === "HARMONIZADOR" || profissao === "BIOMEDICO") {
    return ["HARMONIZACAO"];
  }
  return areaAtiva === "ODONTOLOGIA" ? ["ODONTOLOGIA"] : ["HARMONIZACAO"];
}

const profissoesComRegistroProfissional:
  ProfissaoUsuario[] = [
    "DENTISTA",
    "BIOMEDICO",
    "HARMONIZADOR",
  ];

function profissaoPossuiRegistroProfissional(
  profissao:
    ProfissaoUsuario | "",
) {
  return (
    profissao !== "" &&
    profissoesComRegistroProfissional.includes(profissao)
  );
}

function obterDadosProfissionaisFormulario(
  formulario:
    FormularioUsuario,
) {
  const possuiRegistroProfissional =
    profissaoPossuiRegistroProfissional(
      formulario.profissao,
    );

  if (!possuiRegistroProfissional) {
    return {
      conselhoProfissional:
        null,

      numeroRegistroProfissional:
        null,

      ufRegistroProfissional:
        null,

      especialidadeProfissional:
        null,
    };
  }

  return {
    conselhoProfissional:
      formulario
        .conselhoProfissional
        .trim()
        .toUpperCase() ||
      null,

    numeroRegistroProfissional:
      formulario
        .numeroRegistroProfissional
        .trim()
        .toUpperCase() ||
      null,

    ufRegistroProfissional:
      formulario
        .ufRegistroProfissional
        .trim()
        .toUpperCase() ||
      null,

    especialidadeProfissional:
      formulario
        .especialidadeProfissional
        .trim() ||
      null,
  };
}

function formatarRegistroProfissional(
  usuario:
    UsuarioSistema,
) {
  const conselho =
    usuario
      .conselhoProfissional
      ?.trim();

  const numero =
    usuario
      .numeroRegistroProfissional
      ?.trim();

  const uf =
    usuario
      .ufRegistroProfissional
      ?.trim();

  const conselhoComUf =
    [
      conselho,
      uf,
    ]
      .filter(Boolean)
      .join("/");

  return [
    conselhoComUf,
    numero,
  ]
    .filter(Boolean)
    .join(" ");
}

// VALIDAR_SENHA_CADASTRO
function validarSenhaCadastro(
  senha: string,
) {
  if (senha.length < 8) {
    return "A senha deve possuir pelo menos 8 caracteres.";
  }

  if (!/[A-Z]/.test(senha)) {
    return "A senha deve possuir pelo menos uma letra maiúscula.";
  }

  if (!/[a-z]/.test(senha)) {
    return "A senha deve possuir pelo menos uma letra minúscula.";
  }

  if (!/[0-9]/.test(senha)) {
    return "A senha deve possuir pelo menos um número.";
  }

  return "";
}

function criarFormularioInicial(): FormularioUsuario {
  return {
    nome: "",
    email: "",
    senha: "",
    confirmarSenha: "",
    perfil: "",
    profissao: "",
    conselhoProfissional: "",
    numeroRegistroProfissional: "",
    ufRegistroProfissional: "",
    especialidadeProfissional: "",
    areaInicial: "",
    areasPermitidas: [],
    modulosPermitidos: [],
    ativo: true,
    semAcesso: false,
  };
}

function obterMensagemErro(
  error:
    unknown,

  mensagemPadrao:
    string,
) {
  if (
    axios.isAxiosError<ErroApi>(
      error,
    )
  ) {
    return (
      error.response
        ?.data
        ?.erro ||
      mensagemPadrao
    );
  }

  return mensagemPadrao;
}

function obterIniciais(
  nome:
    string,
) {
  return nome
    .split(/\s+/)
    .filter(
      Boolean,
    )
    .slice(
      0,
      2,
    )
    .map(
      (
        parte,
      ) =>
        parte[0]
          ?.toUpperCase(),
    )
    .join("");
}

function formatarData(
  valor:
    string,
) {
  const data =
    new Date(
      valor,
    );

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    return "Não informada";
  }

  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      dateStyle:
        "short",

      timeStyle:
        "short",
    },
  ).format(
    data,
  );
}

function Usuarios() {
  const {
    usuario:
      usuarioLogado,

    atualizarUsuario: atualizarUsuarioAutenticado,
    areaAtiva,
  } = useAuth();

  const [
    usuarios,
    setUsuarios,
  ] =
    useState<
      UsuarioSistema[]
    >([]);

  const [
    resumo,
    setResumo,
  ] =
    useState<
      ResumoUsuarios
    >(
      resumoInicial,
    );

  const [
    filtros,
    setFiltros,
  ] =
    useState<
      FiltrosUsuarios
    >(
      filtrosIniciais,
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
    processandoId,
    setProcessandoId,
  ] =
    useState(
      "",
    );

  const [
    erroCarregamento,
    setErroCarregamento,
  ] =
    useState(
      "",
    );

  const [
    modalAberto,
    setModalAberto,
  ] =
    useState(
      false,
    );

  const [
    usuarioEmEdicao,
    setUsuarioEmEdicao,
  ] =
    useState<
      UsuarioSistema | null
    >(
      null,
    );

  const [
    formulario,
    setFormulario,
  ] =
    useState<
      FormularioUsuario
    >(
      criarFormularioInicial(),
    );
  // Base p/ alterações não salvas (varredura 11): Cancelar/fechar
  // com formulário alterado avisa, igual às outras telas.
  const [formularioBase, setFormularioBase] =
    useState<FormularioUsuario>(criarFormularioInicial());
  const formularioSujo =
    modalAberto && !salvando && formularioAlterado(formulario, formularioBase);
  useAlteracoesNaoSalvas(formularioSujo);
  const placeholdersRegistro = placeholdersRegistroProfissional(
    formulario.profissao,
    areaAtiva,
  );

  const areasHabilitadas:
    AreaSistema[] = [
      "HARMONIZACAO",
      "ODONTOLOGIA",
    ];

  // Varredura 9: resposta antiga não sobrescreve a recarga pós-ação.
  const sequenciaCargaRef = useRef(0);

  async function carregarUsuarios(
    filtrosConsulta:
      FiltrosUsuarios =
        filtros,
  ) {
    const sequencia = ++sequenciaCargaRef.current;
    try {
      setCarregando(
        true,
      );

      setErroCarregamento(
        "",
      );

      const response =
        await api.get<RespostaListaUsuarios>(
          "/usuarios",
          {
            params: {
              // Busca textual é filtrada no cliente com o helper
              // único sem acento (varredura 10: "jose" não achava
              // "José" na busca do servidor). Os demais filtros
              // continuam no servidor.
              busca: undefined,

              perfil:
                filtrosConsulta
                  .perfil,

              profissao:
                filtrosConsulta
                  .profissao,

              area:
                filtrosConsulta
                  .area,

              ativo:
                filtrosConsulta
                  .ativo,
            },
          },
        );

      if (sequencia !== sequenciaCargaRef.current) return;
      setUsuarios(
        [...new Map(response.data.usuarios.map((u) => [u.id, u])).values()]
          .filter((usuario) =>
            textoCorrespondeBusca(
              `${usuario.nome} ${usuario.email} ${usuario.profissao ?? ""}`,
              filtrosConsulta.busca,
            ),
          )
          .sort(
          (a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime(),
        ),
      );

      setResumo(
        response.data
          .resumo,
      );
    }
    catch (error) {
      if (sequencia !== sequenciaCargaRef.current) return;
      console.error(
        error,
      );

      setErroCarregamento(
        obterMensagemErro(
          error,
          "Não foi possível carregar os usuários.",
        ),
      );
    }
    finally {
      if (sequencia === sequenciaCargaRef.current) {
        setCarregando(
          false,
        );
      }
    }
  }

  useEffect(() => {
    void carregarUsuarios(
      filtrosIniciais,
    );
  }, []);

  function abrirNovoUsuario() {
    setUsuarioEmEdicao(
      null,
    );

    setFormulario(
      criarFormularioInicial(),
    );
    setFormularioBase(criarFormularioInicial());

    setModalAberto(
      true,
    );
  }

  function abrirEdicao(
    usuario:
      UsuarioSistema,
  ) {
    const areas =
      usuario
        .areasPermitidas
        .length >
      0
        ? usuario
            .areasPermitidas
        : [
            "HARMONIZACAO" as
              AreaSistema,
          ];

    const areaInicial =
      areas.includes(
        usuario.areaInicial,
      )
        ? usuario.areaInicial
        : areas[0];

    const modulosPermitidos =
      usuario
        .modulosPermitidos
        .length >
      0
        ? usuario
            .modulosPermitidos
        : obterModulosPadraoUsuario(
            usuario.perfil,
            areas,
          );

    setUsuarioEmEdicao(
      usuario,
    );

    setFormulario({
      nome:
        usuario.nome,

      email:
        emailInternoSemLogin(usuario.email)
          ? ""
          : usuario.email,

      senha:
        "",

      confirmarSenha:
        "",

      perfil:
        usuario.perfil,

      profissao:
        usuario.profissao,

      conselhoProfissional:
        usuario
          .conselhoProfissional ||
        "",

      numeroRegistroProfissional:
        usuario
          .numeroRegistroProfissional ||
        "",

      ufRegistroProfissional:
        usuario
          .ufRegistroProfissional ||
        "",

      especialidadeProfissional:
        usuario
          .especialidadeProfissional ||
        "",

      areaInicial,

      areasPermitidas:
        areas,

      modulosPermitidos,

      ativo:
        usuario.ativo,

      semAcesso:
        usuario.acessoSistema === false,
    });
    setFormularioBase({
      nome: usuario.nome,
      email: emailInternoSemLogin(usuario.email) ? "" : usuario.email,
      senha: "",
      confirmarSenha: "",
      perfil: usuario.perfil,
      profissao: usuario.profissao,
      conselhoProfissional: usuario.conselhoProfissional || "",
      numeroRegistroProfissional: usuario.numeroRegistroProfissional || "",
      ufRegistroProfissional: usuario.ufRegistroProfissional || "",
      especialidadeProfissional: usuario.especialidadeProfissional || "",
      areaInicial,
      areasPermitidas: areas,
      modulosPermitidos,
      ativo: usuario.ativo,
      semAcesso: usuario.acessoSistema === false,
    });

    setModalAberto(
      true,
    );
  }

  async function fecharModal(confirmarDescarte = true) {
    if (salvando) return;
    if (
      confirmarDescarte &&
      !(await confirmarDescartarAlteracoes("cancelar este cadastro"))
    ) {
      return;
    }
    setModalAberto(false);
    setUsuarioEmEdicao(null);
    setFormulario(criarFormularioInicial());
    setFormularioBase(criarFormularioInicial());
  }

  function alterarPerfil(
    perfil:
      PerfilUsuario | "",
  ) {
    setFormulario(
      (
        atual,
      ) => ({
        ...atual,
        perfil,
        // Profissão clínica e áreas são escolha explícita; só
        // perfis de função única (admin/recepção/financeiro) têm
        // profissão determinada pelo próprio perfil.
        profissao:
          perfil && perfil !== "PROFISSIONAL"
            ? obterProfissaoPadrao(perfil, areaAtiva)
            : "",
        // Administrador acessa as duas áreas por definição do
        // perfil; os demais marcam as áreas à mão.
        areasPermitidas:
          perfil === "ADMIN"
            ? obterAreasPadrao(perfil, "ADMINISTRADOR", areaAtiva)
            : [],
        modulosPermitidos: [],
        areaInicial:
          perfil === "ADMIN"
            ? obterAreasPadrao(perfil, "ADMINISTRADOR", areaAtiva)[0]
            : "",
      }),
    );
  }

  function alterarProfissao(
    profissao:
      ProfissaoUsuario | "",
  ) {
    setFormulario(
      (
        atual,
      ) => ({
        ...atual,
        profissao,
        // A área da profissão entra sempre (senão o profissional some
        // dos seletores da própria área — varredura 8); a outra área
        // continua bloqueada pela profissão, como antes.
        areasPermitidas: Array.from(
          new Set([
            ...atual.areasPermitidas.filter(
              (area) =>
                !(
                  (area === "ODONTOLOGIA" &&
                    ["BIOMEDICO", "HARMONIZADOR"].includes(profissao)) ||
                  (area === "HARMONIZACAO" && profissao === "DENTISTA")
                ),
            ),
            ...(profissao === "DENTISTA"
              ? ["ODONTOLOGIA" as const]
              : ["BIOMEDICO", "HARMONIZADOR"].includes(profissao)
                ? ["HARMONIZACAO" as const]
                : []),
          ]),
        ),
        modulosPermitidos: [],
      }),
    );
  }

  function areaEstaBloqueada(
    area:
      AreaSistema,
  ) {
    if (
      formulario.perfil ===
      "ADMIN"
    ) {
      return true;
    }

    if (
      area ===
        "ODONTOLOGIA" &&
      [
        "BIOMEDICO",
        "HARMONIZADOR",
      ].includes(
        formulario.profissao,
      )
    ) {
      return true;
    }

    if (
      area === "HARMONIZACAO" &&
      formulario.profissao === "DENTISTA"
    ) {
      return true;
    }

    // Área da própria profissão fica travada marcada: desmarcar
    // escondia o profissional de todos os seletores (varredura 8).
    if (
      (area === "ODONTOLOGIA" &&
        formulario.profissao === "DENTISTA") ||
      (area === "HARMONIZACAO" &&
        ["BIOMEDICO", "HARMONIZADOR"].includes(formulario.profissao))
    ) {
      return true;
    }

    return false;
  }

  function alternarArea(
    area:
      AreaSistema,
  ) {
    if (
      areaEstaBloqueada(
        area,
      )
    ) {
      return;
    }

    setFormulario(
      (
        atual,
      ) => {
        const possui =
          atual
            .areasPermitidas
            .includes(
              area,
            );

        const novasAreas =
          possui
            ? atual
                .areasPermitidas
                .filter(
                  (
                    item,
                  ) =>
                    item !==
                    area,
                )
            : [
                ...atual
                  .areasPermitidas,
                area,
              ];


        const areasOrdenadas =
          todasAreas.filter(
            (
              item,
            ) =>
              novasAreas.includes(
                item,
              ),
          );

        return {
          ...atual,

          areasPermitidas:
            areasOrdenadas,

          areaInicial:
            atual.areaInicial &&
            areasOrdenadas.includes(
              atual.areaInicial,
            )
              ? atual
                  .areaInicial
              : (areasOrdenadas[0] ?? ""),
        };
      },
    );
  }

  function alternarModulo(
    recurso:
      string,
  ) {
    setFormulario(
      (
        atual,
      ) => {
        const selecionado =
          atual
            .modulosPermitidos
            .includes(
              recurso,
            );

        return {
          ...atual,

          modulosPermitidos:
            selecionado
              ? atual
                  .modulosPermitidos
                  .filter(
                    (
                      modulo,
                    ) =>
                      modulo !==
                      recurso,
                  )
              : [
                  ...atual
                    .modulosPermitidos,
                  recurso,
                ],
        };
      },
    );
  }

  async function atualizarSessaoPropria() {
    const response =
      await api.get<RespostaUsuarioAutenticado>(
        "/auth/me",
      );

    atualizarUsuarioAutenticado(
      response.data
        .usuario,
    );
  }

  async function salvarUsuario(
    event:
      FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (!formulario.perfil || !formulario.profissao || !formulario.areaInicial) {
      await Swal.fire({
        icon: "warning",
        title: "Perfil e profissão obrigatórios",
        text: "Selecione o perfil de permissão, a profissão e a área inicial do usuário.",
      });
      return;
    }

    const modulosValidos =
      filtrarModulosPermitidosUsuario(
        formulario.perfil,
        formulario
          .areasPermitidas,
        formulario
          .modulosPermitidos,
      );

    if (
      !formulario
        .nome
        .trim()
    ) {
      await Swal.fire({
        icon:
          "warning",

        title:
          "Nome obrigatório",

        text:
          "Informe o nome do usuário.",
      });

      return;
    }

    if (
      !formulario.semAcesso &&
      !formulario
        .email
        .trim()
    ) {
      await Swal.fire({
        icon:
          "warning",

        title:
          "E-mail obrigatório",

        text:
          "Informe o e-mail do usuário.",
      });

      return;
    }

    if (
      formulario
        .areasPermitidas
        .length ===
      0
    ) {
      await Swal.fire({
        icon:
          "warning",

        title:
          "Área obrigatória",

        text:
          "Selecione pelo menos uma área permitida.",
      });

      return;
    }

    if (
      !formulario
        .areasPermitidas
        .includes(
          formulario.areaInicial as AreaSistema,
        )
    ) {
      await Swal.fire({
        icon:
          "warning",

        title:
          "Área inicial inválida",

        text:
          "A área inicial deve estar entre as áreas permitidas.",
      });

      return;
    }

    if (
      !formulario.semAcesso &&
      formulario.perfil ===
        "PROFISSIONAL" &&
      modulosValidos.length ===
        0
    ) {
      await Swal.fire({
        icon:
          "warning",

        title:
          "Módulo obrigatório",

        text:
          "Selecione pelo menos um módulo de acesso para este profissional.",
      });

      return;
    }

    if (
      !formulario.semAcesso &&
      formulario.perfil ===
      "PROFISSIONAL"
    ) {
      const areaSemModulo =
        formulario
          .areasPermitidas
          .find(
            (
              area,
            ) =>
              !possuiModuloSelecionadoNaArea(
                formulario.perfil as PerfilUsuario,
                area,
                modulosValidos,
              ),
          );

      if (
        areaSemModulo
      ) {
        await Swal.fire({
          icon:
            "warning",

          title:
            "Ambiente sem módulo",

          text:
            `Selecione pelo menos um módulo disponível em ${
              nomesArea[
                areaSemModulo
              ]
            }.`,
        });

        return;
      }
    }

    if (
      !usuarioEmEdicao &&
      !formulario.semAcesso
    ) {
      if (
        !formulario.senha
      ) {
        await Swal.fire({
          icon:
            "warning",

          title:
            "Senha obrigatória",

          text:
            "Informe a senha inicial do usuário.",
        });

        return;
      }

      if (
        formulario.senha !==
        formulario
          .confirmarSenha
      ) {
        await Swal.fire({
          icon:
            "warning",

          title:
            "Senhas diferentes",

          text:
            "A senha e a confirmação não são iguais.",
        });

        return;
      }
    }

    if (!usuarioEmEdicao && !formulario.semAcesso) {
      const erroSenha =
        validarSenhaCadastro(
          formulario.senha,
        );

      if (erroSenha) {
        await Swal.fire({
          icon: "warning",
          title: "Senha inválida",
          text: erroSenha,
        });

        return;
      }
    }


    try {
      setSalvando(
        true,
      );

      let tituloSucesso = "";
      let textoSucesso = "";

      if (
        usuarioEmEdicao
      ) {
        const dados:
          DadosAtualizarUsuario = {
            nome:
              formulario
                .nome
                .trim(),

            email:
              formulario.email.trim().toLowerCase() ||
              (emailInternoSemLogin(usuarioEmEdicao.email)
                ? usuarioEmEdicao.email
                : ""),

            perfil:
              formulario
                .perfil,

            profissao:
              formulario
                .profissao,

            ...obterDadosProfissionaisFormulario(
              formulario,
            ),

            // Validado acima: área inicial escolhida explicitamente.
            areaInicial:
              formulario.areaInicial as AreaSistema,

            areasPermitidas:
              formulario
                .areasPermitidas,

            modulosPermitidos:
              formulario.perfil ===
                "PROFISSIONAL"
                ? modulosValidos
                : [],

            ativo:
              formulario
                .ativo,
          };

        await api.put(
          `/usuarios/${usuarioEmEdicao.id}`,
          dados,
        );

        if (
          usuarioEmEdicao
            .id ===
          usuarioLogado?.id
        ) {
          await atualizarSessaoPropria();
        }

        tituloSucesso = "Usuário atualizado";
        textoSucesso =
          "As informações e permissões foram atualizadas com sucesso.";
      }
      else {
        const dados:
          DadosCriarUsuario = {
            nome:
              formulario
                .nome
                .trim(),

            email:
              formulario
                .email
                .trim()
                .toLowerCase(),

            senha:
              formulario
                .senha,

            semAcesso:
              formulario
                .semAcesso,

            perfil:
              formulario
                .perfil,

            profissao:
              formulario
                .profissao,

            ...obterDadosProfissionaisFormulario(
              formulario,
            ),

            // Validado acima: área inicial escolhida explicitamente.
            areaInicial:
              formulario.areaInicial as AreaSistema,

            areasPermitidas:
              formulario
                .areasPermitidas,

            modulosPermitidos:
              formulario.perfil ===
                "PROFISSIONAL"
                ? modulosValidos
                : [],

            ativo:
              formulario
                .ativo,
          };

        await api.post(
          "/usuarios",
          dados,
        );

        tituloSucesso = "Usuário criado";
        textoSucesso = "O novo usuário foi cadastrado com sucesso.";
      }

      // Varredura 9: lista/contadores recarregam ANTES do sucesso —
      // antes o diálogo abria sobre a lista velha (usuário
      // desativado/criado só aparecia depois de fechar o aviso).
      await fecharModal(false);

      await carregarUsuarios();

      await Swal.fire({
        icon: "success",
        title: tituloSucesso,
        text: textoSucesso,
        confirmButtonText: "OK",
      });
    }
    catch (error) {
      console.error(
        error,
      );

      await Swal.fire({
        icon:
          "error",

        title:
          "Não foi possível salvar",

        text:
          obterMensagemErro(
            error,
            "Não foi possível salvar o usuário.",
          ),
      });
    }
    finally {
      setSalvando(
        false,
      );
    }
  }

  async function alterarStatus(
    usuario:
      UsuarioSistema,
  ) {
    const ativar =
      !usuario.ativo;

    const confirmacao =
      await Swal.fire({
        icon:
          "question",

        title:
          ativar
            ? "Ativar usuário?"
            : "Desativar usuário?",

        text:
          ativar
            ? `${usuario.nome} poderá acessar o sistema novamente.`
            : `${usuario.nome} perderá o acesso ao sistema.`,

        showCancelButton:
          true,

        confirmButtonText:
          ativar
            ? "Ativar"
            : "Desativar",

        cancelButtonText:
          "Cancelar",

        confirmButtonColor:
          ativar
            ? "#6f7a72"
            : "#a15c5c",
      });

    if (
      !confirmacao
        .isConfirmed
    ) {
      return;
    }

    try {
      setProcessandoId(
        usuario.id,
      );

      const response =
        await api.patch<RespostaStatusUsuario>(
          `/usuarios/${usuario.id}/status`,
          {
            ativo:
              ativar,
          },
        );

      // Varredura 9: status e contadores mudam na hora com o
      // usuário devolvido; recarga reconcilia antes do sucesso.
      const atualizado = response.data.usuario;
      if (atualizado?.id) {
        setUsuarios((atuais) =>
          atuais.map((atual) =>
            atual.id === atualizado.id ? { ...atual, ...atualizado } : atual,
          ),
        );
        if (usuario.ativo !== ativar) {
          const delta = ativar ? 1 : -1;
          setResumo((atual) => ({
            ...atual,
            ativos: Math.max(0, atual.ativos + delta),
            inativos: Math.max(0, atual.inativos - delta),
            profissionais:
              usuario.perfil === "PROFISSIONAL"
                ? Math.max(0, atual.profissionais + delta)
                : atual.profissionais,
          }));
        }
      }

      await carregarUsuarios();

      await Swal.fire({
        icon:
          "success",

        title:
          ativar
            ? "Usuário ativado"
            : "Usuário desativado",

        text:
          response.data
            .mensagem,
          confirmButtonText:
            "OK",
      });
    }
    catch (error) {
      console.error(
        error,
      );

      await Swal.fire({
        icon:
          "error",

        title:
          "Operação não concluída",

        text:
          obterMensagemErro(
            error,
            "Não foi possível alterar o status do usuário.",
          ),
      });
    }
    finally {
      setProcessandoId(
        "",
      );
    }
  }

  async function redefinirSenha(
    usuario:
      UsuarioSistema,
  ) {
    // Profissional sem login não tem senha para redefinir.
    if (!usuarioTemLogin(usuario)) return;
    const resultado =
      await Swal.fire<string>({
        title:
          "Redefinir senha",

        text:
          `Informe a nova senha de ${usuario.nome}.`,

        input:
          "password",

        inputLabel:
          "Nova senha",

        inputPlaceholder:
          "Digite uma senha segura",

        inputAttributes: {
          autocomplete:
            "new-password",
        },

        showCancelButton:
          true,

        confirmButtonText:
          "Redefinir senha",

        cancelButtonText:
          "Cancelar",

        confirmButtonColor:
          "#c6a96b",

        preConfirm: (
          valor,
        ) => {
          if (
            !valor
          ) {
            Swal.showValidationMessage(
              "Informe a nova senha.",
            );

            return false;
          }

          return valor;
        },
      });

    if (
      !resultado
        .isConfirmed ||
      !resultado.value
    ) {
      return;
    }

    try {
      setProcessandoId(
        usuario.id,
      );

      const response =
        await api.patch<RespostaRedefinirSenha>(
          `/usuarios/${usuario.id}/redefinir-senha`,
          {
            novaSenha:
              resultado.value,
          },
        );

      await Swal.fire({
        icon:
          "success",

        title:
          "Senha redefinida",

        text:
          response.data
            .mensagem,
      });
    }
    catch (error) {
      console.error(
        error,
      );

      await Swal.fire({
        icon:
          "error",

        title:
          "Senha não alterada",

        text:
          obterMensagemErro(
            error,
            "Não foi possível redefinir a senha.",
          ),
      });
    }
    finally {
      setProcessandoId(
        "",
      );
    }
  }

  function aplicarFiltros(
    event:
      FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    void carregarUsuarios(
      filtros,
    );
  }

  function limparFiltros() {
    setFiltros(
      filtrosIniciais,
    );

    void carregarUsuarios(
      filtrosIniciais,
    );
  }

  const profissoesFormulario =
    !formulario.perfil
      ? []
      : formulario.perfil ===
    "ADMIN"
      ? ([
          "ADMINISTRADOR",
          "DENTISTA",
          "BIOMEDICO",
          "HARMONIZADOR",
        ] as ProfissaoUsuario[])
      : obterProfissoesPerfil(
          formulario.perfil,
        );

  const possuiAreaNaoHabilitada =
    formulario
      .areasPermitidas
      .some(
        (
          area,
        ) =>
          !areasHabilitadas.includes(
            area,
          ),
      );

  const modulosDisponiveisFormulario = formulario.perfil
    ? obterModulosConfiguraveisUsuario(
        formulario.perfil,
        formulario.areasPermitidas,
      )
    : [];

  return (
    <main className="users-page">
      <header className="users-header">
        <div>
          <span className="users-eyebrow">
            Administração
          </span>

          <h1>
            Usuários e permissões
          </h1>

          <p>
            Controle perfis profissionais, áreas do sistema e acessos individuais.
          </p>
        </div>

        <button
          type="button"
          className="users-primary-button"
          onClick={
            abrirNovoUsuario
          }
        >
          <FiPlus />

          Novo usuário
        </button>
      </header>

      <section className="users-environment-card">
        <div className="users-environment-icon">
          <FiShield />
        </div>

        <div>
          <strong>
            Ambientes disponíveis no sistema
          </strong>

          <p>
            {areasHabilitadas
              .map(
                (
                  area,
                ) =>
                  nomesArea[
                    area
                  ],
              )
              .join(" e ")}
          </p>
        </div>

        {!areasHabilitadas.includes(
          "ODONTOLOGIA",
        ) && (
          <span className="users-environment-warning">
            Odontologia disponível no sistema
          </span>
        )}
      </section>

      <section className="users-summary-grid">
        <article className="users-summary-card">
          <div>
            <span>Usuários cadastrados (todas as áreas)</span>

            <strong>
              {resumo.total}
            </strong>
          </div>

          <FiUsers />
        </article>

        <article className="users-summary-card">
          <div>
            <span>Usuários ativos (todas as áreas)</span>

            <strong>
              {resumo.ativos}
            </strong>
          </div>

          <FiUserCheck />
        </article>

        <article className="users-summary-card">
          <div>
            <span>Profissionais ativos (todas as áreas)</span>

            <strong>
              {resumo.profissionais}
            </strong>
          </div>

          <FiShield />
        </article>

        <article className="users-summary-card">
          <div>
            <span>Com acesso à Harmonização</span>

            <strong>
              {resumo
                .acessoHarmonizacao ||
                0}
            </strong>
          </div>

          <FiCheckCircle />
        </article>

        <article className="users-summary-card">
          <div>
            <span>Com acesso à Odontologia</span>

            <strong>
              {resumo
                .acessoOdontologia ||
                0}
            </strong>
          </div>

          <FiCheck />
        </article>
      </section>

      <section className="users-panel">
        <form
          className="users-filters"
          onSubmit={
            aplicarFiltros
          }
        >
          <label className="users-search-field">
            <span>
              Buscar usuário
            </span>

            <div>
              <FiSearch />

              <input
                type="search"
                value={
                  filtros.busca
                }
                onChange={(
                  event,
                ) =>
                  setFiltros(
                    (
                      atual,
                    ) => ({
                      ...atual,

                      busca:
                        event
                          .target
                          .value,
                    }),
                  )
                }
                placeholder="Nome ou e-mail"
              />
            </div>
          </label>

          <label>
            <span>
              Perfil
            </span>

            <select
              value={
                filtros.perfil
              }
              onChange={(
                event,
              ) =>
                setFiltros(
                  (
                    atual,
                  ) => ({
                    ...atual,

                    perfil:
                      event
                        .target
                        .value as
                        FiltroPerfil,
                  }),
                )
              }
            >
              <option value="TODOS">
                Todos os perfis
              </option>

              {Object.entries(
                nomesPerfil,
              ).map(
                ([
                  valor,
                  nome,
                ]) => (
                  <option
                    key={
                      valor
                    }
                    value={
                      valor
                    }
                  >
                    {nome}
                  </option>
                ),
              )}
            </select>
          </label>

          <label>
            <span>
              Profissão
            </span>

            <select
              value={
                filtros.profissao
              }
              onChange={(
                event,
              ) =>
                setFiltros(
                  (
                    atual,
                  ) => ({
                    ...atual,

                    profissao:
                      event
                        .target
                        .value as
                        FiltroProfissao,
                  }),
                )
              }
            >
              <option value="TODAS">
                Todas as profissões
              </option>

              {todasProfissoes.map(
                (
                  profissao,
                ) => (
                  <option
                    key={
                      profissao
                    }
                    value={
                      profissao
                    }
                  >
                    {
                      nomesProfissao[
                        profissao
                      ]
                    }
                  </option>
                ),
              )}
            </select>
          </label>

          <label>
            <span>
              Área
            </span>

            <select
              value={
                filtros.area
              }
              onChange={(
                event,
              ) =>
                setFiltros(
                  (
                    atual,
                  ) => ({
                    ...atual,

                    area:
                      event
                        .target
                        .value as
                        FiltroArea,
                  }),
                )
              }
            >
              <option value="TODAS">
                Todas as áreas
              </option>

              {todasAreas.map(
                (
                  area,
                ) => (
                  <option
                    key={
                      area
                    }
                    value={
                      area
                    }
                  >
                    {
                      nomesArea[
                        area
                      ]
                    }
                  </option>
                ),
              )}
            </select>
          </label>

          <label>
            <span>
              Status
            </span>

            <select
              value={
                filtros.ativo
              }
              onChange={(
                event,
              ) =>
                setFiltros(
                  (
                    atual,
                  ) => ({
                    ...atual,

                    ativo:
                      event
                        .target
                        .value as
                        FiltroStatus,
                  }),
                )
              }
            >
              <option value="TODOS">
                Todos
              </option>

              <option value="true">
                Ativos
              </option>

              <option value="false">
                Inativos
              </option>
            </select>
          </label>

          <div className="users-filter-actions">
            <button
              type="submit"
              className="users-filter-button"
            >
              <FiSearch />

              Filtrar
            </button>

            <button
              type="button"
              className="users-clear-button"
              onClick={
                limparFiltros
              }
            >
              <FiRefreshCw />

              Limpar
            </button>
          </div>
        </form>

        {erroCarregamento && (
          <div role="alert" className="users-error-message">
            {erroCarregamento}
          </div>
        )}

        {carregando ? (
          <div className="users-loading">
            <FiRefreshCw />

            Carregando usuários...
          </div>
        ) : usuarios.length ===
          0 ? (
          <div className="users-empty">
            <FiUsers />

            <strong>
              Nenhum usuário encontrado
            </strong>

            <p>
              Ajuste os filtros ou cadastre um novo usuário.
            </p>
          </div>
        ) : (
          <div className="users-table-wrapper">
            <table className="users-table">
              <thead>
                <tr>
                  <th>
                    Usuário
                  </th>

                  <th>
                    Perfil profissional
                  </th>

                  <th>
                    Áreas permitidas
                  </th>

                  <th>
                    Área inicial
                  </th>

                  <th>
                    Status
                  </th>

                  <th>
                    Atualização
                  </th>

                  <th>
                    Ações
                  </th>
                </tr>
              </thead>

              <tbody>
                {usuarios.map(
                  (
                    usuario,
                  ) => (
                    <tr
                      key={
                        usuario.id
                      }
                    >
                      <td>
                        <div className="users-user-cell">
                          <span className="users-avatar">
                            {obterIniciais(
                              usuario.nome,
                            )}
                          </span>

                          <div>
                            <strong>
                              {usuario.nome}
                            </strong>

                            <small>
                              {emailExibicaoUsuario(usuario)}
                            </small>
                          </div>
                        </div>
                      </td>

                      <td>
                        <strong className="users-profile-name">
                          {
                            nomesPerfil[
                              usuario
                                .perfil
                            ]
                          }
                        </strong>

                        <small className="users-profession-name">
                          {
                            nomesProfissao[
                              usuario
                                .profissao
                            ]
                          }
                        </small>

                        {formatarRegistroProfissional(
                          usuario,
                        ) && (
                          <small className="users-professional-register">
                            {formatarRegistroProfissional(
                              usuario,
                            )}
                          </small>
                        )}
                      </td>

                      <td>
                        <div className="users-area-list">
                          {usuario
                            .areasPermitidas
                            .map(
                              (
                                area,
                              ) => (
                                <span
                                  key={
                                    area
                                  }
                                  className={`users-area-badge users-area-${area.toLowerCase()}`}
                                >
                                  {
                                    nomesArea[
                                      area
                                    ]
                                  }
                                </span>
                              ),
                            )}
                        </div>
                      </td>

                      <td>
                        {
                          nomesArea[
                            usuario
                              .areaInicial
                          ]
                        }
                      </td>

                      <td>
                        <span
                          className={
                            usuario.ativo
                              ? "users-status users-status-active"
                              : "users-status users-status-inactive"
                          }
                        >
                          {usuario.ativo
                            ? "Ativo"
                            : "Inativo"}
                        </span>
                      </td>

                      <td>
                        {formatarData(
                          usuario
                            .updatedAt,
                        )}
                      </td>

                      <td>
                        <div className="users-table-actions">
                          <button
                            type="button"
                            title="Editar usuário"
                            onClick={() =>
                              abrirEdicao(
                                usuario,
                              )
                            }
                          >
                            <FiEdit3 />
                          </button>

{usuarioTemLogin(usuario) && (
                          <button
                            type="button"
                            title="Redefinir senha"
                            disabled={
                              processandoId ===
                              usuario.id
                            }
                            onClick={() =>
                              void redefinirSenha(
                                usuario,
                              )
                            }
                          >
                            <FiKey />
                          </button>
                          )}

                          <button
                            type="button"
                            title={
                              usuario.ativo
                                ? "Desativar usuário"
                                : "Ativar usuário"
                            }
                            disabled={
                              processandoId ===
                                usuario.id ||
                              (
                                usuario.id ===
                                  usuarioLogado?.id &&
                                usuario.ativo
                              )
                            }
                            className={
                              usuario.ativo
                                ? "users-action-disable"
                                : "users-action-enable"
                            }
                            onClick={() =>
                              void alterarStatus(
                                usuario,
                              )
                            }
                          >
                            {usuario.ativo ? (
                              <FiToggleRight />
                            ) : (
                              <FiToggleLeft />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {modalAberto && (
        <div
          className="users-modal-backdrop"
          role="presentation"
        >
          <section
            className="users-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="users-modal-title"
          >
            <header className="users-modal-header">
              <div>
                <span>
                  {usuarioEmEdicao
                    ? "Editar acesso"
                    : "Novo acesso"}
                </span>

                <h2 id="users-modal-title">
                  {usuarioEmEdicao
                    ? usuarioEmEdicao.nome
                    : "Cadastrar usuário"}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => void fecharModal()}
                disabled={
                  salvando
                }
                aria-label="Fechar"
              >
                <FiX />
              </button>
            </header>

            <form
              className="users-modal-form"
              onSubmit={
                salvarUsuario
              }
            >
              <div className="users-form-grid">
                <label className="users-field-wide">
                  <span>
                    Nome completo
                  </span>

                  <input
                    type="text"
                    value={
                      formulario.nome
                    }
                    onChange={(
                      event,
                    ) =>
                      setFormulario(
                        (
                          atual,
                        ) => ({
                          ...atual,

                          nome:
                            event
                              .target
                              .value,
                        }),
                      )
                    }
                    placeholder="Nome do usuário"
                    autoFocus
                  />
                </label>

                <label className="users-field-wide">
                  <span>
                    E-mail de acesso
                  </span>

                  <input
                    type="email"
                    value={
                      formulario.email
                    }
                    onChange={(
                      event,
                    ) =>
                      setFormulario(
                        (
                          atual,
                        ) => ({
                          ...atual,

                          email:
                            event
                              .target
                              .value,
                        }),
                      )
                    }
                    placeholder="usuario@clinica.com"
                  />
                </label>

                <label>
                  <span>
                    Perfil de permissão
                  </span>

                  <select
                    value={
                      formulario.perfil
                    }
                    onChange={(
                      event,
                    ) =>
                      alterarPerfil(
                        event
                          .target
                          .value as
                          PerfilUsuario,
                      )
                    }
                  >
                    <option value="">
                      Selecione o perfil de permissão
                    </option>
                    {Object.entries(
                      nomesPerfil,
                    ).map(
                      ([
                        valor,
                        nome,
                      ]) => (
                        <option
                          key={
                            valor
                          }
                          value={
                            valor
                          }
                        >
                          {nome}
                        </option>
                      ),
                    )}
                  </select>
                </label>

                <label>
                  <span>
                    Profissão
                  </span>

                  <select
                    value={
                      formulario
                        .profissao
                    }
                    onChange={(
                      event,
                    ) =>
                      alterarProfissao(
                        event
                          .target
                          .value as
                          ProfissaoUsuario,
                      )
                    }
                  >
                    <option value="">
                      {formulario.perfil
                        ? "Selecione a profissão"
                        : "Selecione primeiro o perfil"}
                    </option>
                    {profissoesFormulario.map(
                      (
                        profissao,
                      ) => (
                        <option
                          key={
                            profissao
                          }
                          value={
                            profissao
                          }
                        >
                          {
                            nomesProfissao[
                              profissao
                            ]
                          }
                        </option>
                      ),
                    )}
                  </select>
                </label>

                {!usuarioEmEdicao && (
                  <label>
                    <span>
                      Acesso ao sistema
                    </span>
                    <span style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                      <input
                        type="checkbox"
                        checked={formulario.semAcesso}
                        onChange={(event) =>
                          setFormulario((atual) => ({
                            ...atual,
                            semAcesso: event.target.checked,
                          }))
                        }
                      />
                      <small>
                        Profissional sem acesso ao sistema (não faz login):
                        aparece na agenda, nos orçamentos e na produção/repasse,
                        sem precisar de e-mail nem senha.
                      </small>
                    </span>
                  </label>
                )}

                {!usuarioEmEdicao && !formulario.semAcesso && (
                  <>
                    <label>
                      <span>
                        Senha inicial
                      </span>

                      <input
                        type="password"
                        value={
                          formulario.senha
                        }
                        onChange={(
                          event,
                        ) =>
                          setFormulario(
                            (
                              atual,
                            ) => ({
                              ...atual,

                              senha:
                                event
                                  .target
                                  .value,
                            }),
                          )
                        }
                        autoComplete="new-password"
                      />
                    </label>

                    <label>
                      <span>
                        Confirmar senha
                      </span>

                      <input
                        type="password"
                        value={
                          formulario
                            .confirmarSenha
                        }
                        onChange={(
                          event,
                        ) =>
                          setFormulario(
                            (
                              atual,
                            ) => ({
                              ...atual,

                              confirmarSenha:
                                event
                                  .target
                                  .value,
                            }),
                          )
                        }
                        autoComplete="new-password"
                      />
                    </label>
                  </>
                )}
              </div>

              {profissaoPossuiRegistroProfissional(
                formulario.profissao,
              ) && (
                <fieldset className="users-professional-fieldset">
                  <legend>
                    Registro profissional
                  </legend>

                  <p className="users-professional-intro">
                    Esses dados serão utilizados nos documentos clínicos e nas assinaturas profissionais.
                  </p>

                  <div className="users-form-grid">
                    <label>
                      <span>
                        Conselho
                      </span>

                      <input
                        type="text"
                        value={
                          formulario
                            .conselhoProfissional
                        }
                        onChange={(
                          event,
                        ) =>
                          setFormulario(
                            (
                              atual,
                            ) => ({
                              ...atual,

                              conselhoProfissional:
                                event
                                  .target
                                  .value
                                  .toUpperCase(),
                            }),
                          )
                        }
                        placeholder={placeholdersRegistro.conselho}
                        maxLength={30}
                        className="users-uppercase-field"
                      />
                    </label>

                    <label>
                      <span>
                        Número do registro
                      </span>

                      <input
                        type="text"
                        value={
                          formulario
                            .numeroRegistroProfissional
                        }
                        onChange={(
                          event,
                        ) =>
                          setFormulario(
                            (
                              atual,
                            ) => ({
                              ...atual,

                              numeroRegistroProfissional:
                                event
                                  .target
                                  .value
                                  .toUpperCase(),
                            }),
                          )
                        }
                        placeholder={placeholdersRegistro.numeroRegistro}
                        maxLength={50}
                        className="users-uppercase-field"
                      />
                    </label>

                    <label>
                      <span>
                        UF do registro
                      </span>

                      <input
                        type="text"
                        value={
                          formulario
                            .ufRegistroProfissional
                        }
                        onChange={(
                          event,
                        ) =>
                          setFormulario(
                            (
                              atual,
                            ) => ({
                              ...atual,

                              ufRegistroProfissional:
                                event
                                  .target
                                  .value
                                  .replace(
                                    /[^a-zA-Z]/g,
                                    "",
                                  )
                                  .slice(
                                    0,
                                    2,
                                  )
                                  .toUpperCase(),
                            }),
                          )
                        }
                        placeholder={placeholdersRegistro.ufRegistro}
                        maxLength={2}
                        className="users-uppercase-field"
                      />
                    </label>

                    <label>
                      <span>
                        Especialidade
                      </span>

                      <input
                        type="text"
                        value={
                          formulario
                            .especialidadeProfissional
                        }
                        onChange={(
                          event,
                        ) =>
                          setFormulario(
                            (
                              atual,
                            ) => ({
                              ...atual,

                              especialidadeProfissional:
                                event
                                  .target
                                  .value,
                            }),
                          )
                        }
                        placeholder={placeholdersRegistro.especialidade}
                        maxLength={120}
                      />
                    </label>
                  </div>
                </fieldset>
              )}

              <fieldset className="users-area-fieldset">
                <legend>
                  Áreas permitidas
                </legend>

                <p>
                  O usuário verá apenas os ambientes liberados aqui. A área ativa é individual para cada sessão.
                </p>

                <div className="users-area-options">
                  {todasAreas.map(
                    (
                      area,
                    ) => {
                      const selecionada =
                        formulario
                          .areasPermitidas
                          .includes(
                            area,
                          );

                      const bloqueada =
                        areaEstaBloqueada(
                          area,
                        );

                      const habilitadaClinica =
                        areasHabilitadas.includes(
                          area,
                        );

                      return (
                        <label
                          key={
                            area
                          }
                          className={`users-area-option ${
                            selecionada
                              ? "users-area-option-selected"
                              : ""
                          } ${
                            bloqueada
                              ? "users-area-option-disabled"
                              : ""
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={
                              selecionada
                            }
                            disabled={
                              bloqueada
                            }
                            onChange={() =>
                              alternarArea(
                                area,
                              )
                            }
                          />

                          <span className="users-area-check">
                            {selecionada && (
                              <FiCheck />
                            )}
                          </span>

                          <span>
                            <strong>
                              {
                                nomesArea[
                                  area
                                ]
                              }
                            </strong>

                            <small>
                              {habilitadaClinica
                                ? "Ambiente disponível no sistema"
                                : "Ambiente disponível no sistema"}
                            </small>
                          </span>
                        </label>
                      );
                    },
                  )}
                </div>
              </fieldset>

              {formulario.perfil ===
                "PROFISSIONAL" && (
                <fieldset className="users-modules-fieldset">
                  <legend>
                    Módulos de acesso
                  </legend>

                  <p className="users-modules-intro">
                    Escolha exatamente quais módulos este profissional poderá utilizar. Inteligência de marketing contém dados gerenciais e só ficará disponível quando for liberado pelo administrador.
                  </p>

                  <div className="users-modules-grid">
                    {modulosDisponiveisFormulario.map(
                      (
                        modulo,
                      ) => {
                        const selecionado =
                          formulario
                            .modulosPermitidos
                            .includes(
                              modulo.recurso,
                            );

                        return (
                          <label
                            key={
                              modulo.recurso
                            }
                            className={`users-module-option ${
                              selecionado
                                ? "users-module-option-selected"
                                : ""
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={
                                selecionado
                              }
                              onChange={() =>
                                alternarModulo(
                                  modulo.recurso,
                                )
                              }
                            />

                            <span className="users-module-check">
                              {selecionado && (
                                <FiCheck />
                              )}
                            </span>

                            <span className="users-module-copy">
                              <small className="users-module-group">
                                {modulo.grupo}
                              </small>

                              <strong>
                                {modulo.titulo}
                              </strong>

                              <small>
                                {modulo.descricao}
                              </small>
                            </span>
                          </label>
                        );
                      },
                    )}
                  </div>
                </fieldset>
              )}

              {possuiAreaNaoHabilitada && (
                <div className="users-form-warning">
                  As áreas de acesso são individuais. Cada usuário pode trabalhar no próprio ambiente sem alterar a sessão dos demais profissionais.
                </div>
              )}

              <div className="users-form-grid">
                <label>
                  <span>
                    Área inicial
                  </span>

                  <select
                    value={
                      formulario
                        .areaInicial
                    }
                    onChange={(
                      event,
                    ) =>
                      setFormulario(
                        (
                          atual,
                        ) => ({
                          ...atual,

                          areaInicial:
                            event
                              .target
                              .value as
                              AreaSistema,
                        }),
                      )
                    }
                  >
                    <option value="">
                      Selecione a área inicial
                    </option>
                    {formulario
                      .areasPermitidas
                      .map(
                        (
                          area,
                        ) => (
                          <option
                            key={
                              area
                            }
                            value={
                              area
                            }
                          >
                            {
                              nomesArea[
                                area
                              ]
                            }
                          </option>
                        ),
                      )}
                  </select>
                </label>

                <label className="users-status-toggle">
                  <span>
                    Status da conta
                  </span>

                  <button
                    type="button"
                    className={
                      formulario.ativo
                        ? "users-toggle-button users-toggle-active"
                        : "users-toggle-button users-toggle-inactive"
                    }
                    onClick={() =>
                      setFormulario(
                        (
                          atual,
                        ) => ({
                          ...atual,

                          ativo:
                            !atual.ativo,
                        }),
                      )
                    }
                  >
                    {formulario.ativo ? (
                      <FiToggleRight />
                    ) : (
                      <FiToggleLeft />
                    )}

                    {formulario.ativo
                      ? "Usuário ativo"
                      : "Usuário inativo"}
                  </button>
                </label>
              </div>

              <footer className="users-modal-footer">
                <button
                  type="button"
                  className="users-secondary-button"
                  onClick={() => void fecharModal()}
                  disabled={
                    salvando
                  }
                >
                  Cancelar
                </button>

                <button
                  type="submit"
                  className="users-primary-button"
                  disabled={
                    salvando
                  }
                >
                  {salvando ? (
                    <FiRefreshCw />
                  ) : (
                    <FiSave />
                  )}

                  {salvando
                    ? "Salvando..."
                    : "Salvar usuário"}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}

export default Usuarios;