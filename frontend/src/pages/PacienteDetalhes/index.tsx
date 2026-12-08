import axios from "axios";

import {
  useEffect,
  useState,
} from "react";

import {
  Link,
  useParams,
} from "react-router-dom";

import {
  useAuth,
} from "../../contexts/AuthContext";

import api from "../../services/api";

import type {
  Paciente,
} from "../../types/paciente";

import OdontologiaPaciente
  from "./OdontologiaPaciente";

import PacienteDetalhesHarmonizacao
  from "./PacienteDetalhesHarmonizacao";

import "./paciente-detalhes.css";

function obterMensagemErro(
  error: unknown,
) {
  if (
    axios.isAxiosError(
      error,
    )
  ) {
    const mensagem =
      error.response
        ?.data
        ?.erro;

    if (
      typeof mensagem ===
        "string" &&
      mensagem.trim()
    ) {
      return mensagem;
    }
  }

  if (
    error instanceof
    Error
  ) {
    return error.message;
  }

  return "Não foi possível carregar o paciente.";
}

function PacienteDetalhes() {
  const {
    id,
  } =
    useParams<{
      id: string;
    }>();

  const {
    areaAtiva,
  } =
    useAuth();

  const [
    pacienteOdontologia,
    setPacienteOdontologia,
  ] =
    useState<
      Paciente |
      null
    >(
      null,
    );

  const [
    carregandoOdontologia,
    setCarregandoOdontologia,
  ] =
    useState(
      false,
    );

  const [
    erroOdontologia,
    setErroOdontologia,
  ] =
    useState(
      "",
    );

  const ambienteOdontologia =
    areaAtiva ===
    "ODONTOLOGIA";

  useEffect(
    () => {
      if (
        !ambienteOdontologia
      ) {
        setPacienteOdontologia(
          null,
        );

        setCarregandoOdontologia(
          false,
        );

        setErroOdontologia(
          "",
        );

        return;
      }

      if (
        !id
      ) {
        setPacienteOdontologia(
          null,
        );

        setCarregandoOdontologia(
          false,
        );

        setErroOdontologia(
          "Paciente não identificado.",
        );

        return;
      }

      let requisicaoAtiva =
        true;

      async function carregarPacienteOdontologia() {
        try {
          setCarregandoOdontologia(
            true,
          );

          setErroOdontologia(
            "",
          );

          const resposta =
            await api.get<Paciente>(
              `/pacientes/${id}`,
            );

          if (
            !requisicaoAtiva
          ) {
            return;
          }

          setPacienteOdontologia(
            resposta.data,
          );
        }
        catch (
          error
        ) {
          console.error(
            error,
          );

          if (
            !requisicaoAtiva
          ) {
            return;
          }

          setPacienteOdontologia(
            null,
          );

          setErroOdontologia(
            obterMensagemErro(
              error,
            ),
          );
        }
        finally {
          if (
            requisicaoAtiva
          ) {
            setCarregandoOdontologia(
              false,
            );
          }
        }
      }

      void carregarPacienteOdontologia();

      return () => {
        requisicaoAtiva =
          false;
      };
    },
    [
      ambienteOdontologia,
      id,
    ],
  );

  if (
    !ambienteOdontologia
  ) {
    return (
      <PacienteDetalhesHarmonizacao />
    );
  }

  if (
    carregandoOdontologia
  ) {
    return (
      <main className="patient-profile-page">
        <section className="profile-card placeholder-card">
          <h2>
            Carregando paciente
          </h2>

          <p>
            Preparando o prontuário odontológico...
          </p>
        </section>
      </main>
    );
  }

  if (
    erroOdontologia ||
    !pacienteOdontologia
  ) {
    return (
      <main className="patient-profile-page">
        <div className="profile-topbar">
          <Link
            to="/pacientes"
            className="back-link"
          >
            Voltar para pacientes
          </Link>
        </div>

        <section className="profile-card placeholder-card">
          <h2>
            Paciente não encontrado
          </h2>

          <p>
            {erroOdontologia ||
              "Não foi possível carregar os dados do paciente."}
          </p>
        </section>
      </main>
    );
  }

  return (
    <OdontologiaPaciente
      paciente={
        pacienteOdontologia
      }
    />
  );
}

export default PacienteDetalhes;