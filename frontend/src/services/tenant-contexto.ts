// Contexto do tenant (tema e módulos da clínica), resolvido pelo domínio.
// O backend responde em /api/tenant/contexto sem autenticação, antes do
// login — é assim que o frontend aplica a identidade visual da clínica
// (cor, logo, fontes, nome) sem rebuild por clínica.

import api from "./api";

export const NOME_SISTEMA_GENERICO = "Sistema da clínica";

// Legado: nome da marca antiga do produto, que pode existir em dados
// antigos do backend. Tratado como "sem nome" — nunca exibido.
const NOME_MARCA_ANTIGA = /^marcella[\s-]?erp$/i;

export function normalizarNomeSistema(
  valor: string | null | undefined,
): string {
  const nome = String(valor ?? "").trim();

  if (!nome || NOME_MARCA_ANTIGA.test(nome)) {
    return NOME_SISTEMA_GENERICO;
  }

  return nome;
}

export interface TemaTenant {
  corPrimaria: string;
  corFundo: string;
  corTexto: string;
  fonteTitulo: string;
  fonteTexto: string;
  logoUrl: string | null;
  nomeExibicao: string | null;
}

export interface ContextoTenant {
  modo: "single-tenant" | "multi-tenant";
  slug?: string;
  nomeSistema: string;
  tema: TemaTenant;
  // null em single-tenant = todos os módulos do código estão disponíveis.
  modulos: string[] | null;
}

// Nome da clínica para exibição: nome de exibição do tema tem
// prioridade, depois o nome do sistema; nunca a marca antiga e nunca
// vazio — o genérico neutro é o último recurso.
export function nomeClinicaExibicao(
  contexto: ContextoTenant | null | undefined,
): string {
  if (!contexto) return NOME_SISTEMA_GENERICO;

  const exibicao = (contexto.tema.nomeExibicao || "").trim();

  if (exibicao && !NOME_MARCA_ANTIGA.test(exibicao)) {
    return exibicao;
  }

  return normalizarNomeSistema(contexto.nomeSistema);
}

let contextoEmCache: ContextoTenant | null = null;
let promessaEmAndamento: Promise<ContextoTenant> | null = null;

// Verdadeiro quando a última tentativa de buscar o contexto falhou
// (backend antigo ou fora do ar). O login usa isso para não exibir
// nenhum nome de marca antes de ter um contexto confiável.
let falhouAoCarregarContexto = false;

export function contextoTenantFalhou(): boolean {
  return falhouAoCarregarContexto;
}

function normalizarContexto(
  contexto: ContextoTenant,
): ContextoTenant {
  return {
    ...contexto,
    nomeSistema: normalizarNomeSistema(contexto.nomeSistema),
    tema: {
      ...contexto.tema,
      nomeExibicao:
        contexto.tema.nomeExibicao &&
        !NOME_MARCA_ANTIGA.test(
          contexto.tema.nomeExibicao.trim(),
        )
          ? contexto.tema.nomeExibicao
          : null,
    },
  };
}

export async function obterContextoTenant(): Promise<ContextoTenant> {
  if (contextoEmCache) return contextoEmCache;

  if (!promessaEmAndamento) {
    promessaEmAndamento = api
      .get<ContextoTenant>("/tenant/contexto")
      .then((response) => {
        contextoEmCache = normalizarContexto(response.data);
        return contextoEmCache;
      })
      .catch(() => {
        // Backend antigo ou fora do ar: tema padrão, sem bloqueio de módulos.
        falhouAoCarregarContexto = true;
        const padrao: ContextoTenant = {
          modo: "single-tenant",
          nomeSistema: NOME_SISTEMA_GENERICO,
          tema: {
            corPrimaria: "#C6A96B",
            corFundo: "#0F0F0F",
            corTexto: "#F8F6F2",
            fonteTitulo: "Montserrat",
            fonteTexto: "Inter",
            logoUrl: null,
            nomeExibicao: null,
          },
          modulos: null,
        };

        contextoEmCache = padrao;
        return padrao;
      })
      .finally(() => {
        promessaEmAndamento = null;
      });
  }

  return promessaEmAndamento;
}

// Slugs do catálogo de módulos do backend (fonte: catalogo-modulos.js).
// Um recurso do frontend só é filtrado quando o slug existe no catálogo;
// recursos sem correspondência continuam visíveis (o backend é quem
// bloqueia de verdade — a Sidebar só esconde o que sabe que está desligado).
export const MODULOS_CATALOGO_TENANT = new Set([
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
  "procedimentos",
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
]);

// Recursos do frontend cujo nome não bate com o slug do catálogo.
// Ex.: o menu "Estoque por Área" usa o recurso PRODUTO_ESTOQUE, mas o
// módulo do catálogo é "estoque"; sem o alias, o filtro do menu nunca
// esconderia o item quando o módulo estivesse desligado.
const ALIASES_RECURSO_PARA_MODULO: Record<string, string> = {
  "produto-estoque": "estoque",
  "movimentacao-estoque": "movimentacoes-estoque",
  "produto-lote": "lotes-estoque",
  "gestao-financeira": "financeiro",
  relatorios: "relatorios-gerenciais",
};

// Recurso do frontend (UPPER_SNAKE) -> slug do catálogo (kebab-case).
export function recursoParaModuloTenant(recurso: string): string {
  const slug = recurso.toLowerCase().replaceAll("_", "-");

  return ALIASES_RECURSO_PARA_MODULO[slug] ?? slug;
}

// O módulo do tenant está habilitado? null = single-tenant (tudo liberado).
export function moduloTenantHabilitado(
  modulosTenant: readonly string[] | null,
  recurso: string,
): boolean {
  if (!modulosTenant) return true;

  const slug = recursoParaModuloTenant(recurso);

  // Recurso sem correspondência no catálogo: não filtrar por aqui.
  if (!MODULOS_CATALOGO_TENANT.has(slug)) return true;

  return modulosTenant.includes(slug);
}
