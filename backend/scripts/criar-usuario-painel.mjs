// Cria o primeiro usuário do painel do Diego (super-admin).
// Uso (uma vez, no servidor):
//   REGISTRO_DATABASE_URL=... PAINEL_EMAIL=... PAINEL_NOME=... \
//     node scripts/criar-usuario-painel.mjs
//   ou, com o e-mail como argumento:
//     node scripts/criar-usuario-painel.mjs diego@exemplo.com
//   ou sem nada: o script pergunta o e-mail no terminal.
// A senha é lida de PAINEL_SENHA ou pedida no terminal (não fica em arquivo).
// Se já existir ao menos um usuário no painel, o script não cria outro.
// No Docker, passe o e-mail assim (o `exec` sem -it não pergunta):
//   docker compose exec -e PAINEL_EMAIL=diego@exemplo.com backend \
//     node scripts/criar-usuario-painel.mjs

import "dotenv/config";

import { createInterface } from "node:readline";

import { obterClienteRegistro } from "../src/lib/registro.js";
import { criarHashSenha, validarForcaSenha } from "../src/utils/senha.js";

function perguntar(pergunta, ocultar = false) {
  const rl = createInterface({
    input: process.stdin,
    output: ocultar ? undefined : process.stdout,
    terminal: true,
  });

  return new Promise((resolve) => {
    rl.question(pergunta, (resposta) => {
      rl.close();
      resolve(resposta);
    });
  });
}

let email = String(
  process.env.PAINEL_EMAIL || process.argv[2] || "",
)
  .trim()
  .toLowerCase();
const nome = String(process.env.PAINEL_NOME || "Diego Martins").trim();

if (!email) {
  email = String(await perguntar("E-mail do painel: "))
    .trim()
    .toLowerCase();
}

if (!email) {
  console.error("Informe PAINEL_EMAIL (ex.: PAINEL_EMAIL=diego@exemplo.com).");
  process.exit(1);
}

let senha = String(process.env.PAINEL_SENHA || "");

if (!senha) {
  senha = await perguntar("Senha do painel (mín. 8 caracteres, com maiúscula, minúscula e número): ", true);
  console.log("");
}

const forca = validarForcaSenha(senha);

if (!forca.valida) {
  console.error(forca.mensagem);
  process.exit(1);
}

const registro = await obterClienteRegistro();

if (!registro) {
  console.error("REGISTRO_DATABASE_URL não configurada.");
  process.exit(1);
}

const existentes = await registro.usuarioPainel.count();

if (existentes > 0) {
  console.error("Já existe usuário no painel. Nada foi criado.");
  await registro.$disconnect();
  process.exit(1);
}

const usuario = await registro.usuarioPainel.create({
  data: {
    nome,
    email,
    senha: await criarHashSenha(senha),
    ativo: true,
  },
});

console.log(`Usuário do painel criado: ${usuario.nome} <${usuario.email}>`);
await registro.$disconnect();
