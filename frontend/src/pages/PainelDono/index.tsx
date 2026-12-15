// Painel do Diego — super-admin do framework multi-clínica.
// Fica FORA do layout do sistema (sem Sidebar/Header de clínica) e tem
// login próprio (JWT do painel, não o token de clínica).
//
// Rotas (registradas pelo pai em App.tsx, fora de ProtectedRoute/AppLayout):
//   /painel-dono               -> lista de clínicas (e criar)
//   /painel-dono/tenants/:id   -> detalhe da clínica
//
// Endpoints usados (backend/src/routes/painel-dono.routes.js):
//   POST   /painel-dono/login
//   GET    /painel-dono/tenants
//   POST   /painel-dono/tenants
//   GET    /painel-dono/tenants/:id
//   GET    /painel-dono/tenants/:id/logs
//   PATCH  /painel-dono/tenants/:id/status
//   PUT    /painel-dono/tenants/:id/tema
//   PUT    /painel-dono/tenants/:id/modulos
//   GET    /painel-dono/tenants/:id/configuracao
//   PUT    /painel-dono/tenants/:id/configuracao
//   PUT    /painel-dono/tenants/:id/acesso
//   POST   /painel-dono/tenants/:id/dominios
//   DELETE /painel-dono/tenants/:id/dominios/:dominioId
//   GET    /painel-dono/tenants/:id/backup
//   POST   /painel-dono/tenants/:id/backup/restaurar
//   GET    /painel-dono/tenants/:id/atualizacao-base
//   POST   /painel-dono/tenants/:id/atualizacao-base/atualizar
//   POST   /painel-dono/atualizacao-base/atualizar-todas
//   POST   /painel-dono/tenants/:id/excluir

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { textoCorrespondeBusca } from "../../utils/busca-e-datas";

import type {
  FormEvent,
} from "react";

import Swal from "sweetalert2";

import {
  FiAlertTriangle,
  FiArrowLeft,
  FiCheckCircle,
  FiChevronRight,
  FiDatabase,
  FiEye,
  FiEyeOff,
  FiGlobe,
  FiLayers,
  FiLock,
  FiLogOut,
  FiMail,
  FiPlus,
  FiRefreshCw,
  FiSave,
  FiSearch,
  FiSettings,
  FiShield,
  FiTrash2,
  FiUser,
} from "react-icons/fi";

import {
  useNavigate,
  useParams,
} from "react-router-dom";

import {
  DEPENDENCIAS_MODULOS,
  MODULOS_BASE,
  MODULOS_OPCIONAIS,
  adicionarDominio,
  alterarStatusTenant,
  atualizarAcessoTenant,
  atualizarBaseTenant,
  atualizarTodasBases,
  atualizarModeloClinica,
  atualizarModulosTenant,
  atualizarTemaTenant,
  criarTenant,
  estaAutenticadoPainel,
  excluirTenant,
  extrairErroPainel,
  listarLogsTenant,
  listarTenants,
  limparSessaoPainel,
  loginPainel,
  modulosHabilitados,
  normalizarHost,
  obterBackupTenant,
  obterEstadoBaseTenant,
  obterConfiguracaoTenant,
  obterTenant,
  obterUsuarioPainel,
  removerDominio,
  restaurarBackupTenant,
  rotuloEstadoAcesso,
  rotuloModulo,
} from "../../services/painel-dono";

import type {
  AtualizarTemaPayload,
  ConfiguracaoTenantPainel,
  ModeloAcesso,
  ProvisionamentoLog,
  EstadoBasePainel,
  ResultadoAtualizacaoTodasPainel,
  StatusTenant,
  TenantPainel,
  TipoDominio,
  UltimoBackupPainel,
  UsuarioPainel,
} from "../../services/painel-dono";

import type {
  ModoClinica,
} from "../../types/configuracao-clinica";

import { contagemLegivel, formatarValorClinica } from "../../utils/rotulos-clinica";
import "./painel-dono.css";

function formatarData(iso: string): string {
  const data = new Date(iso);

  if (Number.isNaN(data.getTime())) return iso;

  return data.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function formatarDataHora(iso: string): string {
  const data = new Date(iso);

  if (Number.isNaN(data.getTime())) return iso;

  return data.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatarTamanho(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const unidades = ["B", "KB", "MB", "GB"];
  const indice = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    unidades.length - 1,
  );
  const valor = bytes / 1024 ** indice;
  return `${valor.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} ${unidades[indice]}`;
}

// "2026-12-12 09:42" (já convertido pelo backend para horário de
// Brasília; a pasta no Drive segue nomeada em UTC) -> "12/12/2026 às 09:42"
function formatarDataHoraBackup(dataHora: string): string {
  const [data, hora] = dataHora.split(" ");
  const [ano, mes, dia] = (data || "").split("-");
  if (!ano || !mes || !dia || !hora) return dataHora;
  return `${dia}/${mes}/${ano} às ${hora}`;
}

const ROTULOS_STATUS: Record<StatusTenant, string> = {
  PROVISIONANDO: "Provisionando",
  ATIVO: "Ativa",
  SUSPENSO: "Suspensa",
  DESATIVADO: "Desativada",
};

// Modelo da clínica (só o dono define — a clínica não vê nem altera).
// Os textos vêm da antiga página "Configuração da clínica" da clínica.
const OPCOES_MODELO: {
  valor: ModoClinica;
  titulo: string;
  descricao: string;
  itens: string[];
}[] = [
  {
    valor: "HARMONIZACAO",
    titulo: "Somente Harmonização",
    descricao:
      "Mantém o sistema direcionado exclusivamente aos atendimentos de harmonização facial e estética.",
    itens: [
      "Módulos atuais preservados",
      "Usuários de harmonização mantêm acesso",
      "Seletor de ambiente permanece oculto",
    ],
  },
  {
    valor: "ODONTOLOGIA",
    titulo: "Somente Odontologia",
    descricao:
      "Configura a clínica para utilizar somente o ambiente odontológico.",
    itens: [
      "Somente usuários com permissão odontológica",
      "Harmonização deixa de ser o ambiente ativo",
      "Novos módulos em lista: ortodontia, prótese e radiografias",
    ],
  },
  {
    valor: "AMBOS",
    titulo: "Odontologia + Harmonização",
    descricao:
      "Habilita os dois ambientes no mesmo sistema, respeitando as permissões individuais de cada usuário.",
    itens: [
      "Seletor de ambiente habilitado",
      "Pacientes e gestão compartilhados",
      "Registros clínicos separados por área",
    ],
  },
];

function tituloModelo(modo: ModoClinica): string {
  return (
    OPCOES_MODELO.find((opcao) => opcao.valor === modo)?.titulo || modo
  );
}

function paraInputData(iso: string | null | undefined): string {
  if (!iso) return "";

  const data = new Date(iso);

  if (Number.isNaN(data.getTime())) return "";

  return data.toISOString().slice(0, 10);
}

function iniciaisDoNome(nome: string): string {
  const palavras = nome.split(/\s+/).filter(Boolean);

  return palavras
    .slice(0, 2)
    .map((palavra) => palavra[0]?.toUpperCase() || "")
    .join("");
}

function gerarSlug(nome: string): string {
  return nome
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 41);
}

function Alertas({
  erro,
  sucesso,
  onFecharErro,
  onFecharSucesso,
}: {
  erro: string;
  sucesso: string;
  onFecharErro: () => void;
  onFecharSucesso: () => void;
}) {
  return (
    <>
      {erro && (
        <div className="painel-dono-alert erro" role="alert">
          <FiAlertTriangle />
          <span>{erro}</span>
          <button type="button" onClick={onFecharErro} aria-label="Fechar aviso">
            ×
          </button>
        </div>
      )}

      {sucesso && (
        <div className="painel-dono-alert sucesso" role="status">
          <FiCheckCircle />
          <span>{sucesso}</span>
          <button type="button" onClick={onFecharSucesso} aria-label="Fechar aviso">
            ×
          </button>
        </div>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Login do painel
// ---------------------------------------------------------------------------

function LoginPainel({
  onLogin,
}: {
  onLogin: (usuario: UsuarioPainel) => void;
}) {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");

  async function entrar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!email.trim() || !senha) {
      setErro("Informe o e-mail e a senha do painel.");
      return;
    }

    setEnviando(true);
    setErro("");

    try {
      const { usuario } = await loginPainel(email.trim().toLowerCase(), senha);

      onLogin(usuario);
    } catch (error) {
      setErro(extrairErroPainel(error));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="painel-dono-page painel-dono-login-page">
      <div className="painel-dono-login-card">
        <header className="painel-dono-login-header">
          <span className="painel-dono-login-icon">
            <FiShield />
          </span>

          <div>
            <span>PAINEL DO DIEGO</span>
            <h1>Super-admin do framework</h1>
            <p>
              Gerencie as clínicas do framework multi-clínica: criação,
              identidade visual, módulos, domínios e migrations. Este acesso
              é separado do login das clínicas.
            </p>
          </div>
        </header>

        {erro && (
          <div className="painel-dono-alert erro" role="alert">
            <FiAlertTriangle />
            <span>{erro}</span>
          </div>
        )}

        <form onSubmit={entrar}>
          <label className="painel-dono-field">
            <span>E-mail</span>
            <div>
              <FiMail />
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                placeholder="seuemail@exemplo.com"
                disabled={enviando}
                required
              />
            </div>
          </label>

          <label className="painel-dono-field">
            <span>Senha</span>
            <div>
              <FiLock />
              <input
                type={mostrarSenha ? "text" : "password"}
                value={senha}
                onChange={(event) => setSenha(event.target.value)}
                autoComplete="current-password"
                placeholder="Digite sua senha"
                disabled={enviando}
                required
              />
              <button
                type="button"
                className="painel-dono-password-toggle"
                onClick={() => setMostrarSenha((atual) => !atual)}
                aria-label={mostrarSenha ? "Ocultar senha" : "Mostrar senha"}
                disabled={enviando}
              >
                {mostrarSenha ? <FiEyeOff /> : <FiEye />}
              </button>
            </div>
          </label>

          <button
            type="submit"
            className="painel-dono-submit"
            disabled={enviando}
          >
            {enviando ? "Entrando..." : "Entrar no painel"}
          </button>
        </form>
      </div>
    </main>
  );
}

// ---------------------------------------------------------------------------
// Lista de clínicas
// ---------------------------------------------------------------------------

function ListaTenants({
  usuario,
  onSair,
  onNovaClinica,
}: {
  usuario: UsuarioPainel | null;
  onSair: () => void;
  onNovaClinica: () => void;
}) {
  const navigate = useNavigate();

  const [tenants, setTenants] = useState<TenantPainel[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [busca, setBusca] = useState("");
  const [erro, setErro] = useState("");
  const [sucesso, setSucesso] = useState("");
  const [atualizandoTodasBases, setAtualizandoTodasBases] = useState(false);
  const [resultadoTodasBases, setResultadoTodasBases] =
    useState<ResultadoAtualizacaoTodasPainel[] | null>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro("");

    try {
      setTenants(await listarTenants());
    } catch (error) {
      setErro(extrairErroPainel(error));
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const filtrados = useMemo(() => {
    const termo = busca.trim();
    if (!termo) return tenants;
    return tenants.filter(
      (tenant) =>
        textoCorrespondeBusca(
          [tenant.nome, tenant.slug, tenant.nomeSistema].join(" "),
          termo,
        ) ||
        tenant.dominios.some((dominio) =>
          textoCorrespondeBusca(dominio.host, termo),
        ),
    );
  }, [tenants, busca]);

  async function atualizarTodas() {
    const confirmacao = await Swal.fire({
      title: "Atualizar a base de todas as clínicas?",
      text:
        "As atualizações pendentes serão aplicadas no banco de cada " +
        "clínica, uma por vez. Antes de atualizar cada uma, o sistema " +
        "guarda um backup de segurança e suspende a clínica por alguns " +
        "instantes.",
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Atualizar todas",
      cancelButtonText: "Cancelar",
    });

    if (!confirmacao.isConfirmed) return;

    setAtualizandoTodasBases(true);
    setErro("");
    setSucesso("");
    setResultadoTodasBases(null);

    try {
      const resultados = await atualizarTodasBases();

      setResultadoTodasBases(resultados);

      const falhas = resultados.filter(
        (item) => item.resultado === "falhou",
      ).length;

      setSucesso(
        falhas > 0
          ? `Bases atualizadas com ${contagemLegivel(falhas, "falha", "falhas")}. Veja o resultado por clínica abaixo.`
          : "Todas as bases estão em dia.",
      );
    } catch (error) {
      setErro(extrairErroPainel(error));
    } finally {
      setAtualizandoTodasBases(false);
    }
  }

  return (
    <main className="painel-dono-page">
      <div className="painel-dono-container">
        <header className="painel-dono-header">
          <div>
            <span className="painel-dono-eyebrow">Painel do Diego</span>
            <h1>Clínicas do framework</h1>
            <p>
              Cada clínica tem banco de dados próprio, domínio próprio,
              identidade visual e módulos próprios. Criar uma clínica
              provisiona um banco novo com migrations e um administrador.
            </p>
          </div>

          <div className="painel-dono-header-actions">
            {usuario && (
              <span className="painel-dono-user-chip">
                <FiUser />
                {usuario.nome}
              </span>
            )}

            <button
              type="button"
              className="painel-dono-btn ghost"
              onClick={onSair}
            >
              <FiLogOut />
              Sair
            </button>
          </div>
        </header>

        <Alertas
          erro={erro}
          sucesso={sucesso}
          onFecharErro={() => setErro("")}
          onFecharSucesso={() => setSucesso("")}
        />

        <div className="painel-dono-toolbar">
          <label className="painel-dono-search">
            <FiSearch />
            <input
              type="search"
              value={busca}
              onChange={(event) => setBusca(event.target.value)}
              placeholder="Buscar por nome, endereço ou domínio..."
              aria-label="Buscar clínica"
            />
          </label>

          <button
            type="button"
            className="painel-dono-btn secondary"
            onClick={() => void atualizarTodas()}
            disabled={atualizandoTodasBases}
          >
            <FiDatabase />
            {atualizandoTodasBases
              ? "Atualizando bases..."
              : "Atualizar todas as bases"}
          </button>

          <button
            type="button"
            className="painel-dono-btn primary"
            onClick={onNovaClinica}
          >
            <FiPlus />
            Nova clínica
          </button>
        </div>

        {resultadoTodasBases && (
          <section className="painel-dono-card">
            <h2>Atualização das bases</h2>
            <p className="painel-dono-muted">
              Resultado por clínica (base atualizada, já em dia ou com
              falha). A falha de uma clínica não impede as outras.
            </p>

            <ul className="painel-dono-migration-report">
              {resultadoTodasBases.map((item) => (
                <li key={item.tenantId}>
                  <strong>{item.nome}</strong>
                  <span
                    className={`painel-dono-badge resultado-${
                      item.resultado === "atualizado"
                        ? "ok"
                        : item.resultado === "ja-em-dia"
                          ? "pulou"
                          : "falhou"
                    }`}
                  >
                    {item.resultado === "atualizado"
                      ? `Atualizada (${item.aplicadasAgora.length})`
                      : item.resultado === "ja-em-dia"
                        ? "Já estava em dia"
                        : "Falhou"}
                  </span>
                  <span className="painel-dono-muted">{item.detalhe}</span>
                </li>
              ))}
            </ul>

            {resultadoTodasBases.length === 0 && (
              <p className="painel-dono-muted">
                Nenhuma clínica encontrada para atualizar.
              </p>
            )}
          </section>
        )}

        {carregando ? (
          <p className="painel-dono-muted">Carregando clínicas...</p>
        ) : filtrados.length === 0 ? (
          <section className="painel-dono-card painel-dono-empty">
            <FiLayers />
            <p>
              {tenants.length === 0
                ? "Nenhuma clínica criada ainda. Use “Nova clínica” para provisionar a primeira."
                : "Nenhuma clínica encontrada para essa busca."}
            </p>
          </section>
        ) : (
          <ul className="painel-dono-tenant-grid">
            {filtrados.map((tenant) => {
              const dominioPrincipal =
                tenant.dominios.find((dominio) => dominio.principal) ||
                tenant.dominios[0];

              return (
                <li key={tenant.id}>
                  <button
                    type="button"
                    className="painel-dono-tenant-card"
                    onClick={() =>
                      navigate(`/painel-dono/tenants/${tenant.id}`)
                    }
                  >
                    <span className="painel-dono-tenant-top">
                      <span className="painel-dono-tenant-monogram">
                        {iniciaisDoNome(
                          tenant.tema?.nomeExibicao || tenant.nome,
                        )}
                      </span>

                      <span>
                        <strong>{tenant.nome}</strong>
                        <small>{tenant.slug}</small>
                      </span>

                      <span
                        className={`painel-dono-badge status-${tenant.status.toLowerCase()}`}
                      >
                        {ROTULOS_STATUS[tenant.status]}
                      </span>
                    </span>

                    <span className="painel-dono-tenant-rows">
                      <span>
                        <FiGlobe />
                        {dominioPrincipal
                          ? dominioPrincipal.host
                          : "Sem domínio"}
                        {tenant.dominios.length > 1 &&
                          ` +${tenant.dominios.length - 1}`}
                      </span>

                      <span>
                        <FiLayers />
                        {modulosHabilitados(tenant).length} módulos habilitados
                      </span>

                      <span>
                        <FiSettings />
                        {tenant.nomeSistema}
                      </span>
                    </span>

                    <span className="painel-dono-tenant-footer">
                      Criada em {formatarData(tenant.createdAt)}
                      <FiChevronRight />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </main>
  );
}

// ---------------------------------------------------------------------------
// Criar clínica (formulário guiado)
// ---------------------------------------------------------------------------

function CriarTenant({
  onVoltar,
}: {
  onVoltar: () => void;
}) {
  const navigate = useNavigate();

  const [nome, setNome] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEditado, setSlugEditado] = useState(false);
  const [nomeSistema, setNomeSistema] = useState("");
  const [host, setHost] = useState("");
  const [tipoDominio, setTipoDominio] = useState<TipoDominio>("SUBDOMINIO");
  const [adminNome, setAdminNome] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [senhaTemporaria, setSenhaTemporaria] = useState("");
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [modulosSelecionados, setModulosSelecionados] = useState<string[]>([
    ...MODULOS_OPCIONAIS,
  ]);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");

  function aoMudarNome(valor: string) {
    setNome(valor);

    if (!slugEditado) {
      setSlug(gerarSlug(valor));
    }

    if (!nomeSistema.trim()) {
      setNomeSistema(valor.trim());
    }
  }

  function alternarModulo(modulo: string) {
    setModulosSelecionados((atuais) =>
      atuais.includes(modulo)
        ? atuais.filter((item) => item !== modulo)
        : [...atuais, modulo],
    );
  }


  async function criar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setErro("");

    if (senhaTemporaria.length < 8) {
      setErro("A senha temporária precisa de ao menos 8 caracteres.");
      return;
    }

    setEnviando(true);

    try {
      const tenant = await criarTenant({
        slug: slug.trim().toLowerCase(),
        nome: nome.trim(),
        nomeSistema: nomeSistema.trim(),
        host: normalizarHost(host),
        tipoDominio,
        adminNome: adminNome.trim(),
        adminEmail: adminEmail.trim().toLowerCase(),
        senhaTemporaria,
        modulosOpcionais: modulosSelecionados,
      });

      navigate(`/painel-dono/tenants/${tenant.id}`);
    } catch (error) {
      setErro(extrairErroPainel(error));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="painel-dono-page">
      <div className="painel-dono-container painel-dono-narrow">
        <button
          type="button"
          className="painel-dono-back"
          onClick={onVoltar}
        >
          <FiArrowLeft />
          Voltar para as clínicas
        </button>

        <header className="painel-dono-header">
          <div>
            <span className="painel-dono-eyebrow">Nova clínica</span>
            <h1>Criar uma clínica no framework</h1>
            <p>
              O provisionamento cria um banco de dados novo só para essa
              clínica, roda as migrations e cria o administrador. Pode levar
              alguns segundos — não feche a página até concluir.
            </p>
          </div>
        </header>

        <Alertas
          erro={erro}
          sucesso=""
          onFecharErro={() => setErro("")}
          onFecharSucesso={() => undefined}
        />

        <form onSubmit={criar} className="painel-dono-form">
          <section className="painel-dono-card">
            <h2>1. Identificação</h2>
            <p className="painel-dono-muted">
              O nome aparece para você aqui no painel. O slug identifica a
              clínica internamente e vira o nome do banco de dados.
            </p>

            <label className="painel-dono-field">
              <span>Nome da clínica</span>
              <div>
                <input
                  type="text"
                  value={nome}
                  onChange={(event) => aoMudarNome(event.target.value)}
                  placeholder="Ex.: Clínica Sorriso"
                  disabled={enviando}
                  required
                  minLength={2}
                  maxLength={120}
                />
              </div>
            </label>

            <label className="painel-dono-field">
              <span>Slug (só letras minúsculas, números e hífen)</span>
              <div>
                <input
                  type="text"
                  value={slug}
                  onChange={(event) => {
                    setSlugEditado(true);
                    setSlug(
                      event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""),
                    );
                  }}
                  placeholder="clinica-sorriso"
                  disabled={enviando}
                  required
                  minLength={3}
                  maxLength={41}
                />
              </div>
            </label>

            <label className="painel-dono-field">
              <span>Nome do sistema (título dentro do sistema da clínica)</span>
              <div>
                <input
                  type="text"
                  value={nomeSistema}
                  onChange={(event) => setNomeSistema(event.target.value)}
                  placeholder="Ex.: Clínica Sorriso"
                  disabled={enviando}
                  required
                  minLength={2}
                  maxLength={120}
                />
              </div>
            </label>
          </section>

          <section className="painel-dono-card">
            <h2>2. Domínio inicial</h2>
            <p className="painel-dono-muted">
              É por esse endereço que a clínica vai acessar o sistema. Outros
              domínios podem ser adicionados depois, no detalhe da clínica.
              Pode colar com porta ou com http:// — só o endereço é guardado
              (ex.: <code>marcella.localhost:8080</code> vira{" "}
              <code>marcella.localhost</code>).
            </p>

            <label className="painel-dono-field">
              <span>Domínio (host)</span>
              <div>
                <FiGlobe />
                <input
                  type="text"
                  value={host}
                  onChange={(event) => setHost(event.target.value)}
                  placeholder="clinica-sorriso.seudominio.com.br"
                  disabled={enviando}
                  required
                  minLength={3}
                  maxLength={253}
                />
              </div>
            </label>

            <label className="painel-dono-field">
              <span>Tipo de domínio</span>
              <div>
                <select
                  value={tipoDominio}
                  onChange={(event) =>
                    setTipoDominio(event.target.value as TipoDominio)
                  }
                  disabled={enviando}
                >
                  <option value="SUBDOMINIO">Subdomínio</option>
                  <option value="PERSONALIZADO">Personalizado</option>
                </select>
              </div>
            </label>
          </section>

          <section className="painel-dono-card">
            <h2>3. Administrador da clínica</h2>
            <p className="painel-dono-muted">
              Primeira conta de acesso da clínica. A senha é temporária: no
              primeiro acesso o administrador é obrigado a criar uma senha
              pessoal.
            </p>

            <label className="painel-dono-field">
              <span>Nome do administrador</span>
              <div>
                <FiUser />
                <input
                  type="text"
                  value={adminNome}
                  onChange={(event) => setAdminNome(event.target.value)}
                  placeholder="Nome completo"
                  disabled={enviando}
                  required
                  minLength={2}
                  maxLength={120}
                />
              </div>
            </label>

            <label className="painel-dono-field">
              <span>E-mail do administrador</span>
              <div>
                <FiMail />
                <input
                  type="email"
                  value={adminEmail}
                  onChange={(event) => setAdminEmail(event.target.value)}
                  placeholder="admin@clinica.com.br"
                  disabled={enviando}
                  required
                />
              </div>
            </label>

            <label className="painel-dono-field">
              <span>Senha temporária (mínimo 8 caracteres)</span>
              <div>
                <FiLock />
                <input
                  type={mostrarSenha ? "text" : "password"}
                  value={senhaTemporaria}
                  onChange={(event) => setSenhaTemporaria(event.target.value)}
                  placeholder="Senha temporária do administrador"
                  disabled={enviando}
                  required
                  minLength={8}
                />
                <button
                  type="button"
                  className="painel-dono-password-toggle"
                  onClick={() => setMostrarSenha((atual) => !atual)}
                  aria-label={mostrarSenha ? "Ocultar senha" : "Mostrar senha"}
                  disabled={enviando}
                >
                  {mostrarSenha ? <FiEyeOff /> : <FiEye />}
                </button>
              </div>
            </label>
          </section>

          <section className="painel-dono-card">
            <h2>4. Módulos opcionais</h2>
            <p className="painel-dono-muted">
              Os 11 módulos base (Dashboard, Pacientes, Agenda, Confirmações,
              Prontuário, Orçamentos, Financeiro, Usuários, Auditoria,
              Configuração da clínica e Procedimentos) são sempre ativos em
              toda clínica. Abaixo, escolha os opcionais — alguns dependem de
              outros, e o sistema avisa se a combinação for inválida.
            </p>

            <div className="painel-dono-modulos-grid">
              {MODULOS_OPCIONAIS.map((modulo) => {
                const dependencias = DEPENDENCIAS_MODULOS[modulo] || [];

                return (
                  <label
                    key={modulo}
                    className="painel-dono-modulo-check"
                  >
                    <input
                      type="checkbox"
                      checked={modulosSelecionados.includes(modulo)}
                      onChange={() => alternarModulo(modulo)}
                      disabled={enviando}
                    />
                    <span>
                      <strong>{rotuloModulo(modulo)}</strong>
                      {dependencias.length > 0 && (
                        <small>
                          Depende de:{" "}
                          {dependencias
                            .map((dep) => rotuloModulo(dep))
                            .join(", ")}
                        </small>
                      )}
                    </span>
                  </label>
                );
              })}
            </div>
          </section>

          <div className="painel-dono-warning">
            <FiAlertTriangle />
            <span>
              Ao criar, um banco de dados novo é provisionado para essa
              clínica e as migrations são aplicadas. O processo pode levar
              alguns segundos.
            </span>
          </div>

          <button
            type="submit"
            className="painel-dono-submit"
            disabled={enviando}
          >
            {enviando ? "Provisionando clínica..." : "Criar clínica"}
          </button>
        </form>
      </div>
    </main>
  );
}

// ---------------------------------------------------------------------------
// Detalhe da clínica
// ---------------------------------------------------------------------------

function DetalheTenant({ id }: { id: string }) {
  const navigate = useNavigate();

  const [tenant, setTenant] = useState<TenantPainel | null>(null);
  const [logs, setLogs] = useState<ProvisionamentoLog[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [sucesso, setSucesso] = useState("");
  const [trocandoStatus, setTrocandoStatus] = useState(false);

  // Identidade visual (formulário + prévia ao vivo).
  const [nomeExibicao, setNomeExibicao] = useState("");
  const [corPrimaria, setCorPrimaria] = useState("#C6A96B");
  const [corFundo, setCorFundo] = useState("#0F0F0F");
  const [corTexto, setCorTexto] = useState("#F8F6F2");
  const [fonteTitulo, setFonteTitulo] = useState("Montserrat");
  const [fonteTexto, setFonteTexto] = useState("Inter");
  const [logoUrl, setLogoUrl] = useState("");
  const [salvandoTema, setSalvandoTema] = useState(false);

  // Módulos.
  const [modulosSelecionados, setModulosSelecionados] = useState<string[]>([]);
  const [salvandoModulos, setSalvandoModulos] = useState(false);

  // Domínios.
  const [novoHost, setNovoHost] = useState("");
  const [novoTipo, setNovoTipo] = useState<TipoDominio>("PERSONALIZADO");
  const [novoPrincipal, setNovoPrincipal] = useState(false);
  const [adicionandoDominio, setAdicionandoDominio] = useState(false);

  // Modelo da clínica (ConfiguracaoClinica do banco da clínica).
  const [configuracao, setConfiguracao] =
    useState<ConfiguracaoTenantPainel | null>(null);
  const [erroModelo, setErroModelo] = useState("");
  const [nomeSistemaModelo, setNomeSistemaModelo] = useState("");
  const [identidadeModelo, setIdentidadeModelo] = useState({
    nomeClinica: "",
    endereco: "",
    telefone: "",
    cnpj: "",
    cidade: "",
    estado: "",
  });
  const [modoSelecionado, setModoSelecionado] =
    useState<ModoClinica>("AMBOS");
  const [salvandoModelo, setSalvandoModelo] = useState(false);

  // Acesso (assinatura / vitalício, no REGISTRO).
  const [modeloAcesso, setModeloAcesso] =
    useState<ModeloAcesso>("VITALICIO");
  const [assinaturaInicio, setAssinaturaInicio] = useState("");
  const [assinaturaFim, setAssinaturaFim] = useState("");
  const [salvandoAcesso, setSalvandoAcesso] = useState(false);

  // Backup no Google Drive (consulta separada: erro no Drive não pode
  // travar o restante do detalhe da clínica).
  const [ultimoBackup, setUltimoBackup] =
    useState<UltimoBackupPainel | null>(null);
  const [carregandoBackup, setCarregandoBackup] = useState(true);
  const [erroBackup, setErroBackup] = useState("");
  const [restaurandoBackup, setRestaurandoBackup] = useState(false);

  // Atualização da base (migrations pendentes no banco da clínica;
  // consulta separada, com erro próprio).
  const [estadoBase, setEstadoBase] = useState<EstadoBasePainel | null>(null);
  const [carregandoBase, setCarregandoBase] = useState(true);
  const [erroBase, setErroBase] = useState("");
  const [atualizandoBase, setAtualizandoBase] = useState(false);
  const [resultadoBase, setResultadoBase] = useState("");

  // Exclusão definitiva da clínica (área de perigo).
  const [excluindoClinica, setExcluindoClinica] = useState(false);

  const carregarEstadoBase = useCallback(async () => {
    setCarregandoBase(true);
    setErroBase("");
    try {
      setEstadoBase(await obterEstadoBaseTenant(id));
    } catch (error) {
      setErroBase(extrairErroPainel(error));
    } finally {
      setCarregandoBase(false);
    }
  }, [id]);

  useEffect(() => {
    void carregarEstadoBase();
  }, [carregarEstadoBase]);

  const carregarBackup = useCallback(async () => {
    setCarregandoBackup(true);
    setErroBackup("");
    try {
      setUltimoBackup(await obterBackupTenant(id));
    } catch (error) {
      setErroBackup(extrairErroPainel(error));
    } finally {
      setCarregandoBackup(false);
    }
  }, [id]);

  useEffect(() => {
    void carregarBackup();
  }, [carregarBackup]);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro("");

    try {
      const [tenantCarregado, logsCarregados] = await Promise.all([
        obterTenant(id),
        listarLogsTenant(id),
      ]);

      setTenant(tenantCarregado);
      setLogs(logsCarregados);

      setModeloAcesso(tenantCarregado.modeloAcesso || "VITALICIO");
      setAssinaturaInicio(paraInputData(tenantCarregado.assinaturaInicio));
      setAssinaturaFim(paraInputData(tenantCarregado.assinaturaFim));

      const tema = tenantCarregado.tema;

      setNomeExibicao(tema?.nomeExibicao || "");
      setCorPrimaria(tema?.corPrimaria || "#C6A96B");
      setCorFundo(tema?.corFundo || "#0F0F0F");
      setCorTexto(tema?.corTexto || "#F8F6F2");
      setFonteTitulo(tema?.fonteTitulo || "Montserrat");
      setFonteTexto(tema?.fonteTexto || "Inter");
      setLogoUrl(tema?.logoUrl || "");
      setModulosSelecionados(
        modulosHabilitados(tenantCarregado).filter(
          (modulo) => !MODULOS_BASE.includes(modulo),
        ),
      );
    } catch (error) {
      setErro(extrairErroPainel(error));
    } finally {
      setCarregando(false);
    }
  }, [id]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  // O modelo vive no banco da clínica: carrega separado, com erro próprio
  // — se o banco ainda não estiver disponível (clínica provisionando), o
  // resto do detalhe continua funcionando.
  const carregarConfiguracao = useCallback(async () => {
    setErroModelo("");

    try {
      const dados = await obterConfiguracaoTenant(id);

      setConfiguracao(dados);
      setNomeSistemaModelo(dados.nomeSistema);
      setIdentidadeModelo({
        nomeClinica: dados.nomeClinica ?? "",
        endereco: dados.endereco ?? "",
        telefone: dados.telefone ?? "",
        cnpj: dados.cnpj ?? "",
        cidade: dados.cidade ?? "",
        estado: dados.estado ?? "",
      });
      setModoSelecionado(dados.modoClinica);
    } catch (error) {
      setErroModelo(extrairErroPainel(error));
    }
  }, [id]);

  useEffect(() => {
    void carregarConfiguracao();
  }, [carregarConfiguracao]);

  // Avisos de dependência do conjunto selecionado (o backend valida de
  // novo e devolve 400 com a mensagem — isto é só um aviso antecipado).
  const avisosDependencia = useMemo(() => {
    const habilitados = new Set([...MODULOS_BASE, ...modulosSelecionados]);
    const avisos: string[] = [];

    for (const [modulo, dependencias] of Object.entries(DEPENDENCIAS_MODULOS)) {
      if (!habilitados.has(modulo)) continue;

      for (const dependencia of dependencias) {
        if (!habilitados.has(dependencia)) {
          avisos.push(
            `“${rotuloModulo(modulo)}” depende de “${rotuloModulo(dependencia)}”, que está desligado.`,
          );
        }
      }
    }

    return avisos;
  }, [modulosSelecionados]);

  async function trocarStatus(novoStatus: "ATIVO" | "SUSPENSO" | "DESATIVADO") {
    if (!tenant) return;

    const textos: Record<typeof novoStatus, { titulo: string; texto: string }> = {
      ATIVO: {
        titulo: "Reativar esta clínica?",
        texto: "A clínica volta a atender normalmente no sistema.",
      },
      SUSPENSO: {
        titulo: "Suspender esta clínica?",
        texto: "O acesso da clínica é bloqueado até reativar. Os dados ficam preservados.",
      },
      DESATIVADO: {
        titulo: "Desativar esta clínica?",
        texto: "O acesso da clínica é bloqueado. Os dados ficam preservados e a clínica pode ser reativada depois.",
      },
    };

    const confirmacao = await Swal.fire({
      title: textos[novoStatus].titulo,
      text: textos[novoStatus].texto,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Confirmar",
      cancelButtonText: "Cancelar",
    });

    if (!confirmacao.isConfirmed) return;

    setTrocandoStatus(true);
    setErro("");
    setSucesso("");

    try {
      const atualizado = await alterarStatusTenant(tenant.id, novoStatus);

      setTenant(atualizado);
      setSucesso(
        `Status da clínica alterado para ${ROTULOS_STATUS[novoStatus].toLowerCase()}.`,
      );
    } catch (error) {
      setErro(extrairErroPainel(error));
    } finally {
      setTrocandoStatus(false);
    }
  }

  async function salvarTema(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!tenant) return;

    const payload: AtualizarTemaPayload = {
      corPrimaria,
      corFundo,
      corTexto,
      fonteTitulo: fonteTitulo.trim() || "Montserrat",
      fonteTexto: fonteTexto.trim() || "Inter",
      logoUrl: logoUrl.trim() || null,
      nomeExibicao: nomeExibicao.trim() || null,
    };

    setSalvandoTema(true);
    setErro("");
    setSucesso("");

    try {
      const tema = await atualizarTemaTenant(tenant.id, payload);

      setTenant({ ...tenant, tema });
      setSucesso("Identidade visual salva. A tela de login da clínica passa a usar esses dados.");
    } catch (error) {
      setErro(extrairErroPainel(error));
    } finally {
      setSalvandoTema(false);
    }
  }

  async function salvarModulos(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!tenant) return;

    setSalvandoModulos(true);
    setErro("");
    setSucesso("");

    try {
      const atualizado = await atualizarModulosTenant(tenant.id, [
        ...MODULOS_BASE,
        ...modulosSelecionados,
      ]);

      setTenant(atualizado);
      setSucesso("Módulos atualizados. O menu da clínica já reflete a mudança.");
    } catch (error) {
      setErro(extrairErroPainel(error));
    } finally {
      setSalvandoModulos(false);
    }
  }


  async function salvarModelo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!tenant || !configuracao) return;

    const nome = nomeSistemaModelo.trim();

    if (nome.length < 2) {
      setErro("Informe um nome do sistema com pelo menos 2 caracteres.");
      return;
    }

    const confirmacao = await Swal.fire({
      icon: "warning",
      title: "Confirmar modelo da clínica?",
      html: `A clínica passa a funcionar como <strong>${tituloModelo(modoSelecionado)}</strong>.<br><br>O usuário da clínica não pode mudar isso — só você define o modelo aqui.`,
      showCancelButton: true,
      confirmButtonText: "Confirmar alteração",
      cancelButtonText: "Cancelar",
      confirmButtonColor: "#c6a96b",
    });

    if (!confirmacao.isConfirmed) return;

    setSalvandoModelo(true);
    setErro("");
    setSucesso("");

    try {
      const atualizada = await atualizarModeloClinica(tenant.id, {
        modoClinica: modoSelecionado,
        nomeSistema: nome,
        nomeClinica: identidadeModelo.nomeClinica.trim() || null,
        endereco: identidadeModelo.endereco.trim() || null,
        telefone: identidadeModelo.telefone.trim() || null,
        cnpj: identidadeModelo.cnpj.trim() || null,
        cidade: identidadeModelo.cidade.trim() || null,
        estado: identidadeModelo.estado.trim() || null,
      });

      setConfiguracao(atualizada);
      setSucesso(
        `Modelo da clínica alterado para ${tituloModelo(modoSelecionado)}. A clínica passa a refletir o novo modelo no próximo login.`,
      );
    } catch (error) {
      setErro(extrairErroPainel(error));
    } finally {
      setSalvandoModelo(false);
    }
  }

  async function atualizarBase() {
    if (!tenant || !estadoBase) return;

    const pendentes = estadoBase.pendentes.length;
    const confirmacao = await Swal.fire({
      icon: "question",
      title: "Atualizar a base desta clínica?",
      html:
        `Serão aplicadas <strong>${contagemLegivel(pendentes, "atualização pendente", "atualizações pendentes")}</strong> ` +
        `no banco da clínica <strong>${tenant.nome}</strong>.<br><br>` +
        "Antes de atualizar, o sistema guarda automaticamente um backup " +
        "de segurança do estado atual no servidor, e a clínica fica " +
        "suspensa por alguns instantes durante o processo.",
      showCancelButton: true,
      confirmButtonText: "Atualizar base",
      cancelButtonText: "Cancelar",
      confirmButtonColor: "#c6a96b",
      showLoaderOnConfirm: true,
      allowOutsideClick: () => !Swal.isLoading(),
      preConfirm: async () => {
        setAtualizandoBase(true);
        try {
          return await atualizarBaseTenant(tenant.id);
        } catch (error) {
          Swal.showValidationMessage(extrairErroPainel(error));
          return false;
        } finally {
          setAtualizandoBase(false);
        }
      },
    });

    if (!confirmacao.isConfirmed || !confirmacao.value) return;

    const resultado = confirmacao.value;
    setEstadoBase(resultado.estado);
    setResultadoBase(
      resultado.aplicadasAgora.length > 0
        ? `${resultado.mensagem} Aplicadas: ${resultado.aplicadasAgora.join(", ")}.`
        : resultado.mensagem,
    );
    setSucesso(resultado.mensagem);
    await carregar();
  }

  async function restaurarBackup() {
    if (!tenant || !ultimoBackup) return;

    const confirmacao = await Swal.fire({
      icon: "warning",
      title: "Restaurar o último backup?",
      html:
        `A clínica <strong>${tenant.nome}</strong> volta ao estado do backup de ` +
        `<strong>${formatarDataHoraBackup(ultimoBackup.dataHora)}</strong>.<br><br>` +
        "Tudo que foi lançado depois desse backup será perdido. " +
        "Antes de restaurar, o sistema guarda automaticamente uma cópia " +
        "do estado atual no servidor, e a clínica fica suspensa durante " +
        "o processo.<br><br>" +
        `Para confirmar, digite o nome exato da clínica: <strong>${tenant.nome}</strong>`,
      input: "text",
      inputPlaceholder: tenant.nome,
      showCancelButton: true,
      confirmButtonText: "Restaurar backup",
      cancelButtonText: "Cancelar",
      confirmButtonColor: "#b42318",
      showLoaderOnConfirm: true,
      allowOutsideClick: () => !Swal.isLoading(),
      inputValidator: (valor) =>
        valor === tenant.nome
          ? null
          : "Digite o nome exato da clínica para confirmar.",
      preConfirm: async (valor: string) => {
        setRestaurandoBackup(true);
        try {
          return await restaurarBackupTenant(tenant.id, valor);
        } catch (error) {
          Swal.showValidationMessage(extrairErroPainel(error));
          return false;
        } finally {
          setRestaurandoBackup(false);
        }
      },
    });

    if (!confirmacao.isConfirmed || !confirmacao.value) return;

    const resultado = confirmacao.value;
    setSucesso(resultado.mensagem);
    await Swal.fire({
      icon: "success",
      title: "Backup restaurado",
      html:
        `${resultado.mensagem}<br><br>` +
        (resultado.arquivosRestaurados
          ? "Banco de dados e arquivos da clínica foram restaurados."
          : "Banco de dados restaurado. Este backup não incluía os arquivos, que foram mantidos como estavam."),
      confirmButtonText: "Entendi",
      confirmButtonColor: "#c6a96b",
    });
    await carregar();
    await carregarBackup();
  }

  async function excluirClinica() {
    if (!tenant) return;

    const confirmacao = await Swal.fire({
      icon: "warning",
      title: "Excluir esta clínica definitivamente?",
      html:
        `A clínica <strong>${tenant.nome}</strong> será apagada por ` +
        "completo: o <strong>banco de dados</strong> dela (pacientes, " +
        "agenda, prontuários, financeiro), os <strong>arquivos</strong> " +
        "e o <strong>acesso</strong> pelo endereço dela deixam de " +
        "existir. Nenhuma outra clínica é afetada.<br><br>" +
        "Antes de apagar, o sistema guarda automaticamente um backup " +
        "de segurança do estado atual no servidor. Mesmo assim, trate " +
        "como definitivo: não há botão de desfazer.<br><br>" +
        `Para confirmar, digite o nome exato da clínica: <strong>${tenant.nome}</strong>`,
      input: "text",
      inputPlaceholder: tenant.nome,
      showCancelButton: true,
      confirmButtonText: "Excluir clínica",
      cancelButtonText: "Cancelar",
      confirmButtonColor: "#b42318",
      showLoaderOnConfirm: true,
      allowOutsideClick: () => !Swal.isLoading(),
      inputValidator: (valor) =>
        valor === tenant.nome
          ? null
          : "Digite o nome exato da clínica para confirmar.",
      preConfirm: async (valor: string) => {
        setExcluindoClinica(true);
        try {
          return await excluirTenant(tenant.id, valor);
        } catch (error) {
          Swal.showValidationMessage(extrairErroPainel(error));
          return false;
        } finally {
          setExcluindoClinica(false);
        }
      },
    });

    if (!confirmacao.isConfirmed || !confirmacao.value) return;

    await Swal.fire({
      icon: "success",
      title: "Clínica excluída",
      html:
        `${confirmacao.value.mensagem}<br><br>` +
        "Banco de dados, arquivos e acesso foram apagados. O backup " +
        "de segurança do estado anterior ficou guardado no servidor.",
      confirmButtonText: "Entendi",
      confirmButtonColor: "#c6a96b",
    });
    navigate("/painel-dono");
  }

  async function salvarAcesso(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!tenant) return;

    if (
      modeloAcesso === "ASSINATURA" &&
      assinaturaInicio &&
      assinaturaFim &&
      assinaturaFim <= assinaturaInicio
    ) {
      setErro("A data de fim da assinatura precisa ser depois do início.");
      return;
    }

    const confirmacao = await Swal.fire({
      icon: modeloAcesso === "VITALICIO" ? "question" : "warning",
      title: "Confirmar acesso da clínica?",
      html:
        modeloAcesso === "VITALICIO"
          ? "A clínica passa a ter <strong>acesso vitalício</strong> — nunca expira."
          : assinaturaInicio && assinaturaFim
            ? `A clínica passa a ter <strong>assinatura de ${formatarData(assinaturaInicio)} até ${formatarData(assinaturaFim)}</strong>. Depois do fim, o sistema fica suspenso até você liberar.`
            : "A assinatura fica <strong>sem período válido</strong> — a clínica fica suspensa até você definir um período ou trocar para vitalício.",
      showCancelButton: true,
      confirmButtonText: "Confirmar alteração",
      cancelButtonText: "Cancelar",
      confirmButtonColor: "#c6a96b",
    });

    if (!confirmacao.isConfirmed) return;

    setSalvandoAcesso(true);
    setErro("");
    setSucesso("");

    try {
      const atualizado = await atualizarAcessoTenant(tenant.id, {
        modeloAcesso,
        assinaturaInicio: assinaturaInicio || null,
        assinaturaFim: assinaturaFim || null,
      });

      setTenant(atualizado);
      setSucesso(
        `Acesso atualizado: ${rotuloEstadoAcesso(atualizado.estadoAcesso, atualizado.assinaturaFim)}.`,
      );
    } catch (error) {
      setErro(extrairErroPainel(error));
    } finally {
      setSalvandoAcesso(false);
    }
  }

  function alternarModulo(modulo: string) {
    setModulosSelecionados((atuais) =>
      atuais.includes(modulo)
        ? atuais.filter((item) => item !== modulo)
        : [...atuais, modulo],
    );
  }

  async function adicionarNovoDominio(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!tenant || !novoHost.trim()) return;

    setAdicionandoDominio(true);
    setErro("");
    setSucesso("");

    try {
      const dominio = await adicionarDominio(tenant.id, {
        host: normalizarHost(novoHost),
        tipo: novoTipo,
        principal: novoPrincipal,
      });

      setTenant({ ...tenant, dominios: [...tenant.dominios, dominio] });
      setNovoHost("");
      setNovoPrincipal(false);
      setSucesso(`Domínio ${dominio.host} adicionado.`);
    } catch (error) {
      setErro(extrairErroPainel(error));
    } finally {
      setAdicionandoDominio(false);
    }
  }

  async function excluirDominio(dominioId: string, host: string) {
    if (!tenant) return;

    const confirmacao = await Swal.fire({
      title: `Remover o domínio ${host}?`,
      text: "A clínica deixa de responder por esse endereço imediatamente.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Remover",
      cancelButtonText: "Cancelar",
    });

    if (!confirmacao.isConfirmed) return;

    setErro("");
    setSucesso("");

    try {
      await removerDominio(tenant.id, dominioId);

      setTenant({
        ...tenant,
        dominios: tenant.dominios.filter((dominio) => dominio.id !== dominioId),
      });
      setSucesso(`Domínio ${host} removido.`);
    } catch (error) {
      setErro(extrairErroPainel(error));
    }
  }

  if (carregando) {
    return (
      <main className="painel-dono-page">
        <div className="painel-dono-container">
          <p className="painel-dono-muted">Carregando clínica...</p>
        </div>
      </main>
    );
  }

  if (!tenant) {
    return (
      <main className="painel-dono-page">
        <div className="painel-dono-container">
          <Alertas
            erro={erro || "Clínica não encontrada."}
            sucesso=""
            onFecharErro={() => setErro("")}
            onFecharSucesso={() => undefined}
          />
          <button
            type="button"
            className="painel-dono-btn ghost"
            onClick={() => navigate("/painel-dono")}
          >
            <FiArrowLeft />
            Voltar para as clínicas
          </button>
        </div>
      </main>
    );
  }

  const nomeExibicaoEfetivo = nomeExibicao.trim() || tenant.nomeSistema;

  return (
    <main className="painel-dono-page">
      <div className="painel-dono-container">
        <button
          type="button"
          className="painel-dono-back"
          onClick={() => navigate("/painel-dono")}
        >
          <FiArrowLeft />
          Voltar para as clínicas
        </button>

        <header className="painel-dono-header">
          <div>
            <span className="painel-dono-eyebrow">{tenant.slug}</span>
            <h1>{tenant.nome}</h1>
            <p>
              Sistema: {tenant.nomeSistema} · Criada em{" "}
              {formatarData(tenant.createdAt)}
            </p>
          </div>

          <span
            className={`painel-dono-badge grande status-${tenant.status.toLowerCase()}`}
          >
            {ROTULOS_STATUS[tenant.status]}
          </span>
        </header>

        <Alertas
          erro={erro}
          sucesso={sucesso}
          onFecharErro={() => setErro("")}
          onFecharSucesso={() => setSucesso("")}
        />

        <section className="painel-dono-card">
          <h2>Status da clínica</h2>
          <p className="painel-dono-muted">
            Suspender ou desativar bloqueia o acesso da clínica imediatamente;
            os dados ficam preservados e a clínica pode ser reativada.
          </p>

          <div className="painel-dono-actions-row">
            {tenant.status !== "ATIVO" && tenant.status !== "PROVISIONANDO" && (
              <button
                type="button"
                className="painel-dono-btn primary"
                onClick={() => void trocarStatus("ATIVO")}
                disabled={trocandoStatus}
              >
                <FiCheckCircle />
                Reativar clínica
              </button>
            )}

            {tenant.status === "ATIVO" && (
              <>
                <button
                  type="button"
                  className="painel-dono-btn secondary"
                  onClick={() => void trocarStatus("SUSPENSO")}
                  disabled={trocandoStatus}
                >
                  Suspender clínica
                </button>

                <button
                  type="button"
                  className="painel-dono-btn danger"
                  onClick={() => void trocarStatus("DESATIVADO")}
                  disabled={trocandoStatus}
                >
                  Desativar clínica
                </button>
              </>
            )}

            {tenant.status === "SUSPENSO" && (
              <button
                type="button"
                className="painel-dono-btn danger"
                onClick={() => void trocarStatus("DESATIVADO")}
                disabled={trocandoStatus}
              >
                Desativar clínica
              </button>
            )}

            {tenant.status === "PROVISIONANDO" && (
              <p className="painel-dono-muted">
                A clínica ainda está sendo provisionada. Aguarde concluir
                antes de mudar o status.
              </p>
            )}
          </div>
        </section>

        <section className="painel-dono-card">
          <h2>Modelo da clínica</h2>
          <p className="painel-dono-muted">
            Somente você define o modelo: somente Odontologia, somente
            Harmonização ou os dois ambientes. A clínica não vê nem altera
            esta configuração — a página &ldquo;Configuração da
            clínica&rdquo; não existe mais no menu dela.
          </p>

          {erroModelo && (
            <div className="painel-dono-alert erro" role="alert">
              <FiAlertTriangle />
              <span>
                Não foi possível carregar o modelo atual: {erroModelo}{" "}
                <button
                  type="button"
                  className="painel-dono-btn ghost"
                  onClick={() => void carregarConfiguracao()}
                >
                  Tentar novamente
                </button>
              </span>
            </div>
          )}

          {configuracao && (
            <form onSubmit={salvarModelo}>
              <p className="painel-dono-muted">
                Modelo atual:{" "}
                <strong>{tituloModelo(configuracao.modoClinica)}</strong>
                {" · "}Áreas habilitadas:{" "}
                {configuracao.areasHabilitadas
                  .map((area) =>
                    area === "HARMONIZACAO" ? "Harmonização" : "Odontologia",
                  )
                  .join(" e ")}
              </p>

              <label className="painel-dono-field">
                <span>Nome do sistema</span>
                <div>
                  <input
                    type="text"
                    value={nomeSistemaModelo}
                    onChange={(event) =>
                      setNomeSistemaModelo(event.target.value)
                    }
                    maxLength={80}
                    disabled={salvandoModelo}
                  />
                </div>
              </label>

              <p className="painel-dono-muted">
                Identidade nos documentos (atestado, receituário): nome
                real da clínica e contato. Campo vazio é omitido no
                documento — nada é presumido.
              </p>
              {(
                [
                  ["nomeClinica", "Nome da clínica nos documentos", 120],
                  ["endereco", "Endereço", 200],
                  ["telefone", "Telefone", 40],
                  ["cnpj", "CNPJ", 30],
                  ["cidade", "Cidade", 80],
                  ["estado", "UF", 2],
                ] as const
              ).map(([campo, rotulo, maximo]) => (
                <label className="painel-dono-field" key={campo}>
                  <span>{rotulo}</span>
                  <div>
                    <input
                      type="text"
                      value={identidadeModelo[campo]}
                      onChange={(event) =>
                        setIdentidadeModelo((atual) => ({
                          ...atual,
                          [campo]: event.target.value,
                        }))
                      }
                      maxLength={maximo}
                      disabled={salvandoModelo}
                    />
                  </div>
                </label>
              ))}

              <div className="painel-dono-modulos-grid">
                {OPCOES_MODELO.map((opcao) => {
                  const selecionada = modoSelecionado === opcao.valor;

                  return (
                    <button
                      key={opcao.valor}
                      type="button"
                      className={`painel-dono-modulo-check ${selecionada ? "selecionado" : ""}`}
                      onClick={() => setModoSelecionado(opcao.valor)}
                      disabled={salvandoModelo}
                      aria-pressed={selecionada}
                    >
                      <span>
                        <strong>{opcao.titulo}</strong>
                        <small>{opcao.descricao}</small>
                        {opcao.itens.map((item) => (
                          <small key={item}>• {item}</small>
                        ))}
                      </span>
                    </button>
                  );
                })}
              </div>

              {modoSelecionado !== "HARMONIZACAO" && (
                <div className="painel-dono-alert erro" role="alert">
                  <FiAlertTriangle />
                  <span>
                    Novos módulos odontológicos definidos (ortodontia,
                    laboratório de prótese e radiografias). Usuários sem
                    permissão para Odontologia poderão perder o acesso
                    efetivo quando a clínica funcionar somente nesse
                    ambiente.
                  </span>
                </div>
              )}

              <button
                type="submit"
                className="painel-dono-btn primary"
                disabled={
                  salvandoModelo ||
                  (configuracao.modoClinica === modoSelecionado &&
                    configuracao.nomeSistema === nomeSistemaModelo.trim() &&
                    (configuracao.nomeClinica ?? "") ===
                      identidadeModelo.nomeClinica.trim() &&
                    (configuracao.endereco ?? "") ===
                      identidadeModelo.endereco.trim() &&
                    (configuracao.telefone ?? "") ===
                      identidadeModelo.telefone.trim() &&
                    (configuracao.cnpj ?? "") ===
                      identidadeModelo.cnpj.trim() &&
                    (configuracao.cidade ?? "") ===
                      identidadeModelo.cidade.trim() &&
                    (configuracao.estado ?? "") ===
                      identidadeModelo.estado.trim())
                }
              >
                <FiSave />
                {salvandoModelo ? "Salvando..." : "Salvar modelo"}
              </button>
            </form>
          )}
        </section>

        <section className="painel-dono-card">
          <h2>Acesso</h2>
          <p className="painel-dono-muted">
            Venda como assinatura (você define o período) ou vitalício
            (nunca expira). Se a assinatura expirar, o sistema da clínica
            fica suspenso até você liberar: estender o período, trocar para
            vitalício ou reativar a clínica.
          </p>

          <p className="painel-dono-muted">
            Estado atual:{" "}
            <strong>
              {rotuloEstadoAcesso(
                tenant.estadoAcesso,
                tenant.assinaturaFim,
              )}
            </strong>
            {tenant.status === "SUSPENSO" &&
              " (suspensão manual — o acesso só volta ao reativar a clínica)"}
          </p>

          <form onSubmit={salvarAcesso}>
            <div className="painel-dono-modulos-grid">
              <button
                type="button"
                className={`painel-dono-modulo-check ${modeloAcesso === "VITALICIO" ? "selecionado" : ""}`}
                onClick={() => setModeloAcesso("VITALICIO")}
                disabled={salvandoAcesso}
                aria-pressed={modeloAcesso === "VITALICIO"}
              >
                <span>
                  <strong>Vitalício</strong>
                  <small>
                    Acesso permanente, sem data de expiração. Para suspender,
                    troque para assinatura sem período válido ou suspenda a
                    clínica.
                  </small>
                </span>
              </button>

              <button
                type="button"
                className={`painel-dono-modulo-check ${modeloAcesso === "ASSINATURA" ? "selecionado" : ""}`}
                onClick={() => setModeloAcesso("ASSINATURA")}
                disabled={salvandoAcesso}
                aria-pressed={modeloAcesso === "ASSINATURA"}
              >
                <span>
                  <strong>Assinatura</strong>
                  <small>
                    Acesso válido só dentro do período abaixo. Depois do fim,
                    o sistema fica suspenso até você liberar.
                  </small>
                </span>
              </button>
            </div>

            {modeloAcesso === "ASSINATURA" && (
              <div className="painel-dono-cores">
                <label className="painel-dono-field">
                  <span>Início da assinatura</span>
                  <div>
                    <input
                      type="date"
                      value={assinaturaInicio}
                      onChange={(event) =>
                        setAssinaturaInicio(event.target.value)
                      }
                      disabled={salvandoAcesso}
                    />
                  </div>
                </label>

                <label className="painel-dono-field">
                  <span>Fim da assinatura</span>
                  <div>
                    <input
                      type="date"
                      value={assinaturaFim}
                      onChange={(event) =>
                        setAssinaturaFim(event.target.value)
                      }
                      disabled={salvandoAcesso}
                    />
                  </div>
                </label>
              </div>
            )}

            {modeloAcesso === "ASSINATURA" &&
              (!assinaturaInicio || !assinaturaFim) && (
                <div className="painel-dono-alert erro" role="alert">
                  <FiAlertTriangle />
                  <span>
                    Sem período válido, a clínica fica suspensa. Preencha
                    início e fim para liberar o acesso por assinatura.
                  </span>
                </div>
              )}

            <button
              type="submit"
              className="painel-dono-btn primary"
              disabled={salvandoAcesso}
            >
              <FiSave />
              {salvandoAcesso ? "Salvando..." : "Salvar acesso"}
            </button>
          </form>
        </section>

        <section className="painel-dono-card">
          <div className="painel-dono-section-header">
            <div>
              <h2>Atualização da base</h2>
              <p className="painel-dono-muted">
                Estrutura do banco de dados desta clínica. Quando o sistema
                ganha tabelas ou campos novos, eles são aplicados aqui, só
                na base desta clínica.
              </p>
            </div>

            <button
              type="button"
              className="painel-dono-btn ghost"
              onClick={() => void carregarEstadoBase()}
              disabled={carregandoBase || atualizandoBase}
            >
              <FiRefreshCw />
              Atualizar
            </button>
          </div>

          {carregandoBase ? (
            <p className="painel-dono-muted">
              Consultando o estado da base...
            </p>
          ) : erroBase ? (
            <div className="painel-dono-alert erro" role="alert">
              <FiAlertTriangle />
              <span>{erroBase}</span>
            </div>
          ) : !estadoBase ? null : estadoBase.falhadas.length > 0 ? (
            <div className="painel-dono-alert erro" role="alert">
              <FiAlertTriangle />
              <span>
                Uma atualização anterior falhou no meio (
                {estadoBase.falhadas.join(", ")}). Ela precisa ser resolvida
                manualmente antes de atualizar a base de novo.
              </span>
            </div>
          ) : estadoBase.emDia ? (
            <p className="painel-dono-muted">
              <FiCheckCircle /> Base em dia — todas as{" "}
              {estadoBase.totalDisponiveis} atualizações do sistema já estão
              aplicadas nesta clínica.
            </p>
          ) : (
            <>
              <p className="painel-dono-muted">
                <strong>
                  {contagemLegivel(estadoBase.pendentes.length, "atualização pendente", "atualizações pendentes")}
                </strong>{" "}
                para esta clínica: {estadoBase.pendentes.join(", ")}.
              </p>

              <button
                type="button"
                className="painel-dono-btn secondary"
                onClick={() => void atualizarBase()}
                disabled={atualizandoBase}
              >
                <FiDatabase />
                {atualizandoBase ? "Atualizando base..." : "Atualizar base"}
              </button>
            </>
          )}

          {resultadoBase && (
            <p className="painel-dono-muted">{resultadoBase}</p>
          )}
        </section>

        <section className="painel-dono-card">
          <div className="painel-dono-section-header">
            <div>
              <h2>Backup</h2>
              <p className="painel-dono-muted">
                Backup diário desta clínica no Google Drive (banco de dados
                e arquivos, em pasta separada por clínica). Restaurar volta
                a clínica ao estado do último backup.
              </p>
            </div>

            <button
              type="button"
              className="painel-dono-btn ghost"
              onClick={() => void carregarBackup()}
              disabled={carregandoBackup || restaurandoBackup}
            >
              <FiRefreshCw />
              Atualizar
            </button>
          </div>

          {carregandoBackup ? (
            <p className="painel-dono-muted">
              Consultando o último backup no Drive...
            </p>
          ) : erroBackup ? (
            <div className="painel-dono-alert erro" role="alert">
              <FiAlertTriangle />
              <span>{erroBackup}</span>
            </div>
          ) : !ultimoBackup ? (
            <p className="painel-dono-muted">
              Nenhum backup encontrado para esta clínica no Drive.
            </p>
          ) : (
            <>
              <p className="painel-dono-muted">
                Último backup:{" "}
                <strong>
                  {formatarDataHoraBackup(ultimoBackup.dataHora)}
                </strong>{" "}
                (horário de Brasília){" "}
                — {formatarTamanho(ultimoBackup.tamanhoBytes)}
                {ultimoBackup.arquivosIncluidos
                  ? ", com banco de dados e arquivos."
                  : ", só com o banco de dados (sem os arquivos)."}
              </p>

              <button
                type="button"
                className="painel-dono-btn secondary"
                onClick={() => void restaurarBackup()}
                disabled={restaurandoBackup}
              >
                <FiDatabase />
                {restaurandoBackup
                  ? "Restaurando backup..."
                  : "Restaurar último backup"}
              </button>
            </>
          )}
        </section>

        <section className="painel-dono-card">
          <h2>Identidade visual</h2>
          <p className="painel-dono-muted">
            Nome de exibição, cores, fontes e logo usados na tela de login e
            no sistema da clínica. O nome do sistema ({tenant.nomeSistema})
            não muda aqui — ele foi definido na criação.
          </p>

          <div className="painel-dono-tema-grid">
            <form onSubmit={salvarTema} className="painel-dono-form">
              <label className="painel-dono-field">
                <span>Nome de exibição (aparece no login da clínica)</span>
                <div>
                  <input
                    type="text"
                    value={nomeExibicao}
                    onChange={(event) => setNomeExibicao(event.target.value)}
                    placeholder={tenant.nomeSistema}
                    maxLength={120}
                    disabled={salvandoTema}
                  />
                </div>
                <small className="painel-dono-field-hint">
                  Vazio = usa o nome do sistema (“{tenant.nomeSistema}”).
                </small>
              </label>

              <div className="painel-dono-cores">
                <label className="painel-dono-field">
                  <span>Cor primária</span>
                  <div className="painel-dono-cor-input">
                    <input
                      type="color"
                      value={corPrimaria}
                      onChange={(event) => setCorPrimaria(event.target.value)}
                      disabled={salvandoTema}
                      aria-label="Cor primária"
                    />
                    <input
                      type="text"
                      value={corPrimaria}
                      onChange={(event) => setCorPrimaria(event.target.value)}
                      disabled={salvandoTema}
                      maxLength={7}
                    />
                  </div>
                </label>

                <label className="painel-dono-field">
                  <span>Cor de fundo</span>
                  <div className="painel-dono-cor-input">
                    <input
                      type="color"
                      value={corFundo}
                      onChange={(event) => setCorFundo(event.target.value)}
                      disabled={salvandoTema}
                      aria-label="Cor de fundo"
                    />
                    <input
                      type="text"
                      value={corFundo}
                      onChange={(event) => setCorFundo(event.target.value)}
                      disabled={salvandoTema}
                      maxLength={7}
                    />
                  </div>
                </label>

                <label className="painel-dono-field">
                  <span>Cor do texto</span>
                  <div className="painel-dono-cor-input">
                    <input
                      type="color"
                      value={corTexto}
                      onChange={(event) => setCorTexto(event.target.value)}
                      disabled={salvandoTema}
                      aria-label="Cor do texto"
                    />
                    <input
                      type="text"
                      value={corTexto}
                      onChange={(event) => setCorTexto(event.target.value)}
                      disabled={salvandoTema}
                      maxLength={7}
                    />
                  </div>
                </label>
              </div>

              <label className="painel-dono-field">
                <span>Fonte dos títulos</span>
                <div>
                  <input
                    type="text"
                    value={fonteTitulo}
                    onChange={(event) => setFonteTitulo(event.target.value)}
                    maxLength={60}
                    disabled={salvandoTema}
                  />
                </div>
              </label>

              <label className="painel-dono-field">
                <span>Fonte dos textos</span>
                <div>
                  <input
                    type="text"
                    value={fonteTexto}
                    onChange={(event) => setFonteTexto(event.target.value)}
                    maxLength={60}
                    disabled={salvandoTema}
                  />
                </div>
              </label>

              <label className="painel-dono-field">
                <span>URL do logo (opcional)</span>
                <div>
                  <input
                    type="url"
                    value={logoUrl}
                    onChange={(event) => setLogoUrl(event.target.value)}
                    placeholder="https://..."
                    disabled={salvandoTema}
                  />
                </div>
              </label>

              <button
                type="submit"
                className="painel-dono-btn primary"
                disabled={salvandoTema}
              >
                <FiSave />
                {salvandoTema ? "Salvando..." : "Salvar identidade visual"}
              </button>
            </form>

            <div className="painel-dono-preview">
              <span className="painel-dono-preview-label">
                Prévia ao vivo — tela de login da clínica
              </span>

              <div
                className="painel-dono-preview-card"
                style={{
                  backgroundColor: corFundo,
                  color: corTexto,
                  fontFamily: fonteTexto,
                }}
              >
                <span
                  className="painel-dono-preview-logo"
                  style={{ backgroundColor: corPrimaria }}
                >
                  {logoUrl.trim() ? (
                    <img src={logoUrl.trim()} alt="Logo da clínica" />
                  ) : (
                    iniciaisDoNome(nomeExibicaoEfetivo)
                  )}
                </span>

                <strong style={{ fontFamily: fonteTitulo }}>
                  {nomeExibicaoEfetivo.toUpperCase()}
                </strong>

                <span className="painel-dono-preview-title">
                  Bem-vindo ao {nomeExibicaoEfetivo}
                </span>

                <span
                  className="painel-dono-preview-button"
                  style={{ backgroundColor: corPrimaria }}
                >
                  Entrar no sistema
                </span>
              </div>
            </div>
          </div>
        </section>

        <section className="painel-dono-card">
          <h2>Módulos da clínica</h2>
          <p className="painel-dono-muted">
            Os módulos base são sempre ativos e não podem ser desligados. Os
            opcionais podem ser ligados e desligados por clínica, respeitando
            as dependências (o sistema recusa combinações inválidas).
          </p>

          <form onSubmit={salvarModulos}>
            <h3 className="painel-dono-subtitulo">Sempre ativos (base)</h3>

            <div className="painel-dono-modulos-grid">
              {MODULOS_BASE.map((modulo) => (
                <label
                  key={modulo}
                  className="painel-dono-modulo-check travado"
                >
                  <input type="checkbox" checked disabled />
                  <span>
                    <strong>{rotuloModulo(modulo)}</strong>
                    <small>Sempre ativo</small>
                  </span>
                </label>
              ))}
            </div>

            <h3 className="painel-dono-subtitulo">Opcionais</h3>

            <div className="painel-dono-modulos-grid">
              {MODULOS_OPCIONAIS.map((modulo) => {
                const dependencias = DEPENDENCIAS_MODULOS[modulo] || [];

                return (
                  <label
                    key={modulo}
                    className="painel-dono-modulo-check"
                  >
                    <input
                      type="checkbox"
                      checked={modulosSelecionados.includes(modulo)}
                      onChange={() => alternarModulo(modulo)}
                      disabled={salvandoModulos}
                    />
                    <span>
                      <strong>{rotuloModulo(modulo)}</strong>
                      {dependencias.length > 0 && (
                        <small>
                          Depende de:{" "}
                          {dependencias
                            .map((dep) => rotuloModulo(dep))
                            .join(", ")}
                        </small>
                      )}
                    </span>
                  </label>
                );
              })}
            </div>

            {avisosDependencia.length > 0 && (
              <div className="painel-dono-alert erro" role="alert">
                <FiAlertTriangle />
                <span>{avisosDependencia.join(" ")}</span>
              </div>
            )}

            <button
              type="submit"
              className="painel-dono-btn primary"
              disabled={salvandoModulos}
            >
              <FiSave />
              {salvandoModulos ? "Salvando..." : "Salvar módulos"}
            </button>
          </form>
        </section>

        <section className="painel-dono-card">
          <h2>Domínios</h2>
          <p className="painel-dono-muted">
            Endereços pelos quais a clínica acessa o sistema. O domínio
            principal é o endereço padrão da clínica.
          </p>

          <ul className="painel-dono-dominio-list">
            {tenant.dominios.map((dominio) => (
              <li key={dominio.id}>
                <span>
                  <FiGlobe />
                  <strong>{dominio.host}</strong>
                  <span className="painel-dono-muted">
                    {dominio.tipo === "SUBDOMINIO"
                      ? "Subdomínio"
                      : "Personalizado"}
                  </span>
                  {dominio.principal && (
                    <span className="painel-dono-badge principal">
                      Principal
                    </span>
                  )}
                </span>

                <button
                  type="button"
                  className="painel-dono-btn ghost perigo"
                  onClick={() => void excluirDominio(dominio.id, dominio.host)}
                  aria-label={`Remover domínio ${dominio.host}`}
                >
                  <FiTrash2 />
                  Remover
                </button>
              </li>
            ))}

            {tenant.dominios.length === 0 && (
              <li className="painel-dono-muted">
                Nenhum domínio cadastrado.
              </li>
            )}
          </ul>

          <form
            onSubmit={adicionarNovoDominio}
            className="painel-dono-dominio-form"
          >
            <label className="painel-dono-field">
              <span>Adicionar domínio (host)</span>
              <div>
                <FiGlobe />
                <input
                  type="text"
                  value={novoHost}
                  onChange={(event) => setNovoHost(event.target.value)}
                  placeholder="clinica.seudominio.com.br"
                  disabled={adicionandoDominio}
                  required
                  minLength={3}
                  maxLength={253}
                />
              </div>
            </label>

            <label className="painel-dono-field">
              <span>Tipo</span>
              <div>
                <select
                  value={novoTipo}
                  onChange={(event) =>
                    setNovoTipo(event.target.value as TipoDominio)
                  }
                  disabled={adicionandoDominio}
                >
                  <option value="PERSONALIZADO">Personalizado</option>
                  <option value="SUBDOMINIO">Subdomínio</option>
                </select>
              </div>
            </label>

            <label className="painel-dono-check-inline">
              <input
                type="checkbox"
                checked={novoPrincipal}
                onChange={(event) => setNovoPrincipal(event.target.checked)}
                disabled={adicionandoDominio}
              />
              <span>Definir como principal</span>
            </label>

            <button
              type="submit"
              className="painel-dono-btn secondary"
              disabled={adicionandoDominio}
            >
              <FiPlus />
              {adicionandoDominio ? "Adicionando..." : "Adicionar domínio"}
            </button>
          </form>
          <p className="painel-dono-muted">
            Pode colar com porta ou com http:// — só o endereço é guardado.
          </p>
        </section>

        <section className="painel-dono-card perigo">
          <h2>Área de perigo</h2>
          <p className="painel-dono-muted">
            Excluir apaga esta clínica por completo: banco de dados,
            arquivos e acesso pelo endereço dela. Antes de apagar, o
            sistema guarda um backup de segurança do estado atual no
            servidor. Nenhuma outra clínica é afetada.
          </p>

          <button
            type="button"
            className="painel-dono-btn danger"
            onClick={() => void excluirClinica()}
            disabled={excluindoClinica}
          >
            <FiTrash2 />
            {excluindoClinica ? "Excluindo clínica..." : "Excluir clínica"}
          </button>
        </section>

        <section className="painel-dono-card">
          <div className="painel-dono-section-header">
            <div>
              <h2>Logs de provisionamento</h2>
              <p className="painel-dono-muted">
                Histórico da criação e das migrations desta clínica (últimos
                100 registros).
              </p>
            </div>

            <button
              type="button"
              className="painel-dono-btn ghost"
              onClick={() => void carregar()}
            >
              <FiRefreshCw />
              Atualizar
            </button>
          </div>

          {logs.length === 0 ? (
            <p className="painel-dono-muted">Nenhum log registrado.</p>
          ) : (
            <ul className="painel-dono-log-list">
              {logs.map((log) => (
                <li key={log.id}>
                  <span
                    className={`painel-dono-badge log-${log.status.toLowerCase()}`}
                  >
                    {formatarValorClinica(log.status)}
                  </span>
                  <strong>{log.etapa}</strong>
                  {log.detalhe && (
                    <span className="painel-dono-muted">{log.detalhe}</span>
                  )}
                  <span className="painel-dono-muted">
                    {formatarDataHora(log.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}

// ---------------------------------------------------------------------------
// Componente principal: login próprio, depois lista / criar / detalhe.
// ---------------------------------------------------------------------------

function PainelDono() {
  const { id } = useParams();
  const [autenticado, setAutenticado] = useState(estaAutenticadoPainel());
  const [usuario, setUsuario] = useState<UsuarioPainel | null>(
    obterUsuarioPainel(),
  );
  const [visao, setVisao] = useState<"lista" | "criar">("lista");

  // Ao sair do detalhe (rota /painel-dono/tenants/:id) de volta para a
  // lista, volta a mostrar a lista — e não o formulário de criar, caso
  // a criação tenha terminado navegando para o detalhe.
  useEffect(() => {
    if (!id) {
      setVisao("lista");
    }
  }, [id]);

  useEffect(() => {
    function aoExpirarSessao() {
      setAutenticado(false);
      setUsuario(null);
    }

    window.addEventListener("painel-dono:sessao-expirada", aoExpirarSessao);

    return () =>
      window.removeEventListener(
        "painel-dono:sessao-expirada",
        aoExpirarSessao,
      );
  }, []);

  function sair() {
    limparSessaoPainel();
    setAutenticado(false);
    setUsuario(null);
    setVisao("lista");
  }

  if (!autenticado) {
    return (
      <LoginPainel
        onLogin={(usuarioLogado) => {
          setUsuario(usuarioLogado);
          setAutenticado(true);
        }}
      />
    );
  }

  if (id) {
    return <DetalheTenant id={id} />;
  }

  if (visao === "criar") {
    return <CriarTenant onVoltar={() => setVisao("lista")} />;
  }

  return (
    <ListaTenants
      usuario={usuario}
      onSair={sair}
      onNovaClinica={() => setVisao("criar")}
    />
  );
}

export default PainelDono;
