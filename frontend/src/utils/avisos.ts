// Avisos de tela (sucesso × erro) mutuamente exclusivos
// (varredura 12): toast/alerta antigo de sucesso não permanece
// junto com um erro novo — nem o erro antigo junto com o sucesso
// novo. Antes cada tela tinha dois estados independentes
// (mensagem/sucesso e erro) e vários caminhos setavam um sem
// limpar o outro, exibindo "salvo com sucesso" e o erro da ação
// seguinte ao mesmo tempo.
//
// Uso: const { mostrarSucesso, mostrarErro, limparAvisos } =
//   criarControladorAvisos(setMensagem, setErro);
// Mostrar texto vazio só limpa o próprio aviso (não apaga o outro
// à toa); mostrar texto de verdade sempre apaga o aviso oposto.

export interface ControladorAvisos {
  mostrarSucesso: (texto: string) => void;
  mostrarErro: (texto: string) => void;
  limparAvisos: () => void;
}

export function criarControladorAvisos(
  definirSucesso: (texto: string) => void,
  definirErro: (texto: string) => void,
): ControladorAvisos {
  return {
    mostrarSucesso(texto: string) {
      if (texto) definirErro("");
      definirSucesso(texto);
    },
    mostrarErro(texto: string) {
      if (texto) definirSucesso("");
      definirErro(texto);
    },
    limparAvisos() {
      definirSucesso("");
      definirErro("");
    },
  };
}
