import {
  useEffect,
  useState,
} from "react";

import {
  Link,
} from "react-router-dom";

import type {
  Paciente,
} from "../../../types/paciente";

import {
  useAuth,
} from "../../../contexts/AuthContext";

import {
  moduloTenantHabilitado,
} from "../../../services/tenant-contexto";

import DocumentosPaciente
  from "../DocumentosPaciente";

import FinanceiroPaciente from "../FinanceiroPaciente";
import RecibosPaciente from "../RecibosPaciente";
import ProntuarioPaciente from "../ProntuarioPaciente";
import OrcamentosPaciente from "../OrcamentosPaciente";
import { useSearchParams } from "react-router-dom";
import { montarUrlFluxo } from "../../../utils/contexto-fluxo";

import AnamneseOdontologicaPaciente
  from "./AnamneseOdontologica";

import OdontologiaPacienteClinico
  from "./OdontologiaPacienteClinico";

import PlanoTratamentoOdontologico
  from "./PlanoTratamentoOdontologico";

import PrescritorOdontologico
  from "./PrescritorOdontologico";

import "./navegacao-odontologia.css";

interface OdontologiaPacienteProps {
  paciente?: Paciente | null;
  pacienteId?: string;
  pacienteNome?: string | null;
}

type AbaOdontologia =
  | "odontograma"
  | "evolucao"
  | "anamnese"
  | "orcamentos"
  | "plano-tratamento"
  | "documentos"
  | "financeiro"
  | "recibos";

type AbaReceituarioDocumentos =
  | "prescritor"
  | "documentos";

/* PERFIL_PREMIUM_PACIENTE_ODONTO_V11 */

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

const nomesContato: Record<
  Paciente["preferenciaContato"],
  string
> = {
  WHATSAPP: "WhatsApp",
  TELEFONE: "Telefone",
  EMAIL: "E-mail",
  INSTAGRAM: "Instagram",
  NAO_CONTATAR: "Não contatar",
};

function formatarDataPerfil(
  valor: string | null | undefined,
) {
  if (!valor) {
    return "Não informado";
  }

  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      timeZone: "UTC",
    },
  ).format(
    new Date(valor),
  );
}

function calcularIdade(
  valor: string | null | undefined,
) {
  if (!valor) {
    return null;
  }

  const nascimento =
    new Date(valor);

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

function obterIniciais(
  nome: string | null | undefined,
) {
  const partes =
    String(nome || "P")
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
    partes[partes.length - 1][0]
  ).toUpperCase();
}

/* AJUSTES_PERFIL_ODONTO_V21 */

function obterContatoPreferencial(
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

  return nomesContato[
    paciente.preferenciaContato
  ];
}

function obterWhatsapp(
  paciente: Paciente | null,
) {
  if (!paciente) {
    return null;
  }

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

function OdontologiaPaciente({
  paciente = null,
  pacienteId:
    pacienteIdRecebido,
  pacienteNome:
    pacienteNomeRecebido,
}: OdontologiaPacienteProps) {
  const pacienteId =
    paciente?.id ||
    pacienteIdRecebido ||
    "";

  const pacienteNome =
    paciente?.nome ||
    pacienteNomeRecebido ||
    null;

  const [parametrosBuscaOdonto] = useSearchParams();
  const abaInicialOdonto: AbaOdontologia = (() => {
    const aba = parametrosBuscaOdonto.get("aba");
    if (aba === "orcamentos") return "orcamentos";
    if (aba === "prontuario" || aba === "evolucao") return "evolucao";
    if (aba === "financeiro") return "financeiro";
    if (aba === "plano-tratamento") return "plano-tratamento";
    return "odontograma";
  })();

  const [
    abaSelecionada,
    setAbaSelecionada,
  ] =
    useState<AbaOdontologia>(
      abaInicialOdonto,
    );

  // Próximo passo dentro da mesma ficha: ?aba= muda a aba sem remontar.
  const abaParamOdonto = parametrosBuscaOdonto.get("aba");
  useEffect(() => {
    if (abaParamOdonto === "orcamentos") setAbaSelecionada("orcamentos");
    else if (abaParamOdonto === "prontuario" || abaParamOdonto === "evolucao")
      setAbaSelecionada("evolucao");
    else if (abaParamOdonto === "financeiro") setAbaSelecionada("financeiro");
  }, [abaParamOdonto]);

  const [
    abaReceituarioDocumentos,
    setAbaReceituarioDocumentos,
  ] =
    useState<AbaReceituarioDocumentos>(
      "prescritor",
    );

  const {
    contextoTenant,
  } =
    useAuth();

  const modulosTenant =
    contextoTenant?.modulos ?? null;

  const whatsappHref =
    obterWhatsapp(
      paciente,
    );

  const idade =
    calcularIdade(
      paciente?.dataNascimento,
    );

  return (
    <section className="odontologia-integrada odontologia-perfil-premium">
      {paciente && (
        <>
          <div className="odonto-profile-topbar">
            <Link
              to="/pacientes"
              className="odonto-profile-back"
            >
              ← Pacientes
            </Link>

            <span className="odonto-profile-area">
              Odontologia
            </span>
          </div>

          <header className="odonto-profile-header">
            <div className="odonto-profile-main">
              <div className="odonto-profile-avatar">
                {obterIniciais(
                  paciente.nome,
                )}
              </div>

              <div className="odonto-profile-copy">
                <span className="odonto-profile-eyebrow">
                  Perfil do paciente
                </span>

                <div className="odonto-profile-title-line">
                  <h1>
                    {paciente.nome ||
                      "Nome não informado"}
                  </h1>

                  <span
                    className={`odonto-profile-status odonto-profile-status-${paciente.statusPaciente.toLowerCase()}`}
                  >
                    {
                      nomesStatus[
                        paciente.statusPaciente
                      ]
                    }
                  </span>
                </div>

                <div className="odonto-profile-meta">
                  {idade !== null && (
                    <span>
                      {idade} anos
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

                <div className="odonto-profile-badges">
                  <span>
                    {
                      nomesClassificacao[
                        paciente.classificacaoPaciente
                      ]
                    }
                  </span>

                  {paciente.origemPaciente && (
                    <span>
                      Origem:{" "}
                      {
                        paciente
                          .origemPaciente
                          .nome
                      }
                    </span>
                  )}

                  <span>
                    {`Paciente desde ${formatarDataPerfil(paciente.createdAt)}`}
                  </span>
                </div>
              </div>
            </div>

            <div className="odonto-profile-actions">
              {whatsappHref && (
                <a
                  href={
                    whatsappHref
                  }
                  target="_blank"
                  rel="noreferrer"
                  className="odonto-profile-button odonto-profile-button-whatsapp"
                >
                  WhatsApp
                </a>
              )}

              <Link
                to="/agenda"
                className="odonto-profile-button"
              >
                Agendar consulta
              </Link>

              {/* Atalhos migrados da antiga tela de Atendimento
                  (removida em 2026-12-12): nascem na ficha do
                  paciente, já preenchidos com ele. */}
              {moduloTenantHabilitado(
                modulosTenant,
                "LABORATORIO_PROTESE",
              ) && (
                <Link
                  to={montarUrlFluxo("/laboratorio-protese", {
                    novo: true,
                    pacienteId: paciente.id,
                    pacienteNome: paciente.nome || undefined,
                  })}
                  className="odonto-profile-button"
                >
                  Enviar ao laboratório de prótese
                </Link>
              )}

              {moduloTenantHabilitado(
                modulosTenant,
                "ORTODONTIA",
              ) && (
                <Link
                  to={montarUrlFluxo("/ortodontia", {
                    novo: true,
                    pacienteId: paciente.id,
                    pacienteNome: paciente.nome || undefined,
                  })}
                  className="odonto-profile-button"
                >
                  Criar tratamento ortodôntico
                </Link>
              )}

              <button
                type="button"
                className="odonto-profile-button odonto-profile-button-primary"
                onClick={() =>
                  setAbaSelecionada(
                    "plano-tratamento",
                  )
                }
              >
                Plano de tratamento
              </button>
            </div>
          </header>

          <section className="odonto-profile-summary">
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
                {formatarDataPerfil(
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
                {obterContatoPreferencial(
                  paciente,
                )}
              </strong>

              <span>
                canal autorizado
              </span>
            </article>
          </section>
        </>
      )}

      <nav
        className="odontologia-navegacao-interna"
        aria-label="Navegação clínica odontológica"
      >
        <button
          type="button"
          className={
            abaSelecionada ===
            "odontograma"
              ? "odontologia-navegacao-botao odontologia-navegacao-botao--ativo"
              : "odontologia-navegacao-botao"
          }
          aria-pressed={
            abaSelecionada ===
            "odontograma"
          }
          onClick={() =>
            setAbaSelecionada(
              "odontograma",
            )
          }
        >
          <span>
            Prontuário e odontograma
          </span>

          <small>
            Avaliação dentária, registros e histórico clínico
          </small>
        </button>

        {/* EVOLUCAO_CLINICA_ODONTOLOGIA_V2 */}
        <button
          type="button"
          className={
            abaSelecionada ===
            "evolucao"
              ? "odontologia-navegacao-botao odontologia-navegacao-botao--ativo"
              : "odontologia-navegacao-botao"
          }
          aria-pressed={
            abaSelecionada ===
            "evolucao"
          }
          onClick={() =>
            setAbaSelecionada(
              "evolucao",
            )
          }
        >
          <span>
            Evolução clínica
          </span>

          <small>
            Histórico cronológico dos atendimentos odontológicos
          </small>
        </button>

        <button
          type="button"
          className={
            abaSelecionada ===
            "anamnese"
              ? "odontologia-navegacao-botao odontologia-navegacao-botao--ativo"
              : "odontologia-navegacao-botao"
          }
          aria-pressed={
            abaSelecionada ===
            "anamnese"
          }
          onClick={() =>
            setAbaSelecionada(
              "anamnese",
            )
          }
        >
          <span>
            Anamnese odontológica
          </span>

          <small>
            Saúde geral, hábitos, sintomas e segurança clínica
          </small>
        </button>

        <button
          type="button"
          className={
            abaSelecionada ===
            "plano-tratamento"
              ? "odontologia-navegacao-botao odontologia-navegacao-botao--ativo"
              : "odontologia-navegacao-botao"
          }
          aria-pressed={
            abaSelecionada ===
            "plano-tratamento"
          }
          onClick={() =>
            setAbaSelecionada(
              "plano-tratamento",
            )
          }
        >
          <span>
            Plano de tratamento
          </span>

          <small>
            Procedimentos, etapas, prioridades e valores
          </small>
        </button>

        <button
          type="button"
          className={
            abaSelecionada ===
            "orcamentos"
              ? "odontologia-navegacao-botao odontologia-navegacao-botao--ativo"
              : "odontologia-navegacao-botao"
          }
          aria-pressed={
            abaSelecionada ===
            "orcamentos"
          }
          onClick={() =>
            setAbaSelecionada(
              "orcamentos",
            )
          }
        >
          <span>
            Orçamentos
          </span>

          <small>
            Orçamento unificado, aprovação e conta a receber
          </small>
        </button>

        {/* ABA_FINANCEIRO_ODONTOLOGIA */}
        <button
          type="button"
          className={
            abaSelecionada ===
            "financeiro"
              ? "odontologia-navegacao-botao odontologia-navegacao-botao--ativo"
              : "odontologia-navegacao-botao"
          }
          aria-pressed={
            abaSelecionada ===
            "financeiro"
          }
          onClick={() =>
            setAbaSelecionada(
              "financeiro",
            )
          }
        >
          <span>
            Financeiro
          </span>

          <small>
            Cobranças, pagamentos, fechamento e custos
          </small>
        </button>

        <button
          type="button"
          className={
            abaSelecionada ===
            "recibos"
              ? "odontologia-navegacao-botao odontologia-navegacao-botao--ativo"
              : "odontologia-navegacao-botao"
          }
          aria-pressed={
            abaSelecionada ===
            "recibos"
          }
          onClick={() =>
            setAbaSelecionada(
              "recibos",
            )
          }
        >
          <span>
            Recibos
          </span>

          <small>
            Emissão e histórico de pagamentos
          </small>
        </button>

        {paciente && (
          <button
            type="button"
            className={
              abaSelecionada ===
              "documentos"
                ? "odontologia-navegacao-botao odontologia-navegacao-botao--ativo"
                : "odontologia-navegacao-botao"
            }
            aria-pressed={
              abaSelecionada ===
              "documentos"
            }
            onClick={() =>
              setAbaSelecionada(
                "documentos",
              )
            }
          >
            <span>
              Receituário e documentos
            </span>

            <small>
              Receitas, PDFs, assinaturas e histórico documental
            </small>
          </button>
        )}
      </nav>

      {abaSelecionada ===
      "evolucao" ? (
        paciente ? (
          <ProntuarioPaciente
            paciente={paciente}
          />
        ) : (
          <div className="odontologia-integracao-aviso">
            Não foi possível carregar os dados completos do paciente.
          </div>
        )
      ) : abaSelecionada ===
      "orcamentos" ? (
        paciente ? (
          <OrcamentosPaciente paciente={paciente} />
        ) : (
          <div className="odontologia-integracao-aviso">
            Não foi possível carregar os dados completos do paciente.
          </div>
        )
      ) : abaSelecionada ===
      "financeiro" ? (
        <FinanceiroPaciente
          pacienteId={
            pacienteId
          }
          area="ODONTOLOGIA"
        />
      ) : abaSelecionada ===
      "recibos" ? (
        <RecibosPaciente
          pacienteId={
            pacienteId
          }
          pacienteNome={
            pacienteNome
          }
          area="ODONTOLOGIA"
        />
      ) : abaSelecionada ===
      "anamnese" ? (
        <AnamneseOdontologicaPaciente
          pacienteId={
            pacienteId
          }
          pacienteNome={
            pacienteNome
          }
        />
      ) : abaSelecionada ===
        "plano-tratamento" ? (
        <PlanoTratamentoOdontologico
          pacienteId={
            pacienteId
          }
          pacienteNome={
            pacienteNome
          }
        />
            ) : abaSelecionada ===
        "documentos" ? (
        <section className="odontologia-documentos-integracao">
          <nav
            className="odontologia-documentos-navegacao"
            aria-label="Área de receituário e documentos"
          >
            <button
              type="button"
              className={
                abaReceituarioDocumentos ===
                "prescritor"
                  ? "odontologia-documentos-botao odontologia-documentos-botao--ativo"
                  : "odontologia-documentos-botao"
              }
              aria-pressed={
                abaReceituarioDocumentos ===
                "prescritor"
              }
              onClick={() =>
                setAbaReceituarioDocumentos(
                  "prescritor",
                )
              }
            >
              <strong>
                Prescritor clínico
              </strong>

              <small>
                Receitas, fórmulas, solicitações e atestados
              </small>
            </button>

            <button
              type="button"
              className={
                abaReceituarioDocumentos ===
                "documentos"
                  ? "odontologia-documentos-botao odontologia-documentos-botao--ativo"
                  : "odontologia-documentos-botao"
              }
              aria-pressed={
                abaReceituarioDocumentos ===
                "documentos"
              }
              onClick={() =>
                setAbaReceituarioDocumentos(
                  "documentos",
                )
              }
            >
              <strong>
                Documentos e assinaturas
              </strong>

              <small>
                Modelos, PDFs, histórico e assinatura digital
              </small>
            </button>
          </nav>

          {abaReceituarioDocumentos ===
          "prescritor" ? (
            <PrescritorOdontologico
              pacienteId={
                pacienteId
              }
              pacienteNome={
                pacienteNome
              }
            />
          ) : paciente ? (
            <DocumentosPaciente
              paciente={
                paciente
              }
            />
          ) : (
            <section className="odontologia-documentos-indisponiveis">
              <strong>
                Dados completos do paciente indisponíveis
              </strong>

              <p>
                Reabra o cadastro do paciente para acessar documentos e assinaturas.
              </p>
            </section>
          )}
        </section>
      ) : (
        <OdontologiaPacienteClinico
          pacienteId={
            pacienteId
          }
          pacienteNome={
            pacienteNome
          }
        />
      )}
    </section>
  );
}

export default OdontologiaPaciente;
