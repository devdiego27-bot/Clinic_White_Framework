import {
  Fragment,
  useEffect,
  useRef,
  useState,
} from "react";

import api from "../../services/api";

import {
  extrairErroMeta,
  textoErroMeta,
} from "./configuracao-meta";

import {
  STATUS_LEAD,
  extrairPacientes,
  formatarCentavos,
  linkWhatsApp,
  rotuloStatusLead,
} from "./marketing-fase2";

import type {
  CatalogoFiltro,
  LeadMarketing,
  PacienteOpcaoMarketing,
  RespostaFunil,
  RespostaLeads,
} from "./marketing-fase2";

// Abas Leads e Funil (fase 2). Só é montado com permissão de
// leads; sem ela a aba nem aparece e nenhuma chamada sai daqui.
// WhatsApp é manual (wa.me), sem automação. Dinheiro só com
// permissão de investimento e valor não-null: senão "—".

interface Props {
  modo: "LEADS" | "FUNIL";
  inicio: string;
  fim: string;
  catalogo: CatalogoFiltro;
  campanhaMetaId: string;
  mostrarInvestimento: boolean;
}

function dataHoraCurta(valor?: string | null) {
  if (!valor) return "—";
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(data);
}

function dataCurta(valor?: string | null) {
  if (!valor) return "—";
  const data = new Date(`${valor.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(data.getTime())) return "—";
  return new Intl.DateTimeFormat("pt-BR").format(data);
}

function inteiroOuTraco(valor?: number | null) {
  if (valor === null || valor === undefined) return "—";
  return new Intl.NumberFormat("pt-BR", {
    maximumFractionDigits: 0,
  }).format(Number(valor));
}

function percentualOuTraco(valor?: number | null) {
  if (valor === null || valor === undefined) return "—";
  const texto = new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(Number(valor));
  return `${texto}%`;
}

export default function LeadsFunil({
  modo,
  inicio,
  fim,
  catalogo,
  campanhaMetaId,
  mostrarInvestimento,
}: Props) {
  const [leads, setLeads] = useState<LeadMarketing[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [formulario, setFormulario] =
    useState<RespostaLeads["leadsFormulario"]>(null);
  const [funil, setFunil] = useState<RespostaFunil | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [busca, setBusca] = useState("");
  const [statusFiltro, setStatusFiltro] = useState("");
  const [salvandoId, setSalvandoId] = useState("");
  const [vinculandoId, setVinculandoId] = useState("");
  const [buscaPaciente, setBuscaPaciente] = useState("");
  const [pacientes, setPacientes] =
    useState<PacienteOpcaoMarketing[]>([]);
  const [buscandoPacientes, setBuscandoPacientes] =
    useState(false);
  const sequencia = useRef(0);
  const sequenciaPaciente = useRef(0);

  useEffect(() => {
    const atual = ++sequencia.current;
    const timer = window.setTimeout(async () => {
      try {
        setCarregando(true);
        setErro("");
        if (modo === "LEADS") {
          const params: Record<string, string> = { inicio, fim };
          if (statusFiltro) params.status = statusFiltro;
          if (busca.trim()) params.busca = busca.trim();
          if (campanhaMetaId) {
            params.campanhaMetaId = campanhaMetaId;
          }
          const resposta = await api.get("/marketing/leads", {
            params,
          });
          if (atual !== sequencia.current) return;
          const dados = resposta.data as RespostaLeads;
          setLeads(dados.leads || []);
          setTotal(
            dados.total ?? (dados.leads ? dados.leads.length : null),
          );
          setFormulario(dados.leadsFormulario || null);
        } else {
          const resposta = await api.get("/marketing/funil", {
            params: { inicio, fim, catalogo },
          });
          if (atual !== sequencia.current) return;
          setFunil(resposta.data as RespostaFunil);
        }
      } catch (error: any) {
        if (atual !== sequencia.current) return;
        setErro(
          textoErroMeta(
            extrairErroMeta(
              error,
              modo === "LEADS"
                ? "Não foi possível carregar os leads."
                : "Não foi possível carregar o funil.",
            ),
          ),
        );
      } finally {
        if (atual === sequencia.current) setCarregando(false);
      }
    }, 200);
    return () => window.clearTimeout(timer);
  }, [modo, inicio, fim, catalogo, campanhaMetaId, statusFiltro, busca]);

  async function atualizarLead(
    lead: LeadMarketing,
    dados: Record<string, unknown>,
    aplicar: (atual: LeadMarketing) => LeadMarketing,
  ) {
    try {
      setSalvandoId(lead.id);
      setErro("");
      await api.patch(`/marketing/leads/${encodeURIComponent(lead.id)}`, dados);
      setLeads((lista) =>
        lista.map((item) => (item.id === lead.id ? aplicar(item) : item)),
      );
    } catch (error: any) {
      setErro(
        textoErroMeta(
          extrairErroMeta(error, "Não foi possível salvar o lead."),
        ),
      );
    } finally {
      setSalvandoId("");
    }
  }

  function buscarPacientes(texto: string) {
    setBuscaPaciente(texto);
    const atual = ++sequenciaPaciente.current;
    if (!texto.trim()) {
      setPacientes([]);
      setBuscandoPacientes(false);
      return;
    }
    setBuscandoPacientes(true);
    window.setTimeout(async () => {
      try {
        const resposta = await api.get("/pacientes", {
          params: { pesquisa: texto.trim() },
        });
        if (atual !== sequenciaPaciente.current) return;
        setPacientes(extrairPacientes(resposta.data).slice(0, 8));
      } catch {
        if (atual !== sequenciaPaciente.current) return;
        setPacientes([]);
      } finally {
        if (atual === sequenciaPaciente.current) {
          setBuscandoPacientes(false);
        }
      }
    }, 250);
  }

  if (modo === "FUNIL") {
    const etapas = funil?.etapas || [];
    const maior = Math.max(
      ...etapas.map((etapa) => Number(etapa.quantidade || 0)),
      1,
    );
    return (
      <section className="marketing-panel marketing-fase2-panel">
        <div className="marketing-table-toolbar marketing-fase2-toolbar">
          <div>
            <span className="marketing-eyebrow">Leads</span>
            <h2>Funil</h2>
          </div>
          <span className="marketing-badge">
            Atribuição: {inteiroOuTraco(funil?.atribuicaoDias ?? 30)} dias
          </span>
        </div>

        {erro && (
          <div role="alert" className="marketing-error marketing-fase2-alert">
            {erro}
          </div>
        )}

        {carregando && !funil ? (
          <div className="marketing-loading">Carregando funil...</div>
        ) : (
          <>
            <div className="marketing-funil-resumo">
              <article className="marketing-kpi">
                <span>Investimento</span>
                <strong>
                  {mostrarInvestimento
                    ? formatarCentavos(funil?.investimentoCentavos)
                    : "—"}
                </strong>
              </article>
              <article className="marketing-kpi">
                <span>Receita recebida</span>
                <strong>
                  {mostrarInvestimento
                    ? formatarCentavos(funil?.receitaRecebidaCentavos)
                    : "—"}
                </strong>
              </article>
            </div>

            {etapas.length === 0 ? (
              <div className="marketing-empty">
                Nenhum lead no período.
              </div>
            ) : (
              <ol className="marketing-funil-etapas">
                {etapas.map((etapa) => (
                  <li key={etapa.chave}>
                    <div className="marketing-funil-linha">
                      <strong>{etapa.rotulo}</strong>
                      <span>{inteiroOuTraco(etapa.quantidade)}</span>
                      <span>
                        {percentualOuTraco(etapa.conversaoPercentual)}
                      </span>
                      <span>
                        {mostrarInvestimento
                          ? formatarCentavos(etapa.custoCentavos)
                          : "—"}
                      </span>
                    </div>
                    <div
                      className="marketing-funil-barra"
                      aria-hidden="true"
                    >
                      <i
                        style={{
                          width: `${Math.min(
                            100,
                            (Number(etapa.quantidade || 0) / maior) * 100,
                          )}%`,
                        }}
                      />
                    </div>
                    <div className="marketing-funil-rotulos" aria-hidden="true">
                      <span>Quantidade</span>
                      <span>Conversão</span>
                      <span>Custo</span>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </>
        )}
      </section>
    );
  }

  return (
    <section className="marketing-panel marketing-table-panel">
      <div className="marketing-table-toolbar marketing-fase2-toolbar">
        <div>
          <span className="marketing-eyebrow">Leads</span>
          <h2>Leads{total !== null ? ` (${inteiroOuTraco(total)})` : ""}</h2>
        </div>
        <div className="marketing-leads-filtros">
          <input
            type="search"
            placeholder="Buscar nome, telefone..."
            value={busca}
            onChange={(event) => setBusca(event.target.value)}
            aria-label="Buscar lead"
          />
          <select
            value={statusFiltro}
            onChange={(event) => setStatusFiltro(event.target.value)}
            aria-label="Status do lead"
          >
            <option value="">Todos os status</option>
            {STATUS_LEAD.map((status) => (
              <option key={status.valor} value={status.valor}>
                {status.rotulo}
              </option>
            ))}
          </select>
        </div>
      </div>

      {formulario && formulario.disponivel === false && (
        <div role="alert" className="marketing-error marketing-fase2-alert">
          Leads de formulário indisponíveis
          {formulario.motivo ? `: ${formulario.motivo}` : ""}
        </div>
      )}

      {erro && (
        <div role="alert" className="marketing-error marketing-fase2-alert">
          {erro}
        </div>
      )}

      {carregando && leads.length === 0 ? (
        <div className="marketing-loading">Carregando leads...</div>
      ) : leads.length === 0 ? (
        <div className="marketing-empty marketing-fase2-vazio">
          Nenhum lead no período.
        </div>
      ) : (
        <div className="marketing-table-wrapper">
          <table className="marketing-data-table marketing-leads-table">
            <thead>
              <tr>
                <th>Nome</th>
                <th>Telefone</th>
                <th>Origem</th>
                <th>Data</th>
                <th>Status</th>
                <th>Paciente / Agendamento</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {leads.map((lead) => {
                const whatsapp = linkWhatsApp(lead.telefone);
                const statusAtual = lead.status || "NOVO";
                const statusConhecido = STATUS_LEAD.some(
                  (status) => status.valor === statusAtual,
                );
                return (
                  <Fragment key={lead.id}>
                    <tr>
                      <td className="marketing-name-cell">
                        <strong>{lead.nome || "—"}</strong>
                        {lead.email && <small>{lead.email}</small>}
                      </td>
                      <td>{lead.telefone || "—"}</td>
                      <td className="marketing-name-cell">
                        <strong>
                          {lead.campanhaNome || lead.origem || "—"}
                        </strong>
                        {(lead.conjuntoNome || lead.anuncioNome) && (
                          <small>
                            {[lead.conjuntoNome, lead.anuncioNome]
                              .filter(Boolean)
                              .join(" • ")}
                          </small>
                        )}
                      </td>
                      <td>{dataHoraCurta(lead.capturadoEm)}</td>
                      <td>
                        <select
                          className="marketing-lead-status"
                          value={statusAtual}
                          disabled={salvandoId === lead.id}
                          aria-label={`Status de ${lead.nome || "lead"}`}
                          onChange={(event) =>
                            void atualizarLead(
                              lead,
                              { status: event.target.value },
                              (atual) => ({
                                ...atual,
                                status: event.target.value,
                              }),
                            )
                          }
                        >
                          {!statusConhecido && (
                            <option value={statusAtual}>
                              {rotuloStatusLead(statusAtual)}
                            </option>
                          )}
                          {STATUS_LEAD.map((status) => (
                            <option key={status.valor} value={status.valor}>
                              {status.rotulo}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="marketing-name-cell">
                        <strong>{lead.pacienteNome || "—"}</strong>
                        {lead.agendamentoId && (
                          <small>
                            Agendamento:{" "}
                            {lead.agendamentoStatus || "—"}
                            {lead.agendamentoData
                              ? ` • ${dataCurta(lead.agendamentoData)}`
                              : ""}
                          </small>
                        )}
                      </td>
                      <td>
                        <div className="marketing-row-actions">
                          {whatsapp && (
                            <a
                              className="marketing-detail-button marketing-wa-button"
                              href={whatsapp}
                              target="_blank"
                              rel="noreferrer"
                            >
                              WhatsApp
                            </a>
                          )}
                          <button
                            type="button"
                            className="marketing-detail-button"
                            onClick={() => {
                              setVinculandoId(
                                vinculandoId === lead.id ? "" : lead.id,
                              );
                              setBuscaPaciente("");
                              setPacientes([]);
                            }}
                          >
                            {lead.pacienteId
                              ? "Trocar paciente"
                              : "Vincular paciente"}
                          </button>
                        </div>
                      </td>
                    </tr>
                    {vinculandoId === lead.id && (
                      <tr>
                        <td colSpan={7}>
                          <div className="marketing-vinculo">
                            <input
                              type="search"
                              placeholder="Buscar paciente..."
                              value={buscaPaciente}
                              onChange={(event) =>
                                buscarPacientes(event.target.value)
                              }
                              aria-label="Buscar paciente"
                            />
                            {buscandoPacientes ? (
                              <span>Buscando...</span>
                            ) : buscaPaciente.trim() &&
                              pacientes.length === 0 ? (
                              <span>Nenhum paciente encontrado.</span>
                            ) : (
                              <div className="marketing-vinculo-lista">
                                {pacientes.map((paciente) => (
                                  <button
                                    key={paciente.id}
                                    type="button"
                                    className="marketing-detail-button"
                                    disabled={salvandoId === lead.id}
                                    onClick={() =>
                                      void atualizarLead(
                                        lead,
                                        { pacienteId: paciente.id },
                                        (atual) => ({
                                          ...atual,
                                          pacienteId: paciente.id,
                                          pacienteNome:
                                            paciente.nome || null,
                                        }),
                                      ).then(() => setVinculandoId(""))
                                    }
                                  >
                                    {paciente.nome || "—"}
                                    {paciente.telefone
                                      ? ` • ${paciente.telefone}`
                                      : ""}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
