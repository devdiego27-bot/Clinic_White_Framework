import type {
  AreaSistema,
  ConfiguracaoClinicaAutenticacao,
  UsuarioAutenticado,
} from "../types/auth";

const chaveToken =
  "@ClinicaFramework:token";

const chaveUsuario =
  "@ClinicaFramework:usuario";

const chaveConfiguracaoClinica =
  "@ClinicaFramework:configuracao-clinica";

const chaveAreaAtiva =
  "@ClinicaFramework:area-ativa";

export function obterTokenAutenticacao() {
  try {
    return localStorage.getItem(
      chaveToken,
    );
  } catch {
    return null;
  }
}

export function obterUsuarioArmazenado():
  UsuarioAutenticado | null {
  try {
    const usuarioSalvo =
      localStorage.getItem(
        chaveUsuario,
      );

    if (!usuarioSalvo) {
      return null;
    }

    return JSON.parse(
      usuarioSalvo,
    ) as UsuarioAutenticado;
  } catch {
    limparSessaoArmazenada();

    return null;
  }
}

export function obterConfiguracaoClinicaArmazenada():
  ConfiguracaoClinicaAutenticacao | null {
  try {
    const configuracao =
      localStorage.getItem(
        chaveConfiguracaoClinica,
      );

    if (!configuracao) {
      return null;
    }

    return JSON.parse(
      configuracao,
    ) as ConfiguracaoClinicaAutenticacao;
  } catch {
    return null;
  }
}

export function obterAreaAtivaArmazenada():
  AreaSistema | null {
  try {
    const area =
      localStorage.getItem(
        chaveAreaAtiva,
      );

    if (
      area ===
        "HARMONIZACAO" ||
      area ===
        "ODONTOLOGIA"
    ) {
      return area;
    }

    return null;
  } catch {
    return null;
  }
}

export function definirAreaAtivaArmazenada(
  area:
    AreaSistema,
) {
  localStorage.setItem(
    chaveAreaAtiva,
    area,
  );
}

export function armazenarSessao(
  token: string,
  usuario:
    UsuarioAutenticado,
  configuracaoClinica:
    ConfiguracaoClinicaAutenticacao,
) {
  localStorage.setItem(
    chaveToken,
    token,
  );

  atualizarContextoArmazenado(
    usuario,
    configuracaoClinica,
  );
}

export function atualizarUsuarioArmazenado(
  usuario:
    UsuarioAutenticado,
) {
  localStorage.setItem(
    chaveUsuario,
    JSON.stringify(
      usuario,
    ),
  );

  const areaAtual =
    obterAreaAtivaArmazenada();

  if (
    !areaAtual ||
    !usuario
      .areasAcesso
      .includes(
        areaAtual,
      )
  ) {
    definirAreaAtivaArmazenada(
      usuario
        .areaInicialEfetiva,
    );
  }
}

export function atualizarContextoArmazenado(
  usuario:
    UsuarioAutenticado,
  configuracaoClinica:
    ConfiguracaoClinicaAutenticacao,
) {
  atualizarUsuarioArmazenado(
    usuario,
  );

  localStorage.setItem(
    chaveConfiguracaoClinica,
    JSON.stringify(
      configuracaoClinica,
    ),
  );
}

export function limparSessaoArmazenada() {
  try {
    localStorage.removeItem(
      chaveToken,
    );

    localStorage.removeItem(
      chaveUsuario,
    );

    localStorage.removeItem(
      chaveConfiguracaoClinica,
    );

    localStorage.removeItem(
      chaveAreaAtiva,
    );
  } catch {
    // O navegador pode bloquear o armazenamento local.
  }
}