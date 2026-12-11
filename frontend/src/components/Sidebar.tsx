import {
  FiActivity,
  FiBarChart2,
  FiCalendar,
  FiCheckSquare,
  FiChevronLeft,
  FiClipboard,
  FiCpu,
  FiDollarSign,
  FiFileText,
  FiGrid,
  FiLogOut,
  FiSettings,
  FiSliders,
  FiSmile,
  FiTool,
  FiShield,
  FiUsers,
} from "react-icons/fi";

import {
  FaWhatsapp,
} from "react-icons/fa";

import {
  NavLink,
} from "react-router-dom";

import {
  useAuth,
} from "../contexts/AuthContext";

import {
  obterModulosPublicadosPorSecao,
} from "../modules/modulos-publicados";

import {
  moduloTenantHabilitado,
  nomeClinicaExibicao,
} from "../services/tenant-contexto";

import type {
  ModuloPublicado,
  RecursoModuloPublicado,
  SecaoModuloPublicado,
} from "../modules/modulos-publicados";

import type {
  AreaSistema,
  PerfilUsuario,
} from "../types/auth";

import {
  usuarioPodeAcessarIndividual,
} from "../utils/permissoes-usuario";

import "./sidebar.css";

interface SidebarProps {
  aberto: boolean;
  aoFechar: () => void;
}

const nomesPerfil:
  Record<
    PerfilUsuario,
    string
  > = {
    ADMIN:
      "Administrador",

    RECEPCAO:
      "Recep\u00e7\u00e3o",

    PROFISSIONAL:
      "Profissional",

    FINANCEIRO:
      "Financeiro",
  };

const nomesArea:
  Record<
    AreaSistema,
    string
  > = {
    HARMONIZACAO:
      "Harmoniza\u00e7\u00e3o",

    ODONTOLOGIA:
      "Odontologia",
  };

function obterIniciais(
  nome:
    string |
    null |
    undefined,
) {
  const palavras =
    String(
      nome ||
        "Usu\u00e1rio",
    )
      .trim()
      .split(/\s+/)
      .filter(Boolean);

  if (
    palavras.length ===
    1
  ) {
    return palavras[0]
      .slice(
        0,
        2,
      )
      .toUpperCase();
  }

  return (
    `${palavras[0]?.charAt(0) || ""}${
      palavras[
        palavras.length - 1
      ]?.charAt(0) || ""
    }`
  ).toUpperCase();
}

// Iniciais da marca da clínica (primeiras duas palavras), igual ao
// monograma da tela de login: "Clínica Sorriso Validação" -> "CS".
function iniciaisDaMarca(nome: string): string {
  const palavras = nome.split(/\s+/).filter(Boolean);

  return palavras
    .slice(0, 2)
    .map((palavra) => palavra[0]?.toUpperCase() || "")
    .join("");
}

function ItemModuloPublicado({
  modulo,
  aoFechar,
}: {
  modulo:
    ModuloPublicado;

  aoFechar:
    () => void;
}) {
  const Icone =
    modulo.Icone;

  return (
    <NavLink
      to={
        modulo.rota
      }
      onClick={
        aoFechar
      }
      className={({
        isActive,
      }) =>
        isActive
          ? "active"
          : ""
      }
    >
      <Icone />

      <span>
        {modulo.titulo}
      </span>
    </NavLink>
  );
}

function obterModulosPermitidos(
  secao:
    SecaoModuloPublicado,

  perfil:
    PerfilUsuario,

  area:
    AreaSistema,

  modulosPermitidos:
    readonly string[],

  // Módulos habilitados para a clínica (null = single-tenant, tudo liberado).
  modulosTenant:
    readonly string[] | null = null,
) {
  return obterModulosPublicadosPorSecao(
    secao,
  ).filter(
    (
      modulo,
    ) => {
      const perfis =
        modulo
          .perfisVisualizar as
          readonly PerfilUsuario[];

      const recurso =
        modulo.recurso as
          RecursoModuloPublicado;

      return (
        perfis.includes(
          perfil,
        ) &&
        usuarioPodeAcessarIndividual(
          perfil,
          recurso,
          area,
          modulosPermitidos,
        ) &&
        moduloTenantHabilitado(
          modulosTenant,
          recurso,
        )
      );
    },
  );
}

function SecaoModulos({
  titulo,
  modulos,
  aoFechar,
}: {
  titulo:
    string;

  modulos:
    readonly ModuloPublicado[];

  aoFechar:
    () => void;
}) {
  if (
    modulos.length ===
    0
  ) {
    return null;
  }

  return (
    <div className="sidebar-section">
      <span className="sidebar-section-title">
        {titulo}
      </span>

      <nav className="sidebar-navigation">
        {modulos.map(
          (
            modulo,
          ) => (
            <ItemModuloPublicado
              key={
                modulo.recurso
              }
              modulo={
                modulo
              }
              aoFechar={
                aoFechar
              }
            />
          ),
        )}
      </nav>
    </div>
  );
}

function Sidebar({
  aberto,
  aoFechar,
}: SidebarProps) {
  const {
    usuario,
    areaAtiva,
    contextoTenant,
    sair,
  } =
    useAuth();

  // Módulos habilitados para a clínica (null = single-tenant).
  const modulosTenant =
    contextoTenant?.modulos ?? null;

  const construtorIaHabilitado =
    import.meta.env
      .VITE_AI_BUILDER_ENABLED ===
    "true";

  if (!usuario) {
    return null;
  }

  const areaEfetiva:
    AreaSistema =
      areaAtiva ||
      usuario
        .areaInicialEfetiva;

  function encerrarSessao() {
    aoFechar();
    sair();
  }

  const modulosGestao =
    obterModulosPermitidos(
      "GESTAO",
      usuario.perfil,
      areaEfetiva,
      usuario.modulosPermitidos,
      modulosTenant,
    );

  const modulosClinica =
    obterModulosPermitidos(
      "CLINICA",
      usuario.perfil,
      areaEfetiva,
      usuario.modulosPermitidos,
      modulosTenant,
    );

  const modulosFinanceiro =
    obterModulosPermitidos(
      "FINANCEIRO",
      usuario.perfil,
      areaEfetiva,
      usuario.modulosPermitidos,
      modulosTenant,
    );

  const modulosAdministracao =
    obterModulosPermitidos(
      "ADMINISTRACAO",
      usuario.perfil,
      areaEfetiva,
      usuario.modulosPermitidos,
      modulosTenant,
    );

  const exibirConstrutorIa =
    construtorIaHabilitado &&
    usuarioPodeAcessarIndividual(
      usuario.perfil,
      "CONSTRUTOR_IA",
      areaEfetiva,
      usuario.modulosPermitidos,
    );

  const exibirUsuarios =
    usuarioPodeAcessarIndividual(
      usuario.perfil,
      "USUARIOS",
      areaEfetiva,
      usuario.modulosPermitidos,
    );

  const exibirAuditoria =
    usuarioPodeAcessarIndividual(
      usuario.perfil,
      "AUDITORIA",
      areaEfetiva,
      usuario.modulosPermitidos,
    );

  const exibirAdministracao =
    modulosAdministracao.length >
      0 ||
    exibirUsuarios ||
    exibirAuditoria ||
    exibirConstrutorIa;

  return (
    <aside
      className={`main-sidebar ${
        aberto
          ? "is-open"
          : ""
      }`}
    >
      <div className="sidebar-brand">
        <div className="sidebar-logo">
          {iniciaisDaMarca(
            nomeClinicaExibicao(contextoTenant),
          )}
        </div>

        <div>
          <strong>
            {nomeClinicaExibicao(contextoTenant)}
          </strong>

          <span>
            {"Gest\u00e3o da cl\u00ednica"}
          </span>
        </div>
      </div>

      <button
        type="button"
        className="sidebar-mobile-close"
        onClick={
          aoFechar
        }
        aria-label="Fechar menu"
      >
        <FiChevronLeft />
      </button>

      <div className="sidebar-area-context">
        <span className="sidebar-area-context-icon">
          <FiGrid />
        </span>

        <div>
          <small>
            Ambiente ativo
          </small>

          <strong>
            {
              nomesArea[
                areaEfetiva
              ]
            }
          </strong>
        </div>
      </div>

      <div className="sidebar-section">
        <span className="sidebar-section-title">
          {"Gest\u00e3o"}
        </span>

        <nav className="sidebar-navigation">
          {usuarioPodeAcessarIndividual(
            usuario.perfil,
            "DASHBOARD",
            areaEfetiva,
            usuario.modulosPermitidos,
          ) && (
            <NavLink
              end
              to="/dashboard"
              onClick={
                aoFechar
              }
              className={({
                isActive,
              }) =>
                isActive
                  ? "active"
                  : ""
              }
            >
              <FiBarChart2 />

              <span>
                Dashboard
              </span>
            </NavLink>
          )}

          {/* ATENDIMENTO_FLUXO_GUIADO_V1 — guia passo a passo do atendimento.
              Usa os recursos base PACIENTES/AGENDA: se os módulos base do
              tenant estiverem desligados, o item some (na prática os
              módulos base nunca desligam). */}
          {(usuarioPodeAcessarIndividual(
            usuario.perfil,
            "PACIENTES",
            areaEfetiva,
            usuario.modulosPermitidos,
          ) ||
            usuarioPodeAcessarIndividual(
              usuario.perfil,
              "AGENDA",
              areaEfetiva,
              usuario.modulosPermitidos,
            )) &&
            moduloTenantHabilitado(
              modulosTenant,
              "PACIENTES",
            ) &&
            moduloTenantHabilitado(
              modulosTenant,
              "AGENDA",
            ) && (
            <NavLink
              to="/atendimento"
              onClick={
                aoFechar
              }
              className={({
                isActive,
              }) =>
                isActive
                  ? "active"
                  : ""
              }
            >
              <FiClipboard />

              <span>
                Atendimento
              </span>
            </NavLink>
          )}

          {usuarioPodeAcessarIndividual(
            usuario.perfil,
            "GESTAO_FINANCEIRA",
            areaEfetiva,
            usuario.modulosPermitidos,
          ) && (
            <NavLink
              to="/financeiro"
              onClick={
                aoFechar
              }
              className={({
                isActive,
              }) =>
                isActive
                  ? "active"
                  : ""
              }
            >
              <FiDollarSign />

              <span>
                {"Gest\u00e3o Financeira"}
              </span>
            </NavLink>
          )}

          {usuarioPodeAcessarIndividual(
            usuario.perfil,
            "PRODUCAO_REPASSE",
            areaEfetiva,
            usuario.modulosPermitidos,
          ) &&
            moduloTenantHabilitado(
              modulosTenant,
              "PRODUCAO_REPASSE",
            ) && (
            <NavLink
              to="/producao-repasse"
              onClick={
                aoFechar
              }
              className={({
                isActive,
              }) =>
                isActive
                  ? "active"
                  : ""
              }
            >
              <FiActivity />

              <span>
                {usuario.perfil ===
                "PROFISSIONAL"
                  ? "Minha Produção"
                  : "Produção e Repasses"}
              </span>
            </NavLink>
          )}

          {usuarioPodeAcessarIndividual(
            usuario.perfil,
            "RELATORIOS",
            areaEfetiva,
            usuario.modulosPermitidos,
          ) &&
            moduloTenantHabilitado(
              modulosTenant,
              "RELATORIOS",
            ) && (
            <NavLink
              to="/relatorios"
              onClick={
                aoFechar
              }
              className={({
                isActive,
              }) =>
                isActive
                  ? "active"
                  : ""
              }
            >
              <FiFileText />

              <span>
                {"Relat\u00f3rios Gerenciais"}
              </span>
            </NavLink>
          )}

          {usuarioPodeAcessarIndividual(
            usuario.perfil,
            "MARKETING",
            areaEfetiva,
            usuario.modulosPermitidos,
          ) &&
            moduloTenantHabilitado(
              modulosTenant,
              "MARKETING",
            ) && (
            <NavLink
              to="/marketing"
              onClick={
                aoFechar
              }
              className={({ isActive }) =>
                isActive
                  ? "active"
                  : ""
              }
            >
              <FiBarChart2 />

              <span>
                Marketing
              </span>
            </NavLink>
          )}

          {usuarioPodeAcessarIndividual(
            usuario.perfil,
            "AGENDA",
            areaEfetiva,
            usuario.modulosPermitidos,
          ) && (
            <NavLink
              to="/agenda"
              onClick={
                aoFechar
              }
              className={({
                isActive,
              }) =>
                isActive
                  ? "active"
                  : ""
              }
            >
              <FiCalendar />

              <span>
                Agenda
              </span>
            </NavLink>
          )}

          {usuarioPodeAcessarIndividual(
            usuario.perfil,
            "CONFIRMACOES",
            areaEfetiva,
            usuario.modulosPermitidos,
          ) && (
            <NavLink
              to="/confirmacoes"
              onClick={
                aoFechar
              }
              className={({
                isActive,
              }) =>
                isActive
                  ? "active"
                  : ""
              }
            >
              <FiCheckSquare />

              <span>
                {"Confirma\u00e7\u00f5es"}
              </span>
            </NavLink>
          )}

          {usuarioPodeAcessarIndividual(
            usuario.perfil,
            "WHATSAPP",
            areaEfetiva,
            usuario.modulosPermitidos,
          ) &&
            moduloTenantHabilitado(
              modulosTenant,
              "WHATSAPP",
            ) && (
            <NavLink
              to="/whatsapp"
              onClick={
                aoFechar
              }
              className={({
                isActive,
              }) =>
                isActive
                  ? "active"
                  : ""
              }
            >
              <FaWhatsapp />

              <span>
                WhatsApp
              </span>
            </NavLink>
          )}

          {usuarioPodeAcessarIndividual(
            usuario.perfil,
            "ORTODONTIA",
            areaEfetiva,
            usuario.modulosPermitidos,
          ) &&
            moduloTenantHabilitado(
              modulosTenant,
              "ORTODONTIA",
            ) && (
            <NavLink
              to="/ortodontia"
              onClick={
                aoFechar
              }
              className={({
                isActive,
              }) =>
                isActive
                  ? "active"
                  : ""
              }
            >
              <FiSmile />

              <span>
                Ortodontia
              </span>
            </NavLink>
          )}

          {usuarioPodeAcessarIndividual(
            usuario.perfil,
            "LABORATORIO_PROTESE",
            areaEfetiva,
            usuario.modulosPermitidos,
          ) &&
            moduloTenantHabilitado(
              modulosTenant,
              "LABORATORIO_PROTESE",
            ) && (
            <NavLink
              to="/laboratorio-protese"
              onClick={
                aoFechar
              }
              className={({
                isActive,
              }) =>
                isActive
                  ? "active"
                  : ""
              }
            >
              <FiTool />

              <span>
                Laboratório de Prótese
              </span>
            </NavLink>
          )}

          {usuarioPodeAcessarIndividual(
            usuario.perfil,
            "PACIENTES",
            areaEfetiva,
            usuario.modulosPermitidos,
          ) && (
            <NavLink
              to="/pacientes"
              onClick={
                aoFechar
              }
              className={({
                isActive,
              }) =>
                isActive
                  ? "active"
                  : ""
              }
            >
              <FiUsers />

              <span>
                Pacientes
              </span>
            </NavLink>
          )}

          {usuarioPodeAcessarIndividual(
            usuario.perfil,
            "PACIENTES",
            areaEfetiva,
            usuario.modulosPermitidos,
          ) && (
            <NavLink
              to="/orcamentos"
              onClick={
                aoFechar
              }
              className={({
                isActive,
              }) =>
                isActive
                  ? "active"
                  : ""
              }
            >
              <FiFileText />

              <span>
                Orçamentos
              </span>
            </NavLink>
          )}

          {usuarioPodeAcessarIndividual(
            usuario.perfil,
            "DASHBOARD_PACIENTES",
            areaEfetiva,
            usuario.modulosPermitidos,
          ) &&
            moduloTenantHabilitado(
              modulosTenant,
              "DASHBOARD_PACIENTES",
            ) && (
            <NavLink
              to="/dashboard-pacientes"
              onClick={
                aoFechar
              }
              className={({
                isActive,
              }) =>
                isActive
                  ? "active"
                  : ""
              }
            >
              <FiBarChart2 />

              <span>
                Dashboard de Pacientes
              </span>
            </NavLink>
          )}

          {modulosGestao.map(
            (
              modulo,
            ) => (
              <ItemModuloPublicado
                key={
                  modulo.recurso
                }
                modulo={
                  modulo
                }
                aoFechar={
                  aoFechar
                }
              />
            ),
          )}
        </nav>
      </div>

      <SecaoModulos
        titulo={
          "Cl\u00ednica"
        }
        modulos={
          modulosClinica
        }
        aoFechar={
          aoFechar
        }
      />

      <SecaoModulos
        titulo="Financeiro"
        modulos={
          modulosFinanceiro
        }
        aoFechar={
          aoFechar
        }
      />

      {exibirAdministracao && (
        <div className="sidebar-section">
          <span className="sidebar-section-title">
            {
              "Administra\u00e7\u00e3o"
            }
          </span>

          <nav className="sidebar-navigation">
            {modulosAdministracao.map(
              (
                modulo,
              ) => (
                <ItemModuloPublicado
                  key={
                    modulo.recurso
                  }
                  modulo={
                    modulo
                  }
                  aoFechar={
                    aoFechar
                  }
                />
              ),
            )}

            {exibirUsuarios && (
              <NavLink
                to="/usuarios"
                onClick={
                  aoFechar
                }
                className={({
                  isActive,
                }) =>
                  isActive
                    ? "active"
                    : ""
                }
              >
                <FiSettings />

                <span>
                  {
                    "Usu\u00e1rios e permiss\u00f5es"
                  }
                </span>
              </NavLink>
            )}

            {exibirAuditoria && (
              <NavLink
                to="/auditoria"
                onClick={
                  aoFechar
                }
                className={({
                  isActive,
                }) =>
                  isActive
                    ? "active"
                    : ""
                }
              >
                <FiActivity />

                <span>
                  {
                    "Auditoria e hist\u00f3rico"
                  }
                </span>
              </NavLink>
            )}

            {exibirConstrutorIa && (
              <NavLink
                to="/construtor-ia"
                onClick={
                  aoFechar
                }
                className={({
                  isActive,
                }) =>
                  isActive
                    ? "active"
                    : ""
                }
              >
                <FiCpu />

                <span>
                  Construtor IA
                </span>
              </NavLink>
            )}
          </nav>
        </div>
      )}

      <div className="sidebar-footer">
        <NavLink
          to="/configuracoes/aparencia"
          onClick={aoFechar}
          className={({ isActive }) => isActive ? "sidebar-appearance-link active" : "sidebar-appearance-link"}
        >
          <FiSliders />
          <span>Aparência</span>
        </NavLink>

        <div className="sidebar-user-card">
          <div className="sidebar-user-avatar">
            {obterIniciais(
              usuario.nome,
            )}
          </div>

          <div className="sidebar-user-info">
            <strong>
              {usuario.nome}
            </strong>

            <span>
              <FiShield />

              {
                nomesPerfil[
                  usuario.perfil
                ]
              }
            </span>

            <small className="sidebar-user-area">
              {
                nomesArea[
                  areaEfetiva
                ]
              }
            </small>
          </div>

          <button
            type="button"
            className="sidebar-logout-button"
            onClick={
              encerrarSessao
            }
            title="Sair do sistema"
            aria-label="Sair do sistema"
          >
            <FiLogOut />
          </button>
        </div>

        <div className="sidebar-footer-status">
          <span />

          <div>
            <strong>
              Sistema conectado
            </strong>

            <small>
              {nomeClinicaExibicao(contextoTenant)}
            </small>
          </div>
        </div>
      </div>
    </aside>
  );
}

export default Sidebar;
