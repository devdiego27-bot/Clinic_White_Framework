// Prova do guia (varredura 5) para rodar no NAVEGADOR REAL — não foi
// executada pelo agente de frontend (sem navegador no escopo).
//
// Método para o coordenador:
// 1. Suba o frontend local apontando para a base de teste e entre
//    com o usuário da varredura.
// 2. Para cada largura (1257px e 1920px) e cada tela citada —
//    Produtos, Convênios, Orçamentos (total), ficha do paciente
//    aba Financeiro (saldo/parcela), Recibos (referente), Contas a
//    receber/pagar (selos/cabeçalho), Movimentações, Lotes — role a
//    página em passos de ~400px até o fim e, em cada parada, cole
//    este arquivo no console e rode: await provarGuia()
// 3. Esperado: { presente: true, sobreposicoes: [] } em todas as
//    paradas. Com o guia aberto (Avançar até o fim), idem.
//    Sem vão livre, o botão deve estar como aba na borda direita
//    com a faixa reservada (html.guia-reserva-aba) e o cartão como
//    gaveta (html.guia-reserva-gaveta), sem cobrir conteúdo.
//
// A função mede o retângulo do "Ver guia"/cartão contra todos os
// interativos e textos importantes visíveis (mesmos seletores do
// componente GuiaTela).

export async function provarGuia() {
  const guia = document.querySelector(
    ".guia-tela-botao-ver, .guia-tela-cartao",
  );
  if (!guia) {
    return { presente: false, sobreposicoes: ["guia ausente"] };
  }
  const caixaGuia = guia.getBoundingClientRect();
  const seletores =
    "button, a[href], input:not([type='hidden']), select, textarea, " +
    "[role='button'], [role='tab'], h1, h2, h3, h4, p, label, td, th, " +
    "[class*='badge'], [class*='selo'], [class*='status'], " +
    "[class*='total'], [class*='saldo']";
  const sobreposicoes = [];
  for (const item of document.querySelectorAll(seletores)) {
    if (item.closest(".guia-tela-cartao, .guia-tela-botao-ver")) continue;
    if (!item.textContent?.trim() && item.tagName !== "INPUT") continue;
    const caixa = item.getBoundingClientRect();
    if (caixa.width <= 0 || caixa.height <= 0) continue;
    const sobrepoe =
      caixaGuia.left < caixa.right - 0.5 &&
      caixaGuia.right > caixa.left + 0.5 &&
      caixaGuia.top < caixa.bottom - 0.5 &&
      caixaGuia.bottom > caixa.top + 0.5;
    if (sobrepoe) {
      sobreposicoes.push(
        `${item.tagName.toLowerCase()}: ${item.textContent.trim().slice(0, 60)}`,
      );
    }
  }
  return {
    presente: true,
    larguraJanela: window.innerWidth,
    modo: guia.className,
    reservaAba: document.documentElement.classList.contains(
      "guia-reserva-aba",
    ),
    reservaGaveta: document.documentElement.classList.contains(
      "guia-reserva-gaveta",
    ),
    sobreposicoes,
  };
}

if (typeof window !== "undefined") {
  window.provarGuia = provarGuia;
}
