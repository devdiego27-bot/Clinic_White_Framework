import type {
  ConfiguracaoClinica,
  Usuario,
} from "../types/auth";

const TOKEN =
  "@ClinicaFramework:token";

const USUARIO =
  "@ClinicaFramework:usuario";

const CONFIG =
  "@ClinicaFramework:configuracao-clinica";

export function obterToken() {
  return localStorage.getItem(TOKEN);
}

export function obterUsuario():
  Usuario | null {
  try {
    const valor =
      localStorage.getItem(USUARIO);

    return valor
      ? JSON.parse(valor)
      : null;
  } catch {
    return null;
  }
}

export function obterConfiguracaoClinica():
  ConfiguracaoClinica | null {
  try {
    const valor =
      localStorage.getItem(CONFIG);

    return valor
      ? JSON.parse(valor)
      : null;
  } catch {
    return null;
  }
}

export function salvarSessao(
  token: string,
  usuario: Usuario,
  configuracao:
    ConfiguracaoClinica,
) {
  localStorage.setItem(
    TOKEN,
    token,
  );

  salvarUsuario(usuario);

  localStorage.setItem(
    CONFIG,
    JSON.stringify(
      configuracao,
    ),
  );
}

export function salvarUsuario(
  usuario: Usuario,
) {
  localStorage.setItem(
    USUARIO,
    JSON.stringify(
      usuario,
    ),
  );
}

export function limparSessao() {
  localStorage.removeItem(TOKEN);
  localStorage.removeItem(USUARIO);
  localStorage.removeItem(CONFIG);
}
