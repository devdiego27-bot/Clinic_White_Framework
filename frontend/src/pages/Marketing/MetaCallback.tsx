import {
  useEffect,
  useState,
} from "react";

import {
  useNavigate,
} from "react-router-dom";

import api from "../../services/api";

import "./marketing.css";

function MetaCallback() {
  const navigate =
    useNavigate();

  const [
    mensagem,
    setMensagem,
  ] =
    useState(
      "Concluindo conexão com a Meta...",
    );

  useEffect(() => {
    async function concluir() {
      try {
        const parametros =
          new URLSearchParams(
            window.location.search,
          );

        const code =
          parametros.get("code");

        const state =
          parametros.get("state");

        const erro =
          parametros.get("error");

        const erroDescricao =
          parametros.get(
            "error_description",
          );

        if (erro) {
          throw new Error(
            erroDescricao ||
            "Autorização cancelada.",
          );
        }

        if (
          !code ||
          !state
        ) {
          throw new Error(
            "Resposta da Meta incompleta.",
          );
        }

        const resposta =
          await api.post(
            "/marketing/meta/oauth/concluir",
            {
              code,
              state,
            },
          );

        const quantidade =
          resposta.data
            ?.contas
            ?.length || 0;

        if (
          resposta.data
            ?.selecionadaAutomaticamente
        ) {
          setMensagem(
            "Meta conectada com sucesso.",
          );
        } else if (
          quantidade > 1
        ) {
          setMensagem(
            `${quantidade} contas encontradas. Escolha a conta no painel.`,
          );
        } else {
          setMensagem(
            "Autorização concluída. Nenhuma conta de anúncios disponível.",
          );
        }

        setTimeout(
          () => {
            navigate(
              "/marketing",
              {
                replace:
                  true,
              },
            );
          },
          1800,
        );
      } catch (error: any) {
        setMensagem(
          error?.response?.data
            ?.erro ||
          error?.message ||
          "Não foi possível conectar com a Meta.",
        );
      }
    }

    concluir();
  }, [navigate]);

  return (
    <div className="marketing-page">
      <section className="marketing-panel marketing-callback-card">
        <span className="marketing-eyebrow">
          Inteligência de marketing
        </span>

        <h1>Conexão Meta</h1>

        <p>
          {mensagem}
        </p>

        <button
          type="button"
          className="marketing-primary-button"
          onClick={() =>
            navigate(
              "/marketing",
            )
          }
        >
          Voltar ao Marketing
        </button>
      </section>
    </div>
  );
}

export default MetaCallback;
