import { obterAreaAtivaContexto } from "../lib/contexto-area-requisicao.js";
import { alterarStatusPedido, atualizarPedidoCompra, criarPedidoCompra, estornarRecebimentoCompra, listarPedidosCompra, obterPedidoCompra, receberPedidoCompra, sugerirReposicao } from "../services/compras.service.js";

const executar = (acao, sucesso = 200) => async (request, response) => {
  try { return response.status(sucesso).json(await acao(request, obterAreaAtivaContexto())); }
  catch (error) { return response.status(error.statusCode || 500).json({ erro: error.message, codigo: error.codigo || "erro_compras" }); }
};

export const listar = executar((req, areaSistema) => listarPedidosCompra({ areaSistema, filtros: req.query }));
export const buscar = executar((req, areaSistema) => obterPedidoCompra({ id: req.params.id, areaSistema }));
export const criar = executar((req, areaSistema) => criarPedidoCompra({ areaSistema, usuario: req.usuario, dados: req.body }), 201);
export const atualizar = executar((req, areaSistema) => atualizarPedidoCompra({ id: req.params.id, areaSistema, dados: req.body }));
export const enviar = executar((req, areaSistema) => alterarStatusPedido({ id: req.params.id, areaSistema, usuario: req.usuario, acao: "enviar" }));
export const aprovar = executar((req, areaSistema) => alterarStatusPedido({ id: req.params.id, areaSistema, usuario: req.usuario, acao: "aprovar" }));
export const cancelar = executar((req, areaSistema) => alterarStatusPedido({ id: req.params.id, areaSistema, usuario: req.usuario, acao: "cancelar" }));
export const receber = executar((req, areaSistema) => receberPedidoCompra({ id: req.params.id, areaSistema, usuario: req.usuario, chaveIdempotencia: req.get("Idempotency-Key") || req.body.chaveIdempotencia, itens: req.body.itens }), 201);
export const sugestao = executar((_req, areaSistema) => sugerirReposicao({ areaSistema }));
export const estornarRecebimento = executar((req, areaSistema) => estornarRecebimentoCompra({ pedidoId: req.params.id, recebimentoId: req.params.recebimentoId, areaSistema, usuario: req.usuario, motivo: req.body.motivo }));
