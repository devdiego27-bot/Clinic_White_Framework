// Enforcement de módulos por tenant no backend.
// Uma rota de módulo desligado para a clínica retorna 403
// { erro: "modulo_desabilitado_para_clinica" }.
//
// Sem tenant resolvido (modo single-tenant), não bloqueia nada: todos os
// módulos do código estão disponíveis, como hoje.

// Prefixo da rota (depois de /api) -> slug do catálogo de módulos.
const MODULO_POR_PREFIXO = [
  ["/producao-profissional", "producao-repasse"],
  ["/relatorios", "relatorios-gerenciais"],
  ["/marketing", "marketing"],
  ["/pacientes/dashboard", "dashboard-pacientes"],
  ["/financeiro/dashboard", "dashboard-financeiro"],
  ["/estoque", "estoque"],
  ["/produto-estoque", "estoque"],
  ["/movimentacoes-estoque", "movimentacoes-estoque"],
  ["/produto-lote", "lotes-estoque"],
  ["/movimentacao-estoque-lote", "lotes-estoque"],
  ["/procedimento-insumo", "estoque"],
  ["/consumo-estoque-procedimento", "estoque"],
  ["/consumo-estoque-procedimento-movimentacao", "estoque"],
  ["/compras", "pedidos-compra"],
  ["/procedimentos", "procedimentos"],
  ["/produtos", "produtos"],
  ["/categorias-produtos", "categorias-produtos"],
  ["/marcas-produtos", "marcas-produtos"],
  ["/unidades-medida", "unidades-medida"],
  ["/formas-pagamento", "formas-pagamento"],
  ["/convenios", "convenios"],
  ["/salas-atendimento", "salas-atendimento"],
  ["/equipamentos", "equipamentos"],
  ["/origens-pacientes", "origens-pacientes"],
  ["/tipos-documentos", "tipos-documentos"],
  ["/modelos-documentos", "modelos-documentos"],
  ["/configuracao-clinica", "configuracao-clinica"],
  ["/whatsapp", "whatsapp"],
  ["/ortodontia", "ortodontia"],
  ["/laboratorio-protese", "laboratorio-protese"],
];

export function moduloDaRota(caminho) {
  const normalizado = String(caminho || "/").replace(/\/{2,}/g, "/");

  for (const [prefixo, modulo] of MODULO_POR_PREFIXO) {
    if (
      normalizado === prefixo ||
      normalizado.startsWith(`${prefixo}/`)
    ) {
      return modulo;
    }
  }

  return null;
}

export function exigirModuloTenant(modulo) {
  return (request, response, next) => {
    const tenant = request.tenant;

    // Sem tenant (single-tenant): não bloqueia.
    if (!tenant) return next();

    const modulos = Array.isArray(tenant.modulos) ? tenant.modulos : [];

    if (!modulos.includes(modulo)) {
      return response.status(403).json({
        erro: "modulo_desabilitado_para_clinica",
        modulo,
      });
    }

    return next();
  };
}

// Middleware genérico: descobre o módulo pelo caminho da rota e bloqueia
// quando desligado. Montar depois de `resolverTenant` e da autenticação.
export function exigirModuloTenantPorRota(request, response, next) {
  const tenant = request.tenant;

  if (!tenant) return next();

  const modulo = moduloDaRota(request.path);

  if (!modulo) return next();

  const modulos = Array.isArray(tenant.modulos) ? tenant.modulos : [];

  if (!modulos.includes(modulo)) {
    return response.status(403).json({
      erro: "modulo_desabilitado_para_clinica",
      modulo,
    });
  }

  return next();
}
