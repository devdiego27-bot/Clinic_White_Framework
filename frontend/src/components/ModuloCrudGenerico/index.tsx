import axios from "axios";

import {
  type FormEvent,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  useAuth,
} from "../../contexts/AuthContext";

import api from "../../services/api";

import {
  formatarValorClinica,
} from "../../utils/rotulos-clinica";

import {
  dataPuraValida,
  erroDataAbsurda,
  erroDataNascimento,
  formatarDataPura,
  validadeVencida,
} from "../../utils/busca-e-datas";
import {
  centavosParaNumero,
  paraCentavos,
} from "../../utils/moeda-centavos";
import {
  formularioAlterado,
  useAlteracoesNaoSalvas,
} from "../../utils/use-alteracoes-nao-salvas";

import { confirmarInterno } from "../../utils/dialogo-interno";
import { rotuloAreaSistema } from "../../utils/area-sistema";
import { textoCorrespondeBusca } from "../../utils/busca-e-datas";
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
  detalhe?: string;
  // Selo de área quando a API devolve areaSistema na opção.
  areaSistema?: string | null;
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
  // Valor inicial do formulário de cadastro (ex.: grupo/área padrão
  // conforme o ambiente ativo). Edição usa o valor do registro.
  valorPadrao?: string | boolean;
  relacao?: {
    modelo: string;
    campoValor: string;
    campoRotulo: string;
    rota?: string;
    // Rótulo composto (varredura 17): opções distinguíveis, ex.:
    // estorno de estoque = produto · lote · quantidade · data.
    // Busca a listagem da rota relacionada e monta o rótulo.
    camposRotulo?: string[];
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
  ajuda?: string;
  exibirQuando?: RegraVisibilidadeCampoModuloCrud;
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
  descricao?: string;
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
  // Cabeçalho da coluna do indicador (ex.: "Validade" no Lote —
  // "Status" duplicava com a situação do registro, varredura 9).
  rotuloIndicadorRegistro?: string;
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

// Número pt-BR: aceita "1.234,56", "R$ 500,00", "500,00" e também
// o ponto decimal vindo da API ("1234.56"). Antes, Number(texto
// .replace(",", ".")) quebrava com milhar e o input type=number
// impedia digitar a vírgula (varredura 5).
export function converterNumeroPtBr(valor: unknown): number {
  let texto = String(valor ?? "")
    .trim()
    .replace(/R\$/gi, "")
    .replace(/\s/g, "");
  if (!texto) return Number.NaN;
  if (texto.includes(",")) {
    texto = texto.replace(/\./g, "").replace(",", ".");
  }
  return Number(texto);
}

export function formatarNumeroPtBr(
  valor: number,
  moeda: boolean,
): string {
  return moeda
    ? valor.toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL",
      })
    : valor.toLocaleString("pt-BR", { maximumFractionDigits: 3 });
}

// Autocomplete de relação (varredura 5): respeita a busca digitada
// (focar não apaga; resposta antiga não sobrescreve termo novo),
// Enter escolhe a destacada/única sem clique e sem submeter o
// formulário, lista abre para cima sem cobrir validade/campos
// seguintes, fecha com Escape/Tab/clique fora e é acessível.
// Selo de área quando a API devolve areaSistema; sem duplicar opção.

// Rótulo composto de opção de relação: produto · lote ·
// quantidade · data (campos aninhados com ponto). Sem os campos,
// cai no rótulo simples da API.
function rotuloCompostoOpcao(
  item: Record<string, unknown>,
  campos: string[],
): string {
  const partes: string[] = [];
  for (const campo of campos) {
    let valor: unknown = item;
    for (const trecho of campo.split(".")) {
      valor =
        valor && typeof valor === "object"
          ? (valor as Record<string, unknown>)[trecho]
          : undefined;
    }
    if (valor === null || valor === undefined || valor === "") continue;
    if (campo === "quantidade" && typeof valor === "number") {
      partes.push(`Qtd. ${valor.toLocaleString("pt-BR", { maximumFractionDigits: 3 })}`);
    } else if (/^(createdAt|data)/.test(campo) && typeof valor === "string") {
      const data = new Date(valor);
      partes.push(
        Number.isNaN(data.getTime())
          ? valor
          : new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(data),
      );
    } else if (campo === "numeroLote") {
      partes.push(`Lote ${String(valor)}`);
    } else if (campo === "tipoMovimentacao") {
      partes.push(String(valor).replace(/_/g, " ").toLowerCase());
    } else {
      partes.push(String(valor));
    }
  }
  return [...new Set(partes)].join(" · ");
}

function CampoRelacaoAutocomplete({ campo, rota, valor, alterar }: {
  campo: Pick<CampoModuloCrud, "nome" | "rotulo" | "obrigatorio" | "placeholder" | "relacao">;
  rota: string;
  valor: string;
  alterar: (valor: string) => void;
}) {
  const [busca, setBusca] = useState("");
  const [opcoes, setOpcoes] = useState<OpcaoCampoModuloCrud[]>([]);
  const [aberto, setAberto] = useState(false);
  const [destacado, setDestacado] = useState(0);
  const [paraCima, setParaCima] = useState(false);
  const [buscando, setBuscando] = useState(false);
  const caixaRef = useRef<HTMLDivElement>(null);
  const geracaoRef = useRef(0);
  const idBase = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const idLista = `${idBase}-lista`;

  useEffect(() => {
    const termo = busca.trim();
    // Já selecionado e texto igual ao rótulo: não busca de novo.
    if (valor && opcoes.some((opcao) => opcao.valor === valor && opcao.rotulo === busca)) {
      return;
    }
    if (termo.length < 2) { setOpcoes([]); setBuscando(false); return; }
    const geracao = ++geracaoRef.current;
    setBuscando(true);
    const temporizador = window.setTimeout(() => {
      const camposRotulo = campo.relacao?.camposRotulo;
      const requisicao: Promise<{ data: { itens: OpcaoCampoModuloCrud[] } }> = camposRotulo?.length
        ? api
            .get<{ itens: Array<Record<string, unknown>> }>(
              `/${campo.relacao?.rota ?? rota}`,
              { params: { busca: termo, limite: 20 } },
            )
            .then((resposta) => ({
              data: {
                itens: (resposta.data.itens ?? []).map((item) => ({
                  valor: String(item[campo.relacao?.campoValor ?? "id"] ?? ""),
                  rotulo:
                    rotuloCompostoOpcao(item, camposRotulo) ||
                    String(item[campo.relacao?.campoRotulo ?? "nome"] ?? "Registro"),
                })),
              },
            }))
        : api.get<{ itens: OpcaoCampoModuloCrud[] }>(
            `/${rota}/relacoes/${campo.nome}/opcoes`,
            { params: { busca: termo, limite: 20 } },
          );
      void requisicao.then((resposta) => {
        // Resposta de termo antigo não sobrescreve a busca atual.
        if (geracao !== geracaoRef.current) return;
        const vistas = new Set<string>();
        const unicas = (resposta.data.itens ?? []).filter((opcao) => {
          if (vistas.has(opcao.valor)) return false;
          vistas.add(opcao.valor);
          return true;
        });
        // A API pode devolver mais do que o termo pede: o que a
        // pessoa digitou manda no filtro exibido.
        setOpcoes(unicas.filter((opcao) =>
          textoCorrespondeBusca(
            `${opcao.rotulo} ${opcao.detalhe ?? ""} ${rotuloAreaSistema(opcao.areaSistema) ?? ""}`,
            termo,
          ),
        ));
        setDestacado(0);
      }).catch(() => {
        if (geracao === geracaoRef.current) setOpcoes([]);
      }).finally(() => {
        if (geracao === geracaoRef.current) setBuscando(false);
      });
    }, 250);
    return () => window.clearTimeout(temporizador);
    // opcoes fora das dependências: só termo/campo/rota disparam busca.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busca, campo.nome, rota, valor]);

  useEffect(() => {
    function fechar(evento: MouseEvent) {
      if (!caixaRef.current?.contains(evento.target as Node)) {
        setAberto(false);
      }
    }
    document.addEventListener("mousedown", fechar);
    return () => document.removeEventListener("mousedown", fechar);
  }, []);

  function abrir() {
    const caixa = caixaRef.current?.getBoundingClientRect();
    if (caixa) {
      const espacoAbaixo = window.innerHeight - caixa.bottom;
      setParaCima(espacoAbaixo < 280 && caixa.top > espacoAbaixo);
    }
    setAberto(true);
  }

  function escolher(opcao: OpcaoCampoModuloCrud) {
    alterar(opcao.valor);
    setBusca(opcao.rotulo);
    setAberto(false);
  }

  const mostrarLista = aberto && busca.trim().length >= 2 && !valor;

  return (
    <div className="modulo-crud-relation" ref={caixaRef}>
      <input
        type="search"
        role="combobox"
        aria-label={campo.rotulo}
        aria-expanded={mostrarLista}
        aria-controls={idLista}
        aria-activedescendant={
          mostrarLista && opcoes[destacado]
            ? `${idBase}-opcao-${destacado}`
            : undefined
        }
        aria-autocomplete="list"
        required={campo.obrigatorio && !valor}
        value={busca}
        onFocus={abrir}
        onChange={(event) => {
          setBusca(event.target.value);
          alterar("");
          abrir();
        }}
        onBlur={() => {
          window.setTimeout(() => {
            if (!caixaRef.current?.contains(document.activeElement)) {
              setAberto(false);
            }
          }, 0);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            abrir();
            setDestacado((atual) =>
              Math.min(atual + 1, Math.max(opcoes.length - 1, 0)));
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            abrir();
            setDestacado((atual) => Math.max(atual - 1, 0));
          } else if (event.key === "Enter") {
            // Enter com busca pendente nunca submete: escolhe a
            // destacada (ou a única) quando seguro.
            if (!valor && busca.trim()) {
              event.preventDefault();
              const opcao = opcoes.length === 1 ? opcoes[0] : opcoes[destacado];
              if (opcao) escolher(opcao);
            }
          } else if (event.key === "Escape") {
            event.preventDefault();
            setAberto(false);
          } else if (event.key === "Tab") {
            setAberto(false);
          }
        }}
        placeholder={campo.placeholder ?? `Busque ${campo.rotulo.toLowerCase()}`}
        autoComplete="off"
      />
      {mostrarLista && (
        <div
          id={idLista}
          role="listbox"
          aria-label={campo.rotulo}
          className={`modulo-crud-relation-options${paraCima ? " modulo-crud-relation-options--cima" : ""}`}
        >
          {opcoes.map((opcao, indice) => {
            const selo = "areaSistema" in opcao ? rotuloAreaSistema(opcao.areaSistema) : null;
            return (
              <button
                key={opcao.valor}
                id={`${idBase}-opcao-${indice}`}
                type="button"
                role="option"
                aria-selected={opcao.valor === valor}
                className={indice === destacado ? "destacada" : undefined}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setDestacado(indice)}
                onClick={() => escolher(opcao)}
                title={selo ? `${opcao.rotulo} · ${selo}` : opcao.rotulo}
              >
                {opcao.rotulo}
                {selo ? (
                  <span className="modulo-crud-area-badge">{selo}</span>
                ) : null}
                {opcao.detalhe ? <small>{opcao.detalhe}</small> : null}
              </button>
            );
          })}
          {opcoes.length === 0 && (
            <div className="modulo-crud-relation-empty">
              {buscando
                ? "Buscando..."
                : `Nenhum resultado para “${busca.trim()}”.`}
            </div>
          )}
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
    if (campo.valorPadrao !== undefined) {
      formulario[campo.nome] = campo.valorPadrao;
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

    // Seleção sem valorPadrao explícito nasce VAZIA exigindo
    // escolha (varredura 6): antes nascia na 1ª opção — equipamento
    // de Harmonização "odontológico", grupo/canal presumidos etc.
    if (campo.tipo === "selecao") {
      formulario[campo.nome] = "";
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

  if (!incluirHorario) {
    // Data pura (validade/prazo): parte literal AAAA-MM-DD, sem
    // converter fuso — meia-noite UTC legada exibia o dia anterior.
    return formatarDataPura(valor);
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
    const registro = valor as Record<string, unknown>;
    const rotulo = registro[campo.relacao?.campoRotulo ?? "nome"];
    if (rotulo === null || rotulo === undefined || rotulo === "") {
      return "Não informado";
    }
    const selo = "areaSistema" in registro
      ? rotuloAreaSistema(registro.areaSistema as string | null)
      : null;
    return selo ? (
      <>
        {String(rotulo)}
        <span className="modulo-crud-area-badge">{selo}</span>
      </>
    ) : String(rotulo);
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

  // Código interno sem opção cadastrada (ex.: HARMONIZACAO) nunca
  // aparece cru: vira rótulo acentuado da clínica.
  return formatarValorClinica(valor);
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

  if (tipo === "inteiro") {
    return "number";
  }
  // decimal/moeda como texto com teclado decimal: type=number
  // impedia a vírgula pt-BR e exibia ponto (varredura 5).
  if (tipo === "decimal" || tipo === "moeda") {
    return "text";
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

      payload[campo.nome] =
        campo.tipo === "moeda"
          ? centavosParaNumero(paraCentavos(texto) ?? 0)
          : converterNumeroPtBr(texto);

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
    areaAtiva,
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

  const [formularioBase, setFormularioBase] =
    useState<FormularioModulo>(() =>
      criarFormularioInicial(configuracao.campos),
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

  useAlteracoesNaoSalvas(
    !salvando && formularioAlterado(formulario, formularioBase),
  );

  type AcaoModulo = NonNullable<ConfiguracaoModuloCrud["acoes"]>[number];
  const [acaoAberta, setAcaoAberta] = useState<AcaoModulo | null>(null);
  const [formularioAcao, setFormularioAcao] = useState<FormularioModulo>({});
  const [executandoAcao, setExecutandoAcao] = useState(false);

  function abrirAcao(acao: AcaoModulo) {
    setAcaoAberta(acao);
    setFormularioAcao(Object.fromEntries(acao.campos.map((campo) => [
      campo.nome,
      campo.tipo === "booleano" ? false : "",
    ])));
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
    const camposVisiveis = acao.campos.filter((campo) =>
      campoDeveSerExibido(
        campo as CampoModuloCrud,
        formularioAcao,
      ),
    );
    for (const campo of camposVisiveis) {
      const valor = formularioAcao[campo.nome];
      if (campo.obrigatorio && campo.tipo !== "booleano" && !String(valor ?? "").trim()) {
        setErro(`Informe o campo “${campo.rotulo}”.`);
        return;
      }
      if (campo.tipo === "selecao" && valor && !campo.opcoes?.some((opcao) => obterValorOpcao(opcao) === String(valor))) {
        setErro(`Selecione uma opção válida para “${campo.rotulo}”.`);
        return;
      }
      if (["inteiro", "decimal", "moeda"].includes(campo.tipo) && String(valor ?? "").trim() !== "") {
        const numero = converterNumeroPtBr(valor);
        if (!Number.isFinite(numero)) {
          setErro(`O campo “${campo.rotulo}” deve possuir um número válido, por exemplo ${campo.tipo === "moeda" ? "R$ 500,00" : "10,5"}.`);
          return;
        }
        if (numero < 0) {
          setErro(`O campo “${campo.rotulo}” não pode ser negativo.`);
          return;
        }
        entrada[campo.nome] = numero;
        continue;
      }
      if (valor !== "" && valor !== null && valor !== undefined) entrada[campo.nome] = valor;
    }
    // Ajuste de inventário positivo (varredura 5): lote, validade e
    // custo do lote encontrado são obrigatórios e validados em
    // pt-BR antes de enviar — sem isso o saldo subia sem lote ou o
    // backend recusava sem explicar o caminho.
    if (acao.nome === "ajustarInventario") {
      const fisica = converterNumeroPtBr(formularioAcao.quantidadeFisica);
      const positivo = formularioAcao.ajustePositivo === "SIM";
      if (!Number.isFinite(fisica) || fisica < 0) {
        setErro("Informe a quantidade física contada, sem valor negativo.");
        return;
      }
      if (positivo && fisica <= 0) {
        setErro("Ajuste positivo precisa de quantidade física maior que zero.");
        return;
      }
      if (positivo) {
        const lote = String(formularioAcao.numeroLote ?? "").trim();
        const validade = String(formularioAcao.dataValidade ?? "").trim();
        const custo = converterNumeroPtBr(formularioAcao.custoUnitario);
        if (!lote) {
          setErro("Informe o número do lote encontrado na contagem.");
          return;
        }
        if (!validade) {
          setErro("Informe a data de validade do lote encontrado.");
          return;
        }
        const hoje = new Date();
        const hojeIso = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}-${String(hoje.getDate()).padStart(2, "0")}`;
        if (validade < hojeIso) {
          setErro("A data de validade do lote já passou. Confira o lote ou registre a baixa do material vencido.");
          return;
        }
        if (!Number.isFinite(custo) || custo < 0) {
          setErro("Informe o custo unitário do lote, por exemplo R$ 500,00.");
          return;
        }
      }
    }
    if (acao.nome !== "ajustarInventario") {
      const campoAcaoVencida = camposVisiveis.find(
        (campo) =>
          /validade/i.test(campo.nome) &&
          validadeVencida(formularioAcao[campo.nome]),
      );
      if (campoAcaoVencida) {
        const confirmouValidade = await confirmarInterno({
          titulo: "Validade já vencida",
          texto:
            `O campo “${campoAcaoVencida.rotulo}” está com data vencida (${formatarDataPura(formularioAcao[campoAcaoVencida.nome])}). ` +
            "Confira o lote antes de continuar. Deseja executar mesmo assim?",
          confirmar: "Executar mesmo assim",
          cancelar: "Voltar e conferir",
          perigo: true,
        });
        if (!confirmouValidade) return;
      }
    }
    if (acao.confirmacao) {
      const confirmouAcao = await confirmarInterno({
        titulo: "Confirmar esta ação?",
        texto: acao.confirmacao,
        confirmar: "Confirmar",
      });

      if (!confirmouAcao) return;
    }
    try {
      setExecutandoAcao(true);
      limparAvisos();
      await api.request({ method: acao.metodo, url: `/${configuracao.rota}/acoes/${acao.rota}`, data: entrada });
      setMensagem(`${acao.rotulo} executada com sucesso.`);
      window.dispatchEvent(
        new CustomEvent("modulo-crud-atualizado", {
          detail: { rota: configuracao.rota },
        }),
      );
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
    const inicial = criarFormularioInicial(configuracao.campos);
    setFormulario(inicial);
    setFormularioBase(inicial);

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

      // Ordem da API é a ordem da tela (varredura 6): reordenar a
      // página por updatedAt embaralhava Procedimentos/cadastros
      // alfabéticos e quebrava a paginação percebida.
      setItens(resposta.data.itens);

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
      // Trocar de ambiente (Odontologia/Harmonização) com a tela aberta
      // recarrega: sem isso a lista misturava saldos da outra área.
      areaAtiva,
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
        (campo.tipo === "data" || campo.tipo === "data_hora") &&
        String(valor ?? "").trim()
      ) {
        const textoData = String(valor).trim();
        if (/nascimento/i.test(campo.nome)) {
          const erroNascimento = erroDataNascimento(textoData.slice(0, 10));
          if (erroNascimento) return erroNascimento;
        } else if (
          /validade|vencimento|previsao|proxima|garantia|retorno/i.test(
            campo.nome,
          )
        ) {
          const erroData = erroDataAbsurda(
            textoData,
            `O campo “${campo.rotulo}”`,
          );
          if (erroData) return erroData;
        } else if (!dataPuraValida(textoData.slice(0, 10))) {
          return `O campo “${campo.rotulo}” deve possuir uma data válida.`;
        }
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
        const texto = String(valor ?? "").trim();

        if (
          texto &&
          !Number.isFinite(converterNumeroPtBr(texto))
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

    // Validade de lote vencida (varredura 10): confirmação
    // explícita antes de gravar; o backend pode recusar e a
    // mensagem dele é exibida.
    const campoValidadeVencida = configuracao.campos.find(
      (campo) =>
        /validade/i.test(campo.nome) &&
        !campo.somenteLeitura &&
        validadeVencida(formulario[campo.nome]),
    );
    if (campoValidadeVencida) {
      const confirmouValidade = await confirmarInterno({
        titulo: "Validade já vencida",
        texto:
          `O campo “${campoValidadeVencida.rotulo}” está com data vencida (${formatarDataPura(formulario[campoValidadeVencida.nome])}). ` +
          "Confira o lote: gravar material vencido pode bloquear o uso no estoque. Deseja salvar mesmo assim?",
        confirmar: "Salvar mesmo assim",
        cancelar: "Voltar e conferir",
        perigo: true,
      });
      if (!confirmouValidade) return;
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

      window.dispatchEvent(
        new CustomEvent("modulo-crud-atualizado", {
          detail: { rota: configuracao.rota },
        }),
      );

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
        // Escopo de área: null no banco = "Ambas" no formulário.
        campo.nome === "areaSistema" && !valor
          ? "AMBAS"
          : converterDataParaFormulario(
              valor,
              campo.tipo,
            );
    }

    limparAvisos();

    setRegistroEmEdicao(
      registro.id,
    );

    setFormulario(novoFormulario);
    setFormularioBase(novoFormulario);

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

    const confirmou = await confirmarInterno({
      titulo: "Excluir este registro?",
      texto: `Tem certeza que deseja excluir “${identificacao}”?`,
      confirmar: "Excluir registro",
      perigo: true,
    });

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

      window.dispatchEvent(
        new CustomEvent("modulo-crud-atualizado", {
          detail: { rota: configuracao.rota },
        }),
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
          <option value="">
            {campo.placeholder || "Selecione"}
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

    const numerico =
      campo.tipo === "decimal" || campo.tipo === "moeda";
    return (
      <input
        type={obterTipoInput(campo.tipo)}
        step={obterPassoInput(campo.tipo)}
        inputMode={numerico ? "decimal" : undefined}
        required={campo.obrigatorio}
        value={String(valor ?? "")}
        onChange={(event) =>
          alterarCampo(campo.nome, event.target.value)
        }
        onBlur={(event) => {
          if (!numerico) return;
          const numero = converterNumeroPtBr(event.target.value);
          if (Number.isFinite(numero)) {
            alterarCampo(
              campo.nome,
              formatarNumeroPtBr(numero, campo.tipo === "moeda"),
            );
          }
        }}
        placeholder={
          campo.placeholder ??
          (campo.tipo === "moeda" ? "R$ 0,00" : undefined)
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
    const numerico = campo.tipo === "decimal" || campo.tipo === "moeda";
    return (
      <input
        type={obterTipoInput(campo.tipo)}
        step={obterPassoInput(campo.tipo)}
        inputMode={numerico ? "decimal" : undefined}
        required={campo.obrigatorio}
        value={String(valor ?? "")}
        onChange={(event) => alterar(event.target.value)}
        onBlur={(event) => {
          if (!numerico) return;
          const numero = converterNumeroPtBr(event.target.value);
          if (Number.isFinite(numero)) {
            alterar(formatarNumeroPtBr(numero, campo.tipo === "moeda"));
          }
        }}
        placeholder={campo.placeholder ?? (campo.tipo === "moeda" ? "R$ 0,00" : undefined)}
      />
    );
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
            {campo.nome === "ativo"
              ? "Ativos e inativos"
              : `Todos: ${campo.rotulo}`}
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
        <div role="alert" className="modulo-crud-alert modulo-crud-alert--error">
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
              <div><h2 id="modulo-crud-action-title">{acaoAberta.rotulo}</h2></div>
              <button type="button" className="modulo-crud-button modulo-crud-button--secondary" disabled={executandoAcao} onClick={fecharAcao}>Fechar</button>
            </div>
            {erro && (
              <div className="modulo-crud-alert modulo-crud-alert--error" role="alert">
                {erro}
              </div>
            )}
            <form onSubmit={executarAcaoModulo}>
              <div className="modulo-crud-form-grid">
                {acaoAberta.campos
                  .filter((campo) =>
                    campoDeveSerExibido(
                      campo as CampoModuloCrud,
                      formularioAcao,
                    ),
                  )
                  .map((campo) => (
                  <label key={campo.nome} className={campo.tipo === "texto_longo" ? "modulo-crud-field modulo-crud-field--full" : "modulo-crud-field"}>
                    <span>{campo.rotulo}{campo.obrigatorio ? " *" : ""}</span>
                    {renderizarCampoAcao(campo)}
                    {campo.ajuda ? (
                      <small className="modulo-crud-field-help">{campo.ajuda}</small>
                    ) : null}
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
        <div role="status" className="modulo-crud-alert modulo-crud-alert--success">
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
                <table className="modulo-crud-table">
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
                      {configuracao.obterIndicadorRegistro &&
                        !camposListagem.some((campo) =>
                          /^(status|situacao)$/i.test(
                            campo.rotulo.normalize("NFD").replace(/[\u0300-\u036f]/g, ""),
                          ),
                        ) && (
                        <th>{configuracao.rotuloIndicadorRegistro || "Situação"}</th>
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
                          {configuracao.obterIndicadorRegistro &&
                            !camposListagem.some((campo) =>
                              /^(status|situacao)$/i.test(
                                campo.rotulo.normalize("NFD").replace(/[\u0300-\u036f]/g, ""),
                              ),
                            ) && (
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
                    {`Página ${paginacao.pagina} de ${paginacao.totalPaginas}`}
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
