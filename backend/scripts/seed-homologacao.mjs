import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();
const nome = String(process.env.ADMIN_NOME || "").trim();
const email = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase();
const senha = String(process.env.ADMIN_SENHA || "");

if (process.env.APP_ENV !== "homologacao") throw new Error("Seed permitido somente em homologacao.");
if (!nome || !email || !senha) throw new Error("Credenciais E2E minimas nao configuradas.");

try {
  await prisma.configuracaoClinica.upsert({
    where: { id: "principal" },
    update: { areasHabilitadas: ["ODONTOLOGIA", "HARMONIZACAO"] },
    create: { id: "principal", areasHabilitadas: ["ODONTOLOGIA", "HARMONIZACAO"] },
  });
  await prisma.categoriaProduto.upsert({
    where: { nome: "E2E Insumos" },
    update: { ativo: true, deletedAt: null, controlaLote: true, controlaValidade: true },
    create: { nome: "E2E Insumos", codigo: "E2E-INSUMOS", grupo: "E2E", ativo: true, controlaLote: true, controlaValidade: true },
  });
  await prisma.unidadeMedida.upsert({
    where: { sigla: "E2EUN" },
    update: { ativo: true, deletedAt: null },
    create: { nome: "Unidade E2E", sigla: "E2EUN", tipo: "UNIDADE", permiteFracionamento: true, casasDecimais: 3, ativo: true },
  });
  const senhaHash = await bcrypt.hash(senha, 12);
  const usuario = await prisma.usuario.upsert({
    where: { email },
    update: {
      nome,
      senha: senhaHash,
      perfil: "ADMIN",
      ativo: true,
      areasPermitidas: ["ODONTOLOGIA", "HARMONIZACAO"],
      areaInicial: "ODONTOLOGIA",
      corPrincipal: null,
    },
    create: {
      nome,
      email,
      senha: senhaHash,
      perfil: "ADMIN",
      ativo: true,
      areasPermitidas: ["ODONTOLOGIA", "HARMONIZACAO"],
      areaInicial: "ODONTOLOGIA",
      corPrincipal: null,
    },
    select: { id: true, perfil: true, ativo: true, areasPermitidas: true, areaInicial: true },
  });
  const [localEmail, dominioEmail] = email.split("@");
  const segundoEmail = `${localEmail}+tema@${dominioEmail}`;
  const segundoUsuario = await prisma.usuario.upsert({
    where: { email: segundoEmail },
    update: { nome: "E2E Tema Secundario", senha: senhaHash, perfil: "ADMIN", ativo: true, areasPermitidas: ["ODONTOLOGIA", "HARMONIZACAO"], areaInicial: "ODONTOLOGIA", corPrincipal: null },
    create: { nome: "E2E Tema Secundario", email: segundoEmail, senha: senhaHash, perfil: "ADMIN", ativo: true, areasPermitidas: ["ODONTOLOGIA", "HARMONIZACAO"], areaInicial: "ODONTOLOGIA" },
    select: { id: true },
  });
  console.log(`SEED_HOMOLOGACAO_OK id=${usuario.id} perfil=${usuario.perfil} ativo=${usuario.ativo} areas=${usuario.areasPermitidas.join(",")} areaInicial=${usuario.areaInicial}`);
  console.log(`SEED_TEMA_SEGUNDO_USUARIO_OK id=${segundoUsuario.id}`);
} finally {
  await prisma.$disconnect();
}
