import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import type {
  ReactNode,
} from "react";

import api from "../services/api";

import {
  armazenarSessao,
  atualizarContextoArmazenado,
  atualizarUsuarioArmazenado,
  definirAreaAtivaArmazenada,
  limparSessaoArmazenada,
  obterAreaAtivaArmazenada,
  obterConfiguracaoClinicaArmazenada,
  obterTokenAutenticacao,
  obterUsuarioArmazenado,
} from "../services/auth-storage";

import type {
  AreaSistema,
  ConfiguracaoClinicaAutenticacao,
  RespostaLogin,
  RespostaUsuarioAutenticado,
  UsuarioAutenticado,
} from "../types/auth";
import { aplicarTema, resolverCorTema } from "../utils/tema";

import {
  nomeClinicaExibicao,
  obterContextoTenant,
} from "../services/tenant-contexto";

import { aplicarTituloPagina } from "../utils/titulo-pagina";

import type {
  ContextoTenant,
} from "../services/tenant-contexto";

interface AuthContextData {
  usuario:
    UsuarioAutenticado | null;

  configuracaoClinica:
    ConfiguracaoClinicaAutenticacao | null;

  areaAtiva:
    AreaSistema | null;

  // Tema e módulos da clínica, resolvidos pelo domínio (antes do login).
  // null até carregar; modulos null = single-tenant (tudo liberado).
  contextoTenant:
    ContextoTenant | null;

  autenticado:
    boolean;

  carregandoSessao:
    boolean;

  entrar: (
    email: string,
    senha: string,
  ) => Promise<UsuarioAutenticado>;

  sair: () => void;

  atualizarUsuario: (
    usuario:
      UsuarioAutenticado,
  ) => void;

  definirAreaAtiva: (
    area:
      AreaSistema,
  ) => void;
}

interface AuthProviderProps {
  children:
    ReactNode;
}

const AuthContext =
  createContext<AuthContextData | undefined>(
    undefined,
  );

function AuthProvider({
  children,
}: AuthProviderProps) {
  const [
    usuario,
    setUsuario,
  ] =
    useState<UsuarioAutenticado | null>(
      obterUsuarioArmazenado(),
    );

  const [
    configuracaoClinica,
    setConfiguracaoClinica,
  ] =
    useState<ConfiguracaoClinicaAutenticacao | null>(
      obterConfiguracaoClinicaArmazenada(),
    );

  const [
    areaAtiva,
    setAreaAtiva,
  ] =
    useState<AreaSistema | null>(
      obterAreaAtivaArmazenada(),
    );

  const [
    carregandoSessao,
    setCarregandoSessao,
  ] =
    useState(true);

  const [
    contextoTenant,
    setContextoTenant,
  ] =
    useState<ContextoTenant | null>(
      null,
    );

  function sair() {
    limparSessaoArmazenada();

    setUsuario(
      null,
    );

    setConfiguracaoClinica(
      null,
    );

    setAreaAtiva(
      null,
    );

    aplicarTema(resolverCorTema({ corClinica: contextoTenant?.tema.corPrimaria }));
  }

  function definirAreaAtiva(
    novaArea:
      AreaSistema,
  ) {
    if (
      !usuario ||
      !usuario
        .areasAcesso
        .includes(
          novaArea,
        )
    ) {
      return;
    }

    definirAreaAtivaArmazenada(
      novaArea,
    );

    setAreaAtiva(
      novaArea,
    );
  }

  function atualizarUsuario(
    novoUsuario:
      UsuarioAutenticado,
  ) {
    atualizarUsuarioArmazenado(
      novoUsuario,
    );

    setUsuario(
      novoUsuario,
    );

    const areaAtual =
      obterAreaAtivaArmazenada();

    setAreaAtiva(
      areaAtual &&
      novoUsuario
        .areasAcesso
        .includes(
          areaAtual,
        )
        ? areaAtual
        : novoUsuario
            .areaInicialEfetiva,
    );
  }

  function atualizarContexto(
    novoUsuario:
      UsuarioAutenticado,
    novaConfiguracao:
      ConfiguracaoClinicaAutenticacao,
  ) {
    atualizarContextoArmazenado(
      novoUsuario,
      novaConfiguracao,
    );

    setUsuario(
      novoUsuario,
    );

    setConfiguracaoClinica(
      novaConfiguracao,
    );

    const areaSalva =
      obterAreaAtivaArmazenada();

    setAreaAtiva(
      areaSalva &&
      novoUsuario
        .areasAcesso
        .includes(
          areaSalva,
        )
        ? areaSalva
        : novoUsuario
            .areaInicialEfetiva,
    );
  }

  async function validarSessao() {
    const token =
      obterTokenAutenticacao();

    if (!token) {
      setUsuario(
        null,
      );

      setConfiguracaoClinica(
        null,
      );

      setAreaAtiva(
        null,
      );

      setCarregandoSessao(
        false,
      );

      return;
    }

    try {
      const response =
        await api.get<RespostaUsuarioAutenticado>(
          "/auth/me",
        );

      atualizarContexto(
        response.data
          .usuario,
        response.data
          .configuracaoClinica,
      );
    } catch (error) {
      console.error(
        "Não foi possível validar a sessão:",
        error,
      );

      sair();
    } finally {
      setCarregandoSessao(
        false,
      );
    }
  }

  async function entrar(
    email: string,
    senha: string,
  ) {
    const response =
      await api.post<RespostaLogin>(
        "/auth/login",
        {
          email,
          senha,
        },
      );

    armazenarSessao(
      response.data.token,
      response.data
        .usuario,
      response.data
        .configuracaoClinica,
    );

    setUsuario(
      response.data
        .usuario,
    );

    setConfiguracaoClinica(
      response.data
        .configuracaoClinica,
    );

    setAreaAtiva(
      response.data
        .usuario
        .areaInicialEfetiva,
    );

    return response.data
      .usuario;
  }

  useEffect(() => {
    void obterContextoTenant().then((contexto) => {
      setContextoTenant(contexto);
    });

    void validarSessao();

    function encerrarSessaoExpirada() {
      limparSessaoArmazenada();

      setUsuario(
        null,
      );

      setConfiguracaoClinica(
        null,
      );

      setAreaAtiva(
        null,
      );

      setCarregandoSessao(
        false,
      );
    }

    window.addEventListener(
      "clinica:sessao-expirada",
      encerrarSessaoExpirada,
    );

    return () => {
      window.removeEventListener(
        "clinica:sessao-expirada",
        encerrarSessaoExpirada,
      );
    };
  }, []);

  useEffect(() => {
    // Cor salva pelo usuário em Aparência vence o tema da clínica;
    // sem preferência explícita, vale a identidade da clínica.
    // (Antes o tenant sobrescrevia a cor salva: Azul salvo, tela
    // dourada, inclusive após recarregar.)
    aplicarTema(
      resolverCorTema({
        corUsuario: usuario?.corPrincipal,
        corClinica: contextoTenant?.tema.corPrimaria,
        usuarioId: usuario?.id,
      }),
    );
  }, [usuario?.corPrincipal, usuario?.id, contextoTenant?.tema.corPrimaria]);

  useEffect(() => {
    // Título da aba com o nome da clínica, assim que o contexto do
    // tenant carregar. Antes disso vale o título genérico do index.html.
    if (contextoTenant) {
      aplicarTituloPagina(nomeClinicaExibicao(contextoTenant));
    }
  }, [contextoTenant]);

  // Identidade completa (varredura 9): o contexto público do tenant
  // não expõe CNPJ; a configuração autenticada completa o cabeçalho
  // dos documentos gerados no front (endereço/telefone/CNPJ quando
  // cadastrados, omitidos quando não).
  const contextoTenantCompleto = useMemo<ContextoTenant | null>(() => {
    // Sem o contexto público (ainda carregando ou falhou), a
    // configuração autenticada sozinha já identifica a clínica:
    // descartá-la deixava a prévia da declaração (e dos demais
    // documentos) sem o nome da clínica que o PDF traz
    // (varredura 16).
    if (!contextoTenant) {
      if (!configuracaoClinica?.nomeClinica) return contextoTenant;
      return {
        modo: "single-tenant",
        nomeSistema: configuracaoClinica.nomeClinica,
        nomeClinica: configuracaoClinica.nomeClinica,
        identidade: {
          nome: configuracaoClinica.nomeClinica,
          endereco: configuracaoClinica.endereco || null,
          telefone: configuracaoClinica.telefone || null,
          cnpj: configuracaoClinica.cnpj || null,
          cidade: configuracaoClinica.cidade || null,
          estado: configuracaoClinica.estado || null,
        },
        tema: {
          corPrimaria: "#C6A96B",
          corFundo: "#0F0F0F",
          corTexto: "#F8F6F2",
          fonteTitulo: "Montserrat",
          fonteTexto: "Inter",
          logoUrl: null,
          nomeExibicao: configuracaoClinica.nomeClinica,
        },
        modulos: null,
      };
    }
    if (!configuracaoClinica) return contextoTenant;
    return {
      ...contextoTenant,
      nomeClinica:
        contextoTenant.nomeClinica || configuracaoClinica.nomeClinica || null,
      identidade: {
        nome:
          contextoTenant.identidade?.nome ||
          configuracaoClinica.nomeClinica ||
          contextoTenant.nomeSistema,
        endereco:
          contextoTenant.identidade?.endereco ||
          configuracaoClinica.endereco ||
          null,
        telefone:
          contextoTenant.identidade?.telefone ||
          configuracaoClinica.telefone ||
          null,
        cnpj: configuracaoClinica.cnpj || null,
        cidade:
          contextoTenant.identidade?.cidade ||
          configuracaoClinica.cidade ||
          null,
        estado:
          contextoTenant.identidade?.estado ||
          configuracaoClinica.estado ||
          null,
      },
    };
  }, [contextoTenant, configuracaoClinica]);

  const valorContexto =
    useMemo<AuthContextData>(
      () => ({
        usuario,

        configuracaoClinica,

        areaAtiva,

        contextoTenant: contextoTenantCompleto,

        autenticado:
          Boolean(
            usuario,
          ),

        carregandoSessao,

        entrar,

        sair,

        atualizarUsuario,

        definirAreaAtiva,
      }),
      [
        usuario,
        configuracaoClinica,
        areaAtiva,
        contextoTenantCompleto,
        carregandoSessao,
      ],
    );

  return (
    <AuthContext.Provider
      value={
        valorContexto
      }
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const contexto =
    useContext(
      AuthContext,
    );

  if (!contexto) {
    throw new Error(
      "useAuth deve ser utilizado dentro de AuthProvider.",
    );
  }

  return contexto;
}

export default AuthProvider;
