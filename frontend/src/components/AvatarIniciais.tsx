import "./avatar-iniciais.css";
import { iniciaisAvatar } from "../utils/avatar-iniciais";

// Avatar ÚNICO de iniciais do sistema (varredura 18). Antes havia
// 13 classes ad-hoc de avatar, cada uma com tamanho/raio/fonte
// próprios, e a da Auditoria quebrava: a regra
// `.auditoria-user-cell span` (especificidade maior) sobrescrevia
// o `display: flex` do avatar, desalinhando/vazando as iniciais
// ("DE" fora do quadrado). Toda lista/topo/rodapé/perfil usa este
// componente; exceções declaradas: monograma de documento
// impresso (orçamento/relatório) e prévia de identidade do
// painel do dono (cor escolhida em edição).

export type TamanhoAvatarIniciais =
  | "lista"
  | "rodape"
  | "marca"
  | "perfil";

interface AvatarIniciaisProps {
  nome: string | null | undefined;
  // pessoa: primeira + última palavra. marca: duas primeiras
  // palavras (nome da clínica), sem conectores.
  tipo?: "pessoa" | "marca";
  tamanho?: TamanhoAvatarIniciais;
  // Texto quando não há nome (ex.: "Sistema" na auditoria).
  fallback?: string;
}

export default function AvatarIniciais({
  nome,
  tipo = "pessoa",
  tamanho = "lista",
  fallback,
}: AvatarIniciaisProps) {
  return (
    <span
      className={`avatar-iniciais avatar-iniciais--${tamanho}`}
      aria-hidden="true"
    >
      {iniciaisAvatar(nome, tipo, fallback)}
    </span>
  );
}
