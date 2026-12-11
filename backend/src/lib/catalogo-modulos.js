// Catálogo de módulos do framework (fonte única de verdade).
// Usado pelo painel do Diego, pelo middleware de módulo do tenant e pelo
// frontend (via /api/tenant/contexto).
//
// Slugs em kebab-case. Módulos base: sempre habilitados, não podem ser
// desligados. Módulos opcionais: liga/desliga por clínica, respeitando as
// dependências (o painel impede desligar um módulo do qual outro depende).

export const MODULOS_BASE = [
  "dashboard",
  "pacientes",
  "agenda",
  "confirmacoes",
  "prontuario",
  "orcamentos",
  "financeiro",
  "usuarios",
  "auditoria",
  "configuracao-clinica",
  // "procedimentos" é base: "orcamentos" (base) depende dele, então uma
  // clínica sem procedimentos não conseguiria orçar. O catálogo original
  // da Fase 1 listava procedimentos como opcional — corrigido aqui.
  "procedimentos",
];

export const MODULOS_OPCIONAIS = [
  "producao-repasse",
  "relatorios-gerenciais",
  "marketing",
  "dashboard-pacientes",
  "dashboard-financeiro",
  "estoque",
  "lotes-estoque",
  "movimentacoes-estoque",
  "pedidos-compra",
  "produtos",
  "categorias-produtos",
  "marcas-produtos",
  "unidades-medida",
  "formas-pagamento",
  "convenios",
  "salas-atendimento",
  "equipamentos",
  "origens-pacientes",
  "tipos-documentos",
  "modelos-documentos",
  "aparencia",
  "whatsapp",
  "ortodontia",
  "laboratorio-protese",
];

export const TODOS_MODULOS = [...MODULOS_BASE, ...MODULOS_OPCIONAIS];

// modulo -> módulos dos quais ele depende (precisam estar habilitados).
export const DEPENDENCIAS_MODULOS = {
  "orcamentos": ["pacientes", "procedimentos"],
  "producao-repasse": ["financeiro", "procedimentos"],
  "pedidos-compra": ["estoque", "produtos"],
  "lotes-estoque": ["estoque"],
  "movimentacoes-estoque": ["estoque"],
  "marketing": ["pacientes"],
  "dashboard-pacientes": ["pacientes"],
  // WhatsApp: confirmações e lembretes nascem da agenda e do cadastro de
  // pacientes; o histórico é por paciente.
  "whatsapp": ["agenda", "pacientes"],
  // Acompanhamento ortodôntico: tratamentos, manutenções e trocas de
  // alinhador vivem na ficha do paciente.
  "ortodontia": ["pacientes"],
  // Laboratório de prótese: pedidos de trabalhos protéticos por paciente.
  "laboratorio-protese": ["pacientes"],
};

export function moduloValido(modulo) {
  return TODOS_MODULOS.includes(modulo);
}

export function moduloBase(modulo) {
  return MODULOS_BASE.includes(modulo);
}

// Valida um conjunto de módulos habilitados.
// Retorna { valido: true } ou { valido: false, erro }.
export function validarConjuntoModulos(modulosHabilitados) {
  const habilitados = new Set(modulosHabilitados);

  for (const base of MODULOS_BASE) {
    if (!habilitados.has(base)) {
      return {
        valido: false,
        erro: `O módulo base "${base}" não pode ser desligado.`,
      };
    }
  }

  for (const modulo of Object.keys(DEPENDENCIAS_MODULOS)) {
    if (!habilitados.has(modulo)) continue;
    for (const dependencia of DEPENDENCIAS_MODULOS[modulo]) {
      if (!habilitados.has(dependencia)) {
        return {
          valido: false,
          erro: `O módulo "${modulo}" depende de "${dependencia}", que está desligado.`,
        };
      }
    }
  }

  return { valido: true };
}

// Dado o conjunto atual e um módulo a desligar, diz se pode desligar e
// quais módulos dependentes seriam afetados.
export function podeDesligarModulo(modulosHabilitados, modulo) {
  if (moduloBase(modulo)) {
    return {
      pode: false,
      erro: `O módulo "${modulo}" é base e não pode ser desligado.`,
    };
  }

  const dependentes = Object.entries(DEPENDENCIAS_MODULOS)
    .filter(
      ([dependente, dependencias]) =>
        dependencias.includes(modulo) &&
        modulosHabilitados.includes(dependente),
    )
    .map(([dependente]) => dependente);

  if (dependentes.length > 0) {
    return {
      pode: false,
      erro: `O módulo "${modulo}" não pode ser desligado porque ${dependentes.join(", ")} depende(m) dele.`,
      dependentes,
    };
  }

  return { pode: true };
}
