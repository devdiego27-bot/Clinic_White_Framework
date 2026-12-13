// Colocação sem colisão do guia de tela (varredura 4, frente C).
//
// Lógica pura, sem DOM: recebe o tamanho do elemento do guia (botão
// "Ver guia" ou cartão do passo), a área útil da janela e os retângulos
// de todos os elementos interativos visíveis (botões, campos, links…)
// e devolve uma posição que NÃO sobrepõe nenhum deles — ou `null`,
// quando não existe posição livre para aquele tamanho (aí quem chama
// recolhe o elemento para um tamanho menor e tenta de novo).
//
// Antes o guia escolhia o "melhor canto" entre 4 cantos minimizando a
// sobreposição: quando os 4 cantos tinham algum botão/campo por baixo,
// ele cobria o de menor área (Próxima, Salvar insumos, Cancelar,
// Enviar WhatsApp, Excluir, Cadastrar produto, campo Dente…). Aqui a
// busca é exata: os Y candidatos são as bordas da área e as bordas dos
// obstáculos (qualquer posição livre pode deslizar para baixo até
// encostar numa borda sem passar a colidir, logo se existe posição
// livre, existe uma com Y nesse conjunto); para cada Y, os X livres
// saem dos intervalos bloqueados pelos obstáculos daquela faixa.

export interface Retangulo {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface AreaUtil {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Posicao {
  left: number;
  top: number;
}

export interface Tamanho {
  largura: number;
  altura: number;
}

export interface OpcoesColocacao {
  tamanho: Tamanho;
  area: AreaUtil;
  obstaculos: Retangulo[];
  // Respiro mínimo entre o guia e qualquer elemento interativo.
  folga?: number;
  // Ponto preferido (canto inferior direito, por padrão): entre as
  // posições livres, vence a mais perto dele.
  ancora?: Posicao;
  // Quanto custa afastar na vertical em relação à horizontal. Maior
  // que 1 mantém o guia na faixa de baixo, deslizando para o lado
  // antes de pular para o topo da tela.
  pesoVertical?: number;
}

const EPSILON = 0.5;

function limitar(valor: number, minimo: number, maximo: number) {
  return Math.min(maximo, Math.max(minimo, valor));
}

// Sobreposição de verdade (encostar na borda não conta), já contando
// a folga ao redor do obstáculo.
export function sobrepoe(
  posicao: Posicao,
  tamanho: Tamanho,
  obstaculo: Retangulo,
  folga = 0,
): boolean {
  return (
    posicao.left < obstaculo.left + obstaculo.width + folga - EPSILON &&
    posicao.left + tamanho.largura > obstaculo.left - folga + EPSILON &&
    posicao.top < obstaculo.top + obstaculo.height + folga - EPSILON &&
    posicao.top + tamanho.altura > obstaculo.top - folga + EPSILON
  );
}

// A posição está dentro da área útil e livre de qualquer obstáculo?
export function posicaoLivre(
  posicao: Posicao,
  tamanho: Tamanho,
  area: AreaUtil,
  obstaculos: Retangulo[],
  folga = 0,
): boolean {
  if (
    posicao.left < area.left - EPSILON ||
    posicao.top < area.top - EPSILON ||
    posicao.left + tamanho.largura > area.right + EPSILON ||
    posicao.top + tamanho.altura > area.bottom + EPSILON
  ) {
    return false;
  }
  return !obstaculos.some((obstaculo) =>
    sobrepoe(posicao, tamanho, obstaculo, folga),
  );
}

export function escolherPosicaoLivre(
  opcoes: OpcoesColocacao,
): Posicao | null {
  const { tamanho, area, obstaculos } = opcoes;
  const folga = opcoes.folga ?? 8;
  const pesoVertical = opcoes.pesoVertical ?? 2;
  const ancora = opcoes.ancora ?? {
    left: area.right - tamanho.largura,
    top: area.bottom - tamanho.altura,
  };

  const xMinimo = area.left;
  const xMaximo = area.right - tamanho.largura;
  const yMinimo = area.top;
  const yMaximo = area.bottom - tamanho.altura;
  if (xMaximo < xMinimo - EPSILON || yMaximo < yMinimo - EPSILON) {
    return null;
  }

  // Só obstáculos que podem bloquear alguma posição dentro da área.
  const relevantes = obstaculos.filter(
    (obstaculo) =>
      obstaculo.width > 0 &&
      obstaculo.height > 0 &&
      obstaculo.left - folga < area.right &&
      obstaculo.left + obstaculo.width + folga > area.left &&
      obstaculo.top - folga < area.bottom &&
      obstaculo.top + obstaculo.height + folga > area.top,
  );

  // Y candidatos: bordas da área e posições encostadas (com folga) em
  // cima ou embaixo de cada obstáculo.
  const ys = new Set<number>([yMinimo, yMaximo]);
  // Varredura vertical: cada obstáculo bloqueia a faixa de Y entre
  // (topo - folga - altura do guia) e (base + folga), aberto nas
  // pontas (encostar não colide). Entrando/saindo da faixa conforme o
  // Y candidato avança, só os obstáculos ativos são examinados —
  // tela densa com centenas de botões continua barata ao rolar.
  interface Faixa {
    entra: number;
    sai: number;
    intervalo: [number, number];
  }
  const faixas: Faixa[] = relevantes.map((obstaculo) => {
    const entra = obstaculo.top - folga - tamanho.altura;
    const sai = obstaculo.top + obstaculo.height + folga;
    ys.add(limitar(entra, yMinimo, yMaximo));
    ys.add(limitar(sai, yMinimo, yMaximo));
    return {
      entra,
      sai,
      // Intervalo de X bloqueado: o guia em x colide com o obstáculo
      // quando x está entre (esquerda - folga - largura do guia) e
      // (direita + folga).
      intervalo: [
        obstaculo.left - folga - tamanho.largura,
        obstaculo.left + obstaculo.width + folga,
      ],
    };
  });
  const porEntrada = [...faixas].sort((a, b) => a.entra - b.entra);
  const porSaida = [...faixas].sort((a, b) => a.sai - b.sai);
  // Intervalos ativos, sempre ordenados pelo início.
  const ativos: Faixa[] = [];
  let indiceEntrada = 0;
  let indiceSaida = 0;

  let melhor: Posicao | null = null;
  let menorCusto = Number.POSITIVE_INFINITY;

  for (const y of [...ys].sort((a, b) => a - b)) {
    while (
      indiceSaida < porSaida.length &&
      porSaida[indiceSaida].sai - EPSILON <= y
    ) {
      const faixa = porSaida[indiceSaida];
      indiceSaida += 1;
      const posicao = ativos.indexOf(faixa);
      if (posicao >= 0) ativos.splice(posicao, 1);
    }
    while (
      indiceEntrada < porEntrada.length &&
      porEntrada[indiceEntrada].entra + EPSILON < y
    ) {
      const faixa = porEntrada[indiceEntrada];
      indiceEntrada += 1;
      if (faixa.sai - EPSILON <= y) continue;
      let inicio = 0;
      let fim = ativos.length;
      while (inicio < fim) {
        const meio = (inicio + fim) >> 1;
        if (ativos[meio].intervalo[0] < faixa.intervalo[0]) {
          inicio = meio + 1;
        } else {
          fim = meio;
        }
      }
      ativos.splice(inicio, 0, faixa);
    }
    const bloqueados = ativos.map((faixa) => faixa.intervalo);

    // Varre os intervalos livres de X dentro da área. Os intervalos
    // bloqueados são abertos: encostar na borda (x = início ou
    // x = fim) não colide, então um segmento pode ser um ponto só —
    // é o vão exato entre dois obstáculos vizinhos.
    let cursor = xMinimo;
    const segmentos: Array<[number, number]> = [];
    for (const [inicio, fim] of bloqueados) {
      if (cursor > xMaximo) break;
      if (inicio >= cursor) {
        segmentos.push([cursor, Math.min(inicio, xMaximo)]);
      }
      cursor = Math.max(cursor, fim);
    }
    if (cursor <= xMaximo) segmentos.push([cursor, xMaximo]);

    for (const [inicio, fim] of segmentos) {
      if (fim < inicio - EPSILON) continue;
      const x = limitar(ancora.left, inicio, Math.max(inicio, fim));
      const custo =
        Math.abs(x - ancora.left) +
        pesoVertical * Math.abs(y - ancora.top);
      // Empate: prefere mais embaixo e mais à direita (determinístico).
      const melhorNoEmpate =
        melhor !== null &&
        Math.abs(custo - menorCusto) <= EPSILON &&
        (y > melhor.top + EPSILON ||
          (Math.abs(y - melhor.top) <= EPSILON &&
            x > melhor.left + EPSILON));
      if (custo < menorCusto - EPSILON || melhorNoEmpate) {
        menorCusto = custo;
        melhor = { left: x, top: y };
      }
    }
  }

  return melhor;
}
