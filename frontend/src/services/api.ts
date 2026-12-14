import axios from "axios";

import {
  limparSessaoArmazenada,
  obterAreaAtivaArmazenada,
  obterTokenAutenticacao,
} from "./auth-storage";

import { sanitizarCorpoErroApi } from "../utils/erro-seguro";

const urlApiConfigurada =
  String(
    import.meta.env.VITE_API_URL ||
      "",
  ).trim();

if (
  import.meta.env.PROD &&
  urlApiConfigurada
) {
  if (
    /^https?:\/\//i.test(
      urlApiConfigurada,
    )
  ) {
    const url =
      new URL(
        urlApiConfigurada,
      );

    if (
      url.protocol !==
        "https:" ||
      [
        "localhost",
        "127.0.0.1",
        "::1",
      ].includes(
        url.hostname,
      )
    ) {
      throw new Error(
        "VITE_API_URL de produção deve apontar para uma API pública HTTPS.",
      );
    }
  } else if (
    !urlApiConfigurada.startsWith(
      "/",
    )
  ) {
    throw new Error(
      "VITE_API_URL de produção deve ser uma URL HTTPS ou um caminho relativo iniciado por /.",
    );
  }
}

const api =
  axios.create({
    baseURL:
      urlApiConfigurada ||
      (import.meta.env.PROD ? "/api" : "http://localhost:3333/api"),

    timeout:
      30000,

    headers: {
      "Content-Type":
        "application/json",
    },
  });

api.interceptors.request.use(
  (
    config,
  ) => {
    const token =
      obterTokenAutenticacao();

    if (token) {
      config.headers.Authorization =
        `Bearer ${token}`;

      const areaAtiva =
        obterAreaAtivaArmazenada();

      if (
        areaAtiva
      ) {
        config.headers[
          "X-Clinica-Area"
        ] =
          areaAtiva;
      }
    }

    return config;
  },

  (
    error,
  ) =>
    Promise.reject(
      error,
    ),
);

api.interceptors.response.use(
  (
    response,
  ) =>
    response,

  (
    error,
  ) => {
    // Erro técnico (Prisma/stack/runtime) nunca chega à tela:
    // vira mensagem genérica antes de qualquer componente ler.
    sanitizarCorpoErroApi(error.response?.data);

    const status =
      error.response
        ?.status;

    const urlRequisicao =
      String(
        error.config?.url ||
          "",
      );

    const token =
      obterTokenAutenticacao();

    const requisicaoLogin =
      urlRequisicao.includes(
        "/auth/login",
      );

    if (
      status === 401 &&
      token &&
      !requisicaoLogin
    ) {
      limparSessaoArmazenada();

      window.dispatchEvent(
        new CustomEvent(
          "clinica:sessao-expirada",
        ),
      );
    }

    return Promise.reject(
      error,
    );
  },
);

export default api;
