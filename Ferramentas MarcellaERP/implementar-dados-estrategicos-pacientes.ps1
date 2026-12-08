$ErrorActionPreference = "Stop"

$Projeto = Split-Path -Parent $PSScriptRoot

$SchemaPrisma = Join-Path $Projeto "backend\prisma\schema.prisma"
$ControllerPaciente = Join-Path $Projeto "backend\src\controllers\paciente.controller.js"
$RotasPaciente = Join-Path $Projeto "backend\src\routes\paciente.routes.js"
$PastaMigrations = Join-Path $Projeto "backend\prisma\migrations"
$Backend = Join-Path $Projeto "backend"

$NomeMigration = "20260723170000_ampliar_dados_estrategicos_pacientes"
$PastaMigration = Join-Path $PastaMigrations $NomeMigration
$ArquivoMigration = Join-Path $PastaMigration "migration.sql"

$DataBackup = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"
$PastaBackup = Join-Path $Projeto "backups\dados-estrategicos-pacientes\$DataBackup"

function Mostrar-Etapa {
    param(
        [string]$Mensagem
    )

    Write-Host ""
    Write-Host "============================================================" -ForegroundColor DarkGray
    Write-Host $Mensagem -ForegroundColor Cyan
    Write-Host "============================================================" -ForegroundColor DarkGray
    Write-Host ""
}

function Confirmar-Arquivo {
    param(
        [string]$Caminho
    )

    if (-not (Test-Path -LiteralPath $Caminho)) {
        throw "Arquivo não encontrado: $Caminho"
    }
}

function Salvar-Utf8 {
    param(
        [string]$Caminho,
        [string]$Conteudo
    )

    $Pasta = Split-Path -Parent $Caminho

    if (-not (Test-Path -LiteralPath $Pasta)) {
        New-Item `
            -ItemType Directory `
            -Path $Pasta `
            -Force |
            Out-Null
    }

    $Utf8SemBom = New-Object System.Text.UTF8Encoding($false)

    [System.IO.File]::WriteAllText(
        $Caminho,
        $Conteudo,
        $Utf8SemBom
    )
}

function Executar-Comando {
    param(
        [string]$Titulo,
        [string]$Executavel,
        [string[]]$Argumentos
    )

    Mostrar-Etapa -Mensagem $Titulo

    & $Executavel @Argumentos

    if ($LASTEXITCODE -ne 0) {
        throw "O comando '$Executavel $($Argumentos -join ' ')' terminou com código $LASTEXITCODE."
    }
}

Mostrar-Etapa -Mensagem "1. VERIFICANDO O PROJETO"

Confirmar-Arquivo -Caminho $SchemaPrisma
Confirmar-Arquivo -Caminho $ControllerPaciente
Confirmar-Arquivo -Caminho $RotasPaciente

Write-Host "Projeto localizado corretamente." -ForegroundColor Green
Write-Host $Projeto -ForegroundColor White

Mostrar-Etapa -Mensagem "2. CRIANDO BACKUP"

New-Item `
    -ItemType Directory `
    -Path $PastaBackup `
    -Force |
    Out-Null

Copy-Item `
    -LiteralPath $SchemaPrisma `
    -Destination (Join-Path $PastaBackup "schema.prisma") `
    -Force

Copy-Item `
    -LiteralPath $ControllerPaciente `
    -Destination (Join-Path $PastaBackup "paciente.controller.js") `
    -Force

Copy-Item `
    -LiteralPath $RotasPaciente `
    -Destination (Join-Path $PastaBackup "paciente.routes.js") `
    -Force

Write-Host "Backup criado em:" -ForegroundColor Green
Write-Host $PastaBackup -ForegroundColor White

Mostrar-Etapa -Mensagem "3. ATUALIZANDO O SCHEMA PRISMA"

$Schema = Get-Content `
    -LiteralPath $SchemaPrisma `
    -Raw `
    -Encoding UTF8

$EnumsPaciente = @'
enum StatusPaciente {
  ATIVO
  INATIVO
  PERDIDO
}

enum ClassificacaoPaciente {
  PADRAO
  BRONZE
  PRATA
  OURO
  VIP
}

enum PreferenciaContatoPaciente {
  WHATSAPP
  TELEFONE
  EMAIL
  INSTAGRAM
  NAO_CONTATAR
}

'@

if (-not $Schema.Contains("enum StatusPaciente")) {
    $MarcadorUsuario = "model Usuario {"

    if (-not $Schema.Contains($MarcadorUsuario)) {
        throw "Não foi possível localizar o model Usuario no schema."
    }

    $Schema = $Schema.Replace(
        $MarcadorUsuario,
        "$EnumsPaciente$MarcadorUsuario"
    )
}

if (-not $Schema.Contains("pacientesResponsavelAtendimento")) {
    $RegexRelacoesUsuario = [regex]::new(
        '(?m)^  agendamentos\s+Agendamento\[\]\r?\n  bloqueiosAgenda\s+BloqueioAgenda\[\]'
    )

    $CorrespondenciasUsuario = $RegexRelacoesUsuario.Matches($Schema)

    if ($CorrespondenciasUsuario.Count -ne 1) {
        throw "Não foi possível localizar as relações de agenda do model Usuario."
    }

    $Schema = $RegexRelacoesUsuario.Replace(
        $Schema,
        {
            param($Match)

            return $Match.Value +
                "`r`n  pacientesResponsavelAtendimento Paciente[] @relation(`"PacienteResponsavelAtendimento`")"
        },
        1
    )
}

$NovoModelPaciente = @'
model Paciente {
  id String @id @default(cuid())

  nome String?

  cpf String? @unique
  rg  String?

  dataNascimento DateTime?

  sexo        String?
  telefone    String?
  whatsapp    String?
  email       String?
  instagram   String?
  profissao   String?
  estadoCivil String?

  cep         String?
  rua         String?
  numero      String?
  bairro      String?
  cidade      String?
  estado      String?
  complemento String?

  statusPaciente        StatusPaciente        @default(ATIVO)
  classificacaoPaciente ClassificacaoPaciente @default(PADRAO)

  dataUltimoContato   DateTime?
  dataPrevistaRetorno DateTime?

  autorizaContato    Boolean                    @default(true)
  preferenciaContato PreferenciaContatoPaciente @default(WHATSAPP)

  origemPacienteId String?
  origemPaciente   OrigemPaciente? @relation(fields: [origemPacienteId], references: [id], onDelete: SetNull)

  indicadorNome   String?
  campanhaOrigem  String?
  observacaoOrigem String? @db.Text

  responsavelAtendimentoId String?
  responsavelAtendimento   Usuario? @relation("PacienteResponsavelAtendimento", fields: [responsavelAtendimentoId], references: [id], onDelete: SetNull)

  nps Int?

  motivoInatividade String? @db.Text
  motivoPerda       String? @db.Text

  observacoes String?

  anamneses     Anamnese[]
  evolucoes     EvolucaoClinica[]
  fotos         FotoPaciente[]
  orcamentos    Orcamento[]
  contasReceber ContaReceber[]
  agendamentos  Agendamento[]

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  documentosEmitidos DocumentoEmitido[]

  @@index([statusPaciente])
  @@index([classificacaoPaciente])
  @@index([origemPacienteId])
  @@index([responsavelAtendimentoId])
  @@index([dataPrevistaRetorno])
  @@index([createdAt])
}
'@

$RegexModelPaciente = [regex]::new(
    '(?ms)^model Paciente \{.*?^\}'
)

$CorrespondenciasPaciente = $RegexModelPaciente.Matches($Schema)

if ($CorrespondenciasPaciente.Count -ne 1) {
    throw "Foi encontrado um número inesperado de models Paciente: $($CorrespondenciasPaciente.Count)."
}

$Schema = $RegexModelPaciente.Replace(
    $Schema,
    {
        param($Match)

        return $NovoModelPaciente
    },
    1
)

$NovoModelOrigem = @'
model OrigemPaciente {
  id                          String    @id @default(cuid())
  createdAt                   DateTime  @default(now())
  updatedAt                   DateTime  @updatedAt
  deletedAt                   DateTime?
  nome                        String    @unique
  codigo                      String?   @unique
  grupo                       String
  canal                       String?
  permiteIdentificarIndicador Boolean   @default(false)
  permiteCampanha             Boolean   @default(false)
  custoEstimadoAquisicao      Decimal?
  descricao                   String?
  ativo                       Boolean   @default(true)

  pacientes Paciente[]

  @@map("origens_pacientes")
}
'@

$RegexModelOrigem = [regex]::new(
    '(?ms)^model OrigemPaciente \{.*?^\}'
)

$CorrespondenciasOrigem = $RegexModelOrigem.Matches($Schema)

if ($CorrespondenciasOrigem.Count -ne 1) {
    throw "Foi encontrado um número inesperado de models OrigemPaciente: $($CorrespondenciasOrigem.Count)."
}

$Schema = $RegexModelOrigem.Replace(
    $Schema,
    {
        param($Match)

        return $NovoModelOrigem
    },
    1
)

Salvar-Utf8 `
    -Caminho $SchemaPrisma `
    -Conteudo $Schema

Write-Host "Schema Prisma atualizado." -ForegroundColor Green

Mostrar-Etapa -Mensagem "4. CRIANDO A MIGRATION"

$MigrationSql = @'
DO $$
BEGIN
  CREATE TYPE "StatusPaciente" AS ENUM (
    'ATIVO',
    'INATIVO',
    'PERDIDO'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$$;

DO $$
BEGIN
  CREATE TYPE "ClassificacaoPaciente" AS ENUM (
    'PADRAO',
    'BRONZE',
    'PRATA',
    'OURO',
    'VIP'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$$;

DO $$
BEGIN
  CREATE TYPE "PreferenciaContatoPaciente" AS ENUM (
    'WHATSAPP',
    'TELEFONE',
    'EMAIL',
    'INSTAGRAM',
    'NAO_CONTATAR'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$$;

ALTER TABLE "Paciente"
  ADD COLUMN IF NOT EXISTS "statusPaciente"
    "StatusPaciente"
    NOT NULL
    DEFAULT 'ATIVO';

ALTER TABLE "Paciente"
  ADD COLUMN IF NOT EXISTS "classificacaoPaciente"
    "ClassificacaoPaciente"
    NOT NULL
    DEFAULT 'PADRAO';

ALTER TABLE "Paciente"
  ADD COLUMN IF NOT EXISTS "dataUltimoContato"
    TIMESTAMP(3);

ALTER TABLE "Paciente"
  ADD COLUMN IF NOT EXISTS "dataPrevistaRetorno"
    TIMESTAMP(3);

ALTER TABLE "Paciente"
  ADD COLUMN IF NOT EXISTS "autorizaContato"
    BOOLEAN
    NOT NULL
    DEFAULT true;

ALTER TABLE "Paciente"
  ADD COLUMN IF NOT EXISTS "preferenciaContato"
    "PreferenciaContatoPaciente"
    NOT NULL
    DEFAULT 'WHATSAPP';

ALTER TABLE "Paciente"
  ADD COLUMN IF NOT EXISTS "origemPacienteId"
    TEXT;

ALTER TABLE "Paciente"
  ADD COLUMN IF NOT EXISTS "indicadorNome"
    TEXT;

ALTER TABLE "Paciente"
  ADD COLUMN IF NOT EXISTS "campanhaOrigem"
    TEXT;

ALTER TABLE "Paciente"
  ADD COLUMN IF NOT EXISTS "observacaoOrigem"
    TEXT;

ALTER TABLE "Paciente"
  ADD COLUMN IF NOT EXISTS "responsavelAtendimentoId"
    TEXT;

ALTER TABLE "Paciente"
  ADD COLUMN IF NOT EXISTS "nps"
    INTEGER;

ALTER TABLE "Paciente"
  ADD COLUMN IF NOT EXISTS "motivoInatividade"
    TEXT;

ALTER TABLE "Paciente"
  ADD COLUMN IF NOT EXISTS "motivoPerda"
    TEXT;

DO $$
BEGIN
  ALTER TABLE "Paciente"
    ADD CONSTRAINT "Paciente_origemPacienteId_fkey"
    FOREIGN KEY ("origemPacienteId")
    REFERENCES "origens_pacientes"("id")
    ON DELETE SET NULL
    ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$$;

DO $$
BEGIN
  ALTER TABLE "Paciente"
    ADD CONSTRAINT "Paciente_responsavelAtendimentoId_fkey"
    FOREIGN KEY ("responsavelAtendimentoId")
    REFERENCES "Usuario"("id")
    ON DELETE SET NULL
    ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$$;

DO $$
BEGIN
  ALTER TABLE "Paciente"
    ADD CONSTRAINT "Paciente_nps_check"
    CHECK (
      "nps" IS NULL
      OR (
        "nps" >= 0
        AND "nps" <= 10
      )
    );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$$;

CREATE INDEX IF NOT EXISTS
  "Paciente_statusPaciente_idx"
  ON "Paciente"("statusPaciente");

CREATE INDEX IF NOT EXISTS
  "Paciente_classificacaoPaciente_idx"
  ON "Paciente"("classificacaoPaciente");

CREATE INDEX IF NOT EXISTS
  "Paciente_origemPacienteId_idx"
  ON "Paciente"("origemPacienteId");

CREATE INDEX IF NOT EXISTS
  "Paciente_responsavelAtendimentoId_idx"
  ON "Paciente"("responsavelAtendimentoId");

CREATE INDEX IF NOT EXISTS
  "Paciente_dataPrevistaRetorno_idx"
  ON "Paciente"("dataPrevistaRetorno");

CREATE INDEX IF NOT EXISTS
  "Paciente_createdAt_idx"
  ON "Paciente"("createdAt");
'@

New-Item `
    -ItemType Directory `
    -Path $PastaMigration `
    -Force |
    Out-Null

Salvar-Utf8 `
    -Caminho $ArquivoMigration `
    -Conteudo $MigrationSql

Write-Host "Migration criada em:" -ForegroundColor Green
Write-Host $ArquivoMigration -ForegroundColor White

Mostrar-Etapa -Mensagem "5. ATUALIZANDO O CONTROLLER DE PACIENTES"

$ConteudoController = @'
import prisma from "../lib/prisma.js";

const statusPermitidos = new Set([
  "ATIVO",
  "INATIVO",
  "PERDIDO",
]);

const classificacoesPermitidas = new Set([
  "PADRAO",
  "BRONZE",
  "PRATA",
  "OURO",
  "VIP",
]);

const preferenciasContatoPermitidas = new Set([
  "WHATSAPP",
  "TELEFONE",
  "EMAIL",
  "INSTAGRAM",
  "NAO_CONTATAR",
]);

const camposTexto = [
  "nome",
  "cpf",
  "rg",
  "sexo",
  "telefone",
  "whatsapp",
  "email",
  "instagram",
  "profissao",
  "estadoCivil",
  "cep",
  "rua",
  "numero",
  "bairro",
  "cidade",
  "estado",
  "complemento",
  "origemPacienteId",
  "indicadorNome",
  "campanhaOrigem",
  "observacaoOrigem",
  "responsavelAtendimentoId",
  "motivoInatividade",
  "motivoPerda",
  "observacoes",
];

const camposData = [
  {
    nome: "dataNascimento",
    rotulo: "Data de nascimento",
  },
  {
    nome: "dataUltimoContato",
    rotulo: "Data do último contato",
  },
  {
    nome: "dataPrevistaRetorno",
    rotulo: "Data prevista para retorno",
  },
];

const relacionamentosPaciente = {
  origemPaciente: {
    select: {
      id: true,
      nome: true,
      codigo: true,
      grupo: true,
      canal: true,
    },
  },

  responsavelAtendimento: {
    select: {
      id: true,
      nome: true,
      email: true,
      perfil: true,
    },
  },
};

function campoFoiEnviado(body, campo) {
  return Object.prototype.hasOwnProperty.call(
    body,
    campo,
  );
}

function normalizarTexto(valor) {
  if (
    valor === null ||
    valor === undefined
  ) {
    return null;
  }

  if (typeof valor !== "string") {
    return valor;
  }

  const texto = valor.trim();

  return texto || null;
}

function converterData(valor, rotulo) {
  if (!valor) {
    return null;
  }

  const texto = String(valor).trim();

  const data = /^\d{4}-\d{2}-\d{2}$/.test(texto)
    ? new Date(`${texto}T12:00:00.000Z`)
    : new Date(texto);

  if (Number.isNaN(data.getTime())) {
    throw new Error(`${rotulo} inválida.`);
  }

  return data;
}

function converterBooleano(valor) {
  if (typeof valor === "boolean") {
    return valor;
  }

  if (typeof valor === "string") {
    return ![
      "false",
      "0",
      "nao",
      "não",
      "off",
    ].includes(
      valor.trim().toLowerCase(),
    );
  }

  return Boolean(valor);
}

function validarEnum(
  valor,
  valoresPermitidos,
  rotulo,
) {
  if (
    valor === null ||
    valor === undefined ||
    valor === ""
  ) {
    return undefined;
  }

  const normalizado = String(valor)
    .trim()
    .toUpperCase();

  if (!valoresPermitidos.has(normalizado)) {
    throw new Error(`${rotulo} inválido.`);
  }

  return normalizado;
}

function prepararDadosPaciente(
  body,
  edicao = false,
) {
  const dados = {};

  for (const campo of camposTexto) {
    if (
      !edicao ||
      campoFoiEnviado(body, campo)
    ) {
      dados[campo] =
        normalizarTexto(body[campo]);
    }
  }

  for (const campoData of camposData) {
    if (
      !edicao ||
      campoFoiEnviado(
        body,
        campoData.nome,
      )
    ) {
      dados[campoData.nome] =
        converterData(
          body[campoData.nome],
          campoData.rotulo,
        );
    }
  }

  if (
    !edicao ||
    campoFoiEnviado(
      body,
      "statusPaciente",
    )
  ) {
    const status = validarEnum(
      body.statusPaciente,
      statusPermitidos,
      "Status do paciente",
    );

    if (status) {
      dados.statusPaciente = status;
    }
  }

  if (
    !edicao ||
    campoFoiEnviado(
      body,
      "classificacaoPaciente",
    )
  ) {
    const classificacao =
      validarEnum(
        body.classificacaoPaciente,
        classificacoesPermitidas,
        "Classificação do paciente",
      );

    if (classificacao) {
      dados.classificacaoPaciente =
        classificacao;
    }
  }

  if (
    !edicao ||
    campoFoiEnviado(
      body,
      "preferenciaContato",
    )
  ) {
    const preferencia =
      validarEnum(
        body.preferenciaContato,
        preferenciasContatoPermitidas,
        "Preferência de contato",
      );

    if (preferencia) {
      dados.preferenciaContato =
        preferencia;
    }
  }

  if (
    !edicao ||
    campoFoiEnviado(
      body,
      "autorizaContato",
    )
  ) {
    dados.autorizaContato =
      body.autorizaContato === undefined
        ? true
        : converterBooleano(
            body.autorizaContato,
          );
  }

  if (
    !edicao ||
    campoFoiEnviado(
      body,
      "nps",
    )
  ) {
    const valorNps = body.nps;

    if (
      valorNps === null ||
      valorNps === undefined ||
      valorNps === ""
    ) {
      dados.nps = null;
    } else {
      const nps = Number(valorNps);

      if (
        !Number.isInteger(nps) ||
        nps < 0 ||
        nps > 10
      ) {
        throw new Error(
          "O NPS deve ser um número inteiro entre 0 e 10.",
        );
      }

      dados.nps = nps;
    }
  }

  if (dados.autorizaContato === false) {
    dados.preferenciaContato =
      "NAO_CONTATAR";
  }

  if (
    dados.statusPaciente ===
    "ATIVO"
  ) {
    dados.motivoInatividade = null;
    dados.motivoPerda = null;
  }

  if (
    dados.statusPaciente ===
    "INATIVO"
  ) {
    dados.motivoPerda = null;
  }

  if (
    dados.statusPaciente ===
    "PERDIDO"
  ) {
    dados.motivoInatividade = null;
  }

  return dados;
}

function tratarErro(
  error,
  response,
) {
  console.error(error);

  if (error.code === "P2002") {
    return response
      .status(409)
      .json({
        erro:
          "Já existe um paciente cadastrado com esse CPF.",
      });
  }

  if (error.code === "P2003") {
    return response
      .status(400)
      .json({
        erro:
          "A origem ou o responsável selecionado não existe mais.",
      });
  }

  if (error.code === "P2025") {
    return response
      .status(404)
      .json({
        erro:
          "Paciente não encontrado.",
      });
  }

  if (
    error.message?.includes(
      "inválid",
    ) ||
    error.message?.includes(
      "NPS",
    )
  ) {
    return response
      .status(400)
      .json({
        erro: error.message,
      });
  }

  return response
    .status(500)
    .json({
      erro:
        error.message ||
        "Erro interno do servidor.",
    });
}

export async function listarOpcoesPaciente(
  request,
  response,
) {
  try {
    const [
      origens,
      profissionais,
    ] =
      await Promise.all([
        prisma.origemPaciente.findMany({
          where: {
            deletedAt: null,
            ativo: true,
          },

          select: {
            id: true,
            nome: true,
            codigo: true,
            grupo: true,
            canal: true,
          },

          orderBy: {
            nome: "asc",
          },
        }),

        prisma.usuario.findMany({
          where: {
            ativo: true,
          },

          select: {
            id: true,
            nome: true,
            email: true,
            perfil: true,
          },

          orderBy: {
            nome: "asc",
          },
        }),
      ]);

    return response.json({
      origens,
      profissionais,
    });
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function listarPacientes(
  request,
  response,
) {
  try {
    const pesquisa = String(
      request.query.pesquisa ||
        "",
    ).trim();

    const status = validarEnum(
      request.query.status,
      statusPermitidos,
      "Status",
    );

    const classificacao =
      validarEnum(
        request.query.classificacao,
        classificacoesPermitidas,
        "Classificação",
      );

    const origemPacienteId =
      normalizarTexto(
        request.query.origemPacienteId,
      );

    const where = {};

    if (pesquisa) {
      where.OR = [
        {
          nome: {
            contains: pesquisa,
            mode: "insensitive",
          },
        },
        {
          cpf: {
            contains: pesquisa,
          },
        },
        {
          telefone: {
            contains: pesquisa,
          },
        },
        {
          whatsapp: {
            contains: pesquisa,
          },
        },
        {
          email: {
            contains: pesquisa,
            mode: "insensitive",
          },
        },
        {
          cidade: {
            contains: pesquisa,
            mode: "insensitive",
          },
        },
        {
          indicadorNome: {
            contains: pesquisa,
            mode: "insensitive",
          },
        },
      ];
    }

    if (status) {
      where.statusPaciente =
        status;
    }

    if (classificacao) {
      where.classificacaoPaciente =
        classificacao;
    }

    if (origemPacienteId) {
      where.origemPacienteId =
        origemPacienteId;
    }

    const pacientes =
      await prisma.paciente.findMany({
        where,

        include:
          relacionamentosPaciente,

        orderBy: {
          createdAt: "desc",
        },
      });

    return response.json(
      pacientes,
    );
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function buscarPaciente(
  request,
  response,
) {
  try {
    const paciente =
      await prisma.paciente.findUnique({
        where: {
          id: request.params.id,
        },

        include:
          relacionamentosPaciente,
      });

    if (!paciente) {
      return response
        .status(404)
        .json({
          erro:
            "Paciente não encontrado.",
        });
    }

    return response.json(
      paciente,
    );
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function criarPaciente(
  request,
  response,
) {
  try {
    const dados =
      prepararDadosPaciente(
        request.body,
      );

    const paciente =
      await prisma.paciente.create({
        data: dados,

        include:
          relacionamentosPaciente,
      });

    return response
      .status(201)
      .json(paciente);
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function atualizarPaciente(
  request,
  response,
) {
  try {
    const dados =
      prepararDadosPaciente(
        request.body,
        true,
      );

    const paciente =
      await prisma.paciente.update({
        where: {
          id: request.params.id,
        },

        data: dados,

        include:
          relacionamentosPaciente,
      });

    return response.json(
      paciente,
    );
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function excluirPaciente(
  request,
  response,
) {
  try {
    await prisma.paciente.delete({
      where: {
        id: request.params.id,
      },
    });

    return response
      .status(204)
      .send();
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}
'@

Salvar-Utf8 `
    -Caminho $ControllerPaciente `
    -Conteudo $ConteudoController

Write-Host "Controller atualizado." -ForegroundColor Green

Mostrar-Etapa -Mensagem "6. ATUALIZANDO AS ROTAS"

$ConteudoRotas = @'
import { Router } from "express";

import {
  atualizarPaciente,
  buscarPaciente,
  criarPaciente,
  excluirPaciente,
  listarOpcoesPaciente,
  listarPacientes,
} from "../controllers/paciente.controller.js";

const pacienteRoutes = Router();

pacienteRoutes.get(
  "/opcoes/cadastro",
  listarOpcoesPaciente,
);

pacienteRoutes.get(
  "/",
  listarPacientes,
);

pacienteRoutes.get(
  "/:id",
  buscarPaciente,
);

pacienteRoutes.post(
  "/",
  criarPaciente,
);

pacienteRoutes.put(
  "/:id",
  atualizarPaciente,
);

pacienteRoutes.delete(
  "/:id",
  excluirPaciente,
);

export default pacienteRoutes;
'@

Salvar-Utf8 `
    -Caminho $RotasPaciente `
    -Conteudo $ConteudoRotas

Write-Host "Rotas atualizadas." -ForegroundColor Green

Push-Location $Backend

try {
    Executar-Comando `
        -Titulo "7. FORMATANDO O SCHEMA PRISMA" `
        -Executavel "npx.cmd" `
        -Argumentos @(
            "prisma",
            "format"
        )

    Executar-Comando `
        -Titulo "8. VALIDANDO O SCHEMA PRISMA" `
        -Executavel "npx.cmd" `
        -Argumentos @(
            "prisma",
            "validate"
        )

    Executar-Comando `
        -Titulo "9. VALIDANDO A SINTAXE DO CONTROLLER" `
        -Executavel "node.exe" `
        -Argumentos @(
            "--check",
            "src\controllers\paciente.controller.js"
        )

    Executar-Comando `
        -Titulo "10. VALIDANDO A SINTAXE DAS ROTAS" `
        -Executavel "node.exe" `
        -Argumentos @(
            "--check",
            "src\routes\paciente.routes.js"
        )

    Executar-Comando `
        -Titulo "11. APLICANDO A MIGRATION NO BANCO" `
        -Executavel "npx.cmd" `
        -Argumentos @(
            "prisma",
            "migrate",
            "deploy"
        )

    Executar-Comando `
        -Titulo "12. GERANDO O PRISMA CLIENT" `
        -Executavel "npx.cmd" `
        -Argumentos @(
            "prisma",
            "generate"
        )
}
finally {
    Pop-Location
}

Mostrar-Etapa -Mensagem "IMPLEMENTAÇÃO CONCLUÍDA"

Write-Host "Os dados estratégicos de pacientes foram adicionados." -ForegroundColor Green
Write-Host ""
Write-Host "Campos implementados:" -ForegroundColor Cyan
Write-Host "  - Status do paciente"
Write-Host "  - Classificação do paciente"
Write-Host "  - Origem do paciente"
Write-Host "  - Nome de quem indicou"
Write-Host "  - Campanha de origem"
Write-Host "  - Observação da origem"
Write-Host "  - Responsável pelo atendimento"
Write-Host "  - Data do último contato"
Write-Host "  - Data prevista para retorno"
Write-Host "  - Autorização para contato"
Write-Host "  - Preferência de contato"
Write-Host "  - NPS"
Write-Host "  - Motivo da inatividade"
Write-Host "  - Motivo da perda"
Write-Host ""
Write-Host "Novo endpoint:" -ForegroundColor Cyan
Write-Host "GET /api/pacientes/opcoes/cadastro"
Write-Host ""
Write-Host "Backup:" -ForegroundColor Cyan
Write-Host $PastaBackup
Write-Host ""
Write-Host "Agora reinicie o backend." -ForegroundColor Yellow