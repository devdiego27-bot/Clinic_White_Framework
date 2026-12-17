import Swal from "sweetalert2";
import { obterCorPrincipalTema } from "./tema";

// Diálogos internos do sistema (SweetAlert2, mesmo padrão da Gestão
// Financeira). Substituem confirm nativo/alert nos fluxos clínicos e
// financeiros: a confirmação nativa do navegador quebrava o fluxo
// (sem contexto, sem valores, fora do visual da clínica) e em alguns
// navegadores era suprimida, fazendo o botão parecer mudo.

export interface ConfirmacaoInterna {
  titulo: string;
  texto: string;
  confirmar?: string;
  cancelar?: string;
  perigo?: boolean;
}

export async function confirmarInterno({
  titulo,
  texto,
  confirmar = "Confirmar",
  cancelar = "Cancelar",
  perigo = false,
}: ConfirmacaoInterna): Promise<boolean> {
  const resultado = await Swal.fire({
    icon: perigo ? "warning" : "question",
    title: titulo,
    text: texto,
    showCancelButton: true,
    confirmButtonText: confirmar,
    cancelButtonText: cancelar,
    confirmButtonColor: perigo ? "#a13e3e" : obterCorPrincipalTema(),
    cancelButtonColor: "#777067",
    reverseButtons: true,
    focusCancel: perigo,
  });
  return resultado.isConfirmed;
}

export async function avisarInterno({
  titulo,
  texto,
  tipo = "sucesso",
}: {
  titulo: string;
  texto: string;
  tipo?: "sucesso" | "erro" | "aviso";
}): Promise<void> {
  await Swal.fire({
    icon: tipo === "sucesso" ? "success" : tipo === "erro" ? "error" : "warning",
    title: titulo,
    text: texto,
    confirmButtonText: "Entendi",
    confirmButtonColor: obterCorPrincipalTema(),
  });
}

// Motivo em diálogo interno (varredura 10): prompt nativo era
// suprimido em alguns navegadores/ambientes embutidos e o clique
// parecia inerte (cancelar evolução clicado 2× sem diálogo, sem
// mensagem e sem devolução). Nenhum fluxo deve usar prompt/confirm
// nativos; motivo + consequências vão neste diálogo único, no
// mesmo padrão visual das confirmações internas.
export interface PedidoMotivoInterno {
  titulo: string;
  /** O que será revertido/afetado, linha a linha. */
  detalhes?: string[];
  rotuloMotivo?: string;
  confirmar?: string;
  cancelar?: string;
  minimoCaracteres?: number;
  /** Motivo opcional (desfazer fechamento, varredura 17): campo visível, vazio confirma. */
  motivoOpcional?: boolean;
}

function escaparHtml(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function pedirMotivoInterno({
  titulo,
  detalhes = [],
  rotuloMotivo = "Motivo",
  confirmar = "Confirmar",
  cancelar = "Voltar",
  minimoCaracteres = 5,
  motivoOpcional = false,
}: PedidoMotivoInterno): Promise<string | null> {
  const lista = detalhes.length
    ? `<ul style="text-align:left;margin:0 0 12px;padding-left:20px">${detalhes
        .map((linha) => `<li>${escaparHtml(linha)}</li>`)
        .join("")}</ul>`
    : "";
  const resultado = await Swal.fire({
    icon: "warning",
    title: titulo,
    html: `${lista}<label style="display:block;text-align:left;font-weight:600;margin-bottom:6px" for="motivo-interno">${escaparHtml(rotuloMotivo)}${motivoOpcional ? " (opcional)" : " *"}</label>`,
    input: "textarea",
    inputAttributes: {
      id: "motivo-interno",
      "aria-label": rotuloMotivo,
      placeholder: motivoOpcional ? "Motivo (opcional)" : "Descreva o motivo (fica registrado no histórico)",
    },
    showCancelButton: true,
    confirmButtonText: confirmar,
    cancelButtonText: cancelar,
    confirmButtonColor: "#a13e3e",
    cancelButtonColor: "#777067",
    reverseButtons: true,
    focusCancel: true,
    inputValidator: (valor) =>
      motivoOpcional ||
      String(valor ?? "").trim().length >= minimoCaracteres
        ? undefined
        : `Informe um motivo com pelo menos ${minimoCaracteres} caracteres.`,
  });
  if (!resultado.isConfirmed) return null;
  return String(resultado.value ?? "").trim();
}

// Escolha em lista no diálogo interno (certificado/método de
// assinatura): substitui o prompt nativo numerado, suprimido em
// alguns navegadores e fora do padrão visual.
export async function escolherOpcaoInterna({
  titulo,
  opcoes,
  confirmar = "Continuar",
}: {
  titulo: string;
  opcoes: Array<{ valor: string; rotulo: string }>;
  confirmar?: string;
}): Promise<string | null> {
  if (opcoes.length === 0) return null;
  if (opcoes.length === 1) return opcoes[0].valor;
  const resultado = await Swal.fire({
    icon: "question",
    title: titulo,
    input: "select",
    inputOptions: Object.fromEntries(
      opcoes.map((opcao) => [opcao.valor, opcao.rotulo]),
    ),
    inputPlaceholder: "Selecione uma opção",
    showCancelButton: true,
    confirmButtonText: confirmar,
    cancelButtonText: "Cancelar",
    confirmButtonColor: obterCorPrincipalTema(),
    cancelButtonColor: "#777067",
    reverseButtons: true,
    inputValidator: (valor) =>
      valor ? undefined : "Selecione uma opção para continuar.",
  });
  return resultado.isConfirmed ? String(resultado.value) : null;
}
