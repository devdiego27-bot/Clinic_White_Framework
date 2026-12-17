// Subpermissões internas do Marketing, guardadas em
// modulosPermitidos do usuário (sem sistema de permissão novo).
// ADMIN tem tudo. O legado "MARKETING" vale visão, investimento
// e leads — nunca configuração.

export type SubpermissaoMarketing =
  | "MARKETING_VISAO"
  | "MARKETING_INVESTIMENTO"
  | "MARKETING_LEADS"
  | "MARKETING_CONFIGURACAO";

export interface PermissoesMarketing {
  visao: boolean;
  investimento: boolean;
  leads: boolean;
  configuracao: boolean;
}

export const SUBPERMISSOES_MARKETING: Array<{
  recurso: SubpermissaoMarketing;
  titulo: string;
}> = [
  { recurso: "MARKETING_VISAO", titulo: "Marketing — Visão geral" },
  { recurso: "MARKETING_INVESTIMENTO", titulo: "Marketing — Investimento" },
  { recurso: "MARKETING_LEADS", titulo: "Marketing — Leads" },
  { recurso: "MARKETING_CONFIGURACAO", titulo: "Marketing — Configuração" },
];

const TODAS: PermissoesMarketing = {
  visao: true,
  investimento: true,
  leads: true,
  configuracao: true,
};

function normalizar(
  modulos: readonly string[] | null | undefined,
): string[] {
  return Array.from(
    new Set(
      (modulos || [])
        .map((modulo) => String(modulo || "").trim().toUpperCase())
        .filter(Boolean),
    ),
  );
}

export function permissoesMarketingUsuario(
  perfil: string | null | undefined,
  modulosPermitidos: readonly string[] | null | undefined,
): PermissoesMarketing {
  if (perfil === "ADMIN") {
    return { ...TODAS };
  }

  const modulos = normalizar(modulosPermitidos);
  const legado = modulos.includes("MARKETING");

  return {
    visao: legado || modulos.includes("MARKETING_VISAO"),
    investimento: legado || modulos.includes("MARKETING_INVESTIMENTO"),
    leads: legado || modulos.includes("MARKETING_LEADS"),
    configuracao: modulos.includes("MARKETING_CONFIGURACAO"),
  };
}

export function temAcessoMarketing(
  perfil: string | null | undefined,
  modulosPermitidos: readonly string[] | null | undefined,
): boolean {
  const permissoes = permissoesMarketingUsuario(perfil, modulosPermitidos);
  return (
    permissoes.visao ||
    permissoes.investimento ||
    permissoes.leads ||
    permissoes.configuracao
  );
}

export function ehSubpermissaoMarketing(recurso: string): boolean {
  return SUBPERMISSOES_MARKETING.some((item) => item.recurso === recurso);
}

// Para a tela Usuários: o legado vira as três subpermissões
// equivalentes, para o admin desmarcar uma sem ela voltar sozinha
// na hora de salvar.
export function expandirLegadoMarketing(
  modulos: readonly string[] | null | undefined,
): string[] {
  const normalizados = normalizar(modulos);
  if (!normalizados.includes("MARKETING")) {
    return normalizados;
  }

  const semLegado = normalizados.filter((modulo) => modulo !== "MARKETING");
  for (const recurso of [
    "MARKETING_VISAO",
    "MARKETING_INVESTIMENTO",
    "MARKETING_LEADS",
  ]) {
    if (!semLegado.includes(recurso)) {
      semLegado.push(recurso);
    }
  }
  return semLegado;
}
