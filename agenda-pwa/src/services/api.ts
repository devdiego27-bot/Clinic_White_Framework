import axios from "axios";

import {
  limparSessao,
  obterToken,
} from "./storage";

const api = axios.create({
  baseURL:
    import.meta.env.VITE_API_URL ||
    "/api",

  timeout: 30000,

  headers: {
    "Content-Type":
      "application/json",
  },
});

api.interceptors.request.use(
  (config) => {
    const token =
      obterToken();

    if (token) {
      config.headers.Authorization =
        `Bearer ${token}`;
    }

    return config;
  },
);

api.interceptors.response.use(
  (response) => response,

  (error) => {
    if (
      error.response?.status === 401 &&
      !String(
        error.config?.url || "",
      ).includes("/auth/login")
    ) {
      limparSessao();

      window.dispatchEvent(
        new Event(
          "marcella:session-expired",
        ),
      );
    }

    return Promise.reject(error);
  },
);

export default api;
