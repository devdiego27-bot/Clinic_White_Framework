import {
  useEffect,
  useState,
} from "react";

import {
  Link,
  useParams,
  useSearchParams,
} from "react-router-dom";

/* INTEGRACAO_ODONTOLOGIA_USE_AUTH */
import {
  useAuth,
} from "../../contexts/AuthContext";
import { aplicarIdentificadorPublicoNaUrl } from "../../utils/texto-legivel";
import api from "../../services/api";

import type {
  Anamnese,
} from "../../types/anamnese";

import type {
  EvolucaoClinica,
} from "../../types/evolucao";

import type {
  Paciente,
} from "../../types/paciente";

import FotosPaciente from "./FotosPaciente";
import OrcamentosPaciente from "./OrcamentosPaciente";
import DocumentosPaciente from "./DocumentosPaciente";
import { abaLegadaEhDocumentos } from "./DocumentosPaciente/documentos-unificados";
import FinanceiroPaciente from "./FinanceiroPaciente";
import RecibosPaciente from "./RecibosPaciente";
import AnamnesePaciente from "./AnamnesePaciente";
import ProntuarioPaciente from "./ProntuarioPaciente";

/* INTEGRACAO_ODONTOLOGIA_PACIENTE_IMPORT */
import OdontologiaPaciente from "./OdontologiaPaciente";
import "./paciente-detalhes.css";
import "./prontuario.css";

type Aba =
  | "dados"
  | "anamnese"
  | "prontuario"
  | "fotos"
  | "orcamentos"
  | "documentos"
  | "financeiro"
  | "recibos"
  | "odontologia";

const nomesStatus: Record<
  Paciente["statusPaciente"],
  string
> = {
  ATIVO: "Ativo",
  INATIVO: "Inativo",
  PERDIDO: "Perdido",
};

const nomesClassificacao: Record<
  Paciente["classificacaoPaciente"],
  string
> = {
  PADRAO: "Padrão",
  BRONZE: "Bronze",
  PRATA: "Prata",
  OURO: "Ouro",
  VIP: "VIP",
};

const nomesPreferenciaContato: Record<
  Paciente["preferenciaContato"],
  string
> = {
  WHATSAPP: "WhatsApp",
  TELEFONE: "Telefone",
  EMAIL: "E-mail",
  INSTAGRAM: "Instagram",
  NAO_CONTATAR: "Não contatar",
};

/* PERFIL_PREMIUM_HARMONIZACAO_V1 */

function obterIniciaisPerfil(
  nome:
    | string
    | null
    | undefined,
) {
  const partes =
    String(
      nome || "P",
    )
      .trim()
      .split(/\s+/)
      .filter(Boolean);

  if (!partes.length) {
    return "P";
  }

  if (partes.length === 1) {
    return partes[0]
      .slice(0, 2)
      .toUpperCase();
  }

  return (
    partes[0][0] +
    partes[
      partes.length - 1
    ][0]
  ).toUpperCase();
}

function calcularIdadePerfil(
  data:
    | string
    | null
    | undefined,
) {
  if (!data) {
    return null;
  }

  const nascimento =
    new Date(data);

  if (
    Number.isNaN(
      nascimento.getTime(),
    )
  ) {
    return null;
  }

  const hoje =
    new Date();

  let idade =
    hoje.getFullYear() -
    nascimento.getUTCFullYear();

  const mes =
    hoje.getMonth() -
    nascimento.getUTCMonth();

  if (
    mes < 0 ||
    (
      mes === 0 &&
      hoje.getDate() <
        nascimento.getUTCDate()
    )
  ) {
    idade -= 1;
  }

  // Nascimento futuro/absurdo legado: nunca idade negativa.
  return idade >= 0 && idade <= 130 ? idade : null;
}

function obterWhatsappPerfil(
  paciente: Paciente,
) {
  const numero =
    String(
      paciente.whatsapp ||
        paciente.telefone ||
        "",
    ).replace(
      /\D/g,
      "",
    );

  if (!numero) {
    return null;
  }

  return `https://wa.me/${
    numero.startsWith("55")
      ? numero
      : `55${numero}`
  }`;
}

function obterContatoPerfil(
  paciente: Paciente,
) {
  const disponivel: Record<
    Paciente["preferenciaContato"],
    boolean
  > = {
    WHATSAPP:
      Boolean(
        paciente.whatsapp,
      ),
    TELEFONE:
      Boolean(
        paciente.telefone,
      ),
    EMAIL:
      Boolean(
        paciente.email,
      ),
    INSTAGRAM:
      Boolean(
        paciente.instagram,
      ),
    NAO_CONTATAR:
      true,
  };

  if (
    !disponivel[
      paciente.preferenciaContato
    ]
  ) {
    return "Não informado";
  }

  return nomesPreferenciaContato[
    paciente.preferenciaContato
  ];
}

function PacienteDetalhes() {
  const { id } = useParams<{
    id: string;
  }>();
  /* INTEGRACAO_ODONTOLOGIA_AREA_ATIVA */
  const {
    areaAtiva,
  } =
    useAuth();

  const [
    paciente,
    setPaciente,
  ] =
    useState<Paciente | null>(
      null,
    );

  const [
    anamneses,
    setAnamneses,
  ] =
    useState<Anamnese[]>([]);

  const [
    evolucoes,
    setEvolucoes,
  ] =
    useState<EvolucaoClinica[]>([]);

  const [
    parametrosBusca,
  ] = useSearchParams();

  /*
   * Deep link da lista geral de orçamentos (/orcamentos):
   * ?aba=orcamentos abre o paciente direto na aba de orçamentos.
   */
  const abaInicial: Aba = (() => {
    const aba = parametrosBusca.get("aba");
    if (aba === "orcamentos") return "orcamentos";
    if (aba === "prontuario" || aba === "evolucao") return "prontuario";
    if (aba === "financeiro") return "financeiro";
    // ?aba=receituario/prescritor (legado) cai em Documentos; na
    // Odontologia, Documentos mora dentro da aba Odontologia.
    if (abaLegadaEhDocumentos(aba))
      return areaAtiva === "ODONTOLOGIA" ? "odontologia" : "documentos";
    return "dados";
  })();

  const [
    abaAtiva,
    setAbaAtiva,
  ] =
    useState<Aba>(abaInicial);

  const abaParamHarmonizacao = parametrosBusca.get("aba");
  useEffect(() => {
    if (abaParamHarmonizacao === "orcamentos") setAbaAtiva("orcamentos");
    else if (
      abaParamHarmonizacao === "prontuario" ||
      abaParamHarmonizacao === "evolucao"
    )
      setAbaAtiva("prontuario");
    else if (abaParamHarmonizacao === "financeiro") setAbaAtiva("financeiro");
    else if (abaLegadaEhDocumentos(abaParamHarmonizacao))
      setAbaAtiva(areaAtiva === "ODONTOLOGIA" ? "odontologia" : "documentos");
  }, [abaParamHarmonizacao, areaAtiva]);

  /*
   * Mantém somente abas compatíveis com a área clínica ativa.
   */
  useEffect(
    () => {
      const abasExclusivasHarmonizacao:
        Aba[] = [
          "anamnese",
          "prontuario",
          "fotos",
          "orcamentos",
        ];

      if (
        areaAtiva ===
          "ODONTOLOGIA" &&
        abasExclusivasHarmonizacao
          .includes(
            abaAtiva,
          )
      ) {
        setAbaAtiva(
          "odontologia",
        );

        return;
      }

      if (
        areaAtiva ===
          "HARMONIZACAO" &&
        abaAtiva ===
          "odontologia"
      ) {
        setAbaAtiva(
          "dados",
        );
      }
    },
    [
      areaAtiva,
      abaAtiva,
    ],
  );

  const [
    carregando,
    setCarregando,
  ] =
    useState(true);

  const [
    erro,
    setErro,
  ] =
    useState("");

  async function carregarDados(
    mostrarCarregamento = true,
  ) {
    if (!id) {
      return;
    }

    try {
      if (mostrarCarregamento) {
        setCarregando(true);
      }

      setErro("");

      // O identificador da URL é o código público (ou id antigo):
      // resolve o paciente primeiro e busca anamneses/evoluções
      // pelo id interno, para refresh/deep link com código
      // funcionar igual nas duas áreas (varredura 6).
      const pacienteResponse =
        await api.get<Paciente>(
          `/pacientes/${id}`,
        );

      const [
        anamnesesResponse,
        evolucoesResponse,
      ] =
        await Promise.all([
          api.get<Anamnese[]>(
            `/pacientes/${pacienteResponse.data.id}/anamneses`,
          ),

          api.get<EvolucaoClinica[]>(
            `/pacientes/${pacienteResponse.data.id}/evolucoes`,
          ),
        ]);

      setPaciente(pacienteResponse.data);
      aplicarIdentificadorPublicoNaUrl(pacienteResponse.data);

      setAnamneses(
        anamnesesResponse.data,
      );

      setEvolucoes(
        evolucoesResponse.data,
      );
    } catch (error) {
      console.error(error);

      setErro(
        "Não foi possível carregar os dados do paciente.",
      );
    } finally {
      if (mostrarCarregamento) {
        setCarregando(false);
      }
    }
  }

  useEffect(() => {
    void carregarDados();
  }, [id]);

  // Fechamento financeiro avisa a ficha: recarrega paciente,
  // anamneses e evoluções sem recarregar a página.
  useEffect(() => {
    const atualizar = () => void carregarDados(false);
    window.addEventListener("dm-clinic:ficha-atualizar", atualizar);
    return () =>
      window.removeEventListener("dm-clinic:ficha-atualizar", atualizar);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  function formatarData(
    data:
      | string
      | null
      | undefined,
  ) {
    if (!data) {
      return "Não informada";
    }

    return new Intl.DateTimeFormat(
      "pt-BR",
      {
        timeZone: "UTC",
      },
    ).format(
      new Date(data),
    );
  }

  function formatarTexto(
    texto:
      | string
      | null
      | undefined,
  ) {
    const valor =
      String(
        texto || "",
      ).trim();

    return valor ||
      "Não informado";
  }

  function formatarEndereco() {
    if (!paciente) {
      return "Não informado";
    }

    const partes = [
      [paciente.rua, paciente.numero].filter(Boolean).join(", "),
      paciente.complemento,
      paciente.bairro,
      [paciente.cidade, paciente.estado].filter(Boolean).join(" - "),
      paciente.cep ? `CEP ${paciente.cep}` : null,
    ].filter(Boolean);
    return partes.join(" — ") || "Não informado";
  }

  function formatarCidadeEstado() {
    if (!paciente) {
      return "Não informado";
    }

    return [
      paciente.cidade,
      paciente.estado,
    ]
      .filter(Boolean)
      .join(" - ") ||
      "Não informado";
  }

  function formatarNps() {
    if (
      paciente?.nps === null ||
      paciente?.nps === undefined
    ) {
      return "Não avaliado";
    }

    return `${paciente.nps}/10`;
  }

  if (carregando) {
    return (
      <main className="patient-profile-page">
        <div className="profile-loading">
          Carregando paciente...
        </div>
      </main>
    );
  }

  if (!paciente) {
    return (
      <main className="patient-profile-page">
        <div className="profile-loading">
          Paciente não encontrado.
        </div>
      </main>
    );
  }

  const idadePerfil =
    calcularIdadePerfil(
      paciente.dataNascimento,
    );

  const whatsappPerfil =
    obterWhatsappPerfil(
      paciente,
    );

  return (
    <main className="patient-profile-page patient-profile-page-premium">
      <div className="profile-topbar profile-topbar-premium">
        <Link
          to="/pacientes"
          className="back-link"
        >
          ← Pacientes
        </Link>

        <span className="harm-profile-area">
          Harmonização
        </span>
      </div>

      <header className="patient-profile-header">
        <div className="patient-avatar">
          {obterIniciaisPerfil(
            paciente.nome,
          )}
        </div>

        <div className="patient-profile-title">
          <span>
            Perfil do paciente
          </span>

          <h1>
            {paciente.nome ||
              "Nome não informado"}
          </h1>

          <div className="harm-profile-meta">
            {idadePerfil !== null && (
              <span>
                {idadePerfil} anos
              </span>
            )}

            <span>
              {paciente.whatsapp ||
                paciente.telefone ||
                "Telefone não informado"}
            </span>

            <span>
              {paciente.email ||
                "E-mail não informado"}
            </span>
          </div>

          <div className="profile-header-badges">
            <span
              className={`profile-crm-badge profile-status-${paciente.statusPaciente.toLowerCase()}`}
            >
              {
                nomesStatus[
                  paciente.statusPaciente
                ]
              }
            </span>

            <span
              className={`profile-crm-badge profile-classification-${paciente.classificacaoPaciente.toLowerCase()}`}
            >
              {
                nomesClassificacao[
                  paciente.classificacaoPaciente
                ]
              }
            </span>

            {paciente.origemPaciente && (
              <span className="profile-crm-badge profile-origin-badge">
                Origem:{" "}
                {
                  paciente
                    .origemPaciente
                    .nome
                }
              </span>
            )}
          </div>
        </div>

        <div className="profile-summary-group">
          <div className="profile-summary">
            <strong>
              {anamneses.length}
            </strong>

            <span>
              Anamneses cadastradas
            </span>
          </div>

          <div className="profile-summary">
            <strong>
              {evolucoes.length}
            </strong>

            <span>
              Evoluções clínicas
            </span>
          </div>
        </div>
      </header>

      <div className="harm-profile-actions">
        {whatsappPerfil && (
          <a
            href={
              whatsappPerfil
            }
            target="_blank"
            rel="noreferrer"
            className="harm-profile-action harm-profile-action-whatsapp"
          >
            WhatsApp
          </a>
        )}

        <Link
          to="/agenda"
          className="harm-profile-action"
        >
          Agendar consulta
        </Link>

        <button
          type="button"
          className="harm-profile-action harm-profile-action-primary"
          onClick={() =>
            setAbaAtiva(
              "orcamentos",
            )
          }
        >
          Orçamentos
        </button>
      </div>

      <section className="harm-profile-summary-premium">
        <article>
          <small>
            Status
          </small>

          <strong>
            {
              nomesStatus[
                paciente.statusPaciente
              ]
            }
          </strong>

          <span>
            situação do cadastro
          </span>
        </article>

        <article>
          <small>
            Classificação
          </small>

          <strong>
            {
              nomesClassificacao[
                paciente.classificacaoPaciente
              ]
            }
          </strong>

          <span>
            relacionamento
          </span>
        </article>

        <article>
          <small>
            Próximo retorno
          </small>

          <strong>
            {formatarData(
              paciente.dataPrevistaRetorno,
            )}
          </strong>

          <span>
            previsão cadastrada
          </span>
        </article>

        <article>
          <small>
            Contato preferencial
          </small>

          <strong>
            {obterContatoPerfil(
              paciente,
            )}
          </strong>

          <span>
            canal autorizado
          </span>
        </article>
      </section>

      {erro && (
        <div role="alert" className="profile-alert error">
          {erro}
        </div>
      )}


      {/* INTEGRACAO_SEPARACAO_VISUAL_ODONTOLOGIA_INICIO */}
      <nav className="patient-tabs">
        <button
          type="button"
          className={
            abaAtiva === "dados"
              ? "active"
              : ""
          }
          onClick={() =>
            setAbaAtiva("dados")
          }
        >
          Dados
        </button>

        {areaAtiva === "HARMONIZACAO" && (
          <>
            <button
              type="button"
              className={
                abaAtiva === "anamnese"
                  ? "active"
                  : ""
              }
              onClick={() =>
                setAbaAtiva("anamnese")
              }
            >
              Anamnese
            </button>

            <button
              type="button"
              className={
                abaAtiva === "prontuario"
                  ? "active"
                  : ""
              }
              onClick={() =>
                setAbaAtiva("prontuario")
              }
            >
              Prontuário
            </button>

            <button
              type="button"
              className={
                abaAtiva === "fotos"
                  ? "active"
                  : ""
              }
              onClick={() =>
                setAbaAtiva("fotos")
              }
            >
              Fotos
            </button>

            <button
              type="button"
              className={
                abaAtiva === "orcamentos"
                  ? "active"
                  : ""
              }
              onClick={() =>
                setAbaAtiva("orcamentos")
              }
            >
              Orçamentos
            </button>
          </>
        )}

        {areaAtiva === "ODONTOLOGIA" && (
          <button
            type="button"
            className={
              abaAtiva === "odontologia"
                ? "active"
                : ""
            }
            onClick={() =>
              setAbaAtiva("odontologia")
            }
          >
            Odontologia
          </button>
        )}

        {areaAtiva === "HARMONIZACAO" && (
          <button
            type="button"
            className={
              abaAtiva === "documentos"
                ? "active"
                : ""
            }
            onClick={() =>
              setAbaAtiva("documentos")
            }
          >
            Documentos
          </button>
        )}

        <button
          type="button"
          className={
            abaAtiva === "financeiro"
              ? "active"
              : ""
          }
          onClick={() =>
            setAbaAtiva("financeiro")
          }
        >
          Financeiro
        </button>

        {areaAtiva === "HARMONIZACAO" && (
          <button
            type="button"
            className={
              abaAtiva === "recibos"
                ? "active"
                : ""
            }
            onClick={() =>
              setAbaAtiva("recibos")
            }
          >
            Recibos
          </button>
        )}
      </nav>
      {/* INTEGRACAO_SEPARACAO_VISUAL_ODONTOLOGIA_FIM */}

      {abaAtiva === "dados" && (
        <section className="profile-card patient-complete-profile">
          <div className="patient-profile-section-heading">
            <div>
              <span>
                Cadastro completo
              </span>

              <h2>
                Dados do paciente
              </h2>

              <p>
                Informações pessoais, relacionamento,
                origem, contato e endereço.
              </p>
            </div>

            <Link
              to="/pacientes"
              className="profile-edit-link"
            >
              Editar cadastro
            </Link>
          </div>

          <section className="patient-information-section">
            <div className="patient-information-title">
              <span>01</span>

              <div>
                <h3>
                  Identificação
                </h3>

                <p>
                  Dados pessoais e cadastrais.
                </p>
              </div>
            </div>

            <div className="patient-data-grid patient-data-grid-complete">
              <div>
                <span>Nome</span>

                <strong>
                  {formatarTexto(
                    paciente.nome,
                  )}
                </strong>
              </div>

              <div>
                <span>CPF</span>

                <strong>
                  {formatarTexto(
                    paciente.cpf,
                  )}
                </strong>
              </div>

              <div>
                <span>RG</span>

                <strong>
                  {formatarTexto(
                    paciente.rg,
                  )}
                </strong>
              </div>

              <div>
                <span>
                  Data de nascimento
                </span>

                <strong>
                  {formatarData(
                    paciente.dataNascimento,
                  )}
                </strong>
              </div>

              <div>
                <span>Sexo</span>

                <strong>
                  {formatarTexto(
                    paciente.sexo,
                  )}
                </strong>
              </div>

              <div>
                <span>Estado civil</span>

                <strong>
                  {formatarTexto(
                    paciente.estadoCivil,
                  )}
                </strong>
              </div>

              <div>
                <span>Profissão</span>

                <strong>
                  {formatarTexto(
                    paciente.profissao,
                  )}
                </strong>
              </div>

              <div>
                <span>
                  Cadastrado em
                </span>

                <strong>
                  {formatarData(
                    paciente.createdAt,
                  )}
                </strong>
              </div>
            </div>
          </section>

          <section className="patient-information-section patient-information-highlight">
            <div className="patient-information-title">
              <span>02</span>

              <div>
                <h3>
                  Relacionamento e CRM
                </h3>

                <p>
                  Informações utilizadas no
                  Dashboard de Pacientes.
                </p>
              </div>
            </div>

            <div className="patient-data-grid patient-data-grid-complete">
              <div>
                <span>
                  Status do paciente
                </span>

                <strong>
                  <span
                    className={`profile-data-badge profile-status-${paciente.statusPaciente.toLowerCase()}`}
                  >
                    {
                      nomesStatus[
                        paciente.statusPaciente
                      ]
                    }
                  </span>
                </strong>
              </div>

              <div>
                <span>
                  Classificação
                </span>

                <strong>
                  <span
                    className={`profile-data-badge profile-classification-${paciente.classificacaoPaciente.toLowerCase()}`}
                  >
                    {
                      nomesClassificacao[
                        paciente.classificacaoPaciente
                      ]
                    }
                  </span>
                </strong>
              </div>

              <div>
                <span>
                  Responsável pelo atendimento
                </span>

                <strong>
                  {formatarTexto(
                    paciente
                      .responsavelAtendimento
                      ?.nome,
                  )}
                </strong>
              </div>

              <div>
                <span>
                  Último contato
                </span>

                <strong>
                  {formatarData(
                    paciente.dataUltimoContato,
                  )}
                </strong>
              </div>

              <div>
                <span>
                  Retorno previsto
                </span>

                <strong>
                  {formatarData(
                    paciente.dataPrevistaRetorno,
                  )}
                </strong>
              </div>

              <div>
                <span>
                  NPS
                </span>

                <strong>
                  {formatarNps()}
                </strong>
              </div>

              {paciente.statusPaciente ===
                "INATIVO" && (
                <div className="patient-data-wide">
                  <span>
                    Motivo da inatividade
                  </span>

                  <strong>
                    {formatarTexto(
                      paciente.motivoInatividade,
                    )}
                  </strong>
                </div>
              )}

              {paciente.statusPaciente ===
                "PERDIDO" && (
                <div className="patient-data-wide">
                  <span>
                    Motivo da perda
                  </span>

                  <strong>
                    {formatarTexto(
                      paciente.motivoPerda,
                    )}
                  </strong>
                </div>
              )}
            </div>
          </section>

          <section className="patient-information-section">
            <div className="patient-information-title">
              <span>03</span>

              <div>
                <h3>
                  Origem e aquisição
                </h3>

                <p>
                  Canal pelo qual o paciente
                  conheceu a clínica.
                </p>
              </div>
            </div>

            <div className="patient-data-grid patient-data-grid-complete">
              <div>
                <span>
                  Origem do paciente
                </span>

                <strong>
                  {formatarTexto(
                    paciente
                      .origemPaciente
                      ?.nome,
                  )}
                </strong>
              </div>

              <div>
                <span>
                  Grupo da origem
                </span>

                <strong>
                  {formatarTexto(
                    paciente
                      .origemPaciente
                      ?.grupo,
                  )}
                </strong>
              </div>

              <div>
                <span>
                  Canal
                </span>

                <strong>
                  {formatarTexto(
                    paciente
                      .origemPaciente
                      ?.canal,
                  )}
                </strong>
              </div>

              <div>
                <span>
                  Quem indicou
                </span>

                <strong>
                  {formatarTexto(
                    paciente.indicadorNome,
                  )}
                </strong>
              </div>

              <div>
                <span>
                  Campanha
                </span>

                <strong>
                  {formatarTexto(
                    paciente.campanhaOrigem,
                  )}
                </strong>
              </div>

              <div className="patient-data-wide">
                <span>
                  Observação da origem
                </span>

                <strong>
                  {formatarTexto(
                    paciente.observacaoOrigem,
                  )}
                </strong>
              </div>
            </div>
          </section>

          <section className="patient-information-section">
            <div className="patient-information-title">
              <span>04</span>

              <div>
                <h3>
                  Contato e comunicação
                </h3>

                <p>
                  Telefones e permissões de contato.
                </p>
              </div>
            </div>

            <div className="patient-data-grid patient-data-grid-complete">
              <div>
                <span>Telefone</span>

                <strong>
                  {formatarTexto(
                    paciente.telefone,
                  )}
                </strong>
              </div>

              <div>
                <span>WhatsApp</span>

                <strong>
                  {formatarTexto(
                    paciente.whatsapp,
                  )}
                </strong>
              </div>

              <div>
                <span>E-mail</span>

                <strong>
                  {formatarTexto(
                    paciente.email,
                  )}
                </strong>
              </div>

              <div>
                <span>Instagram</span>

                <strong>
                  {formatarTexto(
                    paciente.instagram,
                  )}
                </strong>
              </div>

              <div>
                <span>
                  Autoriza contato
                </span>

                <strong>
                  {paciente.autorizaContato
                    ? "Sim"
                    : "Não"}
                </strong>
              </div>

              <div>
                <span>
                  Preferência de contato
                </span>

                <strong>
                  {
                    nomesPreferenciaContato[
                      paciente.preferenciaContato
                    ]
                  }
                </strong>
              </div>
            </div>
          </section>

          <section className="patient-information-section">
            <div className="patient-information-title">
              <span>05</span>

              <div>
                <h3>
                  Endereço
                </h3>

                <p>
                  Localização e dados residenciais.
                </p>
              </div>
            </div>

            <div className="patient-data-grid patient-data-grid-complete">
              <div>
                <span>CEP</span>

                <strong>
                  {formatarTexto(
                    paciente.cep,
                  )}
                </strong>
              </div>

              <div>
                <span>
                  Rua e número
                </span>

                <strong>
                  {formatarEndereco()}
                </strong>
              </div>

              <div>
                <span>Bairro</span>

                <strong>
                  {formatarTexto(
                    paciente.bairro,
                  )}
                </strong>
              </div>

              <div>
                <span>
                  Cidade e estado
                </span>

                <strong>
                  {formatarCidadeEstado()}
                </strong>
              </div>

              <div className="patient-data-wide">
                <span>Complemento</span>

                <strong>
                  {formatarTexto(
                    paciente.complemento,
                  )}
                </strong>
              </div>
            </div>
          </section>

          <section className="patient-information-section">
            <div className="patient-information-title">
              <span>06</span>

              <div>
                <h3>
                  Observações
                </h3>

                <p>
                  Informações gerais do cadastro.
                </p>
              </div>
            </div>

            <div className="patient-observation-card">
              {formatarTexto(
                paciente.observacoes,
              )}
            </div>
          </section>
        </section>
      )}

      {areaAtiva === "HARMONIZACAO" && abaAtiva === "anamnese" && (
        <AnamnesePaciente
          paciente={paciente}
          onAnamnesesAtualizadas={
            setAnamneses
          }
        />
      )}

      {areaAtiva === "HARMONIZACAO" && abaAtiva === "prontuario" && (
        <ProntuarioPaciente
          paciente={paciente}
          onEvolucoesAtualizadas={
            setEvolucoes
          }
        />
      )}
      {/* INTEGRACAO_ODONTOLOGIA_PACIENTE_CONTEUDO */}
      {areaAtiva === "ODONTOLOGIA" &&
        abaAtiva === "odontologia" && (
        <OdontologiaPaciente
          paciente={paciente}
          pacienteId={paciente.id}
          pacienteNome={paciente.nome}
        />
      )}

      {areaAtiva === "HARMONIZACAO" && abaAtiva === "fotos" && (
        <FotosPaciente
          pacienteId={paciente.id}
        />
      )}

      {areaAtiva === "HARMONIZACAO" && abaAtiva === "orcamentos" && (
        <OrcamentosPaciente
          paciente={paciente}
        />
      )}

      {abaAtiva === "financeiro" && (
        <FinanceiroPaciente
          pacienteId={paciente.id}
          area="HARMONIZACAO"
          onAbrirRecibos={() => setAbaAtiva("recibos")}
        />
      )}

      {areaAtiva === "HARMONIZACAO" &&
        abaAtiva === "recibos" && (
        <RecibosPaciente
          pacienteId={paciente.id}
          pacienteNome={paciente.nome}
          area="HARMONIZACAO"
        />
      )}

      {areaAtiva === "HARMONIZACAO" && abaAtiva === "documentos" && (
        <DocumentosPaciente
          paciente={paciente}
          area="HARMONIZACAO"
        />
      )}
    </main>
  );
}

export default PacienteDetalhes;