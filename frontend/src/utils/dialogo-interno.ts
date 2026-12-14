import Swal from "sweetalert2";
import { obterCorPrincipalTema } from "./tema";

// Diálogos internos do sistema (SweetAlert2, mesmo padrão da Gestão
// Financeira). Substituem window.confirm/alert nos fluxos clínicos e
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
