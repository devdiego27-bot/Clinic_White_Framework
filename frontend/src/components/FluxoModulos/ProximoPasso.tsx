import { Link } from "react-router-dom";
import "./fluxo-modulos.css";

export interface AcaoProximoPasso {
  rotulo: string;
  href: string;
  principal?: boolean;
}

interface ProximoPassoProps {
  titulo: string;
  descricao?: string;
  acoes: AcaoProximoPasso[];
}

// "Próximo passo": contexto que acompanha o paciente entre as telas
// dos módulos, sempre pré-preenchido e editável no destino.
function ProximoPasso({ titulo, descricao, acoes }: ProximoPassoProps) {
  if (acoes.length === 0) return null;
  return (
    <section className="fluxo-proximo-passo" aria-label="Próximo passo">
      <div>
        <strong>{titulo}</strong>
        {descricao ? <small>{descricao}</small> : null}
      </div>
      <div className="fluxo-proximo-passo-acoes">
        {acoes.map((acao) => (
          <Link
            key={`${acao.rotulo}-${acao.href}`}
            to={acao.href}
            className={`fluxo-botao${acao.principal ? " fluxo-botao--principal" : ""}`}
          >
            {acao.rotulo}
          </Link>
        ))}
      </div>
    </section>
  );
}

export default ProximoPasso;
