import { obterAreaAtivaContexto } from "../lib/contexto-area-requisicao.js";
import { obterAlertasEstoque } from "../services/estoque-alertas.service.js";

export async function consultarAlertasEstoque(request, response) {
  try {
    const areaSistema = obterAreaAtivaContexto();
    if (!areaSistema) {
      return response.status(400).json({ erro: "Área ativa não informada." });
    }

    return response.json(await obterAlertasEstoque({ areaSistema }));
  } catch (error) {
    console.error("Erro ao consultar alertas de estoque:", error);
    return response.status(error.statusCode || 500).json({
      erro: error.message || "Não foi possível consultar os alertas de estoque.",
    });
  }
}
