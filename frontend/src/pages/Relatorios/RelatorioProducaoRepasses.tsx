import type {
  RelatorioProducaoRepasses,
} from "../../types/relatorios-gerenciais";
import { nomeStatusRepasse } from "../../utils/status-repasse";

interface Props {
  dados: RelatorioProducaoRepasses;
}

function moeda(valor: number) {
  return new Intl.NumberFormat(
    "pt-BR",
    {
      style:
        "currency",

      currency:
        "BRL",
    },
  ).format(
    valor || 0,
  );
}

function numero(valor: number) {
  return new Intl.NumberFormat(
    "pt-BR",
  ).format(
    valor || 0,
  );
}

function data(valor: string | null | undefined) {
  if (!valor) {
    return "--";
  }

  const dataConvertida = new Date(valor);

  if (Number.isNaN(dataConvertida.getTime())) {
    return "--";
  }

  return new Intl.DateTimeFormat(
    "pt-BR",
  ).format(dataConvertida);
}

function status(valor: string | null | undefined) {
  return nomeStatusRepasse(valor);
}

export default function RelatorioProducaoRepasses({
  dados,
}: Props) {
  const statusLista = [
    [
      "PREVISTO",
      "Previsto",
    ],
    [
      "LIBERADO",
      "Liberado",
    ],
    [
      "EM_FECHAMENTO",
      "Em fechamento",
    ],
    [
      "PAGO",
      "Pago",
    ],
    [
      "COMPENSADO",
      "Compensado",
    ],
    [
      "CORTESIA",
      "Cortesia",
    ],
    [
      "CANCELADO",
      "Cancelado",
    ],
  ] as const;

  return (
    <div className="management-report-detail-grid">
      <article className="management-report-card">
        <div className="management-report-card-header">
          <div>
            <span>
              Produção profissional
            </span>

            <h2>
              Resumo de produção e repasses
            </h2>
          </div>

          <strong className="management-report-count">
            {numero(
              dados.resumo.quantidade,
            )}
          </strong>
        </div>

        <div className="management-report-kpi-grid">
          <div>
            <span>
              Produção cobrada
            </span>
            <strong>
              {moeda(
                dados.resumo.valorCobrado,
              )}
            </strong>
          </div>

          <div>
            <span>
              Repasse bruto
            </span>
            <strong>
              {moeda(
                dados.resumo.valorRepasse,
              )}
            </strong>
          </div>

          <div>
            <span>
              Custos profissionais
            </span>
            <strong>
              {moeda(
                dados.resumo.valorCustosProfissionais,
              )}
            </strong>
          </div>

          <div>
            <span>
              Repasse líquido
            </span>
            <strong>
              {moeda(
                dados.resumo.valorRepasseLiquido,
              )}
            </strong>
          </div>

          <div>
            <span>
              Já pago
            </span>
            <strong>
              {moeda(
                dados.resumo.valorPago,
              )}
            </strong>
          </div>

          <div>
            <span>
              Pendente
            </span>
            <strong>
              {moeda(
                dados.resumo.valorPendente,
              )}
            </strong>
          </div>

          <div>
            <span>
              Compensado
            </span>
            <strong>
              {moeda(
                dados.resumo.valorCompensado,
              )}
            </strong>
          </div>

          <div>
            <span>
              Canceladas (fora dos totais)
            </span>
            <strong>
              {moeda(
                dados.resumo.cancelados?.valorRepasseLiquido || 0,
              )}
            </strong>
            <small>
              {numero(dados.resumo.cancelados?.quantidade || 0)} produção(ões)
              cancelada(s)
            </small>
          </div>

          <div>
            <span>
              Cortesias (sem repasse)
            </span>
            <strong>
              {moeda(
                dados.resumo.cortesias?.valorCobrado || 0,
              )}
            </strong>
            <small>
              {numero(dados.resumo.cortesias?.quantidade || 0)} produção(ões)
              em cortesia
            </small>
          </div>

          <div>
            <span>
              Saldo após repasse líquido
            </span>
            <strong>
              {moeda(
                dados.resumo.saldoClinicaAposRepasseLiquido,
              )}
            </strong>
          </div>
        </div>

      </article>

      <article className="management-report-card">
        <div className="management-report-card-header">
          <div>
            <span>
              Situação
            </span>

            <h2>
              Produções por status
            </h2>
          </div>
        </div>

        <div className="management-report-table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Status</th>
                <th>Qtd.</th>
                <th>Repasse bruto</th>
                <th>Custos</th>
                <th>Líquido</th>
              </tr>
            </thead>

            <tbody>
              {statusLista.map(
                ([
                  chave,
                  titulo,
                ]) => {
                  const item = dados.porStatus?.[chave] ?? {
                    quantidade: 0,
                    valorCobrado: 0,
                    valorBaseRepasse: 0,
                    valorRepasse: 0,
                    valorCustosProfissionais: 0,
                    valorRepasseLiquido: 0,
                  };

                  return (
                    <tr key={chave}>
                      <td>
                        <strong>
                          {titulo}
                        </strong>
                      </td>

                      <td>
                        {numero(
                          item.quantidade,
                        )}
                      </td>

                      <td>
                        {moeda(
                          item.valorRepasse,
                        )}
                      </td>

                      <td>
                        {moeda(
                          item.valorCustosProfissionais,
                        )}
                      </td>

                      <td>
                        {moeda(
                          item.valorRepasseLiquido,
                        )}
                      </td>
                    </tr>
                  );
                },
              )}
            </tbody>
          </table>
        </div>
      </article>

      <article className="management-report-card">
        <div className="management-report-card-header">
          <div>
            <span>
              Equipe clínica
            </span>

            <h2>
              Produção por profissional
            </h2>
          </div>
        </div>

        <div className="management-report-table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Profissional</th>
                <th>Produções</th>
                <th>Produção</th>
                <th>Repasse bruto</th>
                <th>Custos</th>
                <th>Repasse líquido</th>
              </tr>
            </thead>

            <tbody>
              {(dados.porProfissional ?? []).map(
                (item) => (
                  <tr
                    key={
                      item.profissionalId
                    }
                  >
                    <td>
                      <strong>
                        {item.profissionalNome}
                      </strong>
                    </td>

                    <td>
                      {numero(
                        item.quantidade,
                      )}
                    </td>

                    <td>
                      {moeda(
                        item.valorCobrado,
                      )}
                    </td>

                    <td>
                      {moeda(
                        item.valorRepasse,
                      )}
                    </td>

                    <td>
                      {moeda(
                        item.valorCustosProfissionais,
                      )}
                    </td>

                    <td>
                      {moeda(
                        item.valorRepasseLiquido,
                      )}
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      </article>

      <article className="management-report-card">
        <div className="management-report-card-header">
          <div>
            <span>
              Procedimentos
            </span>

            <h2>
              Produção por procedimento
            </h2>
          </div>
        </div>

        <div className="management-report-table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Procedimento</th>
                <th>Qtd.</th>
                <th>Produção</th>
                <th>Repasse</th>
                <th>Custos</th>
                <th>Líquido</th>
              </tr>
            </thead>

            <tbody>
              {(dados.porProcedimento ?? []).map(
                (item) => (
                  <tr
                    key={
                      item.procedimentoId ||
                      item.procedimentoNome
                    }
                  >
                    <td>
                      <strong>
                        {item.procedimentoNome}
                      </strong>
                    </td>

                    <td>
                      {numero(
                        item.quantidade,
                      )}
                    </td>

                    <td>
                      {moeda(
                        item.valorCobrado,
                      )}
                    </td>

                    <td>
                      {moeda(
                        item.valorRepasse,
                      )}
                    </td>

                    <td>
                      {moeda(
                        item.valorCustosProfissionais,
                      )}
                    </td>

                    <td>
                      {moeda(
                        item.valorRepasseLiquido,
                      )}
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      </article>

      <article className="management-report-card">
        <div className="management-report-card-header">
          <div>
            <span>
              Histórico financeiro
            </span>

            <h2>
              Fechamentos de repasse
            </h2>
          </div>

          <strong className="management-report-count">
            {numero(
              dados.fechamentos?.total ?? 0,
            )}
          </strong>
        </div>

        <p className="management-report-observation">
          {dados.fechamentos?.observacao}
        </p>

        <div className="management-report-table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Nº</th>
                <th>Profissional</th>
                <th>Período</th>
                <th>Status</th>
                <th>Líquido período</th>
                <th>Saldo anterior</th>
                <th>Valor a pagar</th>
                <th>Saldo transportado</th>
              </tr>
            </thead>

            <tbody>
              {(dados.fechamentos?.itens ?? []).map(
                (item) => (
                  <tr
                    key={
                      item.id
                    }
                  >
                    <td>
                      #{item.numero}
                    </td>

                    <td>
                      <strong>
                        {item.profissionalNome}
                      </strong>
                    </td>

                    <td>
                      {data(
                        item.periodoInicio,
                      )}
                      {" — "}
                      {data(
                        item.periodoFim,
                      )}
                    </td>

                    <td>
                      {status(
                        item.status,
                      )}
                    </td>

                    <td>
                      {moeda(
                        item.valorLiquidoPeriodo,
                      )}
                    </td>

                    <td>
                      {moeda(
                        item.saldoAnterior,
                      )}
                    </td>

                    <td>
                      {moeda(
                        item.valorPagar,
                      )}
                    </td>

                    <td>
                      {moeda(
                        item.saldoTransportado,
                      )}
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      </article>

      <article className="management-report-card">
        <div className="management-report-card-header">
          <div>
            <span>
              Detalhamento
            </span>

            <h2>
              Produções clínicas
            </h2>
          </div>
        </div>

        <div className="management-report-table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Data</th>
                <th>Paciente</th>
                <th>Profissional</th>
                <th>Procedimento</th>
                <th>Status</th>
                <th>Produção</th>
                <th>Repasse</th>
                <th>Custos</th>
                <th>Líquido</th>
              </tr>
            </thead>

            <tbody>
              {(dados.producoes ?? []).map(
                (item) => (
                  <tr
                    key={
                      item.id
                    }
                  >
                    <td>
                      {data(
                        item.produzidoEm,
                      )}
                    </td>

                    <td>
                      {item.pacienteNome}
                    </td>

                    <td>
                      {item.profissionalNome}
                    </td>

                    <td>
                      {item.procedimentoNome}
                    </td>

                    <td>
                      {status(
                        item.statusRepasse,
                      )}
                    </td>

                    <td>
                      {moeda(
                        item.valorCobrado,
                      )}
                    </td>

                    <td>
                      {moeda(
                        item.valorRepasse,
                      )}
                    </td>

                    <td>
                      {moeda(
                        item.valorCustosProfissionais,
                      )}
                    </td>

                    <td>
                      {moeda(
                        item.valorRepasseLiquido,
                      )}
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      </article>
    </div>
  );
}
