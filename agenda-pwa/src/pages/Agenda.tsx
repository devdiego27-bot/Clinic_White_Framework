import {
  useEffect,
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
} from "../types/agenda";

import AppointmentCard
  from "../components/AppointmentCard";

import AppointmentModal
  from "../components/AppointmentModal";

import {
  adicionarDias,
  fimDia,
  formatarDataCompleta,
  inicioDia,
} from "../utils/data";

import {
  mensagemErro,
} from "../utils/erro";

export default function Agenda() {
  const {
    usuario,
  } =
    useAuth();

  const nomeClinica =
    obterConfiguracaoClinica()?.nomeSistema?.toUpperCase() ||
    "AGENDA";

  const [
    dataSelecionada,
    setDataSelecionada,
  ] =
    useState(
      inicioDia(
        new Date(),
      ),
    );

  const [
    agendamentos,
    setAgendamentos,
  ] =
    useState<
      AgendamentoApp[]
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
    useState(false);

  const [
    erro,
    setErro,
  ] =
    useState("");

  async function carregar() {
    if (!usuario) {
      return;
    }

    try {
      setCarregando(true);
      setErro("");

      const dados =
        await buscarMinhaAgenda(
          usuario,
          inicioDia(
            dataSelecionada,
          ),
          fimDia(
            dataSelecionada,
          ),
        );

      setAgendamentos(
        dados.agendamentos,
      );
    } catch (error) {
      setErro(
        mensagemErro(error),
      );
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    void carregar();
  }, [
    usuario,
    dataSelecionada,
  ]);

  const dias =
    Array.from(
      {
        length: 7,
      },
      (_, index) =>
        adicionarDias(
          new Date(),
          index,
        ),
    );

  return (
    <div className="page">
      <header className="page-header compact">
        <div>
          <span className="eyebrow">
            {nomeClinica}
          </span>

          <h1>
            Minha agenda
          </h1>

          <p>
            Só os seus atendimentos
            — não é a agenda de
            toda a clínica.
          </p>
        </div>
      </header>

      <div className="week-strip">
        {dias.map(
          (dia) => {
            const ativo =
              dia.toDateString() ===
              dataSelecionada
                .toDateString();

            return (
              <button
                type="button"
                key={dia.toISOString()}
                className={
                  ativo
                    ? "day-button active"
                    : "day-button"
                }
                onClick={() =>
                  setDataSelecionada(
                    inicioDia(dia),
                  )
                }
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
                    .replace(".", "")}
                </span>

                <strong>
                  {dia.getDate()}
                </strong>
              </button>
            );
          },
        )}
      </div>

      <section className="section">
        <div className="section-title agenda-date">
          <span>
            {formatarDataCompleta(
              dataSelecionada,
            )}
          </span>

          <small>
            {agendamentos.filter(
              (item) => !["CANCELADO", "FALTOU"].includes(item.status),
            ).length}{" "}
            atendimento(s) sem cancelados/faltas
          </small>
        </div>

        {erro && (
          <div role="alert" className="alert">
            {erro}
          </div>
        )}

        {carregando ? (
          <div className="loading-card">
            <div className="spinner" />
            Carregando...
          </div>
        ) : agendamentos.length ===
          0 ? (
          <div className="empty-card">
            <div className="empty-icon">
              ✓
            </div>

            <strong>
              Minha agenda livre
            </strong>

            <p>
              Você não tem
              atendimento neste dia.
            </p>
          </div>
        ) : (
          <div className="appointments">
            {agendamentos.map(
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
