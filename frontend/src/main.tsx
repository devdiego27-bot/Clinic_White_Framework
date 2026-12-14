import {
  StrictMode,
} from "react";

import {
  createRoot,
} from "react-dom/client";

import App from "./App";

import "./index.css";

import "./pages/PacienteDetalhes/paciente-detalhes.css";

import "./pages/PacienteDetalhes/prontuario.css";

import "./pages/PacienteDetalhes/OrcamentosPaciente/Orcamentos-paciente.css";
import CadastroRapidoGlobal from "./components/CadastroRapidoGlobal";
import { obterUsuarioArmazenado } from "./services/auth-storage";
import { aplicarTema } from "./utils/tema";

// Padronização visual: camada compartilhada importada por último,
// depois do CSS de todas as telas alcançáveis daqui.
import "./design-system.css";

aplicarTema(obterUsuarioArmazenado()?.corPrincipal);

const rootElement =
  document.getElementById("root");

if (!rootElement) {
  throw new Error(
    "O elemento com id 'root' nÃ£o foi encontrado.",
  );
}

createRoot(
  rootElement,
).render(
  <StrictMode>
    <>
      <App />
      <CadastroRapidoGlobal />
    </>
  </StrictMode>,
);
