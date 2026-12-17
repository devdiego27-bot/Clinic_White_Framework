import { criarControladorAvisos } from "../../../utils/avisos";
import { aoAtualizarFinanceiro, notificarAtualizacaoFinanceira } from "../../../utils/atualizacao-financeira";
import axios from "axios";

import {
  useEffect,
  useMemo,
  useState,
} from "react";

import type {
  FormEvent,
} from "react";

import {
  FiCheckCircle,
  FiEye,
  FiFileText,
  FiPlus,
  FiRefreshCw,
  FiX,
  FiXCircle,
} from "react-icons/fi";

import {
  useAuth,
} from "../../../contexts/AuthContext";

import {
  cancelarRecibo,
  criarReciboManual,
  emitirRecibo,
  listarRecibosPaciente,
  vincularReciboAParcela,
} from "../../../services/recibos";


import type {
  ReciboPagamento,
  StatusReciboPagamento,
} from "../../../types/recibos";

import ReciboDocumentoAcoes from "./ReciboDocumentoAcoes";
import MensagemAcao from "../../../components/MensagemAcao";
import api from "../../../services/api";
import { listarFormasPagamento } from "../../../services/formas-pagamento";
import { obterFormaPagamentoPadrao } from "../../../utils/formas-pagamento-opcoes";
import {
  deduplicarPorIdENumero,
  montarOpcoesFormaPagamentoDaArea,
  rotuloFormaPagamento,
  type OpcaoFormaPagamentoArea,
} from "../../../services/area-e-forma-pagamento";
import { tituloLegivel } from "../../../utils/texto-legivel";
import {
  centavosOuZero,
  centavosParaTextoInput,
  textoInputMoedaPtBr,
} from "../../../utils/moeda-centavos";
import type { ContaReceber } from "../../../types/financeiro";

import {
  confirmarInterno,
} from "../../../utils/dialogo-interno";
import { escolherProfissionalPdfRecibo } from "../../../utils/recibo-pdf";

import "./recibos-paciente.css";

interface RecibosPacienteProps {
  pacienteId: string;
  pacienteNome?: string | null;
  // Área da ficha: define o exemplo do campo "Referente a" para não
  // sugerir procedimento de harmonização na Odontologia (e vice-versa).
  area?: "ODONTOLOGIA" | "HARMONIZACAO";
}

interface FormularioRecibo {
  valor: string;

  dataPagamento: string;

  formaPagamento: string;
  vinculoPagamentoId: string;
  referenteA: string;

  observacoes: string;
}

const nomesStatus: Record<
  StatusReciboPagamento,
  string
> = {
  RASCUNHO:
    "Rascunho",

  EMITIDO:
    "Emitido",

  ASSINADO:
    "Assinado",

  CANCELADO:
    "Cancelado",
};



function dataLocalHoje() {
  const agora =
    new Date();

  const local =
    new Date(
      agora.getTime() -
        agora.getTimezoneOffset() *
          60000,
    );

  return local
    .toISOString()
    .slice(
      0,
      10,
    );
}

function formularioInicial():
  FormularioRecibo {
  return {
    valor:
      "",

    dataPagamento:
      dataLocalHoje(),

    formaPagamento: "",
    vinculoPagamentoId: "",

    referenteA:
      "",

    observacoes:
      "",
  };
}

function formatarMoeda(
  valor: number,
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
    Number(
      valor || 0,
    ),
  );
}

function formatarData(
  valor:
    | string
    | null
    | undefined,
) {
  if (!valor) {
    return "Não informada";
  }

  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      // Data pura de pagamento: parte literal, sem voltar um dia
      // no fuso local (marcador meio-dia/meia-noite UTC).
      timeZone:
        "UTC",
    },
  ).format(
    new Date(
      valor,
    ),
  );
}

function limparMensagemInterna(mensagem: string) {
  // Código interno nunca aparece para a clínica.
  if (/RECIBO_PAGAMENTO/.test(mensagem)) {
    return "O recibo de pagamento ainda não está configurado nesta clínica. Avise o administrador para concluir a configuração.";
  }
  return mensagem
    .replace(/\b(ODONTOLOGIA|HARMONIZACAO)_EVOLUCAO\s*:\s*/gi, "")
    .replace(/\bdataValidade\b/g, "data de validade");
}

function extrairErro(
  error: unknown,
  fallback: string,
) {
  if (
    axios.isAxiosError(
      error,
    )
  ) {
    const mensagem =
      error.response
        ?.data?.erro;

    if (
      typeof mensagem ===
        "string" &&
      mensagem.trim()
    ) {
      return limparMensagemInterna(mensagem);
    }
  }

  if (
    error instanceof Error &&
    error.message
  ) {
    return limparMensagemInterna(error.message);
  }

  return fallback;
}

function RecibosPaciente({
  pacienteId,
  area,
}: RecibosPacienteProps) {
  const {
    usuario,
    areaAtiva,
  } =
    useAuth();

  const exemploReferenteA =
    (area ?? areaAtiva) === "ODONTOLOGIA"
      ? "Ex.: Restauração em resina"
      : "Ex.: Aplicação de toxina botulínica";

  const podeGerenciar =
    usuario?.perfil ===
      "ADMIN" ||
    usuario?.perfil ===
      "RECEPCAO" ||
    usuario?.perfil ===
      "FINANCEIRO";

  const [
    recibos,
    setRecibos,
  ] =
    useState<
      ReciboPagamento[]
    >([]);

  const [
    carregando,
    setCarregando,
  ] =
    useState(
      true,
    );

  const [
    processandoId,
    setProcessandoId,
  ] =
    useState(
      "",
    );

  const [reciboParaBaixarPdf, setReciboParaBaixarPdf] = useState("");
  // Profissional do PDF escolhido ao emitir (varredura 18):
  // "" = só com a clínica; nunca bloqueia emissão/download.
  const [profissionalPdf, setProfissionalPdf] = useState<{
    reciboId: string;
    profissionalId: string;
  } | null>(null);

  const [
    erro,
    setErro,
  ] =
    useState(
      "",
    );

  const [
    sucesso,
    setSucesso,
  ] =
    useState(
      "",
    );
  // Sucesso × erro mutuamente exclusivos (varredura 12).
  const { mostrarSucesso, mostrarErro } = criarControladorAvisos(
    setSucesso,
    setErro,
  );

  const [
    modalNovo,
    setModalNovo,
  ] =
    useState(
      false,
    );

  const [
    formulario,
    setFormulario,
  ] =
    useState<FormularioRecibo>(
      formularioInicial(),
    );

  const [
    salvando,
    setSalvando,
  ] =
    useState(
      false,
    );

  const [
    visualizando,
    setVisualizando,
  ] =
    useState<
      ReciboPagamento | null
    >(
      null,
    );

  const [
    cancelando,
    setCancelando,
  ] =
    useState<
      ReciboPagamento | null
    >(
      null,
    );

  const [
    motivoCancelamento,
    setMotivoCancelamento,
  ] =
    useState(
      "",
    );

  // Vínculo posterior (varredura 8): recibo avulso ganha botão para
  // vincular a parcela paga depois — antes só existia a API.
  const [vinculando, setVinculando] = useState<ReciboPagamento | null>(null);
  const [vinculoPosteriorPagamentoId, setVinculoPosteriorPagamentoId] =
    useState("");
  const [salvandoVinculo, setSalvandoVinculo] = useState(false);

  const [opcoesFormaPagamento, setOpcoesFormaPagamento] = useState<OpcaoFormaPagamentoArea[]>([]);
  const [contasPaciente, setContasPaciente] = useState<ContaReceber[]>([]);
  useEffect(() => {
    let cancelado = false;
    // Só formas da área desta ficha + Ambas (selo): sem todasAreas e
    // com filtro na tela mesmo se a API devolver a outra área.
    listarFormasPagamento({ ativo: true, limite: 100 })
      .then((r) => { if (!cancelado) setOpcoesFormaPagamento(montarOpcoesFormaPagamentoDaArea(r.itens, area ?? areaAtiva)); })
      .catch(() => { if (!cancelado) setOpcoesFormaPagamento([]); });
    api.get<ContaReceber[]>(`/pacientes/${pacienteId}/contas-receber`)
      .then((r) => { if (!cancelado) setContasPaciente(Array.isArray(r.data) ? r.data : []); })
      .catch(() => { if (!cancelado) setContasPaciente([]); });
    return () => { cancelado = true; };
  }, [pacienteId, area, areaAtiva]);
  const pagamentosVinculaveis = useMemo(
    () =>
      contasPaciente.flatMap((conta) =>
        conta.parcelas.flatMap((parcela) =>
          parcela.pagamentos
            .filter((pagamento) => !pagamento.estornado)
            .map((pagamento) => ({ conta, parcela, pagamento })),
        ),
      ),
    [contasPaciente],
  );
  // Recibo ativo já existente para a parcela/pagamento (caminho
  // manual vinculado da varredura 7): mostrar o existente, nunca
  // criar outro nem duplicar lista/contador/valor ativo.
  function reciboAtivoDoVinculo(pagamentoId: string, parcelaId?: string) {
    return recibos.find(
      (recibo) =>
        recibo.status !== "CANCELADO" &&
        (recibo.pagamentoReceberId === pagamentoId ||
          recibo.pagamentoReceber?.id === pagamentoId ||
          (parcelaId &&
            (recibo.parcelaReceberId === parcelaId ||
              recibo.pagamentoReceber?.parcelaId === parcelaId))),
    );
  }
  function selecionarVinculo(pagamentoId: string) {
    const vinculo = pagamentosVinculaveis.find((item) => item.pagamento.id === pagamentoId);
    setFormulario((atual) => ({
      ...atual,
      vinculoPagamentoId: pagamentoId,
      valor: vinculo ? textoInputMoedaPtBr(vinculo.pagamento.valor) : atual.valor,
      dataPagamento: vinculo ? String(vinculo.pagamento.dataPagamento).slice(0, 10) : atual.dataPagamento,
      // Forma pelo NOME cadastrado do pagamento (ou da conta):
      // pelo enum, forma customizada tipo OUTRO não casava com
      // nenhuma opção e a forma se perdia/“Outro”.
      formaPagamento: vinculo
        ? obterFormaPagamentoPadrao(
            opcoesFormaPagamento,
            vinculo.pagamento.formaPagamentoNome ||
              vinculo.conta.formaPagamento ||
              vinculo.pagamento.formaPagamento,
          ) || atual.formaPagamento
        : atual.formaPagamento,
      referenteA: vinculo && !atual.referenteA
        ? tituloLegivel(vinculo.conta.descricao, `Parcela ${vinculo.parcela.numero}`)
        : atual.referenteA,
    }));
  }

  // Mensagem junto à ação (varredura 13): MensagemAcao no histórico
  // (emitir/cancelar) e dentro de cada modal (salvar/vincular/
  // cancelar) — nunca só no topo atrás do modal.

  const resumo =
    useMemo(
      () => {
        const ativos =
          recibos.filter(
            (
              recibo,
            ) =>
              recibo.status !==
              "CANCELADO",
          );

        return {
          total:
            recibos.length,

          ativos:
            ativos.length,

          emitidos:
            ativos.filter(
              (
                recibo,
              ) =>
                recibo.status ===
                  "EMITIDO" ||
                recibo.status ===
                  "ASSINADO",
            ).length,

          valor:
            ativos.reduce(
              (
                total,
                recibo,
              ) =>
                total +
                Number(
                  recibo.valor ||
                    0,
                ),
              0,
            ),
        };
      },
      [
        recibos,
      ],
    );

  async function carregar() {
    try {
      setCarregando(
        true,
      );

      mostrarErro(
        "",
      );

      const resposta =
        await listarRecibosPaciente(
          pacienteId,
        );

      setRecibos(
        deduplicarPorIdENumero([...resposta.recibos]).sort((a, b) => new Date(b.updatedAt || b.createdAt || b.dataPagamento).getTime() - new Date(a.updatedAt || a.createdAt || a.dataPagamento).getTime()),
      );
    } catch (
      error
    ) {
      mostrarErro(
        extrairErro(
          error,
          "Não foi possível carregar os recibos do paciente.",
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
      void carregar();
    },
    [
      pacienteId,
    ],
  );

  useEffect(
    () => aoAtualizarFinanceiro(() => void carregar()),
    [pacienteId],
  );

  function substituirRecibo(
    atualizado:
      ReciboPagamento,
  ) {
    setRecibos(
      (
        atuais,
      ) =>
        atuais.map(
          (
            item,
          ) =>
            item.id ===
            atualizado.id
              ? atualizado
              : item,
        ),
    );

    setVisualizando(
      (
        atual,
      ) =>
        atual?.id ===
        atualizado.id
          ? atualizado
          : atual,
    );
  }

  async function salvarNovoRecibo(
    event:
      FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (
      !podeGerenciar
    ) {
      return;
    }

    const vinculoPrevio = pagamentosVinculaveis.find((item) => item.pagamento.id === formulario.vinculoPagamentoId);
    const existentePrevio = vinculoPrevio
      ? reciboAtivoDoVinculo(vinculoPrevio.pagamento.id, vinculoPrevio.parcela.id)
      : undefined;
    if (existentePrevio) {
      // Já existe: não chama o POST, mostra o existente.
      setModalNovo(false);
      setFormulario(formularioInicial());
      mostrarErro("");
      mostrarSucesso(
        `Esta parcela já tem o recibo ${existentePrevio.numero || "em rascunho"} (${nomesStatus[existentePrevio.status]}). Nenhum recibo novo foi criado.`,
      );
      setVisualizando(existentePrevio);
      return;
    }
    if (!formulario.formaPagamento && !vinculoPrevio) {
      mostrarErro(opcoesFormaPagamento.length ? "Selecione a forma de pagamento cadastrada." : "Nenhuma forma de pagamento ativa cadastrada. Cadastre em Formas de Pagamento antes de criar o recibo.");
      return;
    }
    try {
      setSalvando(true);
      mostrarErro("");
      mostrarSucesso("");
      const vinculo = vinculoPrevio;
      const criado =
        await criarReciboManual({
          pacienteId,

          valor: centavosParaTextoInput(
            centavosOuZero(formulario.valor),
          ),

          dataPagamento:
            formulario
              .dataPagamento,

          formaPagamento: formulario.formaPagamento,
          ...(vinculo
            ? {
                parcelaId: vinculo.parcela.id,
                contaReceberId: vinculo.conta.id,
                pagamentoReceberId: vinculo.pagamento.id,
              }
            : {}),

          referenteA:
            formulario
              .referenteA,

          observacoes:
            formulario
              .observacoes,
        });

      // Idempotente: se o recibo já estava na lista (mesmo id ou
      // número), substitui no lugar — contador e valor ativo não
      // duplicam.
      setRecibos((atuais) =>
        deduplicarPorIdENumero([
          criado,
          ...atuais.filter(
            (item) =>
              item.id !== criado.id &&
              !(criado.numero && item.numero === criado.numero),
          ),
        ]),
      );

      setFormulario(
        formularioInicial(),
      );

      setModalNovo(
        false,
      );

      mostrarSucesso(
        criado.jaExistia
          ? criado.aviso ||
            `Esta parcela/pagamento já tinha o recibo ${criado.numero || "em rascunho"}: o existente foi mantido, sem duplicar.`
          : "Recibo salvo como rascunho. Ele ainda precisa ser emitido para receber a numeração oficial.",
      );
      if (criado.jaExistia) setVisualizando(criado);
      notificarAtualizacaoFinanceira("recibo");
    } catch (
      error
    ) {
      mostrarErro(
        extrairErro(
          error,
          "Não foi possível criar o recibo.",
        ),
      );
    } finally {
      setSalvando(
        false,
      );
    }
  }

  async function confirmarEmissao(
    recibo:
      ReciboPagamento,
  ) {
    if (!podeGerenciar) {
      mostrarErro(
        "Seu perfil não emite recibos: emissão é operação financeira (ADMIN, RECEPCAO ou FINANCEIRO).",
      );
      return;
    }

    if (
      recibo.status !==
        "RASCUNHO"
    ) {
      mostrarErro(
        `Este recibo está ${recibo.status.toLowerCase()} e não pode ser emitido novamente.`,
      );
      return;
    }

    // Profissional do PDF é opcional (varredura 18): a escolha só
    // define quem assina; sem profissional/lista vazia o PDF sai
    // só com a clínica. Nunca bloqueia a emissão.
    const profissionalEscolhido =
      await escolherProfissionalPdfRecibo(usuario?.id);

    const confirmou = await confirmarInterno({
      titulo: "Emitir este recibo?",
      texto:
        "Após a emissão, não poderá ser editado.",
      confirmar: "Emitir e baixar PDF",
    });

    if (
      !confirmou
    ) {
      return;
    }

    try {
      setProcessandoId(
        recibo.id,
      );

      mostrarErro(
        "",
      );

      mostrarSucesso(
        "",
      );

      const resultado =
        await emitirRecibo(
          recibo.id,
        );

      substituirRecibo(
        resultado.recibo,
      );
      notificarAtualizacaoFinanceira("recibo");

      // Gera e baixa o PDF na mesma ação, nas duas áreas, com o
      // profissional escolhido (ou só com a clínica).
      setProfissionalPdf({
        reciboId: resultado.recibo.id,
        profissionalId: profissionalEscolhido,
      });
      setReciboParaBaixarPdf(resultado.recibo.id);

      mostrarSucesso(
        `Recibo ${resultado.recibo.numero || ""} emitido com sucesso (${nomesStatus[resultado.recibo.status]}${resultado.recibo.emitidoEm ? `, em ${new Date(resultado.recibo.emitidoEm).toLocaleString("pt-BR")}` : ""}). Gerando o PDF para download...`.replace("  ", " "),
      );
    } catch (
      error
    ) {
      mostrarErro(
        extrairErro(
          error,
          "Não foi possível emitir o recibo.",
        ),
      );
    } finally {
      setProcessandoId(
        "",
      );
    }
  }

  async function confirmarCancelamento(
    event:
      FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (
      !cancelando ||
      !podeGerenciar
    ) {
      return;
    }

    try {
      setProcessandoId(
        cancelando.id,
      );

      mostrarErro(
        "",
      );

      mostrarSucesso(
        "",
      );

      const atualizado =
        await cancelarRecibo(
          cancelando.id,
          motivoCancelamento,
        );

      substituirRecibo(
        atualizado,
      );
      notificarAtualizacaoFinanceira("cancelar-recibo");

      setCancelando(
        null,
      );

      setMotivoCancelamento(
        "",
      );

      mostrarSucesso(
        atualizado.numero
          ? `Recibo ${atualizado.numero} cancelado.`
          : "Rascunho cancelado.",
      );
    } catch (
      error
    ) {
      mostrarErro(
        extrairErro(
          error,
          "Não foi possível cancelar o recibo.",
        ),
      );
    } finally {
      setProcessandoId(
        "",
      );
    }
  }

  async function confirmarVinculoPosterior(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();
    if (!vinculando || !podeGerenciar) return;
    const vinculo = pagamentosVinculaveis.find(
      (item) => item.pagamento.id === vinculoPosteriorPagamentoId,
    );
    if (!vinculo) {
      mostrarErro("Selecione a parcela paga para vincular este recibo.");
      return;
    }
    const existente = reciboAtivoDoVinculo(
      vinculo.pagamento.id,
      vinculo.parcela.id,
    );
    if (existente && existente.id !== vinculando.id) {
      mostrarErro(
        `Esta parcela já tem o recibo ${existente.numero || "em rascunho"}. ` +
          "Nenhum vínculo foi feito para não duplicar; cancele o excedente antes de vincular outro.",
      );
      return;
    }
    try {
      setSalvandoVinculo(true);
      mostrarErro("");
      mostrarSucesso("");
      const atualizado = await vincularReciboAParcela(vinculando.id, {
        parcelaId: vinculo.parcela.id,
        contaReceberId: vinculo.conta.id,
        pagamentoReceberId: vinculo.pagamento.id,
      });
      substituirRecibo(atualizado);
      setVinculando(null);
      setVinculoPosteriorPagamentoId("");
      mostrarSucesso(
        `Recibo vinculado à parcela ${vinculo.parcela.numero} — forma de pagamento: ${rotuloFormaPagamento(atualizado)}. Nenhum recibo novo foi criado.`,
      );
    } catch (error) {
      mostrarErro(
        extrairErro(error, "Não foi possível vincular o recibo à parcela."),
      );
    } finally {
      setSalvandoVinculo(false);
    }
  }

  return (
    <section className="recibos-paciente">
      <header className="recibos-paciente__cabecalho">
        <div>
          <span className="recibos-paciente__eyebrow">
            RECIBOS DE PAGAMENTO
          </span>

          <h2>
            Recibos
          </h2>

        </div>

        <div className="recibos-paciente__acoes-cabecalho">
          <button
            type="button"
            className="recibos-botao recibos-botao--secundario"
            onClick={() =>
              void carregar()
            }
            disabled={
              carregando
            }
          >
            <FiRefreshCw />
            Atualizar
          </button>

          {podeGerenciar && (
            <button
              type="button"
              className="recibos-botao recibos-botao--primario"
              onClick={() => {
                setFormulario(
                  formularioInicial(),
                );

                mostrarErro(
                  "",
                );

                mostrarSucesso(
                  "",
                );

                setModalNovo(
                  true,
                );
              }}
            >
              <FiPlus />
              Novo recibo
            </button>
          )}
        </div>
      </header>

      {!podeGerenciar && (
        <div className="recibos-paciente__somente-leitura">
          Somente consulta.
        </div>
      )}

      <section className="recibos-resumo">
        <article>
          <span>
            Total no histórico
          </span>

          <strong>
            {resumo.total}
          </strong>
        </article>

        <article>
          <span>
            Recibos ativos
          </span>

          <strong>
            {resumo.ativos}
          </strong>
        </article>

        <article>
          <span>
            Emitidos / assinados
          </span>

          <strong>
            {resumo.emitidos}
          </strong>
        </article>

        <article>
          <span>
            Valor ativo
          </span>

          <strong>
            {formatarMoeda(
              resumo.valor,
            )}
          </strong>
        </article>
      </section>

      <section className="recibos-historico">
        <MensagemAcao
          erro={modalNovo || cancelando || vinculando ? "" : erro}
          sucesso={sucesso}
        />
        <div className="recibos-historico__titulo">
          <div>
            <span>
              HISTÓRICO
            </span>

            <h3>
              Recibos do paciente
            </h3>
          </div>

          <small>
            {recibos.length}
            {" "}
            registro
            {recibos.length === 1
              ? ""
              : "s"}
          </small>
        </div>

        {carregando ? (
          <div className="recibos-vazio">
            Carregando recibos...
          </div>
        ) : recibos.length === 0 ? (
          <div className="recibos-vazio">
            <FiFileText />

            <strong>
              Nenhum recibo emitido
            </strong>

            <p>
              Os recibos criados para este paciente aparecerão aqui.
            </p>
          </div>
        ) : (
          <div className="recibos-lista">
            {recibos.map(
              (
                recibo,
              ) => (
                <article
                  key={
                    recibo.id
                  }
                  className="recibo-card"
                >
                  <div className="recibo-card__numero">
                    <span>
                      {recibo.tipo ===
                      "PAGAMENTO"
                        ? "PAGAMENTO"
                        : "MANUAL"}
                    </span>

                    <strong>
                      {recibo.numero ||
                        "Aguardando emissão"}
                    </strong>
                  </div>

                  <div className="recibo-card__informacoes">
                    <div>
                      <small>
                        Data
                      </small>

                      <strong>
                        {formatarData(
                          recibo.dataPagamento,
                        )}
                      </strong>
                    </div>

                    <div>
                      <small>
                        Valor
                      </small>

                      <strong>
                        {formatarMoeda(
                          recibo.valor,
                        )}
                      </strong>
                    </div>

                    <div>
                      <small>
                        Forma
                      </small>

                      <strong>
                        {rotuloFormaPagamento(recibo)}
                      </strong>
                    </div>

                    <div className="recibo-card__referencia">
                      <small>
                        Referente a
                      </small>

                      <strong>
                        {recibo.referenteA}
                      </strong>
                    </div>
                  </div>

                  <div className="recibo-card__rodape">
                    <span
                      className={`recibos-status recibos-status--${recibo.status.toLowerCase()}`}
                    >
                      {nomesStatus[
                        recibo.status
                      ]}
                    </span>

                    <div className="recibo-card__acoes">
                    <ReciboDocumentoAcoes
                      recibo={recibo}
                      onAtualizado={substituirRecibo}
                      baixarPdfAoEmitir={reciboParaBaixarPdf === recibo.id}
                      profissionalIdInicial={
                        profissionalPdf?.reciboId === recibo.id
                          ? profissionalPdf.profissionalId || null
                          : undefined
                      }
                      onPdfProcessado={() => setReciboParaBaixarPdf("")}
                    />
                      <button
                        type="button"
                        className="recibos-acao"
                        onClick={() =>
                          setVisualizando(
                            recibo,
                          )
                        }
                      >
                        <FiEye />
                        Visualizar
                      </button>

                      {podeGerenciar &&
                        recibo.status !== "CANCELADO" &&
                        !recibo.parcelaReceberId &&
                        !recibo.pagamentoReceberId &&
                        !recibo.pagamentoReceber && (
                          <button
                            type="button"
                            className="recibos-acao"
                            onClick={() => {
                              mostrarErro("");
                              mostrarSucesso("");
                              setVinculoPosteriorPagamentoId("");
                              setVinculando(recibo);
                            }}
                          >
                            Vincular a parcela
                          </button>
                        )}

                      {podeGerenciar &&
                        recibo.status ===
                          "RASCUNHO" && (
                          <button
                            type="button"
                            className="recibos-acao recibos-acao--emitir"
                            disabled={
                              processandoId ===
                              recibo.id
                            }
                            onClick={() =>
                              void confirmarEmissao(
                                recibo,
                              )
                            }
                          >
                            <FiCheckCircle />
                            Emitir
                          </button>
                        )}

                      {podeGerenciar &&
                        recibo.status !==
                          "CANCELADO" && (
                          <button
                            type="button"
                            className="recibos-acao recibos-acao--cancelar"
                            disabled={
                              processandoId ===
                              recibo.id
                            }
                            onClick={() => {
                              setMotivoCancelamento(
                                "",
                              );

                              setCancelando(
                                recibo,
                              );
                            }}
                          >
                            <FiXCircle />
                            Cancelar
                          </button>
                        )}
                    </div>
                  </div>
                </article>
              ),
            )}
          </div>
        )}
      </section>

      {modalNovo && (
        <div
          className="recibos-modal"
          role="presentation"
        >
          <div
            className="recibos-modal__painel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="titulo-novo-recibo"
          >
            <header>
              <div>
                <span>
                  NOVO RECIBO
                </span>

                <h3
                  id="titulo-novo-recibo"
                >
                  Recibo manual
                </h3>

              </div>

              <button
                type="button"
                className="recibos-modal__fechar"
                aria-label="Fechar"
                onClick={() =>
                  setModalNovo(
                    false,
                  )
                }
              >
                <FiX />
              </button>
            </header>

            <form
              onSubmit={
                salvarNovoRecibo
              }
            >
              <MensagemAcao erro={erro} />
              <div className="recibos-form-grid">
                <label>
                  <span>
                    Valor
                  </span>

                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={
                      formulario.valor
                    }
                    onChange={(
                      event,
                    ) =>
                      setFormulario(
                        (
                          atual,
                        ) => ({
                          ...atual,
                          valor:
                            event
                              .target
                              .value,
                        }),
                      )
                    }
                    placeholder="0,00"
                  />
                </label>

                <label>
                  <span>
                    Data do pagamento
                  </span>

                  <input
                    type="date"
                    required
                    value={
                      formulario
                        .dataPagamento
                    }
                    onChange={(
                      event,
                    ) =>
                      setFormulario(
                        (
                          atual,
                        ) => ({
                          ...atual,
                          dataPagamento:
                            event
                              .target
                              .value,
                        }),
                      )
                    }
                  />
                </label>

                <label className="recibos-form-grid__completo">
                  <span>
                    Forma de pagamento
                  </span>

                  <select
                    required
                    value={
                      formulario
                        .formaPagamento
                    }
                    onChange={(
                      event,
                    ) =>
                      setFormulario(
                        (
                          atual,
                        ) => ({
                          ...atual,

                          formaPagamento:
                            event
                              .target
                              .value,
                        }),
                      )
                    }
                  >
                    <option value="">Selecione a forma cadastrada</option>
                    {opcoesFormaPagamento.map(
                      (
                        item,
                      ) => (
                        <option
                          key={`${item.valor}|${item.tipo}|${item.areaSistema ?? "AMBAS"}`}
                          value={
                            item.valor
                          }
                        >
                          {item.nome}
                        </option>
                      ),
                    )}
                  </select>
                  {opcoesFormaPagamento.length === 0 && <small>Nenhuma forma ativa cadastrada — cadastre em Formas de Pagamento.</small>}
                </label>

                <label className="recibos-form-grid__completo">
                  <span>Vincular a parcela paga (opcional)</span>
                  <select value={formulario.vinculoPagamentoId} onChange={(event) => selecionarVinculo(event.target.value)}>
                    <option value="">Sem vínculo — recibo manual avulso</option>
                    {pagamentosVinculaveis.map(({ conta, parcela, pagamento }) => {
                      const existente = reciboAtivoDoVinculo(pagamento.id, parcela.id);
                      return (
                        <option key={pagamento.id} value={pagamento.id}>
                          {tituloLegivel(conta.descricao, "Conta a receber")} — parcela {parcela.numero} — {formatarMoeda(pagamento.valor)} em {formatarData(pagamento.dataPagamento)}
                          {existente ? ` — já tem recibo ${existente.numero || "em rascunho"}` : ""}
                        </option>
                      );
                    })}
                  </select>
                </label>

                <label className="recibos-form-grid__completo">
                  <span>
                    Referente a
                  </span>

                  <input
                    type="text"
                    required
                    maxLength={
                      500
                    }
                    value={
                      formulario
                        .referenteA
                    }
                    onChange={(
                      event,
                    ) =>
                      setFormulario(
                        (
                          atual,
                        ) => ({
                          ...atual,

                          referenteA:
                            event
                              .target
                              .value,
                        }),
                      )
                    }
                    placeholder={exemploReferenteA}
                  />
                </label>

                <label className="recibos-form-grid__completo">
                  <span>
                    Observações
                  </span>

                  <textarea
                    rows={
                      3
                    }
                    maxLength={
                      2000
                    }
                    value={
                      formulario
                        .observacoes
                    }
                    onChange={(
                      event,
                    ) =>
                      setFormulario(
                        (
                          atual,
                        ) => ({
                          ...atual,

                          observacoes:
                            event
                              .target
                              .value,
                        }),
                      )
                    }
                    placeholder="Opcional"
                  />
                </label>
              </div>

              <footer>
                <button
                  type="button"
                  className="recibos-botao recibos-botao--secundario"
                  onClick={() =>
                    setModalNovo(
                      false,
                    )
                  }
                >
                  Cancelar
                </button>

                <button
                  type="submit"
                  className="recibos-botao recibos-botao--primario"
                  disabled={
                    salvando
                  }
                >
                  {salvando
                    ? "Salvando..."
                    : "Salvar rascunho"}
                </button>
              </footer>
            </form>
          </div>
        </div>
      )}

      {visualizando && (
        <div className="recibos-modal">
          <div
            className="recibos-modal__painel recibos-modal__painel--detalhes"
            role="dialog"
            aria-modal="true"
          >
            <header>
              <div>
                <span>
                  RECIBO
                </span>

                <h3>
                  {visualizando.numero ||
                    "Rascunho"}
                </h3>
              </div>

              <button
                type="button"
                className="recibos-modal__fechar"
                aria-label="Fechar"
                onClick={() =>
                  setVisualizando(
                    null,
                  )
                }
              >
                <FiX />
              </button>
            </header>

            <div className="recibos-detalhes">
              <div>
                <small>
                  Status
                </small>

                <strong>
                  {nomesStatus[
                    visualizando.status
                  ]}
                </strong>
              </div>

              <div>
                <small>
                  Valor
                </small>

                <strong>
                  {formatarMoeda(
                    visualizando.valor,
                  )}
                </strong>
              </div>

              <div>
                <small>
                  Data do pagamento
                </small>

                <strong>
                  {formatarData(
                    visualizando
                      .dataPagamento,
                  )}
                </strong>
              </div>

              <div>
                <small>
                  Forma de pagamento
                </small>

                <strong>
                  {rotuloFormaPagamento(visualizando)}
                </strong>
              </div>

              <div className="recibos-detalhes__completo">
                <small>
                  Referente a
                </small>

                <strong>
                  {visualizando
                    .referenteA}
                </strong>
              </div>

              {visualizando
                .observacoes && (
                <div className="recibos-detalhes__completo">
                  <small>
                    Observações
                  </small>

                  <p>
                    {visualizando
                      .observacoes}
                  </p>
                </div>
              )}

              <div>
                <small>
                  Origem
                </small>

                <strong>
                  {visualizando.tipo ===
                  "PAGAMENTO"
                    ? "Pagamento registrado"
                    : "Recibo manual"}
                </strong>
              </div>

              <div>
                <small>Vínculo</small>
                <strong>
                  {visualizando.parcelaReceberId ||
                  visualizando.pagamentoReceberId ||
                  visualizando.pagamentoReceber
                    ? "Vinculado a parcela paga"
                    : "Avulso (sem parcela vinculada)"}
                </strong>
              </div>

              <div>
                <small>
                  Criado por
                </small>

                <strong>
                  {visualizando
                    .criadoPor
                    ?.nome ||
                    "Não informado"}
                </strong>
              </div>

              {visualizando
                .emitidoEm && (
                <div>
                  <small>
                    Emitido em
                  </small>

                  <strong>
                    {formatarData(
                      visualizando
                        .emitidoEm,
                    )}
                  </strong>
                </div>
              )}

              {visualizando
                .canceladoEm && (
                <div>
                  <small>
                    Cancelado em
                  </small>

                  <strong>
                    {formatarData(
                      visualizando
                        .canceladoEm,
                    )}
                  </strong>
                </div>
              )}

              {visualizando
                .motivoCancelamento && (
                <div className="recibos-detalhes__completo recibos-detalhes__cancelamento">
                  <small>
                    Motivo do cancelamento
                  </small>

                  <p>
                    {visualizando
                      .motivoCancelamento}
                  </p>
                </div>
              )}
            </div>

            <footer>
              <button
                type="button"
                className="recibos-botao recibos-botao--secundario"
                onClick={() =>
                  setVisualizando(
                    null,
                  )
                }
              >
                Fechar
              </button>
            </footer>
          </div>
        </div>
      )}

      {vinculando && (
        <div className="recibos-modal">
          <div
            className="recibos-modal__painel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="titulo-vincular-recibo"
          >
            <header>
              <div>
                <span>VÍNCULO POSTERIOR</span>
                <h3 id="titulo-vincular-recibo">
                  Vincular recibo a parcela paga
                </h3>
              </div>
              <button
                type="button"
                className="recibos-modal__fechar"
                aria-label="Fechar"
                onClick={() => setVinculando(null)}
              >
                <FiX />
              </button>
            </header>
            <form onSubmit={confirmarVinculoPosterior}>
              <MensagemAcao erro={erro} />
              <div className="recibos-form-grid">
                <label className="recibos-form-grid__completo">
                  <span>Parcela paga</span>
                  <select
                    required
                    value={vinculoPosteriorPagamentoId}
                    onChange={(event) =>
                      setVinculoPosteriorPagamentoId(event.target.value)
                    }
                  >
                    <option value="">Selecione a parcela paga</option>
                    {pagamentosVinculaveis.map(({ conta, parcela, pagamento }) => {
                      const existente = reciboAtivoDoVinculo(
                        pagamento.id,
                        parcela.id,
                      );
                      const ocupado =
                        existente && existente.id !== vinculando.id;
                      return (
                        <option
                          key={pagamento.id}
                          value={pagamento.id}
                          disabled={Boolean(ocupado)}
                        >
                          {tituloLegivel(conta.descricao, "Conta a receber")} —
                          parcela {parcela.numero} —{" "}
                          {formatarMoeda(pagamento.valor)} em{" "}
                          {formatarData(pagamento.dataPagamento)} —{" "}
                          {rotuloFormaPagamento(pagamento)}
                          {ocupado
                            ? ` — já tem recibo ${existente.numero || "em rascunho"}`
                            : ""}
                        </option>
                      );
                    })}
                  </select>
                  {pagamentosVinculaveis.length === 0 && (
                    <small>
                      Nenhuma parcela paga deste paciente nesta área para
                      vincular.
                    </small>
                  )}
                </label>
              </div>
              <footer>
                <button
                  type="button"
                  className="recibos-botao recibos-botao--secundario"
                  onClick={() => setVinculando(null)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="recibos-botao recibos-botao--primario"
                  disabled={salvandoVinculo || !vinculoPosteriorPagamentoId}
                >
                  {salvandoVinculo ? "Vinculando..." : "Vincular recibo"}
                </button>
              </footer>
            </form>
          </div>
        </div>
      )}

      {cancelando && (
        <div className="recibos-modal">
          <div
            className="recibos-modal__painel"
            role="dialog"
            aria-modal="true"
          >
            <header>
              <div>
                <span>
                  CANCELAMENTO
                </span>

                <h3>
                  Cancelar recibo
                </h3>

                <p>
                  O histórico será preservado. Informe o motivo.
                </p>
              </div>

              <button
                type="button"
                className="recibos-modal__fechar"
                aria-label="Fechar"
                onClick={() =>
                  setCancelando(
                    null,
                  )
                }
              >
                <FiX />
              </button>
            </header>

            <form
              onSubmit={
                confirmarCancelamento
              }
            >
              <MensagemAcao erro={erro} />
              <label className="recibos-cancelamento-campo">
                <span>
                  Motivo do cancelamento
                </span>

                <textarea
                  rows={
                    4
                  }
                  required
                  maxLength={
                    1000
                  }
                  value={
                    motivoCancelamento
                  }
                  onChange={(
                    event,
                  ) =>
                    setMotivoCancelamento(
                      event.target
                        .value,
                    )
                  }
                  placeholder="Informe o motivo do cancelamento"
                />
              </label>

              <footer>
                <button
                  type="button"
                  className="recibos-botao recibos-botao--secundario"
                  onClick={() =>
                    setCancelando(
                      null,
                    )
                  }
                >
                  Voltar
                </button>

                <button
                  type="submit"
                  className="recibos-botao recibos-botao--perigo"
                  disabled={
                    processandoId ===
                    cancelando.id
                  }
                >
                  <FiXCircle />

                  {processandoId ===
                  cancelando.id
                    ? "Cancelando..."
                    : "Confirmar cancelamento"}
                </button>
              </footer>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}

export default RecibosPaciente;
