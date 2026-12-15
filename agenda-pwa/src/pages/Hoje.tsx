import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  useAuth,
} from "../contexts/AuthContext";

import {
  buscarMinhaAgenda,
} from "../services/agenda";

import {
  obterConfiguracaoClinica,
} from "../services/storage";

import type {
  AgendamentoApp,
  BloqueioApp,
} from "../types/agenda";

import AppointmentCard
  from "../components/AppointmentCard";

import AppointmentModal
  from "../components/AppointmentModal";

import {
  RefreshIcon,
} from "../components/Icons";

import {
  adicionarDias,
  agendamentoAcontecendoAgora,
  formatarDataCompleta,
  formatarHora,
  inicioDia,
  mesmaData,
} from "../utils/data";

import {
  mensagemErro,
} from "../utils/erro";

function saudacao() {
  const hora =
    new Date().getHours();

  if (hora < 12) {
    return "Bom dia";
  }

  if (hora < 18) {
    return "Boa tarde";
  }

  return "Boa noite";
}

export default function Hoje() {
  const {
    usuario,
  } =
    useAuth();

  const nomeClinica =
    obterConfiguracaoClinica()?.nomeSistema?.toUpperCase() ||
    "AGENDA";

  const [
    agendamentos,
    setAgendamentos,
  ] =
    useState<
      AgendamentoApp[]
    >([]);

  const [
    bloqueios,
    setBloqueios,
  ] =
    useState<
      BloqueioApp[]
    >([]);

  const [
    selecionado,
    setSelecionado,
  ] =
    useState<
      AgendamentoApp | null
    >(null);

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

  const hoje =
    useMemo(
      () => new Date(),
      [],
    );

  const carregar =
    useCallback(
      async () => {
        if (!usuario) {
          return;
        }

        try {
          setCarregando(true);
          setErro("");

          const agora =
            new Date();

          const dados =
            await buscarMinhaAgenda(
              usuario,
              inicioDia(agora),
              inicioDia(
                adicionarDias(
                  agora,
                  7,
                ),
              ),
            );

          setAgendamentos(
            dados.agendamentos,
          );

          setBloqueios(
            dados.bloqueios,
          );
        } catch (error) {
          setErro(
            mensagemErro(
              error,
              "Não foi possível carregar sua agenda.",
            ),
          );
        } finally {
          setCarregando(false);
        }
      },
      [usuario],
    );

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const agendamentosHoje =
    agendamentos.filter(
      (item) =>
        mesmaData(
          new Date(
            item.inicio,
          ),
          new Date(),
        ),
    );

  // Mesmo critério da agenda web/Central (varredura 13):
  // atendimentos de hoje sem cancelados e sem faltas. Antes a
  // falta entrava no total de "pacientes programados".
  const ativosHoje =
    agendamentosHoje.filter(
      (item) =>
        !["CANCELADO", "FALTOU"].includes(item.status),
    );

  const pendentes =
    ativosHoje.filter(
      (item) =>
        item.status ===
        "AGENDADO",
    ).length;

  const confirmados =
    ativosHoje.filter(
      (item) =>
        item.status ===
        "CONFIRMADO",
    ).length;

  const atendidos =
    ativosHoje.filter(
      (item) =>
        item.status ===
        "ATENDIDO",
    ).length;

  const emAtendimento =
    ativosHoje.filter(
      (item) =>
        item.status ===
        "EM_ATENDIMENTO",
    ).length;

  const faltas =
    agendamentosHoje.filter(
      (item) =>
        item.status ===
        "FALTOU",
    ).length;

  const bloqueiosHoje =
    bloqueios.filter(
      (item) =>
        mesmaData(
          new Date(
            item.inicio,
          ),
          new Date(),
        ),
    );

  const agora =
    new Date().getTime();

  const proximo =
    ativosHoje.find(
      (item) =>
        ![
          "ATENDIDO",
          "FALTOU",
        ].includes(
          item.status,
        ) &&
        new Date(
          item.fim,
        ).getTime() >= agora,
    );

  const restante =
    ativosHoje.filter(
      (item) =>
        !proximo ||
        !(
          item.id ===
            proximo.id &&
          item.area ===
            proximo.area
        ),
    );

  const primeiroNome =
    usuario?.nome
      ?.trim()
      .split(/\s+/)[0] ||
    "Profissional";

  const diasSemana =
    Array.from(
      {
        length: 7,
      },
      (_, indice) =>
        adicionarDias(
          new Date(),
          indice,
        ),
    );

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <span className="eyebrow">
            {nomeClinica}
          </span>

          <h1>
            {saudacao()},
            <br />
            {primeiroNome}.
          </h1>

          <p>
            {formatarDataCompleta(
              hoje,
            )}
          </p>

          <p>
            Minha agenda — só os
            seus atendimentos.
          </p>
        </div>

        <button
          type="button"
          className="icon-button"
          aria-label="Atualizar"
          onClick={() =>
            void carregar()
          }
        >
          <RefreshIcon />
        </button>
      </header>

      {erro && (
        <div role="alert" className="alert">
          {erro}
        </div>
      )}

      <section className="summary-card smart-summary">
        <span>
          SEU DIA
        </span>

        <strong>
          {ativosHoje.length}
        </strong>

        <p>
          {ativosHoje.length === 1
            ? "paciente programado para hoje"
            : "pacientes programados para hoje"}
        </p>

        <div className="summary-status">
          <span>
            {confirmados} confirmados
          </span>

          <span>
            {pendentes} pendentes
          </span>
        </div>
      </section>

      <section className="metric-grid">
        <div className="metric-card">
          <span>
            Atendidos
          </span>

          <strong>
            {atendidos}
          </strong>
        </div>

        <div className="metric-card">
          <span>
            Confirmados
          </span>

          <strong>
            {confirmados}
          </strong>
        </div>

        <div className="metric-card">
          <span>
            Pendentes
          </span>

          <strong>
            {pendentes}
          </strong>
        </div>

        <div className="metric-card">
          <span>
            Faltas
          </span>

          <strong>
            {faltas}
          </strong>
        </div>
      </section>

      {(pendentes > 0 ||
        emAtendimento > 0 ||
        bloqueiosHoje.length >
          0) && (
        <section className="section">
          <div className="section-title">
            <span>
              Atenção
            </span>
          </div>

          <div className="attention-list">
            {emAtendimento > 0 && (
              <div className="attention-card attention-live">
                <strong>
                  Atendimento em andamento
                </strong>

                <span>
                  Você possui {emAtendimento}
                  {" "}
                  atendimento ativo.
                </span>
              </div>
            )}

            {pendentes > 0 && (
              <div className="attention-card">
                <strong>
                  {pendentes}
                  {" "}
                  {pendentes === 1
                    ? "paciente ainda não confirmado"
                    : "pacientes ainda não confirmados"}
                </strong>

                <span>
                  Toque no atendimento
                  para confirmar rapidamente.
                </span>
              </div>
            )}

            {bloqueiosHoje.length >
              0 && (
              <div className="attention-card">
                <strong>
                  {bloqueiosHoje.length}
                  {" "}
                  {bloqueiosHoje.length ===
                  1
                    ? "bloqueio na agenda"
                    : "bloqueios na agenda"}
                </strong>

                <span>
                  Existem períodos
                  indisponíveis hoje.
                </span>
              </div>
            )}
          </div>
        </section>
      )}

      {carregando ? (
        <div className="loading-card">
          <div className="spinner" />
          Carregando seu dia...
        </div>
      ) : (
        <>
          {proximo && (
            <section className="section">
              <div className="section-title">
                <span>
                  {agendamentoAcontecendoAgora(
                    proximo,
                  )
                    ? "Atendimento de agora"
                    : "Próximo paciente"}
                </span>

                {agendamentoAcontecendoAgora(
                  proximo,
                ) ? (
                  <span className="live-dot">
                    Agora
                  </span>
                ) : (
                  <small>
                    às{" "}
                    {formatarHora(
                      proximo.inicio,
                    )}
                  </small>
                )}
              </div>

              <AppointmentCard
                item={proximo}
                destaque
                onOpen={() =>
                  setSelecionado(
                    proximo,
                  )
                }
              />
            </section>
          )}

          <section className="section">
            <div className="section-title">
              <span>
                Minha agenda de hoje
              </span>

              <small>
                {ativosHoje.length}
              </small>
            </div>

            {restante.length ===
            0 ? (
              <div className="empty-card">
                <div className="empty-icon">
                  ✓
                </div>

                <strong>
                  {proximo
                    ? "Só o próximo paciente"
                    : "Tudo certo"}
                </strong>

                <p>
                  {proximo
                    ? "É o único atendimento de hoje — ele está em destaque acima."
                    : "Não há atendimentos para hoje."}
                </p>
              </div>
            ) : (
              <div className="appointments">
                {restante.map(
                  (item) => (
                    <AppointmentCard
                      key={`${item.area}-${item.id}`}
                      item={item}
                      onOpen={() =>
                        setSelecionado(
                          item,
                        )
                      }
                    />
                  ),
                )}
              </div>
            )}
          </section>

          <section className="section">
            <div className="section-title">
              <span>
                Próximos 7 dias
              </span>
            </div>

            <div className="week-overview">
              {diasSemana.map(
                (dia) => {
                  const quantidade =
                    agendamentos.filter(
                      (item) =>
                        !["CANCELADO", "FALTOU"].includes(item.status) &&
                        mesmaData(
                          new Date(
                            item.inicio,
                          ),
                          dia,
                        ),
                    ).length;

                  return (
                    <div
                      className="week-overview-day"
                      key={dia.toISOString()}
                    >
                      <span>
                        {new Intl
                          .DateTimeFormat(
                            "pt-BR",
                            {
                              weekday:
                                "short",
                            },
                          )
                          .format(dia)
                          .replace(
                            ".",
                            "",
                          )}
                      </span>

                      <strong>
                        {dia.getDate()}
                      </strong>

                      <small>
                        {quantidade}
                      </small>
                    </div>
                  );
                },
              )}
            </div>
          </section>
        </>
      )}

      {selecionado && (
        <AppointmentModal
          item={selecionado}
          onClose={() =>
            setSelecionado(null)
          }
          onAtualizado={
            carregar
          }
        />
      )}
    </div>
  );
}
