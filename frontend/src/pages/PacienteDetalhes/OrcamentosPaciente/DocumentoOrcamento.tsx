import { forwardRef } from "react";

import {
  useAuth,
} from "../../../contexts/AuthContext";

import {
  identidadeClinicaExibicao,
} from "../../../services/tenant-contexto";

import {
  iniciaisClinica,
  subtituloAreaClinica,
} from "../../../utils/identidade-clinica";

import type { Paciente } from "../../../types/paciente";

import type {
  Orcamento,
  OrcamentoPontoFormData,
  StatusOrcamento,
  VistaMapaAplicacao,
} from "../../../types/orcamento";

import MapaFacial from "./MapaFacial";

interface DocumentoOrcamentoProps {
  paciente: Paciente;
  orcamento: Orcamento;
}

const nomesStatus: Record<StatusOrcamento, string> = {
  RASCUNHO: "Rascunho",
  ENVIADO: "Enviado",
  APROVADO: "Aprovado",
  RECUSADO: "Recusado",
  CANCELADO: "Cancelado",
  CONCLUIDO: "Concluído",
};

const nomesVistas: Record<VistaMapaAplicacao, string> = {
  FRONTAL: "Vista frontal",
  PERFIL_ESQUERDO: "Perfil esquerdo",
  PERFIL_DIREITO: "Perfil direito",
};

function formatarData(data: string | null) {
  if (!data) {
    return "Não informada";
  }

  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "UTC",
  }).format(new Date(data));
}

function numeroSeguro(valor: unknown) {
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : 0;
}

function formatarMoeda(valor: number) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(numeroSeguro(valor));
}

function formatarQuantidade(valor: number) {
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(numeroSeguro(valor));
}

function converterPontos(
  orcamento: Orcamento,
): OrcamentoPontoFormData[] {
  return orcamento.pontosAplicacao.map((ponto) => ({
    localId: ponto.id,

    numero: ponto.numero,
    vista: ponto.vista,

    posicaoX: ponto.posicaoX,
    posicaoY: ponto.posicaoY,

    regiao: ponto.regiao ?? "",
    produto: ponto.produto,
    marca: ponto.marca ?? "",

    quantidade: String(ponto.quantidade),
    unidade: ponto.unidade,

    lote: ponto.lote ?? "",
    observacao: ponto.observacao ?? "",

    cor: ponto.cor,
  }));
}

const DocumentoOrcamento = forwardRef<
  HTMLDivElement,
  DocumentoOrcamentoProps
>(function DocumentoOrcamento(
  {
    paciente,
    orcamento,
  },
  ref,
) {
  const {
    contextoTenant,
    areaAtiva,
  } =
    useAuth();

  // Cabeçalho pela identidade cadastrada da clínica (varredura 8):
  // nome real, iniciais do nome, subtítulo da área do orçamento e
  // endereço só quando cadastrado — nada da clínica original fixo.
  const identidadeClinica =
    identidadeClinicaExibicao(contextoTenant);
  const nomeClinica = identidadeClinica.nome;
  const subtituloArea = subtituloAreaClinica(
    orcamento.areaSistema || areaAtiva,
  );

  // Mapa de aplicação é só da Harmonização (e só com pontos): no
  // orçamento odontológico ele não aparece nem no documento/PDF.
  const mostrarMapa =
    (orcamento.areaSistema || areaAtiva) !== "ODONTOLOGIA" &&
    (orcamento.pontosAplicacao?.length ?? 0) > 0;
  const pontos = mostrarMapa ? converterPontos(orcamento) : [];
  const parcelasSeguras =
    Math.max(1, Math.trunc(numeroSeguro(orcamento.parcelas)) || 1);
  const totalSeguro = numeroSeguro(orcamento.total);
  const valorParcelaSeguro =
    numeroSeguro(orcamento.valorParcela) || totalSeguro / parcelasSeguras;
  const subtotalSeguro =
    numeroSeguro(orcamento.subtotal) ||
    Math.max(
      0,
      totalSeguro +
        numeroSeguro(orcamento.desconto) -
        numeroSeguro(orcamento.acrescimo),
    );

  const todasAsVistas: VistaMapaAplicacao[] = [
    "FRONTAL",
    "PERFIL_ESQUERDO",
    "PERFIL_DIREITO",
  ];

  const vistasComMarcadores = todasAsVistas.filter((vista) =>
    pontos.some((ponto) => ponto.vista === vista),
  );

  const vistasParaExibir: VistaMapaAplicacao[] =
    vistasComMarcadores.length > 0
      ? vistasComMarcadores
      : ["FRONTAL"];

  const multiplasVistas = vistasParaExibir.length > 1;

  const classeQuantidadePontos =
    pontos.length > 12
      ? "very-many-points"
      : pontos.length > 8
        ? "many-points"
        : "";

  return (
    <div
      ref={ref}
      className="budget-document"
    >
      <header className="budget-document-header">
        <div className="budget-brand">
          <div className="budget-brand-symbol">
            {iniciaisClinica(nomeClinica)}
          </div>

          <div>
            {subtituloArea && (
              <span>
                {subtituloArea.toUpperCase()}
              </span>
            )}

            <h1>
              {nomeClinica}
            </h1>

            {identidadeClinica.linhaContato && (
              <p>
                {identidadeClinica.linhaContato}
              </p>
            )}
          </div>
        </div>

        <div className="budget-document-number">
          <span>
            ORÇAMENTO
          </span>

          <strong>
            #
            {orcamento.id
              .slice(-8)
              .toUpperCase()}
          </strong>

          <small>
            {nomesStatus[orcamento.status]}
          </small>
        </div>
      </header>

      <section className="budget-document-title">
        <div>
          <span>
            PLANEJAMENTO PERSONALIZADO
          </span>

          <h2>
            {orcamento.titulo ||
              "Orçamento de tratamento"}
          </h2>
        </div>

        <div>
          <span>
            Data
          </span>

          <strong>
            {formatarData(orcamento.data)}
          </strong>
        </div>
      </section>

      <section className="budget-patient-section">
        <h3>
          Dados do paciente
        </h3>

        <div className="budget-patient-grid">
          <div>
            <span>
              Nome
            </span>

            <strong>
              {paciente.nome ||
                "Não informado"}
            </strong>
          </div>

          <div>
            <span>
              CPF
            </span>

            <strong>
              {paciente.cpf ||
                "Não informado"}
            </strong>
          </div>

          <div>
            <span>
              Telefone
            </span>

            <strong>
              {paciente.whatsapp ||
                paciente.telefone ||
                "Não informado"}
            </strong>
          </div>

          <div>
            <span>
              Email
            </span>

            <strong>
              {paciente.email ||
                "Não informado"}
            </strong>
          </div>

          <div>
            <span>
              Validade
            </span>

            <strong>
              {formatarData(
                orcamento.validade,
              )}
            </strong>
          </div>

          <div>
            <span>
              Forma de pagamento
            </span>

            <strong>
              {orcamento.formaPagamento ||
                "Não informada"}
            </strong>
          </div>
        </div>
      </section>

      <section className="budget-items-section">
        <h3>
          Procedimentos planejados
        </h3>

        <div className="budget-items-financial-layout">
          <div className="budget-items-table-wrapper">
            <table className="budget-items-table">
              <colgroup>
                <col
                  style={{
                    width: "48%",
                  }}
                />

                <col
                  style={{
                    width: "14%",
                  }}
                />

                <col
                  style={{
                    width: "19%",
                  }}
                />

                <col
                  style={{
                    width: "19%",
                  }}
                />
              </colgroup>

              <thead>
                <tr>
                  <th>
                    Procedimento
                  </th>

                  <th>
                    Quantidade
                  </th>

                  <th>
                    Valor unitário
                  </th>

                  <th>
                    Total
                  </th>
                </tr>
              </thead>

              <tbody>
                {orcamento.itens.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong>
                        {item.procedimento}
                      </strong>

                      {item.descricao && (
                        <small>
                          {item.descricao}
                        </small>
                      )}
                    </td>

                    <td>
                      {formatarQuantidade(
                        item.quantidade,
                      )}
                    </td>

                    <td>
                      {formatarMoeda(
                        item.valorUnitario,
                      )}
                    </td>

                    <td>
                      {formatarMoeda(
                        numeroSeguro(item.quantidade) *
                          numeroSeguro(item.valorUnitario),
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="budget-totals">
            <div>
              <span>
                Subtotal
              </span>

              <strong>
                {formatarMoeda(subtotalSeguro)}
              </strong>
            </div>

            <div>
              <span>
                Desconto
              </span>

              <strong>
                -{" "}
                {formatarMoeda(
                  orcamento.desconto,
                )}
              </strong>
            </div>

            <div>
              <span>
                Acréscimo
              </span>

              <strong>
                +{" "}
                {formatarMoeda(
                  orcamento.acrescimo,
                )}
              </strong>
            </div>

            <div className="budget-total-highlight">
              <span>
                Valor total
              </span>

              <strong>
                {formatarMoeda(totalSeguro)}
              </strong>
            </div>

            <div>
              <span>
                Condição de pagamento
              </span>

              <strong>
                {parcelasSeguras}x de{" "}
                {formatarMoeda(valorParcelaSeguro)}
              </strong>
            </div>
          </div>
        </div>
      </section>

      {mostrarMapa && (
      <section
        className={[
          "budget-map-section",
          "budget-map-section-centered",

          multiplasVistas
            ? "multiple-views"
            : "single-view",

          classeQuantidadePontos,
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <div className="budget-map-centered">
          {vistasParaExibir.map((vista) => (
            <div
              className="budget-map-view"
              key={vista}
            >
              {multiplasVistas && (
                <h4>
                  {nomesVistas[vista]}
                </h4>
              )}

              <MapaFacial
                vista={vista}
                pontos={pontos}
                somenteLeitura
              />
            </div>
          ))}
        </div>

        {pontos.length > 0 && (
          <div className="budget-point-legend">
            <h4>
              Legenda dos pontos de aplicação
            </h4>

            <table>
              <colgroup>
                <col
                  style={{
                    width: "12%",
                  }}
                />

                <col
                  style={{
                    width: "28%",
                  }}
                />

                <col
                  style={{
                    width: "38%",
                  }}
                />

                <col
                  style={{
                    width: "22%",
                  }}
                />
              </colgroup>

              <thead>
                <tr>
                  <th>
                    Ponto
                  </th>

                  <th>
                    Região
                  </th>

                  <th>
                    Produto
                  </th>

                  <th>
                    Quantidade
                  </th>
                </tr>
              </thead>

              <tbody>
                {[...pontos]
                  .sort(
                    (
                      pontoA,
                      pontoB,
                    ) =>
                      pontoA.numero -
                      pontoB.numero,
                  )
                  .map((ponto) => (
                    <tr
                      key={ponto.localId}
                    >
                      <td>
                        <span
                          className="budget-point-number"
                          style={{
                            backgroundColor:
                              ponto.cor,
                          }}
                        >
                          {ponto.numero}
                        </span>
                      </td>

                      <td>
                        {ponto.regiao ||
                          "Não informada"}
                      </td>

                      <td>
                        <strong>
                          {ponto.produto}
                        </strong>

                        {ponto.observacao && (
                          <small>
                            {ponto.observacao}
                          </small>
                        )}
                      </td>

                      <td>
                        {formatarQuantidade(
                          Number(
                            ponto.quantidade,
                          ),
                        )}{" "}
                        {ponto.unidade}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      )}

      {orcamento.observacoes && (
        <section className="budget-observations">
          <h3>
            Observações
          </h3>

          <p>
            {orcamento.observacoes}
          </p>
        </section>
      )}

      <section className="budget-signatures">
        <div>
          <span />

          <strong>
            Paciente
          </strong>

          <small>
            {paciente.nome ||
              "Assinatura"}
          </small>
        </div>

        <div>
          <span />

          <strong>
            Profissional responsável
          </strong>

          <small>
            Assinatura
          </small>
        </div>
      </section>

      <footer className="budget-document-footer">
        <p>
          Este documento representa uma
          estimativa de tratamento. O
          planejamento definitivo depende
          de avaliação clínica.
        </p>

        <strong>
          {nomeClinica}
        </strong>
      </footer>
    </div>
  );
});

DocumentoOrcamento.displayName =
  "DocumentoOrcamento";

export default DocumentoOrcamento;