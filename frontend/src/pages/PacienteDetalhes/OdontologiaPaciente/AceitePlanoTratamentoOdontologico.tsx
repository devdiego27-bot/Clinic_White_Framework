import { abreviarHash } from "../../../utils/texto-legivel";
import axios from "axios";

import {
  type FormEvent,
  useState,
} from "react";

import {
  FiCheckCircle,
  FiFileText,
  FiLoader,
  FiLock,
  FiShield,
} from "react-icons/fi";

import {
  registrarAceitePlanoTratamentoPaciente,
} from "../../../services/plano-tratamento-odontologico";

import {
  confirmarInterno,
} from "../../../utils/dialogo-interno";

import type {
  MetodoAceitePlanoTratamento,
  PlanoTratamentoOdontologico,
} from "../../../types/plano-tratamento-odontologico";

interface AceitePlanoTratamentoOdontologicoProps {
  pacienteId: string;
  plano: PlanoTratamentoOdontologico;
  bloqueado: boolean;

  onAtualizado: (
    plano: PlanoTratamentoOdontologico,
  ) => void;

  onErro: (
    mensagem: string,
  ) => void;

  onSucesso: (
    mensagem: string,
  ) => void;
}

const DECLARACAO_PADRAO =
  "Declaro que recebi as informações sobre o plano de tratamento odontológico, incluindo os procedimentos, valores, etapas, benefícios, limitações e alternativas, e que estou de acordo com sua realização.";

const nomesMetodos:
  Record<
    MetodoAceitePlanoTratamento,
    string
  > = {
    CONFIRMACAO_PRESENCIAL:
      "Confirmação presencial",

    ASSINATURA_MANUAL:
      "Assinatura manual",

    ACEITE_DIGITAL:
      "Aceite digital",
  };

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

  return "Não foi possível registrar o aceite do paciente.";
}

function formatarDataHora(
  valor: string | null,
) {
  if (!valor) {
    return "Não informada";
  }

  const data =
    new Date(
      valor,
    );

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    return valor;
  }

  return data.toLocaleString(
    "pt-BR",
    {
      dateStyle:
        "short",

      timeStyle:
        "short",
    },
  );
}

function AceitePlanoTratamentoOdontologico({
  pacienteId,
  plano,
  bloqueado,
  onAtualizado,
  onErro,
  onSucesso,
}: AceitePlanoTratamentoOdontologicoProps) {
  const paciente =
    plano.prontuario
      .paciente;

  const [
    nome,
    setNome,
  ] =
    useState(
      plano.aceitePacienteNome ||
      paciente.nome ||
      "",
    );

  const [
    documento,
    setDocumento,
  ] =
    useState(
      plano.aceitePacienteDocumento ||
      paciente.cpf ||
      "",
    );

  const [
    metodo,
    setMetodo,
  ] =
    useState<MetodoAceitePlanoTratamento>(
      plano.aceitePacienteMetodo ||
      "CONFIRMACAO_PRESENCIAL",
    );

  const [
    declaracao,
    setDeclaracao,
  ] =
    useState(
      plano.aceitePacienteDeclaracao ||
      DECLARACAO_PADRAO,
    );

  const [
    confirmado,
    setConfirmado,
  ] =
    useState(
      false,
    );

  const [
    salvando,
    setSalvando,
  ] =
    useState(
      false,
    );

  // Feedback LOCAL, ao lado do botão: o erro do pai aparece no topo da
  // tela do plano, longe daqui, e o clique parecia não fazer nada.
  const [
    erroLocal,
    setErroLocal,
  ] = useState("");

  const [
    sucessoLocal,
    setSucessoLocal,
  ] = useState("");

  const aceiteRegistrado =
    Boolean(
      plano.aceitePacienteEm,
    );

  // Quem registrou o aceite fica gravado no snapshot do plano
  // (registradoPor) junto com data/hora do aceite.
  const registradoPorNome = (() => {
    const snapshot = plano.dadosSnapshot as
      | { registradoPor?: { nome?: string | null } | null }
      | null;
    return snapshot?.registradoPor?.nome || null;
  })();

  if (
    aceiteRegistrado
  ) {
    return (
      <section className="plano-tratamento-aceite plano-tratamento-aceite--registrado">
        <header className="plano-tratamento-aceite-cabecalho">
          <div role="status" className="plano-tratamento-aceite-icone plano-tratamento-aceite-icone--sucesso">
            <FiCheckCircle />
          </div>

          <div>
            <span>
              Documento protegido
            </span>

            <h3>
              Aceite do paciente registrado
            </h3>

            <p>
              A composição clínica e os valores deste plano foram preservados no momento do aceite.
            </p>
          </div>
        </header>

        <div className="plano-tratamento-aceite-resumo">
          <div>
            <span>
              Paciente
            </span>

            <strong>
              {plano.aceitePacienteNome ||
                "Não informado"}
            </strong>
          </div>

          <div>
            <span>
              Documento
            </span>

            <strong>
              {plano.aceitePacienteDocumento ||
                "Não informado"}
            </strong>
          </div>

          <div>
            <span>
              Método
            </span>

            <strong>
              {plano.aceitePacienteMetodo
                ? nomesMetodos[
                    plano.aceitePacienteMetodo
                  ]
                : "Não informado"}
            </strong>
          </div>

          <div>
            <span>
              Registrado em
            </span>

            <strong>
              {formatarDataHora(
                plano.aceitePacienteEm,
              )}
            </strong>
          </div>

          <div>
            <span>
              Registrado por
            </span>

            <strong>
              {registradoPorNome || "Equipe da clínica"}
            </strong>
          </div>
        </div>

        <div className="plano-tratamento-aceite-declaracao">
          <FiFileText />

          <div>
            <strong>
              Declaração aceita
            </strong>

            <p>
              {plano.aceitePacienteDeclaracao ||
                DECLARACAO_PADRAO}
            </p>
          </div>
        </div>

        {plano.hashDocumento && (
          <div className="plano-tratamento-aceite-hash">
            <FiShield />

            <div>
              <span>
                Hash SHA-256 do documento
              </span>

              <code>{abreviarHash(plano.hashDocumento)}</code>
              <small>Hash completo no PDF do documento.</small>
            </div>
          </div>
        )}

        <footer className="plano-tratamento-aceite-bloqueio">
          <FiLock />

          <span>
            Inclusão, remoção, valores e demais dados estruturais estão bloqueados. Somente a evolução operacional dos status permanece liberada.
          </span>
        </footer>
      </section>
    );
  }

  async function registrarAceite(
    event:
      FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    const nomeNormalizado =
      nome.trim();

    if (!nomeNormalizado) {
      setErroLocal(
        "Informe o nome do paciente responsável pelo aceite.",
      );
      onErro(
        "Informe o nome do paciente responsável pelo aceite.",
      );

      return;
    }

    if (
      plano.itens.length ===
        0
    ) {
      setErroLocal(
        "Adicione pelo menos um procedimento antes de registrar o aceite.",
      );
      onErro(
        "Adicione pelo menos um procedimento antes de registrar o aceite.",
      );

      return;
    }

    if (!confirmado) {
      setErroLocal(
        "Marque a confirmação de leitura e concordância do paciente para liberar o registro do aceite.",
      );
      onErro(
        "Marque a confirmação de leitura e concordância do paciente.",
      );

      return;
    }

    const confirmouOperacao = await confirmarInterno({
      titulo: "Registrar o aceite deste plano?",
      texto:
        `Aceite de ${nomeNormalizado}. Depois dessa confirmação, procedimentos, valores e demais dados estruturais não poderão ser alterados. A data, a hora e quem registrou ficam gravados no plano.`,
      confirmar: "Registrar aceite",
    });

    if (!confirmouOperacao) {
      setErroLocal("");
      setSucessoLocal("Registro de aceite cancelado; o plano continua sem aceite.");
      return;
    }

    try {
      setSalvando(
        true,
      );

      setErroLocal("");
      setSucessoLocal("");
      onErro(
        "",
      );

      onSucesso(
        "",
      );

      const planoAtualizado =
        await registrarAceitePlanoTratamentoPaciente(
          pacienteId,
          plano.id,
          {
            confirmado:
              true,

            nome:
              nomeNormalizado,

            documento:
              documento.trim() ||
              null,

            metodo,

            declaracao:
              declaracao.trim() ||
              DECLARACAO_PADRAO,
          },
        );

      onAtualizado(
        planoAtualizado,
      );

      const registradoEm = planoAtualizado.aceitePacienteEm
        ? formatarDataHora(planoAtualizado.aceitePacienteEm)
        : "";
      const responsavel = (() => {
        const snapshot = planoAtualizado.dadosSnapshot as
          | { registradoPor?: { nome?: string | null } | null }
          | null;
        return snapshot?.registradoPor?.nome || null;
      })();
      const mensagemSucesso = `Aceite do paciente registrado${registradoEm ? ` em ${registradoEm}` : ""}${responsavel ? ` por ${responsavel}` : ""}. O plano foi aprovado e sua composição está protegida.`;
      setSucessoLocal(mensagemSucesso);
      onSucesso(mensagemSucesso);
    }
    catch (
      error
    ) {
      console.error(
        error,
      );

      setErroLocal(
        obterMensagemErro(
          error,
        ),
      );
      onErro(
        obterMensagemErro(
          error,
        ),
      );
    }
    finally {
      setSalvando(
        false,
      );
    }
  }

  return (
    <form
      className="plano-tratamento-aceite"
      onSubmit={
        registrarAceite
      }
    >
      <header className="plano-tratamento-aceite-cabecalho">
        <div className="plano-tratamento-aceite-icone">
          <FiShield />
        </div>

        <div>
          <span>
            Aprovação do tratamento
          </span>

          <h3>
            Aceite do paciente
          </h3>

          <p>
            Confirme a apresentação dos procedimentos, etapas e valores antes de proteger definitivamente o plano.
          </p>
        </div>
      </header>

      <div className="plano-tratamento-aceite-aviso">
        <FiLock />

        <div>
          <strong>
            Atenção antes de confirmar
          </strong>

          <span>
            Após o aceite, não será possível incluir ou remover procedimentos, alterar valores, descontos, acréscimos ou demais dados estruturais.
          </span>
        </div>
      </div>

      <div className="plano-tratamento-aceite-grade">
        <label>
          <span>
            Nome do paciente
          </span>

          <input
            type="text"
            value={
              nome
            }
            disabled={
              bloqueado ||
              salvando
            }
            onChange={
              (
                event,
              ) =>
                setNome(
                  event.target.value,
                )
            }
          />
        </label>

        <label>
          <span>
            CPF ou documento
          </span>

          <input
            type="text"
            value={
              documento
            }
            disabled={
              bloqueado ||
              salvando
            }
            onChange={
              (
                event,
              ) =>
                setDocumento(
                  event.target.value,
                )
            }
          />
        </label>

        <label>
          <span>
            Método do aceite
          </span>

          <select
            value={
              metodo
            }
            disabled={
              bloqueado ||
              salvando
            }
            onChange={
              (
                event,
              ) =>
                setMetodo(
                  event.target.value as
                    MetodoAceitePlanoTratamento,
                )
            }
          >
            {Object.entries(
              nomesMetodos,
            ).map(
              ([
                valor,
                rotulo,
              ]) => (
                <option
                  key={
                    valor
                  }
                  value={
                    valor
                  }
                >
                  {rotulo}
                </option>
              ),
            )}
          </select>
        </label>
      </div>

      <label className="plano-tratamento-aceite-declaracao-campo">
        <span>
          Declaração apresentada ao paciente
        </span>

        <textarea
          rows={
            4
          }
          value={
            declaracao
          }
          disabled={
            bloqueado ||
            salvando
          }
          onChange={
            (
              event,
            ) =>
              setDeclaracao(
                event.target.value,
              )
          }
        />
      </label>

      <label className="plano-tratamento-aceite-confirmacao">
        <input
          type="checkbox"
          checked={
            confirmado
          }
          disabled={
            bloqueado ||
            salvando
          }
          onChange={
            (
              event,
            ) =>
              setConfirmado(
                event.target.checked,
              )
          }
        />

        <span>
          Confirmo que o paciente recebeu as informações, pôde esclarecer suas dúvidas e concordou com este plano de tratamento.
        </span>
      </label>

      {!confirmado && (
        <p className="plano-tratamento-aceite-dica">
          Para registrar, marque acima a confirmação de leitura e concordância do paciente.
        </p>
      )}

      {erroLocal && (
        <div className="plano-tratamento-aceite-feedback plano-tratamento-aceite-feedback--erro" role="alert">
          {erroLocal}
        </div>
      )}

      {sucessoLocal && (
        <div className="plano-tratamento-aceite-feedback plano-tratamento-aceite-feedback--sucesso" role="status">
          {sucessoLocal}
        </div>
      )}

      <footer className="plano-tratamento-aceite-acoes">
        <button
          type="submit"
          className="plano-tratamento-aceite-botao"
          disabled={
            bloqueado ||
            salvando
          }
        >
          {salvando ? (
            <FiLoader className="plano-tratamento-girando" />
          ) : (
            <FiCheckCircle />
          )}

          {salvando
            ? "Registrando aceite..."
            : "Registrar aceite do paciente"}
        </button>
      </footer>
    </form>
  );
}

export default AceitePlanoTratamentoOdontologico;