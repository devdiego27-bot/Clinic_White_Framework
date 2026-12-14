import { Link } from "react-router-dom";

// Estado vazio explicado dos seletores de profissional (varredura 8):
// em vez de um select vazio sem explicação, diz o que falta e o
// caminho de cadastro. Profissional sem login também aparece.
export default function AvisoSemProfissionais({
  mensagem,
  areaRotulo,
}: {
  mensagem?: string | null;
  areaRotulo?: string | null;
}) {
  return (
    <p
      role="note"
      style={{
        margin: "8px 0 0",
        fontSize: 13,
        lineHeight: 1.5,
        color: "var(--cor-texto-secundario, #6b7280)",
      }}
    >
      {mensagem ||
        `Nenhum profissional ativo atende${
          areaRotulo ? ` em ${areaRotulo}` : " nesta área"
        }. Cadastre um profissional (com ou sem login), com esta área permitida, para ele aparecer aqui.`}{" "}
      <Link to="/usuarios">Cadastrar em Usuários</Link>
    </p>
  );
}
