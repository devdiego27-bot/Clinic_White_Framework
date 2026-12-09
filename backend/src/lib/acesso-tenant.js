// Regra única de acesso da clínica (assinatura / vitalício / suspensão).
//
// Uma clínica só atende quando DUAS condições valem ao mesmo tempo:
//   1. status ATIVO (ou PROVISIONANDO, durante a criação) — suspensão
//      manual do Diego continua valendo aqui;
//   2. acesso válido: VITALICIO, ou ASSINATURA com período vigente
//      (assinaturaInicio <= agora <= assinaturaFim).
//
// Não há dois mecanismos de suspensão: o estado efetivo é sempre derivado
// destes campos, nesta ordem de prioridade para exibição:
//   DESATIVADO > SUSPENSO > PROVISIONANDO > VITALICIO >
//   ASSINATURA_ATIVA > ASSINATURA_EXPIRADA > ASSINATURA_INATIVA.
//
// "Sem período de assinatura válido, a clínica fica suspensa": ASSINATURA
// sem datas, ou com início no futuro, cai em ASSINATURA_INATIVA (bloqueio
// com erro distinto de "expirada", para a tela de login mostrar o motivo).

export function estadoAcessoTenant(tenant, agora = new Date()) {
  const status = String(tenant?.status || "").toUpperCase();

  if (status === "DESATIVADO") {
    return { estado: "DESATIVADO", erro: "tenant_inativo" };
  }

  if (status === "SUSPENSO") {
    return { estado: "SUSPENSO", erro: "tenant_inativo" };
  }

  if (status === "PROVISIONANDO") {
    return { estado: "PROVISIONANDO" };
  }

  const modeloAcesso = String(
    tenant?.modeloAcesso || "VITALICIO",
  ).toUpperCase();

  if (modeloAcesso === "VITALICIO") {
    return { estado: "VITALICIO" };
  }

  const inicio = tenant?.assinaturaInicio
    ? new Date(tenant.assinaturaInicio)
    : null;

  const fim = tenant?.assinaturaFim
    ? new Date(tenant.assinaturaFim)
    : null;

  const datasValidas =
    inicio instanceof Date &&
    !Number.isNaN(inicio.getTime()) &&
    fim instanceof Date &&
    !Number.isNaN(fim.getTime());

  if (!datasValidas) {
    return { estado: "ASSINATURA_INATIVA", erro: "assinatura_inativa" };
  }

  if (agora < inicio) {
    return { estado: "ASSINATURA_INATIVA", erro: "assinatura_inativa" };
  }

  if (agora > fim) {
    return { estado: "ASSINATURA_EXPIRADA", erro: "assinatura_expirada" };
  }

  return { estado: "ASSINATURA_ATIVA", fim };
}

// Verdadeiro quando a clínica pode atender agora.
export function acessoTenantPermitido(tenant, agora = new Date()) {
  return !estadoAcessoTenant(tenant, agora).erro;
}

// Texto de exibição do estado, para o painel do dono.
export function rotuloEstadoAcesso(estadoAcesso) {
  if (!estadoAcesso) return "—";

  const { estado, fim } = estadoAcesso;

  if (estado === "ASSINATURA_ATIVA" && fim) {
    const data = new Date(fim);

    if (!Number.isNaN(data.getTime())) {
      return `Assinatura ativa até ${data.toLocaleDateString("pt-BR")}`;
    }
  }

  return (
    {
      VITALICIO: "Vitalício",
      ASSINATURA_ATIVA: "Assinatura ativa",
      ASSINATURA_EXPIRADA: "Assinatura expirada",
      ASSINATURA_INATIVA: "Assinatura sem período válido",
      SUSPENSO: "Suspenso",
      DESATIVADO: "Desativado",
      PROVISIONANDO: "Provisionando",
    }[estado] || estado
  );
}
