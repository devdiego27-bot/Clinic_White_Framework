import { executarHandlerModulo } from "../modules/construtor-ia/runtime/actions-registry.js";

const acoes = {
  "registrarEntrada": {
    "handler": "registrarEntradaEstoque",
    "transacional": true,
    "exigeArea": true,
    "campos": [
      {
        "nome": "produtoId",
        "rotulo": "Produto",
        "tipo": "relacao",
        "obrigatorio": true,
        "relacao": {
          "modelo": "Produto",
          "campoValor": "id",
          "campoRotulo": "nome",
          "rota": "produtos"
        }
      },
      {
        "nome": "quantidade",
        "rotulo": "Quantidade",
        "tipo": "decimal",
        "obrigatorio": true
      },
      {
        "nome": "custoUnitario",
        "rotulo": "Custo unitário",
        "tipo": "decimal",
        "obrigatorio": true
      },
      {
        "nome": "numeroLote",
        "rotulo": "Número do lote",
        "tipo": "texto",
        "obrigatorio": false
      },
      {
        "nome": "dataValidade",
        "rotulo": "Data de validade",
        "tipo": "data",
        "obrigatorio": false
      },
      {
        "nome": "observacao",
        "rotulo": "Observação",
        "tipo": "texto_longo",
        "obrigatorio": false
      }
    ]
  },
  "registrarSaida": {
    "handler": "registrarSaidaEstoque",
    "transacional": true,
    "exigeArea": true,
    "campos": [
      {
        "nome": "produtoId",
        "rotulo": "Produto",
        "tipo": "relacao",
        "obrigatorio": true,
        "relacao": {
          "modelo": "Produto",
          "campoValor": "id",
          "campoRotulo": "nome",
          "rota": "produtos"
        }
      },
      {
        "nome": "quantidade",
        "rotulo": "Quantidade",
        "tipo": "decimal",
        "obrigatorio": true
      },
      {
        "nome": "numeroLote",
        "rotulo": "Número do lote",
        "tipo": "texto",
        "obrigatorio": false
      },
      {
        "nome": "observacao",
        "rotulo": "Observação",
        "tipo": "texto_longo",
        "obrigatorio": false
      }
    ]
  },
  "ajustarInventario": {
    "handler": "ajustarInventarioEstoque",
    "transacional": true,
    "exigeArea": true,
    "campos": [
      {
        "nome": "produtoId",
        "rotulo": "Produto",
        "tipo": "relacao",
        "obrigatorio": true,
        "relacao": {
          "modelo": "Produto",
          "campoValor": "id",
          "campoRotulo": "nome",
          "rota": "produtos"
        }
      },
      {
        "nome": "quantidadeFisica",
        "rotulo": "Quantidade física",
        "tipo": "decimal",
        "obrigatorio": true
      },
      {
        "nome": "numeroLote",
        "rotulo": "Número do lote",
        "tipo": "texto",
        "obrigatorio": false
      },
      {
        "nome": "dataValidade",
        "rotulo": "Data de validade",
        "tipo": "data",
        "obrigatorio": false
      },
      {
        "nome": "custoUnitario",
        "rotulo": "Custo unitário",
        "tipo": "decimal",
        "obrigatorio": false
      },
      {
        "nome": "observacao",
        "rotulo": "Observação",
        "tipo": "texto_longo",
        "obrigatorio": true
      }
    ]
  },
  "estornarMovimentacao": {
    "handler": "estornarMovimentacaoEstoque",
    "transacional": true,
    "exigeArea": true,
    "campos": [
      {
        "nome": "movimentacaoId",
        "rotulo": "Movimentação",
        "tipo": "texto",
        "obrigatorio": true
      },
      {
        "nome": "observacao",
        "rotulo": "Observação",
        "tipo": "texto_longo",
        "obrigatorio": true
      }
    ]
  }
};

function converterCampo(campo, valor) {
  if (valor === undefined || valor === null || valor === "") return valor;
  if (["inteiro", "decimal", "moeda"].includes(campo.tipo)) {
    const numero = campo.tipo === "inteiro" ? Number.parseInt(String(valor), 10) : Number(String(valor).replace(",", "."));
    if (!Number.isFinite(numero)) throw Object.assign(new Error(`O campo "${campo.rotulo}" deve possuir um numero valido.`), { status: 422, codigo: "campo_action_invalido" });
    return numero;
  }
  if (campo.tipo === "booleano") {
    if ([true, "true", 1, "1"].includes(valor)) return true;
    if ([false, "false", 0, "0"].includes(valor)) return false;
    throw Object.assign(new Error(`O campo "${campo.rotulo}" deve ser booleano.`), { status: 422, codigo: "campo_action_invalido" });
  }
  if (campo.tipo === "selecao" && !campo.opcoes.includes(String(valor))) {
    throw Object.assign(new Error(`O campo "${campo.rotulo}" possui uma opcao invalida.`), { status: 422, codigo: "campo_action_invalido" });
  }
  if (["data", "data_hora"].includes(campo.tipo) && Number.isNaN(new Date(valor).getTime())) {
    throw Object.assign(new Error(`O campo "${campo.rotulo}" deve possuir uma data valida.`), { status: 422, codigo: "campo_action_invalido" });
  }
  return String(valor).trim();
}

export function executarAcao(nome) {
  return async function executar(request, response, next) {
    try {
      const acao = acoes[nome];
      if (!acao) return response.status(404).json({ erro: "Acao nao encontrada." });
      const entrada = {};
      for (const campo of acao.campos) {
        if (campo.obrigatorio && (request.body?.[campo.nome] === undefined || request.body?.[campo.nome] === null || request.body?.[campo.nome] === "")) {
          return response.status(422).json({ erro: `Informe o campo "${campo.rotulo}".` });
        }
        if (Object.prototype.hasOwnProperty.call(request.body || {}, campo.nome)) entrada[campo.nome] = converterCampo(campo, request.body[campo.nome]);
      }
      const resultado = await executarHandlerModulo(acao.handler, { entrada, usuario: request.usuario, request }, { transacional: acao.transacional, exigeArea: acao.exigeArea });
      return response.status(200).json({ resultado });
    } catch (error) { return next(error); }
  };
}
