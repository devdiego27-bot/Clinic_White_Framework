// Testes da colocação sem colisão do guia (varredura 4, frente C).
// Rodar com: node --test src/components/GuiaTela/colocacao.test.mjs
// (a partir de frontend/; sem dependências, usa o runner do Node).

import assert from "node:assert/strict";
import test from "node:test";

import {
  escolherPosicaoLivre,
  posicaoLivre,
} from "./colocacao.ts";

// Área útil típica: janela 1440x900, barra lateral de 260px e
// cabeçalho fixo de ~70px já descontados.
const AREA = { left: 274, top: 84, right: 1426, bottom: 886 };
const BOTAO = { largura: 132, altura: 44 };
const CARTAO = { largura: 380, altura: 260 };

function assertLivre(posicao, tamanho, obstaculos, folga = 8) {
  assert.ok(posicao, "esperava uma posição livre");
  assert.ok(
    posicaoLivre(posicao, tamanho, AREA, obstaculos, folga),
    `posição ${JSON.stringify(posicao)} deveria estar livre`,
  );
}

test("sem obstáculos, fica no canto inferior direito", () => {
  const posicao = escolherPosicaoLivre({
    tamanho: BOTAO,
    area: AREA,
    obstaculos: [],
  });
  assert.deepEqual(posicao, {
    left: AREA.right - BOTAO.largura,
    top: AREA.bottom - BOTAO.altura,
  });
});

test("botão Próxima no canto inferior direito: desliza para o lado, sem cobrir", () => {
  // Rodapé de assistente (Procedimentos): Próxima e Salvar insumos
  // ocupam o canto onde o "Ver guia" pousava.
  const obstaculos = [
    { left: 1240, top: 820, width: 170, height: 48 }, // Próxima
    { left: 1020, top: 820, width: 200, height: 48 }, // Salvar insumos
  ];
  const posicao = escolherPosicaoLivre({
    tamanho: BOTAO,
    area: AREA,
    obstaculos,
  });
  assertLivre(posicao, BOTAO, obstaculos);
  // Sobe para logo acima do rodapé, alinhado à direita, em vez de
  // deslizar para longe ou cobrir Próxima/Salvar insumos.
  assert.equal(posicao.left, AREA.right - BOTAO.largura);
  assert.equal(posicao.top, 820 - 8 - BOTAO.altura);
});

test("os 4 cantos ocupados, mas há vão no meio: encontra o vão", () => {
  // O defeito antigo: só olhava os 4 cantos e cobria o menor custo.
  const obstaculos = [
    { left: 274, top: 84, width: 500, height: 120 }, // topo esquerdo
    { left: 926, top: 84, width: 500, height: 120 }, // topo direito
    { left: 274, top: 700, width: 500, height: 186 }, // baixo esquerdo
    { left: 926, top: 700, width: 500, height: 186 }, // baixo direito
    { left: 274, top: 300, width: 300, height: 200 },
    { left: 1126, top: 300, width: 300, height: 200 },
  ];
  const posicao = escolherPosicaoLivre({
    tamanho: CARTAO,
    area: AREA,
    obstaculos,
  });
  assertLivre(posicao, CARTAO, obstaculos);
});

test("campo de formulário (ex.: Dente do plano) também é obstáculo", () => {
  const obstaculos = [
    { left: 1150, top: 800, width: 260, height: 44 }, // campo Dente
    { left: 1150, top: 740, width: 260, height: 44 }, // outro campo
  ];
  const posicao = escolherPosicaoLivre({
    tamanho: BOTAO,
    area: AREA,
    obstaculos,
  });
  assertLivre(posicao, BOTAO, obstaculos);
});

test("respeita a folga ao redor dos obstáculos", () => {
  const obstaculos = [
    { left: 1200, top: 820, width: 226, height: 66 },
  ];
  const posicao = escolherPosicaoLivre({
    tamanho: BOTAO,
    area: AREA,
    obstaculos,
    folga: 12,
  });
  assertLivre(posicao, BOTAO, obstaculos, 12);
  assert.ok(
    posicao.left + BOTAO.largura <= 1200 - 12 + 0.5 ||
      posicao.top + BOTAO.altura <= 820 - 12 + 0.5,
  );
});

test("tela parede a parede: cartão não cabe, tamanho recolhido cabe", () => {
  // Grade de campos cobrindo quase tudo, com um vão de 60x120.
  const obstaculos = [
    { left: AREA.left, top: AREA.top, width: 1092, height: 640 },
    { left: AREA.left, top: AREA.top + 640, width: 1032, height: 162 },
    { left: AREA.left + 1092, top: AREA.top + 640, width: 60, height: 42 },
  ];
  assert.equal(
    escolherPosicaoLivre({ tamanho: CARTAO, area: AREA, obstaculos }),
    null,
  );
  assert.equal(
    escolherPosicaoLivre({ tamanho: BOTAO, area: AREA, obstaculos }),
    null,
  );
  // Aba lateral mínima (36x108) cabe no vão: recolher, nunca cobrir.
  const aba = { largura: 36, altura: 108 };
  assertLivre(
    escolherPosicaoLivre({ tamanho: aba, area: AREA, obstaculos }),
    aba,
    obstaculos,
  );
});

test("sem nenhum vão, devolve null em vez de cobrir", () => {
  const obstaculos = [
    {
      left: AREA.left,
      top: AREA.top,
      width: AREA.right - AREA.left,
      height: AREA.bottom - AREA.top,
    },
  ];
  assert.equal(
    escolherPosicaoLivre({
      tamanho: { largura: 36, altura: 108 },
      area: AREA,
      obstaculos,
    }),
    null,
  );
});

test("elemento maior que a área útil devolve null", () => {
  assert.equal(
    escolherPosicaoLivre({
      tamanho: { largura: 2000, altura: 44 },
      area: AREA,
      obstaculos: [],
    }),
    null,
  );
});

test("propriedade: resultado sempre livre e completo vs. busca em grade", () => {
  // Obstáculos aleatórios alinhados a grade de 10px; a busca bruta em
  // grade de 5px serve de oráculo: se ela acha posição livre, o
  // algoritmo também tem que achar; e o que ele devolve é livre.
  let semente = 42;
  const aleatorio = () => {
    semente = (semente * 1103515245 + 12345) % 2147483648;
    return semente / 2147483648;
  };
  const area = { left: 0, top: 0, right: 800, bottom: 600 };
  const tamanhos = [BOTAO, CARTAO, { largura: 44, altura: 44 }];

  for (let rodada = 0; rodada < 300; rodada += 1) {
    const obstaculos = Array.from(
      { length: 5 + Math.floor(aleatorio() * 25) },
      () => ({
        left: Math.floor(aleatorio() * 70) * 10,
        top: Math.floor(aleatorio() * 50) * 10,
        width: (2 + Math.floor(aleatorio() * 20)) * 10,
        height: (2 + Math.floor(aleatorio() * 10)) * 10,
      }),
    );
    const tamanho = tamanhos[rodada % tamanhos.length];
    const folga = rodada % 2 === 0 ? 0 : 10;

    const posicao = escolherPosicaoLivre({
      tamanho,
      area,
      obstaculos,
      folga,
    });
    if (posicao) {
      assert.ok(
        posicaoLivre(posicao, tamanho, area, obstaculos, folga),
        `rodada ${rodada}: posição devolvida colide`,
      );
      continue;
    }
    // Algoritmo disse que não cabe: a grade bruta não pode achar vão.
    for (let y = area.top; y + tamanho.altura <= area.bottom; y += 5) {
      for (let x = area.left; x + tamanho.largura <= area.right; x += 5) {
        assert.ok(
          !posicaoLivre({ left: x, top: y }, tamanho, area, obstaculos, folga),
          `rodada ${rodada}: grade achou vão em ${x},${y} e o algoritmo não`,
        );
      }
    }
  }
});

// Varredura 5: texto importante (células/selos/totais) também é
// obstáculo, nas larguras citadas (1257px e 1920px, já descontados
// barra lateral de 260px e cabeçalho).
for (const larguraJanela of [1257, 1920]) {
  test(`tabela densa em ${larguraJanela}px: sem vão, null (aba/gaveta reservada)`, () => {
    const area = {
      left: 274, top: 84,
      right: larguraJanela - 14, bottom: 886,
    };
    // Grade de células cobrindo a área toda, como Produtos/Contas.
    const celulas = [];
    for (let y = area.top; y < area.bottom; y += 52) {
      for (let x = area.left; x < area.right; x += 180) {
        celulas.push({ left: x, top: y, width: 180, height: 52 });
      }
    }
    for (const tamanho of [BOTAO, { largura: 44, altura: 44 }, CARTAO]) {
      assert.equal(
        escolherPosicaoLivre({ tamanho, area, obstaculos: celulas }),
        null,
        "não pode pousar sobre célula/selo/total",
      );
    }
    // Com a faixa reservada de 52px, a aba (36x108) cabe na borda
    // sem tocar em nenhuma célula: conteúdo termina 52px antes.
    const aba = { largura: 36, altura: 108 };
    const posicaoAba = {
      left: area.right - aba.largura,
      top: (area.top + area.bottom) / 2 - aba.altura / 2,
    };
    const celulasComReserva = celulas.filter(
      (celula) => celula.left < area.right - 52,
    ).map((celula) => ({
      ...celula,
      width: Math.min(celula.width, area.right - 52 - celula.left),
    }));
    assert.ok(
      posicaoLivre(posicaoAba, aba, area, celulasComReserva, 0),
      "aba na faixa reservada não cobre conteúdo",
    );
  });
}

test("vão entre cards é usado sem tocar no texto vizinho", () => {
  const obstaculos = [
    { left: 274, top: 84, width: 700, height: 300 }, // card com total
    { left: 274, top: 500, width: 700, height: 386 }, // tabela
    { left: 1100, top: 84, width: 326, height: 802 }, // coluna lateral
  ];
  const posicao = escolherPosicaoLivre({
    tamanho: { largura: 44, altura: 44 },
    area: AREA,
    obstaculos,
  });
  assertLivre(posicao, { largura: 44, altura: 44 }, obstaculos);
});
