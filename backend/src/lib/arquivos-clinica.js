// Arquivos por clínica: toda gravação em disco vai para
// backend/storage/<slug-da-clinica>/<subpasta>/, nunca para pasta
// compartilhada. O slug vem do contexto do tenant da requisição
// (lib/contexto-tenant.js), então nenhuma clínica lê ou escreve arquivo
// de outra: os caminhos são sempre resolvidos dentro da pasta do slug
// da requisição, com nome de arquivo reduzido ao basename (sem
// path traversal).
//
// Compatibilidade: a leitura tenta primeiro a pasta da clínica e, se o
// arquivo não estiver lá, a pasta compartilhada legada
// (backend/storage/<subpasta>/), onde estão os arquivos gravados antes
// da separação. Escrita nova nunca vai para a pasta legada.
//
// ARQUIVOS_STORAGE_DIR (opcional) troca a raiz do storage — usado nos
// testes; em produção a raiz é backend/storage (bind mount do Docker).

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { obterTenantAtivo } from "./contexto-tenant.js";

export const PASTA_BACKEND = fileURLToPath(
  new URL("../../", import.meta.url),
);

export function raizStorage() {
  const configurada = String(
    process.env.ARQUIVOS_STORAGE_DIR || "",
  ).trim();
  return configurada
    ? path.resolve(configurada)
    : path.join(PASTA_BACKEND, "storage");
}

const PADRAO_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function validarSlugArquivo(slug) {
  const valor = String(slug || "").trim();
  if (!PADRAO_SLUG.test(valor)) {
    const erro = new Error(
      "Clínica não resolvida para armazenamento de arquivo.",
    );
    erro.statusCode = 500;
    erro.codigo = "TENANT_NAO_RESOLVIDO";
    throw erro;
  }
  return valor;
}

export function slugClinicaAtual() {
  return validarSlugArquivo(obterTenantAtivo()?.slug);
}

function validarSegmentos(partes) {
  return partes.map((parte) => {
    const segmento = String(parte || "").trim();
    if (
      !segmento ||
      segmento === "." ||
      segmento === ".." ||
      segmento.includes("/") ||
      segmento.includes("\\") ||
      segmento.includes("\0")
    ) {
      const erro = new Error("Caminho de arquivo inválido.");
      erro.statusCode = 400;
      erro.codigo = "CAMINHO_ARQUIVO_INVALIDO";
      throw erro;
    }
    return segmento;
  });
}

function validarNomeArquivo(nomeArquivo) {
  const nome = String(nomeArquivo || "").trim();
  if (
    !nome ||
    nome.includes("/") ||
    nome.includes("\\") ||
    nome.includes("\0") ||
    path.basename(nome) !== nome
  ) {
    const erro = new Error("Nome de arquivo inválido.");
    erro.statusCode = 400;
    erro.codigo = "NOME_ARQUIVO_INVALIDO";
    throw erro;
  }
  return nome;
}

// Pasta da clínica: storage/<slug>/<partes...>
export function pastaClinica(slug, ...partes) {
  return path.join(
    raizStorage(),
    validarSlugArquivo(slug),
    ...validarSegmentos(partes),
  );
}

export function pastaArquivosClinicaAtual(...partes) {
  return pastaClinica(slugClinicaAtual(), ...partes);
}

// Pasta compartilhada legada (somente leitura/fallback).
export function pastaLegada(...partes) {
  return path.join(raizStorage(), ...validarSegmentos(partes));
}

export function caminhoArquivoClinicaAtual(subpasta, nomeArquivo) {
  const partes = String(subpasta || "")
    .split("/")
    .filter(Boolean);
  return path.join(
    pastaArquivosClinicaAtual(...partes),
    validarNomeArquivo(nomeArquivo),
  );
}

export async function gravarArquivoClinicaAtual(
  subpasta,
  nomeArquivo,
  conteudo,
) {
  const caminho = caminhoArquivoClinicaAtual(subpasta, nomeArquivo);
  await fs.mkdir(path.dirname(caminho), { recursive: true });
  await fs.writeFile(caminho, conteudo, { flag: "wx" });
  return caminho;
}

// Resolve a leitura: pasta da clínica primeiro, depois a legada
// compartilhada e pastas legadas extras informadas. Retorna null se o
// arquivo não existir em nenhum lugar.
export async function resolverArquivoClinicaAtual(
  subpasta,
  nomeArquivo,
  { pastasLegadasExtras = [] } = {},
) {
  const nome = validarNomeArquivo(nomeArquivo);
  const partes = String(subpasta || "")
    .split("/")
    .filter(Boolean);

  const candidatos = [
    path.join(pastaArquivosClinicaAtual(...partes), nome),
    path.join(pastaLegada(...partes), nome),
    ...pastasLegadasExtras.map((pasta) => path.join(pasta, nome)),
  ];

  for (const candidato of candidatos) {
    try {
      await fs.access(candidato);
      return candidato;
    } catch {
      // tenta o próximo candidato
    }
  }
  return null;
}

// Provisionamento: a pasta da clínica nasce junto com a clínica.
export async function garantirPastaClinica(slug) {
  const pasta = pastaClinica(slug);
  await fs.mkdir(pasta, { recursive: true });
  return pasta;
}

// Prefixo para object storage (Supabase): objetos novos também nascem
// separados por clínica.
export function prefixoObjetoStorageClinicaAtual() {
  return slugClinicaAtual();
}
