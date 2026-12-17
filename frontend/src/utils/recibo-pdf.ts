import api from "../services/api";
import { escolherOpcaoInterna } from "./dialogo-interno";

// Profissional do PDF do recibo (varredura 18, contrato do
// backend): profissional é OPCIONAL. Lista vazia, sem seleção ou
// cadastro incompleto/sem acesso NUNCA bloqueiam emissão nem
// download — sem profissional o PDF sai só com a identidade da
// clínica e o backend devolve `avisoCadastroProfissional` como
// aviso. Esta escolha só define quem assina o documento quando
// há vários profissionais e nenhum é o usuário atual; cancelar a
// escolha = só com a clínica, emissão segue.
export interface ProfissionalReciboPdf {
  id: string;
  nome: string;
  conselhoProfissional?: string | null;
  numeroRegistroProfissional?: string | null;
  registroCompleto?: boolean;
  camposFaltantes?: string[];
  semLogin?: boolean;
}

function rotuloProfissional(profissional: ProfissionalReciboPdf) {
  const registro = profissional.numeroRegistroProfissional
    ? ` - ${profissional.conselhoProfissional || ""} ${profissional.numeroRegistroProfissional}`.trimEnd()
    : "";
  const situacao =
    profissional.registroCompleto === false
      ? " · registro incompleto"
      : profissional.semLogin
        ? " · sem acesso"
        : "";
  return `${profissional.nome}${registro}${situacao}`;
}

// Retorna o profissionalId escolhido ou "" (só com a clínica).
// Nunca lança nem bloqueia: falha ao listar = só com a clínica.
export async function escolherProfissionalPdfRecibo(
  usuarioId: string | null | undefined,
): Promise<string> {
  let profissionais: ProfissionalReciboPdf[];

  try {
    const resposta = await api.get("/recibos/profissionais");
    const dados = resposta.data as
      | { profissionais?: ProfissionalReciboPdf[] }
      | ProfissionalReciboPdf[];
    profissionais = Array.isArray(dados)
      ? dados
      : dados.profissionais || [];
  } catch {
    return "";
  }

  if (profissionais.length === 0) {
    return "";
  }

  const automatico =
    profissionais.length === 1
      ? profissionais[0].id
      : profissionais.find((profissional) => profissional.id === usuarioId)
          ?.id || "";

  if (automatico) {
    return automatico;
  }

  const escolhido = await escolherOpcaoInterna({
    titulo: "Profissional do recibo",
    opcoes: [
      { valor: "", rotulo: "Só com a clínica" },
      ...profissionais.map((profissional) => ({
        valor: profissional.id,
        rotulo: rotuloProfissional(profissional),
      })),
    ],
    confirmar: "Continuar",
  });

  return escolhido || "";
}
