// Saúde geral compartilhada entre as anamneses das duas áreas
// (varredura 13, duplicidade 3.7 do inventário): diabetes,
// hipertensão, alergias, medicamentos etc. existem na anamnese da
// Harmonização (tabela `anamnese`) e na Odontológica (tabela
// `anamneseOdontologica`) e divergiam em silêncio.
//
// Correção mínima segura, sem redesenhar o escopo congelado:
// - Ao salvar (criar/atualizar/finalizar com campos), os campos de
//   saúde geral ALTERADOS nesta gravação são sincronizados para o
//   rascunho mais recente da outra área do mesmo paciente.
// - Criar anamnese em branco NÃO apaga a outra área: na criação só
//   achados positivos (sim / texto preenchido) propagam. Corrigir
//   um "sim" para "não" propaga na edição, porque aí houve mudança
//   explícita em relação ao registro anterior.
// - Anamnese finalizada/assinada da outra área NUNCA é alterada em
//   silêncio (é documento clínico fechado): a divergência volta na
//   resposta (`saudeGeral.divergencias`) e na listagem
//   (`divergenciasSaudeGeral`), e a tela mostra o aviso explícito.
// - Falha na sincronização não derruba o salvamento clínico, mas
//   também não é silenciosa: volta `motivo: "ERRO_SINCRONIZACAO"` e
//   a divergência continua sinalizada na próxima leitura.

import prisma from "../lib/prisma-multiarea.js";
import { executarComAcessoEntreAreas } from "../lib/contexto-area-requisicao.js";

export const CAMPOS_SAUDE_GERAL = [
  { canonico: "diabetes", harmonizacao: "diabetes", odontologia: "diabetes", rotulo: "Diabetes", tipo: "booleano" },
  { canonico: "hipertensao", harmonizacao: "hipertensao", odontologia: "hipertensao", rotulo: "Hipertensão", tipo: "booleano" },
  { canonico: "cardiopatias", harmonizacao: "cardiopatias", odontologia: "cardiopatias", rotulo: "Cardiopatias", tipo: "booleano" },
  { canonico: "gestante", harmonizacao: "gestante", odontologia: "gestante", rotulo: "Gestante", tipo: "booleano" },
  { canonico: "lactante", harmonizacao: "lactante", odontologia: "lactante", rotulo: "Lactante", tipo: "booleano" },
  { canonico: "alergias", harmonizacao: "alergias", odontologia: "possuiAlergias", rotulo: "Alergias", tipo: "booleano" },
  { canonico: "epilepsia", harmonizacao: "epilepsia", odontologia: "epilepsia", rotulo: "Epilepsia", tipo: "booleano" },
  { canonico: "autoimunes", harmonizacao: "autoimunes", odontologia: "autoimunes", rotulo: "Doenças autoimunes", tipo: "booleano" },
  { canonico: "hiv", harmonizacao: "hiv", odontologia: "hiv", rotulo: "HIV", tipo: "booleano" },
  { canonico: "hepatite", harmonizacao: "hepatite", odontologia: "hepatite", rotulo: "Hepatite", tipo: "booleano" },
  { canonico: "cancer", harmonizacao: "cancer", odontologia: "cancer", rotulo: "Câncer", tipo: "booleano" },
  { canonico: "tabagismo", harmonizacao: "tabagismo", odontologia: "tabagismo", rotulo: "Tabagismo", tipo: "booleano" },
  { canonico: "consumoAlcool", harmonizacao: "consumoAlcool", odontologia: "consumoAlcool", rotulo: "Consumo de álcool", tipo: "booleano" },
  { canonico: "medicamentosUso", harmonizacao: "medicamentosUso", odontologia: "medicamentosUso", rotulo: "Medicamentos em uso", tipo: "texto" },
  { canonico: "cirurgiasAnteriores", harmonizacao: "cirurgiasAnteriores", odontologia: "cirurgiasAnteriores", rotulo: "Cirurgias anteriores", tipo: "texto" },
  { canonico: "alergiasDescricao", harmonizacao: "alergiasDescricao", odontologia: "alergiasDescricao", rotulo: "Descrição das alergias", tipo: "texto" },
];

function chaveArea(area) {
  return area === "ODONTOLOGIA" ? "odontologia" : "harmonizacao";
}

function outraArea(area) {
  return area === "ODONTOLOGIA" ? "HARMONIZACAO" : "ODONTOLOGIA";
}

function normalizar(campo, valor) {
  if (campo.tipo === "booleano") return valor === true;
  const texto = String(valor ?? "").trim();
  return texto || null;
}

export function saudeGeralDe(area, registro) {
  const chave = chaveArea(area);
  const resultado = {};
  for (const campo of CAMPOS_SAUDE_GERAL) {
    resultado[campo.canonico] = normalizar(campo, registro?.[campo[chave]]);
  }
  return resultado;
}

// Divergências entre o registro desta área e o da outra, campo a
// campo, com os dois valores para a tela sinalizar sem adivinhar.
export function divergenciasSaudeGeral(areaAtual, registroAtual, registroOutra) {
  if (!registroAtual || !registroOutra) return [];
  const atual = saudeGeralDe(areaAtual, registroAtual);
  const outra = saudeGeralDe(outraArea(areaAtual), registroOutra);
  return CAMPOS_SAUDE_GERAL
    .filter((campo) => atual[campo.canonico] !== outra[campo.canonico])
    .map((campo) => ({
      campo: campo.canonico,
      rotulo: campo.rotulo,
      valorAtual: atual[campo.canonico],
      valorOutraArea: outra[campo.canonico],
      areaOutra: outraArea(areaAtual),
    }));
}

async function buscarOutraAnamnese(cliente, pacienteId, areaAtual) {
  const area = outraArea(areaAtual);
  const modelo = area === "ODONTOLOGIA" ? "anamneseOdontologica" : "anamnese";
  if (!cliente?.[modelo]?.findFirst) return null;
  // Leitura/gravação cruzada explícita e pontual: sem isto o proxy
  // multi-área filtraria a outra área e a sincronização viraria
  // silêncio. A área vai sempre explícita no where/data abaixo.
  return executarComAcessoEntreAreas(() =>
    cliente[modelo].findFirst({
      where: {
        pacienteId,
        areaSistema: area,
        status: { not: "CANCELADA" },
      },
      orderBy: [{ dataPreenchimento: "desc" }, { createdAt: "desc" }],
    }),
  );
}

// Anexa `divergenciasSaudeGeral` a cada registro da listagem (uma
// leitura da outra área só), para a tela avisar ao abrir.
export async function anexarDivergenciasSaudeGeral(
  registros,
  { cliente = prisma, pacienteId, areaAtual } = {},
) {
  const lista = Array.isArray(registros) ? registros : [];
  if (!lista.length || !pacienteId) return lista;
  let outra = null;
  try {
    outra = await buscarOutraAnamnese(cliente, pacienteId, areaAtual);
  } catch (erro) {
    console.error("Erro ao comparar saúde geral entre áreas:", erro);
    return lista;
  }
  if (!outra) return lista;
  return lista.map((registro) => ({
    ...registro,
    divergenciasSaudeGeral: divergenciasSaudeGeral(areaAtual, registro, outra),
  }));
}

export async function sincronizarSaudeGeralEntreAreas({
  cliente = prisma,
  pacienteId,
  areaOrigem,
  registroAnterior = null,
  registroAtual,
} = {}) {
  const resultado = {
    sincronizada: false,
    motivo: null,
    camposSincronizados: [],
    divergencias: [],
  };
  if (!pacienteId || !registroAtual) {
    resultado.motivo = "SEM_REGISTRO";
    return resultado;
  }
  try {
    const outra = await buscarOutraAnamnese(cliente, pacienteId, areaOrigem);
    if (!outra) {
      resultado.motivo = "SEM_ANAMNESE_OUTRA_AREA";
      return resultado;
    }
    resultado.divergencias = divergenciasSaudeGeral(
      areaOrigem,
      registroAtual,
      outra,
    );
    if (outra.status !== "RASCUNHO") {
      // Documento fechado da outra área não muda em silêncio.
      resultado.motivo = resultado.divergencias.length
        ? "OUTRA_AREA_FINALIZADA"
        : "SEM_DIVERGENCIA";
      return resultado;
    }

    const atual = saudeGeralDe(areaOrigem, registroAtual);
    const anterior = registroAnterior
      ? saudeGeralDe(areaOrigem, registroAnterior)
      : null;
    const chaveDestino = chaveArea(outraArea(areaOrigem));
    const dados = {};
    for (const campo of CAMPOS_SAUDE_GERAL) {
      const valor = atual[campo.canonico];
      const alterado = anterior
        ? anterior[campo.canonico] !== valor
        : valor === true || (campo.tipo === "texto" && valor !== null);
      if (!alterado) continue;
      dados[campo[chaveDestino]] = valor;
      resultado.camposSincronizados.push(campo.rotulo);
    }
    if (!Object.keys(dados).length) {
      resultado.motivo = resultado.divergencias.length
        ? "DIVERGENCIA_SEM_ALTERACAO_NESTA_GRAVACAO"
        : "SEM_DIVERGENCIA";
      return resultado;
    }

    const modelo = outraArea(areaOrigem) === "ODONTOLOGIA"
      ? "anamneseOdontologica"
      : "anamnese";
    const atualizada = await executarComAcessoEntreAreas(() =>
      cliente[modelo].update({
        where: { id: outra.id },
        data: dados,
      }),
    );
    resultado.sincronizada = true;
    resultado.motivo = "SINCRONIZADA";
    // O que restou divergente (campo não alterado nesta gravação)
    // continua sinalizado, nunca escondido atrás do "sincronizado".
    resultado.divergencias = divergenciasSaudeGeral(
      areaOrigem,
      registroAtual,
      atualizada,
    );
    return resultado;
  } catch (erro) {
    console.error("Erro ao sincronizar saúde geral entre áreas:", erro);
    resultado.motivo = "ERRO_SINCRONIZACAO";
    return resultado;
  }
}
