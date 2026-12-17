import { useEffect, useState } from "react";

import api from "../../services/api";

import {
  extrairErroMeta,
  rotuloEstadoConexao,
  rotuloSaudeToken,
  rotuloStatusSincronizacao,
  textoErroMeta,
  valorOuTraco,
} from "./configuracao-meta";

import type { ConfiguracaoMeta as ConfiguracaoMetaDados } from "./configuracao-meta";

import {
  validarIdContaAnuncios,
  validarTokenMeta,
} from "./validacao-conexao-meta";

function dataHora(valor?: string | null) {
  if (!valor) {
    return "—";
  }
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) {
    return "—";
  }
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(data);
}

interface Props {
  configuracao: ConfiguracaoMetaDados | null;
  carregando: boolean;
  erroCarregamento: string;
  onRecarregar: () => void;
  onAtualizar: () => Promise<void>;
}

// Aba Configuração: estado/saúde da conexão, reconectar ou
// rotacionar o token, desconectar mantendo o histórico e o
// histórico de sincronizações. Rótulo, valor e ação curta.
function ConfiguracaoMeta({
  configuracao,
  carregando,
  erroCarregamento,
  onRecarregar,
  onAtualizar,
}: Props) {
  const conexao = configuracao?.conexao;
  const estado = conexao?.estado || "DESCONECTADO";

  const [contaAnunciosId, setContaAnunciosId] = useState("");
  const [tokenSistema, setTokenSistema] = useState("");
  const [testando, setTestando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [desconectando, setDesconectando] = useState(false);
  const [confirmandoDesconexao, setConfirmandoDesconexao] = useState(false);
  const [erro, setErro] = useState("");
  const [sucesso, setSucesso] = useState("");

  // O ID conhecido já vem preenchido; o token nunca volta.
  useEffect(() => {
    const conhecido = conexao?.contaAnunciosId?.trim().replace(/^act_/, "");
    if (conhecido) {
      setContaAnunciosId((atual) => atual || conhecido);
    }
  }, [conexao?.contaAnunciosId]);

  const validacaoId = validarIdContaAnuncios(contaAnunciosId);
  const validacaoToken = validarTokenMeta(tokenSistema);
  const formularioValido = validacaoId.ok && validacaoToken.ok;
  const ocupado = testando || salvando || desconectando;

  async function testarConexao() {
    if (!formularioValido) {
      setErro(
        !validacaoId.ok ? validacaoId.mensagem : validacaoToken.mensagem,
      );
      return;
    }
    try {
      setTestando(true);
      setErro("");
      setSucesso("");
      const resposta = await api.post("/marketing/meta/testar-conexao", {
        adAccountId: contaAnunciosId.trim(),
        token: tokenSistema.trim(),
      });
      const nome = resposta.data?.conta?.nomeConta;
      setSucesso(
        nome
          ? `Conexão testada: conta “${nome}” reconhecida. Nada foi salvo.`
          : "Conexão testada: conta reconhecida. Nada foi salvo.",
      );
    } catch (error) {
      setErro(
        textoErroMeta(
          extrairErroMeta(
            error,
            "O teste falhou e nada foi salvo. Confira o ID e o token e teste de novo.",
          ),
        ),
      );
    } finally {
      // O token sai do campo depois de testar ou salvar.
      setTokenSistema("");
      setTestando(false);
    }
  }

  async function salvarConexao() {
    if (!formularioValido) {
      setErro(
        !validacaoId.ok ? validacaoId.mensagem : validacaoToken.mensagem,
      );
      return;
    }
    try {
      setSalvando(true);
      setErro("");
      setSucesso("");
      const resposta = await api.post("/marketing/meta/conectar-token", {
        adAccountId: contaAnunciosId.trim(),
        token: tokenSistema.trim(),
      });
      const nome =
        resposta.data?.integracao?.nomeConta || contaAnunciosId.trim();
      setSucesso(`Conta de anúncios ${nome} conectada.`);
      await onAtualizar();
    } catch (error) {
      setErro(
        textoErroMeta(
          extrairErroMeta(
            error,
            "Não foi possível salvar a conexão com a Meta.",
          ),
        ),
      );
      await onAtualizar();
    } finally {
      setTokenSistema("");
      setSalvando(false);
    }
  }

  async function desconectar() {
    try {
      setDesconectando(true);
      setErro("");
      setSucesso("");
      await api.post("/marketing/meta/desconectar", {});
      setConfirmandoDesconexao(false);
      setSucesso("Meta desconectada. O histórico foi mantido.");
      await onAtualizar();
    } catch (error) {
      setErro(
        textoErroMeta(
          extrairErroMeta(error, "Não foi possível desconectar a Meta."),
        ),
      );
    } finally {
      setDesconectando(false);
    }
  }

  if (carregando && !configuracao) {
    return <div className="marketing-loading">Carregando configuração...</div>;
  }

  if (!configuracao) {
    return (
      <section className="marketing-panel">
        <div role="alert" className="marketing-error">
          {erroCarregamento ||
            "Não foi possível carregar a configuração do Marketing."}
        </div>
        <div className="marketing-config-acoes">
          <button
            type="button"
            className="marketing-secondary-button"
            onClick={onRecarregar}
          >
            Tentar de novo
          </button>
        </div>
      </section>
    );
  }

  const ultimoErro = conexao?.ultimoErro;
  const sincronizacoes = configuracao.sincronizacoes || [];

  const campos: Array<[string, string]> = [
    ["Estado", rotuloEstadoConexao(estado)],
    ["Saúde do token", rotuloSaudeToken(estado)],
    ["Conta de anúncios", valorOuTraco(conexao?.nomeConta)],
    ["ID da conta", valorOuTraco(conexao?.contaAnunciosId)],
    ["Moeda", valorOuTraco(conexao?.moeda)],
    ["Fuso horário", valorOuTraco(conexao?.fuso)],
    ["Página", valorOuTraco(conexao?.paginaId)],
    ["Instagram", valorOuTraco(conexao?.instagramId)],
    ["Última sincronização", dataHora(conexao?.ultimaSincronizacao)],
    [
      "Atribuição",
      configuracao.atribuicaoDias
        ? `${configuracao.atribuicaoDias} dias`
        : "—",
    ],
  ];

  return (
    <div className="marketing-config">
      {erro && (
        <div role="alert" className="marketing-error">
          {erro}
        </div>
      )}

      {sucesso && (
        <div role="status" className="marketing-success">
          {sucesso}
        </div>
      )}

      <section className="marketing-panel">
        <div className="marketing-panel-header">
          <h2>Conexão Meta</h2>
          <span
            className={
              estado === "CONECTADO"
                ? "marketing-status marketing-status-connected"
                : estado === "DESCONECTADO"
                  ? "marketing-status"
                  : "marketing-status marketing-status-error"
            }
          >
            <span className="marketing-status-dot" />
            {rotuloEstadoConexao(estado)}
          </span>
        </div>

        <dl className="marketing-config-grid">
          {campos.map(([rotulo, valor]) => (
            <div key={rotulo}>
              <dt>{rotulo}</dt>
              <dd>{valor}</dd>
            </div>
          ))}
          <div className="marketing-config-largo">
            <dt>Último erro</dt>
            <dd>
              {ultimoErro
                ? `${textoErroMeta(ultimoErro)}${
                    ultimoErro.quando
                      ? ` (${dataHora(ultimoErro.quando)})`
                      : ""
                  }`
                : "—"}
            </dd>
          </div>
        </dl>
      </section>

      <section className="marketing-panel">
        <div className="marketing-panel-header">
          <h2>
            {estado === "DESCONECTADO"
              ? "Conectar conta de anúncios"
              : "Reconectar ou trocar o token"}
          </h2>
        </div>

        <div className="marketing-checklist-meta">
          <label>
            ID da conta de anúncios
            <input
              value={contaAnunciosId}
              onChange={(evento) => setContaAnunciosId(evento.target.value)}
              placeholder="Somente números"
              inputMode="numeric"
              autoComplete="off"
              aria-invalid={
                contaAnunciosId.trim() !== "" && !validacaoId.ok
              }
            />
            {contaAnunciosId.trim() !== "" && !validacaoId.ok && (
              <small className="marketing-campo-erro">
                {validacaoId.mensagem}
              </small>
            )}
          </label>

          <label>
            Token de usuário de sistema da Meta
            <input
              type="password"
              name="token-meta-sistema"
              value={tokenSistema}
              onChange={(evento) => setTokenSistema(evento.target.value)}
              placeholder="Cole o token gerado na Meta"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              data-lpignore="true"
              data-1p-ignore="true"
              aria-invalid={
                tokenSistema.trim() !== "" && !validacaoToken.ok
              }
            />
            {tokenSistema.trim() !== "" && !validacaoToken.ok && (
              <small className="marketing-campo-erro">
                {validacaoToken.mensagem}
              </small>
            )}
          </label>
        </div>

        <div className="marketing-config-acoes">
          <button
            type="button"
            className="marketing-secondary-button"
            disabled={ocupado || !formularioValido}
            onClick={() => void testarConexao()}
          >
            {testando ? "Testando..." : "Testar conexão (não salva)"}
          </button>

          <button
            type="button"
            className="marketing-primary-button"
            disabled={ocupado || !formularioValido}
            onClick={() => void salvarConexao()}
          >
            {salvando
              ? "Salvando..."
              : estado === "DESCONECTADO"
                ? "Salvar conexão"
                : "Salvar novo token"}
          </button>

          {estado !== "DESCONECTADO" && !confirmandoDesconexao && (
            <button
              type="button"
              className="marketing-secondary-button marketing-config-desconectar"
              disabled={ocupado}
              onClick={() => setConfirmandoDesconexao(true)}
            >
              Desconectar
            </button>
          )}
        </div>

        {confirmandoDesconexao && (
          <div role="alert" className="marketing-config-confirmacao">
            <span>
              Desconectar a Meta? O histórico sincronizado permanece.
            </span>
            <div className="marketing-config-acoes">
              <button
                type="button"
                className="marketing-secondary-button"
                disabled={desconectando}
                onClick={() => setConfirmandoDesconexao(false)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="marketing-primary-button"
                disabled={desconectando}
                onClick={() => void desconectar()}
              >
                {desconectando ? "Desconectando..." : "Desconectar"}
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="marketing-panel marketing-table-panel">
        <div className="marketing-panel-header">
          <h2>Histórico de sincronizações</h2>
        </div>

        {sincronizacoes.length === 0 ? (
          <div className="marketing-empty">
            Nenhuma sincronização registrada.
          </div>
        ) : (
          <div className="marketing-table-wrapper">
            <table className="marketing-data-table">
              <thead>
                <tr>
                  <th>Início</th>
                  <th>Fim</th>
                  <th>Status</th>
                  <th>Registros</th>
                  <th>Mensagem</th>
                </tr>
              </thead>
              <tbody>
                {sincronizacoes.map((item) => (
                  <tr key={item.id}>
                    <td>{dataHora(item.inicio)}</td>
                    <td>{dataHora(item.fim)}</td>
                    <td>{rotuloStatusSincronizacao(item.status)}</td>
                    <td>{valorOuTraco(item.registros)}</td>
                    <td>{valorOuTraco(item.mensagem)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export default ConfiguracaoMeta;
