import { useEffect, useRef } from "react";

// Mensagem de validação/resultado JUNTO À AÇÃO (varredura 13):
// padrão único reutilizável das telas longas das duas áreas.
// Antes cada tela mostrava erro/sucesso só no topo — ao emitir,
// cancelar ou salvar no fim da tela, a mensagem nascia fora da
// vista e parecia que nada tinha acontecido (ou rolava a página
// inteira de volta ao topo, perdendo o lugar da ação).
//
// Uso: renderizar UMA vez por tela, colado ao bloco de ações
// principal (rodapé do formulário, acima da lista onde ficam
// emitir/cancelar/baixar). Se mesmo assim estiver fora da vista
// quando a mensagem nasce (ação em outro ponto da mesma tela),
// ela se traz para a vista — sem variante visual nova: as classes
// mensagem-acao--erro/--sucesso/--aviso usam os mesmos tokens de
// alerta do design system (raio 13, cores semânticas).

interface MensagemAcaoProps {
  erro?: string | null;
  sucesso?: string | null;
  aviso?: string | null;
}

function MensagemAcao({ erro, sucesso, aviso }: MensagemAcaoProps) {
  const ref = useRef<HTMLDivElement>(null);
  const texto = erro || sucesso || aviso || "";

  useEffect(() => {
    if (!texto || !ref.current) return;
    const caixa = ref.current.getBoundingClientRect();
    const visivel = caixa.top >= 0 && caixa.bottom <= window.innerHeight;
    if (!visivel) {
      ref.current.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [texto]);

  if (!texto) return null;

  const tipo = erro ? "erro" : sucesso ? "sucesso" : "aviso";
  return (
    <div
      ref={ref}
      role={erro ? "alert" : "status"}
      className={`mensagem-acao mensagem-acao--${tipo}`}
    >
      {texto}
    </div>
  );
}

export interface DivergenciaSaudeGeral {
  campo: string;
  rotulo: string;
  valorAtual: boolean | string | null;
  valorOutraArea: boolean | string | null;
  areaOutra: string;
}

function formatarValor(valor: boolean | string | null) {
  if (valor === true) return "sim";
  if (valor === false) return "não";
  return valor ? `“${valor}”` : "em branco";
}

// Divergência de saúde geral entre áreas (varredura 13): nunca
// silenciosa. Lista campo a campo os dois valores; salvar nesta
// área sincroniza o rascunho da outra, e documento finalizado da
// outra área só muda com reabertura explícita lá.
export function AvisoDivergenciaSaudeGeral({
  divergencias,
}: {
  divergencias?: DivergenciaSaudeGeral[] | null;
}) {
  if (!divergencias?.length) return null;
  const outra =
    divergencias[0].areaOutra === "ODONTOLOGIA"
      ? "Odontologia"
      : "Harmonização";
  const detalhes = divergencias
    .map(
      (item) =>
        `${item.rotulo} (aqui: ${formatarValor(item.valorAtual)}; ` +
        `na ${outra}: ${formatarValor(item.valorOutraArea)})`,
    )
    .join("; ");
  return (
    <MensagemAcao
      aviso={
        `A saúde geral diverge da anamnese de ${outra}: ${detalhes}. ` +
        "Confira qual está certa — salvar aqui sincroniza o rascunho " +
        `da ${outra}; se lá estiver finalizada, reabra lá para corrigir.`
      }
    />
  );
}

export default MensagemAcao;
