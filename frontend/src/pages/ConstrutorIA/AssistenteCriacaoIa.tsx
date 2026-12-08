import axios from "axios";

import {
  useState,
} from "react";

import {
  gerarEspecificacaoIaConstrutor,
} from "../../services/construtor-ia";

import type {
  RespostaGeracaoEspecificacaoIa,
  RespostaValidacaoEspecificacao,
} from "../../services/construtor-ia";

import "./assistente-criacao-ia.css";

interface AssistenteCriacaoIaProps {
  construtorAtivo: boolean;

  onEspecificacaoGerada: (
    especificacao:
      Record<string, unknown>,

    validacao:
      RespostaValidacaoEspecificacao,
  ) => void;
}

const exemplosPrompt = [
  "Crie um módulo para controlar implantes odontológicos, com marca, modelo, lote, validade, custo, quantidade e situação ativo.",

  "Crie um módulo para cadastrar campanhas de marketing da clínica, com nome, canal, data inicial, data final, orçamento, responsável e status.",

  "Crie um módulo para controlar termos e documentos entregues aos pacientes, com título, categoria, versão, data de vigência e situação ativo.",
];

function obterMensagemErro(
  error:
    unknown,
) {
  if (
    axios.isAxiosError(
      error,
    )
  ) {
    const dados =
      error.response
        ?.data as
        | {
            erro?: {
              mensagem?: string;
              codigo?: string;
              detalhes?: unknown[];
            };
          }
        | undefined;

    if (
      dados?.erro
        ?.mensagem
    ) {
      return dados
        .erro
        .mensagem;
    }

    if (
      error.code ===
      "ECONNABORTED"
    ) {
      return "A geração excedeu o tempo máximo de espera.";
    }

    if (
      !error.response
    ) {
      return "Não foi possível conectar ao backend.";
    }
  }

  if (
    error instanceof
    Error
  ) {
    return error.message;
  }

  return "Não foi possível gerar a especificação.";
}

function obterQuantidadeCampos(
  especificacao:
    Record<string, unknown>,
) {
  const modelo =
    especificacao
      .modelo;

  if (
    typeof modelo !==
      "object" ||
    modelo ===
      null ||
    Array.isArray(
      modelo,
    )
  ) {
    return 0;
  }

  const campos =
    (
      modelo as
      Record<string, unknown>
    ).campos;

  return Array.isArray(
    campos,
  )
    ? campos.length
    : 0;
}

function AssistenteCriacaoIa({
  construtorAtivo,
  onEspecificacaoGerada,
}: AssistenteCriacaoIaProps) {
  const [
    prompt,
    setPrompt,
  ] =
    useState(
      "",
    );

  const [
    gerando,
    setGerando,
  ] =
    useState(
      false,
    );

  const [
    erro,
    setErro,
  ] =
    useState(
      "",
    );

  const [
    resultado,
    setResultado,
  ] =
    useState<RespostaGeracaoEspecificacaoIa | null>(
      null,
    );

  async function gerarEspecificacao() {
    const texto =
      prompt.trim();

    if (
      texto.length <
      15
    ) {
      setErro(
        "Descreva o módulo com pelo menos 15 caracteres.",
      );

      return;
    }

    setGerando(
      true,
    );

    setErro(
      "",
    );

    setResultado(
      null,
    );

    try {
      const resposta =
        await gerarEspecificacaoIaConstrutor(
          texto,
        );

      setResultado(
        resposta,
      );

      onEspecificacaoGerada(
        resposta.especificacao,
        resposta.validacao,
      );
    } catch (
      error
    ) {
      console.error(
        "Erro ao gerar o módulo por prompt:",
        error,
      );

      setErro(
        obterMensagemErro(
          error,
        ),
      );
    } finally {
      setGerando(
        false,
      );
    }
  }

  return (
    <section className="assistente-criacao-ia">
      <header className="assistente-criacao-ia__cabecalho">
        <div>
          <span className="assistente-criacao-ia__etiqueta">
            Criação por linguagem natural
          </span>

          <h2>
            O que você deseja criar?
          </h2>

          <p>
            Descreva o módulo com suas palavras. A IA criará a
            especificação técnica e o Marcella ERP fará a validação
            antes de permitir qualquer publicação.
          </p>
        </div>

        <div className="assistente-criacao-ia__selo">
          IA + validação Zod
        </div>
      </header>

      <label
        className="assistente-criacao-ia__rotulo"
        htmlFor="prompt-criacao-modulo"
      >
        Descrição do módulo
      </label>

      <textarea
        id="prompt-criacao-modulo"
        rows={7}
        value={
          prompt
        }
        onChange={(
          evento,
        ) => {
          setPrompt(
            evento.target.value,
          );

          setErro(
            "",
          );

          setResultado(
            null,
          );
        }}
        disabled={
          !construtorAtivo ||
          gerando
        }
        placeholder="Ex.: Crie um módulo para controlar os fornecedores da clínica, com razão social, CNPJ, telefone, categoria, prazo de entrega e situação ativo."
      />

      <div className="assistente-criacao-ia__contador">
        <span>
          Explique os campos, regras e quem poderá acessar.
        </span>

        <strong>
          {prompt.length}/6000
        </strong>
      </div>

      <div className="assistente-criacao-ia__exemplos">
        <span>
          Exemplos:
        </span>

        <div>
          {exemplosPrompt.map(
            (
              exemplo,
              indice,
            ) => (
              <button
                key={
                  exemplo
                }
                type="button"
                onClick={
                  () => {
                    setPrompt(
                      exemplo,
                    );

                    setErro(
                      "",
                    );

                    setResultado(
                      null,
                    );
                  }
                }
                disabled={
                  !construtorAtivo ||
                  gerando
                }
              >
                Exemplo {indice + 1}
              </button>
            ),
          )}
        </div>
      </div>

      {erro && (
        <div
          className="assistente-criacao-ia__erro"
          role="alert"
        >
          {erro}
        </div>
      )}

      <footer className="assistente-criacao-ia__rodape">
        <div>
          <strong>
            Nenhuma alteração será publicada automaticamente.
          </strong>

          <span>
            Primeiro será criado e validado apenas o ModuleSpec.
          </span>
        </div>

        <button
          type="button"
          className="botao-principal"
          onClick={
            () => {
              void gerarEspecificacao();
            }
          }
          disabled={
            !construtorAtivo ||
            gerando ||
            prompt.trim().length <
              15
          }
        >
          {gerando
            ? "A IA está criando o módulo..."
            : "Gerar módulo com IA"}
        </button>
      </footer>

      {resultado && (
        <div className="assistente-criacao-ia__resultado">
          <div>
            <span>
              Especificação gerada
            </span>

            <strong>
              {String(
                resultado.especificacao
                  .titulo ||
                resultado.especificacao
                  .nome ||
                "Novo módulo",
              )}
            </strong>
          </div>

          <div>
            <span>
              Campos
            </span>

            <strong>
              {obterQuantidadeCampos(
                resultado.especificacao,
              )}
            </strong>
          </div>

          <div>
            <span>
              Provedor
            </span>

            <strong>
              {resultado.ia.provedor}
            </strong>
          </div>

          <div>
            <span>
              Modelo
            </span>

            <strong>
              {resultado.ia.modelo}
            </strong>
          </div>

          <div>
            <span>
              Tentativa
            </span>

            <strong>
              {resultado.ia.tentativa}
            </strong>
          </div>

          <p>
            O JSON foi enviado ao editor abaixo e já passou pelo
            validador oficial do Construtor IA.
          </p>
        </div>
      )}
    </section>
  );
}

export default AssistenteCriacaoIa;