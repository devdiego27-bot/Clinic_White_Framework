// Varredura 4 (frente B): PDF do recibo não gerava porque nada
// garantia o TipoDocumento RECIBO_PAGAMENTO na clínica — a preparação
// do documento falhava com 422 TIPO_RECIBO_NAO_CONFIGURADO. A garantia
// idempotente (seed-documentos-recibo.js) cria tipo + modelo padrão
// sob demanda, nas duas áreas, sem duplicar na segunda chamada.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  CODIGO_TIPO_RECIBO,
  NOME_MODELO_RECIBO,
  garantirEstruturaRecibo,
} from "../src/services/seed-documentos-recibo.js";

// Cliente Prisma fake em memória, respeitando as unicidades do schema
// (TipoDocumento.nome/codigo e ModeloDocumento[nome, areaSistema]) e
// lançando P2002 como o Prisma real.
function criarPrismaFake({ tipos = [], modelos = [] } = {}) {
  let sequencia = 0;
  const banco = {
    tipos: tipos.map((tipo) => ({ deletedAt: null, ativo: true, ...tipo })),
    modelos: modelos.map((modelo) => ({
      deletedAt: null,
      ativo: true,
      versaoAtual: 1,
      updatedAt: new Date(),
      ...modelo,
    })),
    versoes: [],
  };

  function conflito() {
    const erro = new Error("Unique constraint failed");
    erro.code = "P2002";
    return erro;
  }

  function corresponde(registro, where = {}) {
    return Object.entries(where).every(([campo, condicao]) => {
      if (campo === "OR") {
        return condicao.some((sub) => corresponde(registro, sub));
      }
      return registro[campo] === condicao;
    });
  }

  const cliente = {
    tipoDocumento: {
      async findFirst({ where } = {}) {
        return banco.tipos.find((tipo) => corresponde(tipo, where)) || null;
      },
      async create({ data }) {
        if (
          banco.tipos.some(
            (tipo) => tipo.nome === data.nome || tipo.codigo === data.codigo,
          )
        ) {
          throw conflito();
        }
        const tipo = { id: `tipo-${++sequencia}`, deletedAt: null, ...data };
        banco.tipos.push(tipo);
        return tipo;
      },
      async update({ where, data }) {
        const tipo = banco.tipos.find((item) => item.id === where.id);
        Object.assign(tipo, data);
        return tipo;
      },
    },
    modeloDocumento: {
      async findFirst({ where } = {}) {
        return (
          banco.modelos.find((modelo) => corresponde(modelo, where)) || null
        );
      },
      async create({ data }) {
        if (
          banco.modelos.some(
            (modelo) =>
              modelo.nome === data.nome &&
              modelo.areaSistema === data.areaSistema,
          )
        ) {
          throw conflito();
        }
        const modelo = {
          id: `modelo-${++sequencia}`,
          deletedAt: null,
          updatedAt: new Date(),
          ...data,
        };
        banco.modelos.push(modelo);
        return modelo;
      },
      async update({ where, data }) {
        const modelo = banco.modelos.find((item) => item.id === where.id);
        Object.assign(modelo, data);
        return modelo;
      },
    },
    modeloDocumentoVersao: {
      async create({ data }) {
        const versao = { id: `versao-${++sequencia}`, ...data };
        banco.versoes.push(versao);
        return versao;
      },
    },
    async $transaction(callback) {
      return callback(cliente);
    },
  };

  return { cliente, banco };
}

test("clínica sem RECIBO_PAGAMENTO: garantia cria tipo e modelo nas duas áreas, sem duplicar", async () => {
  const { cliente, banco } = criarPrismaFake();

  const primeira = await garantirEstruturaRecibo(cliente);

  assert.equal(banco.tipos.length, 1);
  assert.equal(banco.tipos[0].codigo, CODIGO_TIPO_RECIBO);
  assert.equal(banco.tipos[0].ativo, true);
  assert.equal(banco.tipos[0].assinaturaProfissional, true);
  assert.equal(banco.modelos.length, 2);
  assert.deepEqual(
    banco.modelos.map((modelo) => modelo.areaSistema).sort(),
    ["HARMONIZACAO", "ODONTOLOGIA"],
  );
  assert.ok(
    banco.modelos.every(
      (modelo) =>
        modelo.nome === NOME_MODELO_RECIBO &&
        modelo.tipoDocumentoId === primeira.tipoId &&
        modelo.ativo === true,
    ),
  );
  assert.equal(banco.versoes.length, 2);

  // A consulta exata que prepararDocumentoRecibo faz depois da
  // garantia (era ela que retornava null e derrubava o PDF com 422).
  const tipoParaPdf = await cliente.tipoDocumento.findFirst({
    where: { codigo: "RECIBO_PAGAMENTO", ativo: true, deletedAt: null },
  });
  assert.equal(tipoParaPdf?.id, primeira.tipoId);

  const segunda = await garantirEstruturaRecibo(cliente);

  assert.equal(segunda.tipoId, primeira.tipoId);
  assert.equal(banco.tipos.length, 1);
  assert.equal(banco.modelos.length, 2);
  assert.equal(banco.versoes.length, 2);
});

test("emissão sob demanda garante só a área ativa; a outra entra na primeira emissão dela", async () => {
  const { cliente, banco } = criarPrismaFake();

  await garantirEstruturaRecibo(cliente, ["ODONTOLOGIA"]);
  assert.deepEqual(
    banco.modelos.map((modelo) => modelo.areaSistema),
    ["ODONTOLOGIA"],
  );

  await garantirEstruturaRecibo(cliente, ["HARMONIZACAO"]);
  assert.equal(banco.tipos.length, 1);
  assert.equal(banco.modelos.length, 2);
});

test("tipo existente sem código ou inativo é reaproveitado e reativado, sem duplicar", async () => {
  const { cliente, banco } = criarPrismaFake({
    tipos: [
      {
        id: "tipo-manual",
        nome: "Recibo de Pagamento",
        codigo: null,
        ativo: false,
        deletedAt: new Date(),
      },
    ],
    modelos: [
      {
        id: "modelo-antigo",
        nome: NOME_MODELO_RECIBO,
        areaSistema: "ODONTOLOGIA",
        tipoDocumentoId: "outro-tipo",
        ativo: false,
        deletedAt: new Date(),
      },
    ],
  });

  const resultado = await garantirEstruturaRecibo(cliente, ["ODONTOLOGIA"]);

  assert.equal(resultado.tipoId, "tipo-manual");
  assert.equal(banco.tipos.length, 1);
  assert.equal(banco.tipos[0].codigo, CODIGO_TIPO_RECIBO);
  assert.equal(banco.tipos[0].ativo, true);
  assert.equal(banco.tipos[0].deletedAt, null);
  assert.equal(banco.modelos.length, 1);
  assert.equal(banco.modelos[0].id, "modelo-antigo");
  assert.equal(banco.modelos[0].tipoDocumentoId, "tipo-manual");
  assert.equal(banco.modelos[0].ativo, true);
  assert.equal(banco.modelos[0].deletedAt, null);
});

test("preparação do documento do recibo chama a garantia antes de exigir o tipo", async () => {
  const servico = await readFile(
    new URL("../src/services/recibos-documentos.service.js", import.meta.url),
    "utf8",
  );
  const posicaoGarantia = servico.indexOf("await garantirEstruturaRecibo(");
  const posicaoErro = servico.indexOf('"TIPO_RECIBO_NAO_CONFIGURADO"');
  assert.ok(posicaoGarantia > -1, "garantia não chamada no serviço");
  assert.ok(
    posicaoGarantia < posicaoErro,
    "garantia precisa rodar antes da exigência do tipo",
  );

  const provisionamento = await readFile(
    new URL("../src/services/provisionamento.service.js", import.meta.url),
    "utf8",
  );
  assert.match(
    provisionamento,
    /await garantirEstruturaRecibo\(clienteClinica\)/,
  );
});
