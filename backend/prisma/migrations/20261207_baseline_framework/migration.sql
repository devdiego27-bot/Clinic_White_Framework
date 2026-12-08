-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "PerfilUsuario" AS ENUM ('ADMIN', 'RECEPCAO', 'PROFISSIONAL', 'FINANCEIRO');

-- CreateEnum
CREATE TYPE "AreaSistema" AS ENUM ('HARMONIZACAO', 'ODONTOLOGIA');

-- CreateEnum
CREATE TYPE "StatusPedidoCompra" AS ENUM ('RASCUNHO', 'PENDENTE_APROVACAO', 'APROVADO', 'PARCIALMENTE_RECEBIDO', 'RECEBIDO', 'CANCELADO');

-- CreateEnum
CREATE TYPE "ModoClinica" AS ENUM ('HARMONIZACAO', 'ODONTOLOGIA', 'AMBOS');

-- CreateEnum
CREATE TYPE "ProfissaoUsuario" AS ENUM ('ADMINISTRADOR', 'DENTISTA', 'BIOMEDICO', 'HARMONIZADOR', 'RECEPCIONISTA', 'FINANCEIRO', 'OUTRO');

-- CreateEnum
CREATE TYPE "TipoPrescricaoOdontologica" AS ENUM ('RECEITA', 'FORMULA', 'EXAME_CIRURGIA', 'ATESTADO');

-- CreateEnum
CREATE TYPE "StatusPrescricaoOdontologica" AS ENUM ('RASCUNHO', 'EMITIDA', 'ASSINADA', 'CANCELADA');

-- CreateEnum
CREATE TYPE "TipoItemPrescricaoOdontologica" AS ENUM ('MEDICAMENTO', 'FORMULA', 'EXAME', 'CIRURGIA', 'ATESTADO', 'TEXTO_LIVRE');

-- CreateEnum
CREATE TYPE "StatusAnamnese" AS ENUM ('RASCUNHO', 'FINALIZADA', 'ASSINADA', 'CANCELADA');

-- CreateEnum
CREATE TYPE "TipoFotoAnamnese" AS ENUM ('ANTES', 'DEPOIS', 'PERFIL', 'FRONTAL', 'ANGULO_45');

-- CreateEnum
CREATE TYPE "TipoEvolucaoClinica" AS ENUM ('AVALIACAO', 'PROCEDIMENTO', 'RETORNO', 'INTERCORRENCIA', 'OBSERVACAO');

-- CreateEnum
CREATE TYPE "StatusEvolucaoClinica" AS ENUM ('RASCUNHO', 'FINALIZADA', 'ASSINADA', 'CANCELADA');

-- CreateEnum
CREATE TYPE "TipoFotoPaciente" AS ENUM ('ANTES', 'DEPOIS', 'FRONTAL', 'PERFIL', 'ANGULO_45', 'SORRISO', 'INTRAORAL', 'OUTRA');

-- CreateEnum
CREATE TYPE "StatusOrcamento" AS ENUM ('RASCUNHO', 'ENVIADO', 'APROVADO', 'RECUSADO', 'CANCELADO', 'CONCLUIDO');

-- CreateEnum
CREATE TYPE "VistaMapaAplicacao" AS ENUM ('FRONTAL', 'PERFIL_ESQUERDO', 'PERFIL_DIREITO');

-- CreateEnum
CREATE TYPE "StatusContaReceber" AS ENUM ('PENDENTE', 'PARCIAL', 'PAGA', 'ATRASADA', 'CANCELADA');

-- CreateEnum
CREATE TYPE "StatusParcelaReceber" AS ENUM ('PENDENTE', 'PARCIAL', 'PAGA', 'ATRASADA', 'CANCELADA');

-- CreateEnum
CREATE TYPE "FormaPagamentoFinanceiro" AS ENUM ('DINHEIRO', 'PIX', 'CARTAO_CREDITO', 'CARTAO_DEBITO', 'BOLETO', 'TRANSFERENCIA', 'CHEQUE', 'MISTO', 'OUTRO');

-- CreateEnum
CREATE TYPE "TipoAgendamento" AS ENUM ('AVALIACAO', 'PROCEDIMENTO', 'RETORNO', 'CONSULTA', 'MANUTENCAO', 'OUTRO');

-- CreateEnum
CREATE TYPE "StatusAgendamento" AS ENUM ('AGENDADO', 'CONFIRMADO', 'EM_ATENDIMENTO', 'ATENDIDO', 'FALTOU', 'CANCELADO');

-- CreateEnum
CREATE TYPE "OrigemAgendamento" AS ENUM ('MANUAL', 'WHATSAPP', 'TELEFONE', 'INSTAGRAM', 'SITE', 'GOOGLE_CALENDAR', 'OUTRO');

-- CreateEnum
CREATE TYPE "StatusPaciente" AS ENUM ('ATIVO', 'INATIVO', 'PERDIDO');

-- CreateEnum
CREATE TYPE "ClassificacaoPaciente" AS ENUM ('PADRAO', 'BRONZE', 'PRATA', 'OURO', 'VIP');

-- CreateEnum
CREATE TYPE "PreferenciaContatoPaciente" AS ENUM ('WHATSAPP', 'TELEFONE', 'EMAIL', 'INSTAGRAM', 'NAO_CONTATAR');

-- CreateEnum
CREATE TYPE "TipoReciboPagamento" AS ENUM ('PAGAMENTO', 'MANUAL');

-- CreateEnum
CREATE TYPE "StatusReciboPagamento" AS ENUM ('RASCUNHO', 'EMITIDO', 'ASSINADO', 'CANCELADO');

-- CreateEnum
CREATE TYPE "TipoCategoriaFinanceira" AS ENUM ('RECEITA', 'DESPESA');

-- CreateEnum
CREATE TYPE "NaturezaCategoriaFinanceira" AS ENUM ('FIXA', 'VARIAVEL', 'ESTOQUE', 'IMPOSTO', 'FOLHA', 'INVESTIMENTO', 'OUTRA');

-- CreateEnum
CREATE TYPE "StatusContaPagar" AS ENUM ('PENDENTE', 'PARCIAL', 'PAGA', 'ATRASADA', 'CANCELADA');

-- CreateEnum
CREATE TYPE "StatusParcelaPagar" AS ENUM ('PENDENTE', 'PARCIAL', 'PAGA', 'ATRASADA', 'CANCELADA');

-- CreateEnum
CREATE TYPE "OrigemContaPagar" AS ENUM ('MANUAL', 'RECORRENTE', 'ESTOQUE', 'MANUTENCAO', 'IMPOSTO', 'FOLHA', 'REPASSE_PROFISSIONAL', 'COMPRA', 'OUTRA');

-- CreateEnum
CREATE TYPE "PeriodicidadeFinanceira" AS ENUM ('NAO_RECORRENTE', 'SEMANAL', 'QUINZENAL', 'MENSAL', 'BIMESTRAL', 'TRIMESTRAL', 'SEMESTRAL', 'ANUAL');

-- CreateEnum
CREATE TYPE "TipoRepasseProfissional" AS ENUM ('NENHUM', 'PERCENTUAL', 'VALOR_FIXO');

-- CreateEnum
CREATE TYPE "BaseCalculoRepasseProfissional" AS ENUM ('VALOR_COBRADO', 'VALOR_TABELA');

-- CreateEnum
CREATE TYPE "StatusRepasseProfissional" AS ENUM ('PREVISTO', 'LIBERADO', 'EM_FECHAMENTO', 'COMPENSADO', 'PAGO', 'CANCELADO');

-- CreateEnum
CREATE TYPE "StatusFechamentoRepasseProfissional" AS ENUM ('AGUARDANDO_PAGAMENTO', 'LIQUIDADO', 'CANCELADO');

-- CreateEnum
CREATE TYPE "StatusFechamentoFinanceiroProcedimento" AS ENUM ('ABERTO', 'FECHADO', 'CANCELADO');

-- CreateEnum
CREATE TYPE "TipoCustoProfissional" AS ENUM ('PROTETICO', 'LABORATORIO', 'MATERIAL_ESPECIAL', 'EXAME_TERCEIRIZADO', 'OUTRO');

-- CreateEnum
CREATE TYPE "StatusCustoProfissional" AS ENUM ('PREVISTO', 'CONFIRMADO', 'PAGO', 'CANCELADO');

-- CreateEnum
CREATE TYPE "OrigemProducaoProfissional" AS ENUM ('HARMONIZACAO_EVOLUCAO', 'ODONTOLOGIA_PLANO_ITEM', 'MANUAL');

-- CreateEnum
CREATE TYPE "StatusProntuarioOdontologico" AS ENUM ('ATIVO', 'ARQUIVADO');

-- CreateEnum
CREATE TYPE "TipoDenticaoOdontograma" AS ENUM ('PERMANENTE', 'DECIDUA', 'MISTA');

-- CreateEnum
CREATE TYPE "StatusOdontograma" AS ENUM ('RASCUNHO', 'ATIVO', 'FINALIZADO', 'ARQUIVADO');

-- CreateEnum
CREATE TYPE "TipoDenteOdontograma" AS ENUM ('PERMANENTE', 'DECIDUO');

-- CreateEnum
CREATE TYPE "ArcadaOdontologica" AS ENUM ('SUPERIOR', 'INFERIOR');

-- CreateEnum
CREATE TYPE "LadoOdontologico" AS ENUM ('DIREITO', 'ESQUERDO');

-- CreateEnum
CREATE TYPE "FaceDentaria" AS ENUM ('VESTIBULAR', 'LINGUAL', 'PALATINA', 'MESIAL', 'DISTAL', 'OCLUSAL', 'INCISAL', 'CERVICAL', 'RAIZ');

-- CreateEnum
CREATE TYPE "StatusPlanoTratamentoOdontologico" AS ENUM ('RASCUNHO', 'EM_ANALISE', 'APROVADO', 'EM_EXECUCAO', 'CONCLUIDO', 'RECUSADO', 'CANCELADO');

-- CreateEnum
CREATE TYPE "StatusItemPlanoTratamentoOdontologico" AS ENUM ('PLANEJADO', 'AUTORIZADO', 'AGENDADO', 'EM_ANDAMENTO', 'CONCLUIDO', 'CANCELADO');

-- CreateEnum
CREATE TYPE "PrioridadePlanoTratamentoOdontologico" AS ENUM ('BAIXA', 'NORMAL', 'ALTA', 'URGENTE');

-- CreateTable
CREATE TABLE "Usuario" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "senha" TEXT NOT NULL,
    "perfil" "PerfilUsuario" NOT NULL,
    "profissao" "ProfissaoUsuario" NOT NULL DEFAULT 'OUTRO',
    "areaInicial" "AreaSistema" NOT NULL DEFAULT 'HARMONIZACAO',
    "areasPermitidas" "AreaSistema"[] DEFAULT ARRAY['HARMONIZACAO']::"AreaSistema"[],
    "modulosPermitidos" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "exigirTrocaSenha" BOOLEAN NOT NULL DEFAULT false,
    "corPrincipal" TEXT,
    "conselhoProfissional" TEXT,
    "numeroRegistroProfissional" TEXT,
    "ufRegistroProfissional" TEXT,
    "especialidadeProfissional" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Usuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConfiguracaoClinica" (
    "id" TEXT NOT NULL DEFAULT 'principal',
    "nomeSistema" TEXT NOT NULL DEFAULT 'Marcella ERP',
    "modoClinica" "ModoClinica" NOT NULL DEFAULT 'HARMONIZACAO',
    "areasHabilitadas" "AreaSistema"[] DEFAULT ARRAY['HARMONIZACAO']::"AreaSistema"[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConfiguracaoClinica_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Paciente" (
    "id" TEXT NOT NULL,
    "nome" TEXT,
    "cpf" TEXT,
    "rg" TEXT,
    "dataNascimento" TIMESTAMP(3),
    "sexo" TEXT,
    "telefone" TEXT,
    "whatsapp" TEXT,
    "email" TEXT,
    "instagram" TEXT,
    "profissao" TEXT,
    "estadoCivil" TEXT,
    "cep" TEXT,
    "rua" TEXT,
    "numero" TEXT,
    "bairro" TEXT,
    "cidade" TEXT,
    "estado" TEXT,
    "complemento" TEXT,
    "statusPaciente" "StatusPaciente" NOT NULL DEFAULT 'ATIVO',
    "classificacaoPaciente" "ClassificacaoPaciente" NOT NULL DEFAULT 'PADRAO',
    "dataUltimoContato" TIMESTAMP(3),
    "dataPrevistaRetorno" TIMESTAMP(3),
    "autorizaContato" BOOLEAN NOT NULL DEFAULT true,
    "preferenciaContato" "PreferenciaContatoPaciente" NOT NULL DEFAULT 'WHATSAPP',
    "origemPacienteId" TEXT,
    "indicadorNome" TEXT,
    "campanhaOrigem" TEXT,
    "observacaoOrigem" TEXT,
    "responsavelAtendimentoId" TEXT,
    "nps" INTEGER,
    "motivoInatividade" TEXT,
    "motivoPerda" TEXT,
    "observacoes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Paciente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "paciente_areas" (
    "pacienteId" TEXT NOT NULL,
    "areaSistema" "AreaSistema" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "paciente_areas_pkey" PRIMARY KEY ("pacienteId","areaSistema")
);

-- CreateTable
CREATE TABLE "Anamnese" (
    "areaSistema" "AreaSistema" NOT NULL DEFAULT 'HARMONIZACAO',
    "id" TEXT NOT NULL,
    "pacienteId" TEXT NOT NULL,
    "dataPreenchimento" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "StatusAnamnese" NOT NULL DEFAULT 'RASCUNHO',
    "diabetes" BOOLEAN NOT NULL DEFAULT false,
    "hipertensao" BOOLEAN NOT NULL DEFAULT false,
    "cardiopatias" BOOLEAN NOT NULL DEFAULT false,
    "gestante" BOOLEAN NOT NULL DEFAULT false,
    "lactante" BOOLEAN NOT NULL DEFAULT false,
    "alergias" BOOLEAN NOT NULL DEFAULT false,
    "epilepsia" BOOLEAN NOT NULL DEFAULT false,
    "autoimunes" BOOLEAN NOT NULL DEFAULT false,
    "herpes" BOOLEAN NOT NULL DEFAULT false,
    "hiv" BOOLEAN NOT NULL DEFAULT false,
    "hepatite" BOOLEAN NOT NULL DEFAULT false,
    "cancer" BOOLEAN NOT NULL DEFAULT false,
    "tabagismo" BOOLEAN NOT NULL DEFAULT false,
    "consumoAlcool" BOOLEAN NOT NULL DEFAULT false,
    "medicamentosUso" TEXT,
    "cirurgiasAnteriores" TEXT,
    "procedimentosEsteticos" TEXT,
    "alergiasDescricao" TEXT,
    "observacoes" TEXT,
    "frontal" BOOLEAN NOT NULL DEFAULT false,
    "glabela" BOOLEAN NOT NULL DEFAULT false,
    "olheiras" BOOLEAN NOT NULL DEFAULT false,
    "nariz" BOOLEAN NOT NULL DEFAULT false,
    "malar" BOOLEAN NOT NULL DEFAULT false,
    "bigodeChines" BOOLEAN NOT NULL DEFAULT false,
    "mandibula" BOOLEAN NOT NULL DEFAULT false,
    "queixo" BOOLEAN NOT NULL DEFAULT false,
    "labios" BOOLEAN NOT NULL DEFAULT false,
    "mento" BOOLEAN NOT NULL DEFAULT false,
    "pescoco" BOOLEAN NOT NULL DEFAULT false,
    "papada" BOOLEAN NOT NULL DEFAULT false,
    "pele" BOOLEAN NOT NULL DEFAULT false,
    "flacidez" BOOLEAN NOT NULL DEFAULT false,
    "assimetria" BOOLEAN NOT NULL DEFAULT false,
    "fototipo" TEXT,
    "classificacaoGlogau" TEXT,
    "assinaturaPacienteUrl" TEXT,
    "assinaturaProfissionalUrl" TEXT,
    "finalizadaEm" TIMESTAMP(3),
    "canceladaEm" TIMESTAMP(3),
    "motivoCancelamento" TEXT,
    "dadosSnapshot" JSONB,
    "hashDocumento" TEXT,
    "pdfUrl" TEXT,
    "nomeArquivo" TEXT,
    "assinadoProfissionalEm" TIMESTAMP(3),
    "certificadoTitular" TEXT,
    "certificadoEmissor" TEXT,
    "certificadoThumbprint" TEXT,
    "assinaturaPadrao" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Anamnese_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnamneseFoto" (
    "id" TEXT NOT NULL,
    "anamneseId" TEXT NOT NULL,
    "tipo" "TipoFotoAnamnese" NOT NULL,
    "url" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnamneseFoto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EvolucaoClinica" (
    "areaSistema" "AreaSistema" NOT NULL DEFAULT 'HARMONIZACAO',
    "id" TEXT NOT NULL,
    "pacienteId" TEXT NOT NULL,
    "data" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "tipo" "TipoEvolucaoClinica" NOT NULL DEFAULT 'AVALIACAO',
    "procedimentoId" TEXT,
    "quantidadeRealizada" DECIMAL(14,3),
    "titulo" TEXT,
    "descricao" TEXT NOT NULL,
    "produtosUtilizados" TEXT,
    "fotos" TEXT,
    "observacoes" TEXT,
    "proximoRetorno" TIMESTAMP(3),
    "status" "StatusEvolucaoClinica" NOT NULL DEFAULT 'RASCUNHO',
    "profissionalId" TEXT,
    "profissionalNome" TEXT,
    "finalizadaEm" TIMESTAMP(3),
    "canceladaEm" TIMESTAMP(3),
    "motivoCancelamento" TEXT,
    "dadosSnapshot" JSONB,
    "hashDocumento" TEXT,
    "pdfUrl" TEXT,
    "nomeArquivo" TEXT,
    "assinadoProfissionalEm" TIMESTAMP(3),
    "certificadoTitular" TEXT,
    "certificadoEmissor" TEXT,
    "certificadoThumbprint" TEXT,
    "assinaturaPadrao" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EvolucaoClinica_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FotoPaciente" (
    "areaSistema" "AreaSistema" NOT NULL DEFAULT 'HARMONIZACAO',
    "id" TEXT NOT NULL,
    "pacienteId" TEXT NOT NULL,
    "tipo" "TipoFotoPaciente" NOT NULL DEFAULT 'OUTRA',
    "titulo" TEXT,
    "descricao" TEXT,
    "dataFoto" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "arquivoNome" TEXT NOT NULL,
    "arquivoOriginal" TEXT NOT NULL,
    "arquivoUrl" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "tamanhoBytes" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FotoPaciente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Orcamento" (
    "areaSistema" "AreaSistema" NOT NULL DEFAULT 'HARMONIZACAO',
    "id" TEXT NOT NULL,
    "pacienteId" TEXT NOT NULL,
    "data" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "validade" TIMESTAMP(3),
    "status" "StatusOrcamento" NOT NULL DEFAULT 'RASCUNHO',
    "titulo" TEXT,
    "desconto" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "acrescimo" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "formaPagamento" TEXT,
    "parcelas" INTEGER NOT NULL DEFAULT 1,
    "observacoes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Orcamento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrcamentoItem" (
    "id" TEXT NOT NULL,
    "orcamentoId" TEXT NOT NULL,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "procedimento" TEXT NOT NULL,
    "descricao" TEXT,
    "quantidade" DECIMAL(10,2) NOT NULL DEFAULT 1,
    "valorUnitario" DECIMAL(10,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrcamentoItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrcamentoPontoAplicacao" (
    "id" TEXT NOT NULL,
    "orcamentoId" TEXT NOT NULL,
    "numero" INTEGER NOT NULL,
    "vista" "VistaMapaAplicacao" NOT NULL DEFAULT 'FRONTAL',
    "posicaoX" DECIMAL(5,2) NOT NULL,
    "posicaoY" DECIMAL(5,2) NOT NULL,
    "regiao" TEXT,
    "produto" TEXT NOT NULL,
    "marca" TEXT,
    "quantidade" DECIMAL(10,2) NOT NULL,
    "unidade" TEXT NOT NULL,
    "lote" TEXT,
    "observacao" TEXT,
    "cor" TEXT NOT NULL DEFAULT '#B38B49',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrcamentoPontoAplicacao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContaReceber" (
    "areaSistema" "AreaSistema" NOT NULL DEFAULT 'HARMONIZACAO',
    "id" TEXT NOT NULL,
    "pacienteId" TEXT NOT NULL,
    "orcamentoId" TEXT,
    "planoTratamentoOdontologicoItemId" TEXT,
    "descricao" TEXT NOT NULL,
    "dataCompetencia" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "valorTotal" DECIMAL(12,2) NOT NULL,
    "numeroParcelas" INTEGER NOT NULL DEFAULT 1,
    "status" "StatusContaReceber" NOT NULL DEFAULT 'PENDENTE',
    "observacoes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContaReceber_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ParcelaReceber" (
    "id" TEXT NOT NULL,
    "contaReceberId" TEXT NOT NULL,
    "numero" INTEGER NOT NULL,
    "vencimento" TIMESTAMP(3) NOT NULL,
    "valor" DECIMAL(12,2) NOT NULL,
    "valorPago" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "status" "StatusParcelaReceber" NOT NULL DEFAULT 'PENDENTE',
    "dataQuitacao" TIMESTAMP(3),
    "observacoes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ParcelaReceber_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PagamentoReceber" (
    "id" TEXT NOT NULL,
    "contaReceberId" TEXT NOT NULL,
    "parcelaId" TEXT,
    "dataPagamento" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "valor" DECIMAL(12,2) NOT NULL,
    "formaPagamento" "FormaPagamentoFinanceiro" NOT NULL,
    "numeroDocumento" TEXT,
    "observacoes" TEXT,
    "estornado" BOOLEAN NOT NULL DEFAULT false,
    "dataEstorno" TIMESTAMP(3),
    "motivoEstorno" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PagamentoReceber_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recibos_pagamento" (
    "id" TEXT NOT NULL,
    "areaSistema" "AreaSistema" NOT NULL,
    "numero" TEXT,
    "ano" INTEGER,
    "sequencial" INTEGER,
    "tipo" "TipoReciboPagamento" NOT NULL,
    "status" "StatusReciboPagamento" NOT NULL DEFAULT 'RASCUNHO',
    "pacienteId" TEXT NOT NULL,
    "pagamentoReceberId" TEXT,
    "documentoEmitidoId" TEXT,
    "valor" DECIMAL(12,2) NOT NULL,
    "dataPagamento" TIMESTAMP(3) NOT NULL,
    "formaPagamento" "FormaPagamentoFinanceiro" NOT NULL,
    "referenteA" TEXT NOT NULL,
    "observacoes" TEXT,
    "dadosSnapshot" JSONB,
    "criadoPorId" TEXT NOT NULL,
    "emitidoEm" TIMESTAMP(3),
    "assinadoEm" TIMESTAMP(3),
    "canceladoEm" TIMESTAMP(3),
    "canceladoPorId" TEXT,
    "motivoCancelamento" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "recibos_pagamento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recibos_pagamento_sequencias" (
    "ano" INTEGER NOT NULL,
    "ultimoNumero" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "recibos_pagamento_sequencias_pkey" PRIMARY KEY ("ano")
);

-- CreateTable
CREATE TABLE "Agendamento" (
    "areaSistema" "AreaSistema" NOT NULL DEFAULT 'HARMONIZACAO',
    "id" TEXT NOT NULL,
    "pacienteId" TEXT NOT NULL,
    "profissionalId" TEXT,
    "titulo" TEXT NOT NULL,
    "procedimento" TEXT,
    "tipo" "TipoAgendamento" NOT NULL DEFAULT 'AVALIACAO',
    "status" "StatusAgendamento" NOT NULL DEFAULT 'AGENDADO',
    "origem" "OrigemAgendamento" NOT NULL DEFAULT 'MANUAL',
    "inicio" TIMESTAMP(3) NOT NULL,
    "fim" TIMESTAMP(3) NOT NULL,
    "sala" TEXT,
    "observacoes" TEXT,
    "cor" TEXT NOT NULL DEFAULT '#B38B49',
    "confirmadoEm" TIMESTAMP(3),
    "atendidoEm" TIMESTAMP(3),
    "canceladoEm" TIMESTAMP(3),
    "motivoCancelamento" TEXT,
    "lembreteEnviadoEm" TIMESTAMP(3),
    "confirmacaoEnviadaEm" TIMESTAMP(3),
    "googleCalendarEventId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Agendamento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BloqueioAgenda" (
    "id" TEXT NOT NULL,
    "profissionalId" TEXT,
    "titulo" TEXT NOT NULL,
    "inicio" TIMESTAMP(3) NOT NULL,
    "fim" TIMESTAMP(3) NOT NULL,
    "diaInteiro" BOOLEAN NOT NULL DEFAULT false,
    "motivo" TEXT,
    "cor" TEXT NOT NULL DEFAULT '#7B746A',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BloqueioAgenda_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auditorias" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT,
    "usuarioNome" TEXT,
    "usuarioEmail" TEXT,
    "usuarioPerfil" TEXT,
    "acao" TEXT NOT NULL,
    "modulo" TEXT NOT NULL,
    "entidade" TEXT,
    "entidadeId" TEXT,
    "descricao" TEXT NOT NULL,
    "dadosAnteriores" JSONB,
    "dadosNovos" JSONB,
    "metodoHttp" TEXT,
    "rota" TEXT,
    "ip" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auditorias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CategoriaFinanceira" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "descricao" TEXT,
    "tipo" "TipoCategoriaFinanceira" NOT NULL DEFAULT 'DESPESA',
    "natureza" "NaturezaCategoriaFinanceira" NOT NULL DEFAULT 'VARIAVEL',
    "categoriaPaiId" TEXT,
    "ativa" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CategoriaFinanceira_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Fornecedor" (
    "id" TEXT NOT NULL,
    "nomeFantasia" TEXT NOT NULL,
    "razaoSocial" TEXT,
    "cpfCnpj" TEXT,
    "telefone" TEXT,
    "whatsapp" TEXT,
    "email" TEXT,
    "cep" TEXT,
    "rua" TEXT,
    "numero" TEXT,
    "bairro" TEXT,
    "cidade" TEXT,
    "estado" TEXT,
    "complemento" TEXT,
    "contatoResponsavel" TEXT,
    "observacoes" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Fornecedor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContaPagar" (
    "id" TEXT NOT NULL,
    "areaSistema" "AreaSistema" NOT NULL DEFAULT 'ODONTOLOGIA',
    "categoriaId" TEXT,
    "fornecedorId" TEXT,
    "descricao" TEXT NOT NULL,
    "dataCompetencia" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dataEmissao" TIMESTAMP(3),
    "valorTotal" DECIMAL(12,2) NOT NULL,
    "numeroParcelas" INTEGER NOT NULL DEFAULT 1,
    "status" "StatusContaPagar" NOT NULL DEFAULT 'PENDENTE',
    "origem" "OrigemContaPagar" NOT NULL DEFAULT 'MANUAL',
    "periodicidade" "PeriodicidadeFinanceira" NOT NULL DEFAULT 'NAO_RECORRENTE',
    "grupoRecorrenciaId" TEXT,
    "numeroDocumento" TEXT,
    "observacoes" TEXT,
    "pedidoCompraId" TEXT,
    "recebimentoCompraId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContaPagar_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ParcelaPagar" (
    "id" TEXT NOT NULL,
    "contaPagarId" TEXT NOT NULL,
    "numero" INTEGER NOT NULL,
    "vencimento" TIMESTAMP(3) NOT NULL,
    "valor" DECIMAL(12,2) NOT NULL,
    "valorPago" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "status" "StatusParcelaPagar" NOT NULL DEFAULT 'PENDENTE',
    "dataQuitacao" TIMESTAMP(3),
    "observacoes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ParcelaPagar_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PagamentoPagar" (
    "id" TEXT NOT NULL,
    "contaPagarId" TEXT NOT NULL,
    "parcelaId" TEXT,
    "dataPagamento" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "valor" DECIMAL(12,2) NOT NULL,
    "desconto" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "juros" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "multa" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "chaveIdempotencia" TEXT,
    "registradoPorId" TEXT,
    "estornadoPorId" TEXT,
    "formaPagamento" "FormaPagamentoFinanceiro" NOT NULL,
    "numeroDocumento" TEXT,
    "comprovanteUrl" TEXT,
    "observacoes" TEXT,
    "estornado" BOOLEAN NOT NULL DEFAULT false,
    "dataEstorno" TIMESTAMP(3),
    "motivoEstorno" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PagamentoPagar_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "convenios" (
    "areaSistema" "AreaSistema" NOT NULL DEFAULT 'ODONTOLOGIA',
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "nome" TEXT NOT NULL,
    "cnpj" TEXT,
    "telefone" TEXT,
    "email" TEXT,
    "percentualRepasse" DECIMAL(65,30),
    "ativo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "convenios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "formas_pagamento" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "nome" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "taxaPercentual" DECIMAL(65,30),
    "prazoRecebimentoDias" INTEGER,
    "observacoes" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "formas_pagamento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "procedimentos" (
    "areaSistema" "AreaSistema" NOT NULL DEFAULT 'HARMONIZACAO',
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "nome" TEXT NOT NULL,
    "categoria" TEXT NOT NULL,
    "descricao" TEXT,
    "valorPadrao" DECIMAL(65,30) NOT NULL,
    "custoEstimado" DECIMAL(65,30),
    "tipoRepasseProfissional" "TipoRepasseProfissional" NOT NULL DEFAULT 'NENHUM',
    "percentualRepasseProfissional" DECIMAL(5,2),
    "valorFixoRepasseProfissional" DECIMAL(12,2),
    "baseCalculoRepasseProfissional" "BaseCalculoRepasseProfissional" NOT NULL DEFAULT 'VALOR_COBRADO',
    "duracaoMinutos" INTEGER NOT NULL,
    "prazoRetornoDias" INTEGER,
    "controlaEstoque" BOOLEAN NOT NULL DEFAULT false,
    "ativo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "procedimentos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "produtos" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "nome" TEXT NOT NULL,
    "codigoInterno" TEXT,
    "categoria" TEXT NOT NULL,
    "fabricante" TEXT,
    "fornecedor" TEXT,
    "unidadeMedida" TEXT NOT NULL,
    "lote" TEXT,
    "dataValidade" TIMESTAMP(3),
    "custoUnitario" DECIMAL(65,30) NOT NULL,
    "estoqueAtual" DECIMAL(14,3) NOT NULL,
    "estoqueMinimo" DECIMAL(14,3) NOT NULL,
    "localizacao" TEXT,
    "controlaValidade" BOOLEAN NOT NULL DEFAULT false,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "observacoes" TEXT,
    "categoriaId" TEXT,
    "marcaId" TEXT,
    "fornecedorId" TEXT,
    "unidadeMedidaId" TEXT,

    CONSTRAINT "produtos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "categorias_produtos" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "nome" TEXT NOT NULL,
    "codigo" TEXT,
    "grupo" TEXT NOT NULL,
    "controlaLote" BOOLEAN NOT NULL DEFAULT false,
    "controlaValidade" BOOLEAN NOT NULL DEFAULT false,
    "permiteEstoqueNegativo" BOOLEAN NOT NULL DEFAULT false,
    "descricao" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "categorias_produtos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "marcas_produtos" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "nome" TEXT NOT NULL,
    "codigo" TEXT,
    "fabricante" TEXT,
    "paisOrigem" TEXT,
    "telefone" TEXT,
    "email" TEXT,
    "site" TEXT,
    "descricao" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "marcas_produtos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "unidades_medida" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "nome" TEXT NOT NULL,
    "sigla" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "permiteFracionamento" BOOLEAN NOT NULL DEFAULT false,
    "casasDecimais" INTEGER NOT NULL,
    "descricao" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "unidades_medida_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "salas_atendimento" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "nome" TEXT NOT NULL,
    "codigo" TEXT,
    "tipo" TEXT NOT NULL,
    "localizacao" TEXT,
    "capacidade" INTEGER NOT NULL,
    "permiteAgendamento" BOOLEAN NOT NULL DEFAULT false,
    "usoExclusivo" BOOLEAN NOT NULL DEFAULT false,
    "corAgenda" TEXT,
    "observacoes" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "salas_atendimento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equipamentos" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "nome" TEXT NOT NULL,
    "codigoPatrimonio" TEXT,
    "tipo" TEXT NOT NULL,
    "marca" TEXT,
    "modeloEquipamento" TEXT,
    "numeroSerie" TEXT,
    "salaAtual" TEXT,
    "dataAquisicao" TIMESTAMP(3),
    "valorAquisicao" DECIMAL(65,30),
    "garantiaAte" TIMESTAMP(3),
    "ultimaManutencao" TIMESTAMP(3),
    "proximaManutencao" TIMESTAMP(3),
    "periodicidadeManutencaoDias" INTEGER,
    "exigeManutencao" BOOLEAN NOT NULL DEFAULT false,
    "statusEquipamento" TEXT NOT NULL,
    "observacoes" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "equipamentos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "origens_pacientes" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "nome" TEXT NOT NULL,
    "codigo" TEXT,
    "grupo" TEXT NOT NULL,
    "canal" TEXT,
    "permiteIdentificarIndicador" BOOLEAN NOT NULL DEFAULT false,
    "permiteCampanha" BOOLEAN NOT NULL DEFAULT false,
    "custoEstimadoAquisicao" DECIMAL(65,30),
    "descricao" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "origens_pacientes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "medicamentos_catalogo" (
    "areaSistema" "AreaSistema" NOT NULL DEFAULT 'ODONTOLOGIA',
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "nomeComercial" TEXT,
    "principioAtivo" TEXT,
    "apresentacao" TEXT,
    "concentracao" TEXT,
    "formaFarmaceutica" TEXT,
    "fabricante" TEXT,
    "viaAdministracaoPadrao" TEXT,
    "registroSanitario" TEXT,
    "fonte" TEXT,
    "codigoFonte" TEXT,
    "chaveNormalizada" TEXT NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "dadosOrigem" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "medicamentos_catalogo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prescricoes_odontologicas" (
    "areaSistema" "AreaSistema" NOT NULL DEFAULT 'ODONTOLOGIA',
    "id" TEXT NOT NULL,
    "pacienteId" TEXT NOT NULL,
    "profissionalId" TEXT,
    "tipo" "TipoPrescricaoOdontologica" NOT NULL,
    "status" "StatusPrescricaoOdontologica" NOT NULL DEFAULT 'RASCUNHO',
    "titulo" TEXT,
    "conteudoLivre" TEXT,
    "observacoes" TEXT,
    "alertasClinicos" JSONB,
    "dadosSnapshot" JSONB,
    "codigoVerificacao" TEXT,
    "hashConteudo" TEXT,
    "documentoEmitidoId" TEXT,
    "emitidaEm" TIMESTAMP(3),
    "assinadaEm" TIMESTAMP(3),
    "canceladaEm" TIMESTAMP(3),
    "motivoCancelamento" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "prescricoes_odontologicas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prescricoes_odontologicas_itens" (
    "id" TEXT NOT NULL,
    "prescricaoId" TEXT NOT NULL,
    "medicamentoCatalogoId" TEXT,
    "tipo" "TipoItemPrescricaoOdontologica" NOT NULL,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "nome" TEXT NOT NULL,
    "nomeComercial" TEXT,
    "principioAtivo" TEXT,
    "apresentacao" TEXT,
    "concentracao" TEXT,
    "formaFarmaceutica" TEXT,
    "fabricante" TEXT,
    "viaAdministracao" TEXT,
    "posologia" TEXT,
    "frequencia" TEXT,
    "duracao" TEXT,
    "quantidade" TEXT,
    "unidade" TEXT,
    "instrucoes" TEXT,
    "observacoes" TEXT,
    "dadosSnapshot" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "prescricoes_odontologicas_itens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tipos_documentos" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "nome" TEXT NOT NULL,
    "codigo" TEXT,
    "categoriaDocumento" TEXT NOT NULL,
    "aplicacao" TEXT NOT NULL,
    "exigeAssinatura" BOOLEAN NOT NULL DEFAULT false,
    "assinaturaPaciente" BOOLEAN NOT NULL DEFAULT false,
    "assinaturaProfissional" BOOLEAN NOT NULL DEFAULT false,
    "obrigatorioNoProntuario" BOOLEAN NOT NULL DEFAULT false,
    "permiteMultiplosArquivos" BOOLEAN NOT NULL DEFAULT false,
    "possuiValidade" BOOLEAN NOT NULL DEFAULT false,
    "validadePadraoDias" INTEGER,
    "formatosPermitidos" TEXT,
    "descricao" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "tipos_documentos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "modelos_documentos" (
    "areaSistema" "AreaSistema" NOT NULL DEFAULT 'HARMONIZACAO',
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "descricao" TEXT,
    "tipoDocumentoId" TEXT NOT NULL,
    "conteudoHtml" TEXT NOT NULL,
    "parametros" JSONB NOT NULL,
    "cabecalhoHtml" TEXT,
    "rodapeHtml" TEXT,
    "orientacao" TEXT NOT NULL DEFAULT 'RETRATO',
    "tamanhoPapel" TEXT NOT NULL DEFAULT 'A4',
    "margens" JSONB,
    "exigeAssinaturaPaciente" BOOLEAN NOT NULL DEFAULT false,
    "exigeAssinaturaProfissional" BOOLEAN NOT NULL DEFAULT false,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "versaoAtual" INTEGER NOT NULL DEFAULT 1,
    "criadoPorId" TEXT,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "modelos_documentos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "modelos_documentos_versoes" (
    "id" TEXT NOT NULL,
    "modeloId" TEXT NOT NULL,
    "numero" INTEGER NOT NULL,
    "conteudoHtml" TEXT NOT NULL,
    "parametros" JSONB NOT NULL,
    "cabecalhoHtml" TEXT,
    "rodapeHtml" TEXT,
    "criadoPorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "modelos_documentos_versoes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documentos_emitidos" (
    "areaSistema" "AreaSistema" NOT NULL DEFAULT 'HARMONIZACAO',
    "id" TEXT NOT NULL,
    "modeloId" TEXT,
    "modeloVersao" INTEGER,
    "tipoDocumentoId" TEXT NOT NULL,
    "pacienteId" TEXT NOT NULL,
    "profissionalId" TEXT,
    "titulo" TEXT NOT NULL,
    "conteudoHtml" TEXT NOT NULL,
    "dadosSnapshot" JSONB,
    "parametros" JSONB,
    "status" TEXT NOT NULL DEFAULT 'RASCUNHO',
    "pdfUrl" TEXT,
    "nomeArquivo" TEXT,
    "hashDocumento" TEXT,
    "exigeAssinaturaPaciente" BOOLEAN NOT NULL DEFAULT false,
    "exigeAssinaturaProfissional" BOOLEAN NOT NULL DEFAULT false,
    "assinadoPacienteEm" TIMESTAMP(3),
    "assinadoProfissionalEm" TIMESTAMP(3),
    "emitidoEm" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "documentos_emitidos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "anamneses_odontologicas" (
    "id" TEXT NOT NULL,
    "areaSistema" "AreaSistema" NOT NULL DEFAULT 'ODONTOLOGIA',
    "pacienteId" TEXT NOT NULL,
    "dataPreenchimento" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "StatusAnamnese" NOT NULL DEFAULT 'RASCUNHO',
    "versao" INTEGER NOT NULL DEFAULT 1,
    "reabertaEm" TIMESTAMP(3),
    "motivoReabertura" TEXT,
    "reabertaPorId" TEXT,
    "reabertaPorNome" TEXT,
    "queixaPrincipal" TEXT,
    "historicoOdontologico" TEXT,
    "ultimaConsultaOdontologica" TIMESTAMP(3),
    "tratamentosOdontologicosAnteriores" TEXT,
    "diabetes" BOOLEAN NOT NULL DEFAULT false,
    "hipertensao" BOOLEAN NOT NULL DEFAULT false,
    "cardiopatias" BOOLEAN NOT NULL DEFAULT false,
    "gestante" BOOLEAN NOT NULL DEFAULT false,
    "lactante" BOOLEAN NOT NULL DEFAULT false,
    "epilepsia" BOOLEAN NOT NULL DEFAULT false,
    "autoimunes" BOOLEAN NOT NULL DEFAULT false,
    "hiv" BOOLEAN NOT NULL DEFAULT false,
    "hepatite" BOOLEAN NOT NULL DEFAULT false,
    "cancer" BOOLEAN NOT NULL DEFAULT false,
    "tabagismo" BOOLEAN NOT NULL DEFAULT false,
    "consumoAlcool" BOOLEAN NOT NULL DEFAULT false,
    "usaAnticoagulante" BOOLEAN NOT NULL DEFAULT false,
    "possuiAlergias" BOOLEAN NOT NULL DEFAULT false,
    "sangramentoExcessivo" BOOLEAN NOT NULL DEFAULT false,
    "reacaoAnestesia" BOOLEAN NOT NULL DEFAULT false,
    "medicamentosUso" TEXT,
    "cirurgiasAnteriores" TEXT,
    "alergiasDescricao" TEXT,
    "reacaoAnestesiaDescricao" TEXT,
    "observacoesSaude" TEXT,
    "frequenciaEscovacao" TEXT,
    "usaFioDental" BOOLEAN NOT NULL DEFAULT false,
    "sangramentoGengival" BOOLEAN NOT NULL DEFAULT false,
    "sensibilidadeDentaria" BOOLEAN NOT NULL DEFAULT false,
    "dorDentaria" BOOLEAN NOT NULL DEFAULT false,
    "dorLocalizacao" TEXT,
    "dorIntensidade" INTEGER,
    "mauHalito" BOOLEAN NOT NULL DEFAULT false,
    "bocaSeca" BOOLEAN NOT NULL DEFAULT false,
    "feridasBucais" BOOLEAN NOT NULL DEFAULT false,
    "bruxismo" BOOLEAN NOT NULL DEFAULT false,
    "apertamentoDentario" BOOLEAN NOT NULL DEFAULT false,
    "usaProteseDentaria" BOOLEAN NOT NULL DEFAULT false,
    "usaAparelhoOrtodontico" BOOLEAN NOT NULL DEFAULT false,
    "respiracaoBucal" BOOLEAN NOT NULL DEFAULT false,
    "habitosBucais" TEXT,
    "estalosAtm" BOOLEAN NOT NULL DEFAULT false,
    "dorAtm" BOOLEAN NOT NULL DEFAULT false,
    "dificuldadeMastigacao" BOOLEAN NOT NULL DEFAULT false,
    "dificuldadeAberturaBoca" BOOLEAN NOT NULL DEFAULT false,
    "observacoes" TEXT,
    "profissionalId" TEXT,
    "profissionalNome" TEXT,
    "finalizadaEm" TIMESTAMP(3),
    "canceladaEm" TIMESTAMP(3),
    "motivoCancelamento" TEXT,
    "dadosSnapshot" JSONB,
    "hashDocumento" TEXT,
    "assinaturaPacienteUrl" TEXT,
    "assinaturaProfissionalUrl" TEXT,
    "pdfUrl" TEXT,
    "nomeArquivo" TEXT,
    "assinadoProfissionalEm" TIMESTAMP(3),
    "certificadoTitular" TEXT,
    "certificadoEmissor" TEXT,
    "certificadoThumbprint" TEXT,
    "assinaturaPadrao" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "anamneses_odontologicas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "anamnese_odontologica_versoes" (
    "id" TEXT NOT NULL,
    "areaSistema" "AreaSistema" NOT NULL DEFAULT 'ODONTOLOGIA',
    "anamneseId" TEXT NOT NULL,
    "numero" INTEGER NOT NULL,
    "statusOriginal" "StatusAnamnese" NOT NULL,
    "motivoReabertura" TEXT,
    "dadosSnapshot" JSONB,
    "hashDocumento" TEXT,
    "finalizadaEm" TIMESTAMP(3),
    "profissionalId" TEXT,
    "profissionalNome" TEXT,
    "reabertaPorId" TEXT,
    "reabertaPorNome" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "anamnese_odontologica_versoes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prontuarios_odontologicos" (
    "id" TEXT NOT NULL,
    "areaSistema" "AreaSistema" NOT NULL DEFAULT 'ODONTOLOGIA',
    "pacienteId" TEXT NOT NULL,
    "profissionalResponsavelId" TEXT,
    "status" "StatusProntuarioOdontologico" NOT NULL DEFAULT 'ATIVO',
    "dataAbertura" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "observacoesGerais" TEXT,
    "alertasClinicos" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "prontuarios_odontologicos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "odontogramas" (
    "id" TEXT NOT NULL,
    "areaSistema" "AreaSistema" NOT NULL DEFAULT 'ODONTOLOGIA',
    "prontuarioId" TEXT NOT NULL,
    "profissionalId" TEXT,
    "tipoDenticao" "TipoDenticaoOdontograma" NOT NULL DEFAULT 'PERMANENTE',
    "status" "StatusOdontograma" NOT NULL DEFAULT 'RASCUNHO',
    "versao" INTEGER NOT NULL DEFAULT 1,
    "titulo" TEXT,
    "dataAvaliacao" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "observacoes" TEXT,
    "finalizadoEm" TIMESTAMP(3),
    "arquivadoEm" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "odontogramas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "odontograma_dentes" (
    "id" TEXT NOT NULL,
    "areaSistema" "AreaSistema" NOT NULL DEFAULT 'ODONTOLOGIA',
    "odontogramaId" TEXT NOT NULL,
    "numero" TEXT NOT NULL,
    "tipoDente" "TipoDenteOdontograma" NOT NULL,
    "arcada" "ArcadaOdontologica" NOT NULL,
    "lado" "LadoOdontologico" NOT NULL,
    "nome" TEXT,
    "condicaoGeral" TEXT NOT NULL DEFAULT 'SAUDAVEL',
    "ausente" BOOLEAN NOT NULL DEFAULT false,
    "diagnostico" TEXT,
    "tratamentoIndicado" TEXT,
    "tratamentoRealizado" TEXT,
    "statusTratamento" TEXT NOT NULL DEFAULT 'NAO_INICIADO',
    "observacoes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "odontograma_dentes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "odontograma_faces" (
    "id" TEXT NOT NULL,
    "areaSistema" "AreaSistema" NOT NULL DEFAULT 'ODONTOLOGIA',
    "denteId" TEXT NOT NULL,
    "face" "FaceDentaria" NOT NULL,
    "condicao" TEXT NOT NULL DEFAULT 'SAUDAVEL',
    "diagnostico" TEXT,
    "tratamentoIndicado" TEXT,
    "tratamentoRealizado" TEXT,
    "statusTratamento" TEXT NOT NULL DEFAULT 'NAO_INICIADO',
    "observacoes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "odontograma_faces_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "odontograma_historicos" (
    "id" TEXT NOT NULL,
    "areaSistema" "AreaSistema" NOT NULL DEFAULT 'ODONTOLOGIA',
    "odontogramaId" TEXT NOT NULL,
    "denteId" TEXT,
    "faceId" TEXT,
    "usuarioId" TEXT,
    "usuarioNome" TEXT,
    "entidade" TEXT NOT NULL,
    "tipoAlteracao" TEXT NOT NULL,
    "campo" TEXT,
    "valorAnterior" JSONB,
    "valorNovo" JSONB,
    "dadosSnapshot" JSONB,
    "observacao" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "odontograma_historicos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "planos_tratamento_odontologicos" (
    "id" TEXT NOT NULL,
    "areaSistema" "AreaSistema" NOT NULL DEFAULT 'ODONTOLOGIA',
    "prontuarioId" TEXT NOT NULL,
    "profissionalResponsavelId" TEXT,
    "criadoPorId" TEXT,
    "status" "StatusPlanoTratamentoOdontologico" NOT NULL DEFAULT 'RASCUNHO',
    "titulo" TEXT,
    "descricao" TEXT,
    "objetivoClinico" TEXT,
    "dataPlano" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "validadeAte" TIMESTAMP(3),
    "aprovadoEm" TIMESTAMP(3),
    "iniciadoEm" TIMESTAMP(3),
    "concluidoEm" TIMESTAMP(3),
    "canceladoEm" TIMESTAMP(3),
    "desconto" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "acrescimo" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "valorTotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "observacoes" TEXT,
    "dadosSnapshot" JSONB,
    "hashDocumento" TEXT,
    "aceitePacienteEm" TIMESTAMP(3),
    "aceitePacienteNome" TEXT,
    "aceitePacienteDocumento" TEXT,
    "aceitePacienteMetodo" TEXT,
    "aceitePacienteDeclaracao" TEXT,
    "assinaturaPacienteUrl" TEXT,
    "assinaturaProfissionalUrl" TEXT,
    "pdfUrl" TEXT,
    "nomeArquivo" TEXT,
    "assinadoProfissionalEm" TIMESTAMP(3),
    "certificadoTitular" TEXT,
    "certificadoEmissor" TEXT,
    "certificadoThumbprint" TEXT,
    "assinaturaPadrao" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "planos_tratamento_odontologicos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plano_tratamento_odontologico_itens" (
    "id" TEXT NOT NULL,
    "areaSistema" "AreaSistema" NOT NULL DEFAULT 'ODONTOLOGIA',
    "planoId" TEXT NOT NULL,
    "procedimentoId" TEXT,
    "profissionalResponsavelId" TEXT,
    "profissionalResponsavelNome" TEXT,
    "odontogramaId" TEXT,
    "denteId" TEXT,
    "faceId" TEXT,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "etapa" INTEGER NOT NULL DEFAULT 1,
    "procedimentoNome" TEXT NOT NULL,
    "descricao" TEXT,
    "denteNumero" TEXT,
    "faceDentaria" "FaceDentaria",
    "quantidade" DECIMAL(10,2) NOT NULL DEFAULT 1,
    "valorUnitario" DECIMAL(12,2) NOT NULL,
    "desconto" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "acrescimo" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "justificativaDesconto" TEXT,
    "justificativaAcrescimo" TEXT,
    "valorTotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "prioridade" "PrioridadePlanoTratamentoOdontologico" NOT NULL DEFAULT 'NORMAL',
    "status" "StatusItemPlanoTratamentoOdontologico" NOT NULL DEFAULT 'PLANEJADO',
    "dataPrevista" TIMESTAMP(3),
    "iniciadoEm" TIMESTAMP(3),
    "concluidoEm" TIMESTAMP(3),
    "canceladoEm" TIMESTAMP(3),
    "observacoes" TEXT,
    "statusFechamentoFinanceiro" "StatusFechamentoFinanceiroProcedimento" NOT NULL DEFAULT 'ABERTO',
    "fechadoFinanceiroEm" TIMESTAMP(3),
    "fechadoFinanceiroPorId" TEXT,
    "fechadoFinanceiroPorNome" TEXT,
    "formaPagamentoFechamento" "FormaPagamentoFinanceiro",
    "numeroParcelasFechamento" INTEGER,
    "primeiroVencimentoEm" TIMESTAMP(3),
    "observacoesFechamentoFinanceiro" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "plano_tratamento_odontologico_itens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "producoes_profissionais" (
    "id" TEXT NOT NULL,
    "areaSistema" "AreaSistema" NOT NULL,
    "pacienteId" TEXT NOT NULL,
    "pacienteNome" TEXT NOT NULL,
    "profissionalId" TEXT NOT NULL,
    "profissionalNome" TEXT NOT NULL,
    "procedimentoId" TEXT,
    "procedimentoNome" TEXT NOT NULL,
    "origem" "OrigemProducaoProfissional" NOT NULL,
    "origemRegistroId" TEXT NOT NULL,
    "contaReceberId" TEXT,
    "fechamentoRepasseId" TEXT,
    "valorTabela" DECIMAL(12,2) NOT NULL,
    "valorCobrado" DECIMAL(12,2) NOT NULL,
    "tipoRepasseAplicado" "TipoRepasseProfissional" NOT NULL,
    "percentualRepasseAplicado" DECIMAL(5,2),
    "valorFixoRepasseAplicado" DECIMAL(12,2),
    "baseCalculoRepasseAplicada" "BaseCalculoRepasseProfissional" NOT NULL,
    "valorBaseRepasse" DECIMAL(12,2) NOT NULL,
    "valorRepasse" DECIMAL(12,2) NOT NULL,
    "valorCustosProfissionais" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "valorRepasseLiquido" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "statusRepasse" "StatusRepasseProfissional" NOT NULL DEFAULT 'PREVISTO',
    "produzidoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "liberadoEm" TIMESTAMP(3),
    "pagoEm" TIMESTAMP(3),
    "canceladoEm" TIMESTAMP(3),
    "observacoes" TEXT,
    "dadosSnapshot" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "producoes_profissionais_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fechamentos_repasse_profissionais" (
    "id" TEXT NOT NULL,
    "numero" INTEGER NOT NULL,
    "profissionalId" TEXT NOT NULL,
    "profissionalNome" TEXT NOT NULL,
    "periodoInicio" TIMESTAMP(3) NOT NULL,
    "periodoFim" TIMESTAMP(3) NOT NULL,
    "quantidadeProducoes" INTEGER NOT NULL,
    "valorRepasseBruto" DECIMAL(12,2) NOT NULL,
    "valorCustosProfissionais" DECIMAL(12,2) NOT NULL,
    "valorLiquidoPeriodo" DECIMAL(12,2) NOT NULL,
    "saldoAnterior" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "saldoFechamento" DECIMAL(12,2) NOT NULL,
    "valorPagar" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "saldoTransportado" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "status" "StatusFechamentoRepasseProfissional" NOT NULL DEFAULT 'AGUARDANDO_PAGAMENTO',
    "contaPagarId" TEXT,
    "fechadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "liquidadoEm" TIMESTAMP(3),
    "canceladoEm" TIMESTAMP(3),
    "fechadoPorId" TEXT,
    "fechadoPorNome" TEXT,
    "canceladoPorId" TEXT,
    "canceladoPorNome" TEXT,
    "motivoCancelamento" TEXT,
    "observacoes" TEXT,
    "itensSnapshot" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fechamentos_repasse_profissionais_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "custos_profissionais_procedimentos" (
    "id" TEXT NOT NULL,
    "areaSistema" "AreaSistema" NOT NULL DEFAULT 'ODONTOLOGIA',
    "itemPlanoId" TEXT NOT NULL,
    "producaoId" TEXT,
    "profissionalId" TEXT NOT NULL,
    "profissionalNome" TEXT NOT NULL,
    "tipo" "TipoCustoProfissional" NOT NULL,
    "descricao" TEXT NOT NULL,
    "fornecedorNome" TEXT,
    "valor" DECIMAL(12,2) NOT NULL,
    "status" "StatusCustoProfissional" NOT NULL DEFAULT 'PREVISTO',
    "vencimento" TIMESTAMP(3),
    "pagoEm" TIMESTAMP(3),
    "comprovanteUrl" TEXT,
    "observacoes" TEXT,
    "criadoPorId" TEXT,
    "criadoPorNome" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "custos_profissionais_procedimentos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pedidos_compra" (
    "id" TEXT NOT NULL,
    "numero" TEXT NOT NULL,
    "fornecedorId" TEXT,
    "areaSistema" "AreaSistema" NOT NULL,
    "status" "StatusPedidoCompra" NOT NULL DEFAULT 'RASCUNHO',
    "dataPedido" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "previsaoEntrega" TIMESTAMP(3),
    "observacao" TEXT,
    "subtotal" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "desconto" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "frete" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "valorTotal" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "numeroParcelas" INTEGER NOT NULL DEFAULT 1,
    "primeiroVencimento" TIMESTAMP(3),
    "intervaloParcelasDias" INTEGER NOT NULL DEFAULT 30,
    "criadoPorId" TEXT NOT NULL,
    "aprovadoPorId" TEXT,
    "aprovadoEm" TIMESTAMP(3),
    "recebidoEm" TIMESTAMP(3),
    "canceladoEm" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pedidos_compra_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pedidos_compra_itens" (
    "id" TEXT NOT NULL,
    "pedidoCompraId" TEXT NOT NULL,
    "produtoId" TEXT NOT NULL,
    "quantidade" DECIMAL(14,3) NOT NULL,
    "quantidadeRecebida" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "valorUnitario" DECIMAL(14,4) NOT NULL,
    "desconto" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "valorTotal" DECIMAL(14,2) NOT NULL,
    "observacao" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pedidos_compra_itens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recebimentos_compra" (
    "id" TEXT NOT NULL,
    "pedidoCompraId" TEXT NOT NULL,
    "chaveIdempotencia" TEXT NOT NULL,
    "areaSistema" "AreaSistema" NOT NULL,
    "criadoPorId" TEXT NOT NULL,
    "recebidoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "estornadoEm" TIMESTAMP(3),
    "estornadoPorId" TEXT,
    "motivoEstorno" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "recebimentos_compra_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recebimentos_compra_itens" (
    "id" TEXT NOT NULL,
    "recebimentoCompraId" TEXT NOT NULL,
    "pedidoCompraItemId" TEXT NOT NULL,
    "quantidade" DECIMAL(14,3) NOT NULL,
    "valorUnitario" DECIMAL(14,4) NOT NULL,
    "numeroLote" TEXT,
    "dataValidade" TIMESTAMP(3),
    "movimentacaoEstoqueId" TEXT NOT NULL,
    "movimentacaoEstornoId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "recebimentos_compra_itens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "produto_estoque" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "produtoId" TEXT NOT NULL,
    "saldoAtual" DECIMAL(14,3) NOT NULL,
    "estoqueMinimo" DECIMAL(14,3) NOT NULL,
    "custoMedio" DECIMAL(14,4) NOT NULL,
    "ultimaMovimentacaoEm" TIMESTAMP(3),
    "areaSistema" "AreaSistema" NOT NULL,

    CONSTRAINT "produto_estoque_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "movimentacoes_estoque" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "produtoId" TEXT NOT NULL,
    "tipoMovimentacao" TEXT NOT NULL,
    "quantidade" DECIMAL(14,3) NOT NULL,
    "saldoAnterior" DECIMAL(14,3) NOT NULL,
    "saldoPosterior" DECIMAL(14,3) NOT NULL,
    "custoUnitario" DECIMAL(14,4),
    "custoTotal" DECIMAL(14,2),
    "numeroLote" TEXT,
    "dataValidade" TIMESTAMP(3),
    "origem" TEXT NOT NULL,
    "responsavel" TEXT NOT NULL,
    "observacao" TEXT,
    "movimentacaoOrigemId" TEXT,
    "estornadaEm" TIMESTAMP(3),
    "areaSistema" "AreaSistema" NOT NULL,

    CONSTRAINT "movimentacoes_estoque_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "produto_lote" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "produtoId" TEXT NOT NULL,
    "numeroLote" TEXT NOT NULL,
    "dataValidade" TIMESTAMP(3),
    "saldoAtual" DECIMAL(14,3) NOT NULL,
    "custoUnitario" DECIMAL(14,4) NOT NULL,
    "recebidoEm" TIMESTAMP(3) NOT NULL,
    "ultimaMovimentacaoEm" TIMESTAMP(3),
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "areaSistema" "AreaSistema" NOT NULL,

    CONSTRAINT "produto_lote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "movimentacao_estoque_lote" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "movimentacaoEstoqueId" TEXT NOT NULL,
    "produtoLoteId" TEXT NOT NULL,
    "quantidade" DECIMAL(14,3) NOT NULL,
    "custoUnitario" DECIMAL(14,4) NOT NULL,
    "custoTotal" DECIMAL(14,2) NOT NULL,
    "saldoLoteAnterior" DECIMAL(14,3) NOT NULL,
    "saldoLotePosterior" DECIMAL(14,3) NOT NULL,
    "areaSistema" "AreaSistema" NOT NULL,

    CONSTRAINT "movimentacao_estoque_lote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "procedimento_insumo" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "procedimentoId" TEXT NOT NULL,
    "produtoId" TEXT NOT NULL,
    "quantidadePrevista" DECIMAL(14,3) NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "areaSistema" "AreaSistema" NOT NULL,

    CONSTRAINT "procedimento_insumo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "consumo_estoque_procedimento" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "origemTipo" TEXT NOT NULL,
    "origemRegistroId" TEXT NOT NULL,
    "procedimentoId" TEXT NOT NULL,
    "quantidadeRealizada" DECIMAL(14,3) NOT NULL,
    "estornadoEm" TIMESTAMP(3),
    "areaSistema" "AreaSistema" NOT NULL,

    CONSTRAINT "consumo_estoque_procedimento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "consumo_estoque_procedimento_movimentacao" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "consumoEstoqueProcedimentoId" TEXT NOT NULL,
    "movimentacaoEstoqueId" TEXT NOT NULL,
    "areaSistema" "AreaSistema" NOT NULL,

    CONSTRAINT "consumo_estoque_procedimento_movimentacao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketingMetaIntegracao" (
    "id" TEXT NOT NULL DEFAULT 'principal',
    "metaUserId" TEXT,
    "businessId" TEXT,
    "adAccountId" TEXT,
    "pageId" TEXT,
    "instagramAccountId" TEXT,
    "nomeConta" TEXT,
    "moeda" TEXT,
    "timezone" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DESCONECTADO',
    "apiVersion" TEXT NOT NULL DEFAULT 'v26.0',
    "scopes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "tokenCriptografado" TEXT,
    "tokenExpiraEm" TIMESTAMP(3),
    "ultimaSincronizacao" TIMESTAMP(3),
    "ultimoErro" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketingMetaIntegracao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketingCampanha" (
    "id" TEXT NOT NULL,
    "integracaoId" TEXT NOT NULL,
    "metaId" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "objetivo" TEXT,
    "status" TEXT,
    "statusEfetivo" TEXT,
    "tipoCompra" TEXT,
    "orcamentoDiario" DECIMAL(16,2),
    "orcamentoVitalicio" DECIMAL(16,2),
    "inicioMeta" TIMESTAMP(3),
    "fimMeta" TIMESTAMP(3),
    "criadoMetaEm" TIMESTAMP(3),
    "atualizadoMetaEm" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketingCampanha_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketingConjuntoAnuncio" (
    "id" TEXT NOT NULL,
    "integracaoId" TEXT NOT NULL,
    "campanhaId" TEXT NOT NULL,
    "metaId" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "status" TEXT,
    "statusEfetivo" TEXT,
    "objetivoOtimizacao" TEXT,
    "eventoCobranca" TEXT,
    "estrategiaLance" TEXT,
    "orcamentoDiario" DECIMAL(16,2),
    "orcamentoVitalicio" DECIMAL(16,2),
    "inicioMeta" TIMESTAMP(3),
    "fimMeta" TIMESTAMP(3),
    "criadoMetaEm" TIMESTAMP(3),
    "atualizadoMetaEm" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketingConjuntoAnuncio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketingCriativo" (
    "id" TEXT NOT NULL,
    "integracaoId" TEXT NOT NULL,
    "metaId" TEXT NOT NULL,
    "nome" TEXT,
    "titulo" TEXT,
    "corpo" TEXT,
    "descricao" TEXT,
    "callToAction" TEXT,
    "imageUrl" TEXT,
    "thumbnailUrl" TEXT,
    "videoMetaId" TEXT,
    "permalinkUrl" TEXT,
    "objectStorySpec" JSONB,
    "assetFeedSpec" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketingCriativo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketingAnuncio" (
    "id" TEXT NOT NULL,
    "integracaoId" TEXT NOT NULL,
    "campanhaId" TEXT NOT NULL,
    "conjuntoId" TEXT NOT NULL,
    "criativoId" TEXT,
    "metaId" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "status" TEXT,
    "statusEfetivo" TEXT,
    "criadoMetaEm" TIMESTAMP(3),
    "atualizadoMetaEm" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketingAnuncio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketingInsight" (
    "id" TEXT NOT NULL,
    "integracaoId" TEXT NOT NULL,
    "chaveUnica" TEXT NOT NULL,
    "nivel" TEXT NOT NULL,
    "objetoMetaId" TEXT NOT NULL,
    "data" DATE NOT NULL,
    "hora" INTEGER,
    "investimento" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "impressoes" BIGINT NOT NULL DEFAULT 0,
    "alcance" BIGINT NOT NULL DEFAULT 0,
    "cliques" BIGINT NOT NULL DEFAULT 0,
    "frequencia" DECIMAL(12,4),
    "ctr" DECIMAL(12,4),
    "cpc" DECIMAL(16,4),
    "cpm" DECIMAL(16,4),
    "leads" INTEGER NOT NULL DEFAULT 0,
    "mensagens" INTEGER NOT NULL DEFAULT 0,
    "visualizacoesPagina" INTEGER NOT NULL DEFAULT 0,
    "video3s" INTEGER NOT NULL DEFAULT 0,
    "video25" INTEGER NOT NULL DEFAULT 0,
    "video50" INTEGER NOT NULL DEFAULT 0,
    "video75" INTEGER NOT NULL DEFAULT 0,
    "video95" INTEGER NOT NULL DEFAULT 0,
    "video100" INTEGER NOT NULL DEFAULT 0,
    "thruplays" INTEGER NOT NULL DEFAULT 0,
    "acoes" JSONB,
    "valoresAcoes" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketingInsight_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketingLead" (
    "id" TEXT NOT NULL,
    "integracaoId" TEXT NOT NULL,
    "metaLeadId" TEXT,
    "pacienteId" TEXT,
    "agendamentoId" TEXT,
    "campanhaMetaId" TEXT,
    "conjuntoMetaId" TEXT,
    "anuncioMetaId" TEXT,
    "criativoMetaId" TEXT,
    "origem" TEXT NOT NULL DEFAULT 'META_ADS',
    "status" TEXT NOT NULL DEFAULT 'NOVO',
    "nome" TEXT,
    "telefone" TEXT,
    "email" TEXT,
    "capturadoEm" TIMESTAMP(3),
    "convertidoEm" TIMESTAMP(3),
    "valorReceita" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "dadosOriginais" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketingLead_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketingSincronizacao" (
    "id" TEXT NOT NULL,
    "integracaoId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "iniciadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finalizadoEm" TIMESTAMP(3),
    "registrosLidos" INTEGER NOT NULL DEFAULT 0,
    "registrosGravados" INTEGER NOT NULL DEFAULT 0,
    "erro" TEXT,
    "detalhes" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MarketingSincronizacao_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Usuario_email_key" ON "Usuario"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Paciente_cpf_key" ON "Paciente"("cpf");

-- CreateIndex
CREATE INDEX "Paciente_statusPaciente_idx" ON "Paciente"("statusPaciente");

-- CreateIndex
CREATE INDEX "Paciente_classificacaoPaciente_idx" ON "Paciente"("classificacaoPaciente");

-- CreateIndex
CREATE INDEX "Paciente_origemPacienteId_idx" ON "Paciente"("origemPacienteId");

-- CreateIndex
CREATE INDEX "Paciente_responsavelAtendimentoId_idx" ON "Paciente"("responsavelAtendimentoId");

-- CreateIndex
CREATE INDEX "Paciente_dataPrevistaRetorno_idx" ON "Paciente"("dataPrevistaRetorno");

-- CreateIndex
CREATE INDEX "Paciente_createdAt_idx" ON "Paciente"("createdAt");

-- CreateIndex
CREATE INDEX "paciente_areas_areaSistema_idx" ON "paciente_areas"("areaSistema");

-- CreateIndex
CREATE INDEX "Anamnese_pacienteId_idx" ON "Anamnese"("pacienteId");

-- CreateIndex
CREATE INDEX "Anamnese_status_idx" ON "Anamnese"("status");

-- CreateIndex
CREATE INDEX "Anamnese_pacienteId_status_idx" ON "Anamnese"("pacienteId", "status");

-- CreateIndex
CREATE INDEX "Anamnese_areaSistema_idx" ON "Anamnese"("areaSistema");

-- CreateIndex
CREATE INDEX "Anamnese_areaSistema_pacienteId_status_idx" ON "Anamnese"("areaSistema", "pacienteId", "status");

-- CreateIndex
CREATE INDEX "AnamneseFoto_anamneseId_idx" ON "AnamneseFoto"("anamneseId");

-- CreateIndex
CREATE INDEX "EvolucaoClinica_pacienteId_idx" ON "EvolucaoClinica"("pacienteId");

-- CreateIndex
CREATE INDEX "EvolucaoClinica_pacienteId_data_idx" ON "EvolucaoClinica"("pacienteId", "data");

-- CreateIndex
CREATE INDEX "EvolucaoClinica_status_idx" ON "EvolucaoClinica"("status");

-- CreateIndex
CREATE INDEX "EvolucaoClinica_pacienteId_status_idx" ON "EvolucaoClinica"("pacienteId", "status");

-- CreateIndex
CREATE INDEX "EvolucaoClinica_areaSistema_idx" ON "EvolucaoClinica"("areaSistema");

-- CreateIndex
CREATE INDEX "EvolucaoClinica_areaSistema_pacienteId_data_idx" ON "EvolucaoClinica"("areaSistema", "pacienteId", "data");

-- CreateIndex
CREATE INDEX "EvolucaoClinica_procedimentoId_idx" ON "EvolucaoClinica"("procedimentoId");

-- CreateIndex
CREATE INDEX "FotoPaciente_pacienteId_idx" ON "FotoPaciente"("pacienteId");

-- CreateIndex
CREATE INDEX "FotoPaciente_pacienteId_tipo_idx" ON "FotoPaciente"("pacienteId", "tipo");

-- CreateIndex
CREATE INDEX "FotoPaciente_pacienteId_dataFoto_idx" ON "FotoPaciente"("pacienteId", "dataFoto");

-- CreateIndex
CREATE INDEX "FotoPaciente_areaSistema_idx" ON "FotoPaciente"("areaSistema");

-- CreateIndex
CREATE INDEX "FotoPaciente_areaSistema_pacienteId_dataFoto_idx" ON "FotoPaciente"("areaSistema", "pacienteId", "dataFoto");

-- CreateIndex
CREATE INDEX "Orcamento_pacienteId_idx" ON "Orcamento"("pacienteId");

-- CreateIndex
CREATE INDEX "Orcamento_pacienteId_data_idx" ON "Orcamento"("pacienteId", "data");

-- CreateIndex
CREATE INDEX "Orcamento_status_idx" ON "Orcamento"("status");

-- CreateIndex
CREATE INDEX "Orcamento_areaSistema_idx" ON "Orcamento"("areaSistema");

-- CreateIndex
CREATE INDEX "Orcamento_areaSistema_pacienteId_data_idx" ON "Orcamento"("areaSistema", "pacienteId", "data");

-- CreateIndex
CREATE INDEX "Orcamento_areaSistema_status_idx" ON "Orcamento"("areaSistema", "status");

-- CreateIndex
CREATE INDEX "OrcamentoItem_orcamentoId_idx" ON "OrcamentoItem"("orcamentoId");

-- CreateIndex
CREATE INDEX "OrcamentoPontoAplicacao_orcamentoId_idx" ON "OrcamentoPontoAplicacao"("orcamentoId");

-- CreateIndex
CREATE INDEX "OrcamentoPontoAplicacao_orcamentoId_vista_idx" ON "OrcamentoPontoAplicacao"("orcamentoId", "vista");

-- CreateIndex
CREATE UNIQUE INDEX "OrcamentoPontoAplicacao_orcamentoId_numero_key" ON "OrcamentoPontoAplicacao"("orcamentoId", "numero");

-- CreateIndex
CREATE UNIQUE INDEX "ContaReceber_orcamentoId_key" ON "ContaReceber"("orcamentoId");

-- CreateIndex
CREATE UNIQUE INDEX "ContaReceber_planoTratamentoOdontologicoItemId_key" ON "ContaReceber"("planoTratamentoOdontologicoItemId");

-- CreateIndex
CREATE INDEX "ContaReceber_pacienteId_idx" ON "ContaReceber"("pacienteId");

-- CreateIndex
CREATE INDEX "ContaReceber_pacienteId_dataCompetencia_idx" ON "ContaReceber"("pacienteId", "dataCompetencia");

-- CreateIndex
CREATE INDEX "ContaReceber_status_idx" ON "ContaReceber"("status");

-- CreateIndex
CREATE INDEX "ContaReceber_orcamentoId_idx" ON "ContaReceber"("orcamentoId");

-- CreateIndex
CREATE INDEX "ContaReceber_areaSistema_idx" ON "ContaReceber"("areaSistema");

-- CreateIndex
CREATE INDEX "ContaReceber_areaSistema_dataCompetencia_idx" ON "ContaReceber"("areaSistema", "dataCompetencia");

-- CreateIndex
CREATE INDEX "ContaReceber_areaSistema_status_idx" ON "ContaReceber"("areaSistema", "status");

-- CreateIndex
CREATE INDEX "ParcelaReceber_contaReceberId_idx" ON "ParcelaReceber"("contaReceberId");

-- CreateIndex
CREATE INDEX "ParcelaReceber_vencimento_idx" ON "ParcelaReceber"("vencimento");

-- CreateIndex
CREATE INDEX "ParcelaReceber_status_idx" ON "ParcelaReceber"("status");

-- CreateIndex
CREATE INDEX "ParcelaReceber_contaReceberId_vencimento_idx" ON "ParcelaReceber"("contaReceberId", "vencimento");

-- CreateIndex
CREATE UNIQUE INDEX "ParcelaReceber_contaReceberId_numero_key" ON "ParcelaReceber"("contaReceberId", "numero");

-- CreateIndex
CREATE INDEX "PagamentoReceber_contaReceberId_idx" ON "PagamentoReceber"("contaReceberId");

-- CreateIndex
CREATE INDEX "PagamentoReceber_parcelaId_idx" ON "PagamentoReceber"("parcelaId");

-- CreateIndex
CREATE INDEX "PagamentoReceber_dataPagamento_idx" ON "PagamentoReceber"("dataPagamento");

-- CreateIndex
CREATE INDEX "PagamentoReceber_formaPagamento_idx" ON "PagamentoReceber"("formaPagamento");

-- CreateIndex
CREATE INDEX "PagamentoReceber_estornado_idx" ON "PagamentoReceber"("estornado");

-- CreateIndex
CREATE UNIQUE INDEX "recibos_pagamento_numero_key" ON "recibos_pagamento"("numero");

-- CreateIndex
CREATE UNIQUE INDEX "recibos_pagamento_documentoEmitidoId_key" ON "recibos_pagamento"("documentoEmitidoId");

-- CreateIndex
CREATE INDEX "recibos_pagamento_pacienteId_idx" ON "recibos_pagamento"("pacienteId");

-- CreateIndex
CREATE INDEX "recibos_pagamento_pacienteId_areaSistema_idx" ON "recibos_pagamento"("pacienteId", "areaSistema");

-- CreateIndex
CREATE INDEX "recibos_pagamento_pagamentoReceberId_idx" ON "recibos_pagamento"("pagamentoReceberId");

-- CreateIndex
CREATE INDEX "recibos_pagamento_status_idx" ON "recibos_pagamento"("status");

-- CreateIndex
CREATE INDEX "recibos_pagamento_areaSistema_idx" ON "recibos_pagamento"("areaSistema");

-- CreateIndex
CREATE INDEX "recibos_pagamento_dataPagamento_idx" ON "recibos_pagamento"("dataPagamento");

-- CreateIndex
CREATE INDEX "recibos_pagamento_createdAt_idx" ON "recibos_pagamento"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "recibos_pagamento_ano_sequencial_key" ON "recibos_pagamento"("ano", "sequencial");

-- CreateIndex
CREATE UNIQUE INDEX "Agendamento_googleCalendarEventId_key" ON "Agendamento"("googleCalendarEventId");

-- CreateIndex
CREATE INDEX "Agendamento_pacienteId_idx" ON "Agendamento"("pacienteId");

-- CreateIndex
CREATE INDEX "Agendamento_profissionalId_idx" ON "Agendamento"("profissionalId");

-- CreateIndex
CREATE INDEX "Agendamento_inicio_idx" ON "Agendamento"("inicio");

-- CreateIndex
CREATE INDEX "Agendamento_fim_idx" ON "Agendamento"("fim");

-- CreateIndex
CREATE INDEX "Agendamento_status_idx" ON "Agendamento"("status");

-- CreateIndex
CREATE INDEX "Agendamento_pacienteId_inicio_idx" ON "Agendamento"("pacienteId", "inicio");

-- CreateIndex
CREATE INDEX "Agendamento_profissionalId_inicio_idx" ON "Agendamento"("profissionalId", "inicio");

-- CreateIndex
CREATE INDEX "Agendamento_inicio_fim_idx" ON "Agendamento"("inicio", "fim");

-- CreateIndex
CREATE INDEX "Agendamento_areaSistema_idx" ON "Agendamento"("areaSistema");

-- CreateIndex
CREATE INDEX "Agendamento_areaSistema_inicio_idx" ON "Agendamento"("areaSistema", "inicio");

-- CreateIndex
CREATE INDEX "Agendamento_areaSistema_profissionalId_inicio_idx" ON "Agendamento"("areaSistema", "profissionalId", "inicio");

-- CreateIndex
CREATE INDEX "BloqueioAgenda_profissionalId_idx" ON "BloqueioAgenda"("profissionalId");

-- CreateIndex
CREATE INDEX "BloqueioAgenda_inicio_idx" ON "BloqueioAgenda"("inicio");

-- CreateIndex
CREATE INDEX "BloqueioAgenda_fim_idx" ON "BloqueioAgenda"("fim");

-- CreateIndex
CREATE INDEX "BloqueioAgenda_profissionalId_inicio_idx" ON "BloqueioAgenda"("profissionalId", "inicio");

-- CreateIndex
CREATE INDEX "BloqueioAgenda_inicio_fim_idx" ON "BloqueioAgenda"("inicio", "fim");

-- CreateIndex
CREATE INDEX "auditorias_createdAt_idx" ON "auditorias"("createdAt");

-- CreateIndex
CREATE INDEX "auditorias_usuarioId_createdAt_idx" ON "auditorias"("usuarioId", "createdAt");

-- CreateIndex
CREATE INDEX "auditorias_modulo_createdAt_idx" ON "auditorias"("modulo", "createdAt");

-- CreateIndex
CREATE INDEX "auditorias_acao_createdAt_idx" ON "auditorias"("acao", "createdAt");

-- CreateIndex
CREATE INDEX "auditorias_entidade_entidadeId_idx" ON "auditorias"("entidade", "entidadeId");

-- CreateIndex
CREATE INDEX "CategoriaFinanceira_nome_idx" ON "CategoriaFinanceira"("nome");

-- CreateIndex
CREATE INDEX "CategoriaFinanceira_tipo_idx" ON "CategoriaFinanceira"("tipo");

-- CreateIndex
CREATE INDEX "CategoriaFinanceira_natureza_idx" ON "CategoriaFinanceira"("natureza");

-- CreateIndex
CREATE INDEX "CategoriaFinanceira_categoriaPaiId_idx" ON "CategoriaFinanceira"("categoriaPaiId");

-- CreateIndex
CREATE INDEX "CategoriaFinanceira_ativa_idx" ON "CategoriaFinanceira"("ativa");

-- CreateIndex
CREATE UNIQUE INDEX "Fornecedor_cpfCnpj_key" ON "Fornecedor"("cpfCnpj");

-- CreateIndex
CREATE INDEX "Fornecedor_nomeFantasia_idx" ON "Fornecedor"("nomeFantasia");

-- CreateIndex
CREATE INDEX "Fornecedor_razaoSocial_idx" ON "Fornecedor"("razaoSocial");

-- CreateIndex
CREATE INDEX "Fornecedor_ativo_idx" ON "Fornecedor"("ativo");

-- CreateIndex
CREATE UNIQUE INDEX "ContaPagar_recebimentoCompraId_key" ON "ContaPagar"("recebimentoCompraId");

-- CreateIndex
CREATE INDEX "ContaPagar_categoriaId_idx" ON "ContaPagar"("categoriaId");

-- CreateIndex
CREATE INDEX "ContaPagar_areaSistema_status_idx" ON "ContaPagar"("areaSistema", "status");

-- CreateIndex
CREATE INDEX "ContaPagar_pedidoCompraId_idx" ON "ContaPagar"("pedidoCompraId");

-- CreateIndex
CREATE INDEX "ContaPagar_fornecedorId_idx" ON "ContaPagar"("fornecedorId");

-- CreateIndex
CREATE INDEX "ContaPagar_dataCompetencia_idx" ON "ContaPagar"("dataCompetencia");

-- CreateIndex
CREATE INDEX "ContaPagar_status_idx" ON "ContaPagar"("status");

-- CreateIndex
CREATE INDEX "ContaPagar_origem_idx" ON "ContaPagar"("origem");

-- CreateIndex
CREATE INDEX "ContaPagar_periodicidade_idx" ON "ContaPagar"("periodicidade");

-- CreateIndex
CREATE INDEX "ContaPagar_grupoRecorrenciaId_idx" ON "ContaPagar"("grupoRecorrenciaId");

-- CreateIndex
CREATE INDEX "ParcelaPagar_contaPagarId_idx" ON "ParcelaPagar"("contaPagarId");

-- CreateIndex
CREATE INDEX "ParcelaPagar_vencimento_idx" ON "ParcelaPagar"("vencimento");

-- CreateIndex
CREATE INDEX "ParcelaPagar_status_idx" ON "ParcelaPagar"("status");

-- CreateIndex
CREATE INDEX "ParcelaPagar_contaPagarId_vencimento_idx" ON "ParcelaPagar"("contaPagarId", "vencimento");

-- CreateIndex
CREATE UNIQUE INDEX "ParcelaPagar_contaPagarId_numero_key" ON "ParcelaPagar"("contaPagarId", "numero");

-- CreateIndex
CREATE UNIQUE INDEX "PagamentoPagar_chaveIdempotencia_key" ON "PagamentoPagar"("chaveIdempotencia");

-- CreateIndex
CREATE INDEX "PagamentoPagar_contaPagarId_idx" ON "PagamentoPagar"("contaPagarId");

-- CreateIndex
CREATE INDEX "PagamentoPagar_parcelaId_idx" ON "PagamentoPagar"("parcelaId");

-- CreateIndex
CREATE INDEX "PagamentoPagar_registradoPorId_idx" ON "PagamentoPagar"("registradoPorId");

-- CreateIndex
CREATE INDEX "PagamentoPagar_estornadoPorId_idx" ON "PagamentoPagar"("estornadoPorId");

-- CreateIndex
CREATE INDEX "PagamentoPagar_dataPagamento_idx" ON "PagamentoPagar"("dataPagamento");

-- CreateIndex
CREATE INDEX "PagamentoPagar_formaPagamento_idx" ON "PagamentoPagar"("formaPagamento");

-- CreateIndex
CREATE INDEX "PagamentoPagar_estornado_idx" ON "PagamentoPagar"("estornado");

-- CreateIndex
CREATE INDEX "convenios_areaSistema_idx" ON "convenios"("areaSistema");

-- CreateIndex
CREATE UNIQUE INDEX "convenios_nome_areaSistema_key" ON "convenios"("nome", "areaSistema");

-- CreateIndex
CREATE UNIQUE INDEX "convenios_cnpj_areaSistema_key" ON "convenios"("cnpj", "areaSistema");

-- CreateIndex
CREATE UNIQUE INDEX "formas_pagamento_nome_key" ON "formas_pagamento"("nome");

-- CreateIndex
CREATE INDEX "procedimentos_areaSistema_idx" ON "procedimentos"("areaSistema");

-- CreateIndex
CREATE INDEX "procedimentos_areaSistema_ativo_idx" ON "procedimentos"("areaSistema", "ativo");

-- CreateIndex
CREATE UNIQUE INDEX "procedimentos_nome_areaSistema_key" ON "procedimentos"("nome", "areaSistema");

-- CreateIndex
CREATE UNIQUE INDEX "produtos_nome_key" ON "produtos"("nome");

-- CreateIndex
CREATE UNIQUE INDEX "produtos_codigoInterno_key" ON "produtos"("codigoInterno");

-- CreateIndex
CREATE INDEX "produtos_categoriaId_idx" ON "produtos"("categoriaId");

-- CreateIndex
CREATE INDEX "produtos_marcaId_idx" ON "produtos"("marcaId");

-- CreateIndex
CREATE INDEX "produtos_fornecedorId_idx" ON "produtos"("fornecedorId");

-- CreateIndex
CREATE INDEX "produtos_unidadeMedidaId_idx" ON "produtos"("unidadeMedidaId");

-- CreateIndex
CREATE UNIQUE INDEX "categorias_produtos_nome_key" ON "categorias_produtos"("nome");

-- CreateIndex
CREATE UNIQUE INDEX "categorias_produtos_codigo_key" ON "categorias_produtos"("codigo");

-- CreateIndex
CREATE UNIQUE INDEX "marcas_produtos_nome_key" ON "marcas_produtos"("nome");

-- CreateIndex
CREATE UNIQUE INDEX "marcas_produtos_codigo_key" ON "marcas_produtos"("codigo");

-- CreateIndex
CREATE UNIQUE INDEX "unidades_medida_nome_key" ON "unidades_medida"("nome");

-- CreateIndex
CREATE UNIQUE INDEX "unidades_medida_sigla_key" ON "unidades_medida"("sigla");

-- CreateIndex
CREATE UNIQUE INDEX "salas_atendimento_nome_key" ON "salas_atendimento"("nome");

-- CreateIndex
CREATE UNIQUE INDEX "salas_atendimento_codigo_key" ON "salas_atendimento"("codigo");

-- CreateIndex
CREATE UNIQUE INDEX "equipamentos_nome_key" ON "equipamentos"("nome");

-- CreateIndex
CREATE UNIQUE INDEX "equipamentos_codigoPatrimonio_key" ON "equipamentos"("codigoPatrimonio");

-- CreateIndex
CREATE UNIQUE INDEX "equipamentos_numeroSerie_key" ON "equipamentos"("numeroSerie");

-- CreateIndex
CREATE UNIQUE INDEX "origens_pacientes_nome_key" ON "origens_pacientes"("nome");

-- CreateIndex
CREATE UNIQUE INDEX "origens_pacientes_codigo_key" ON "origens_pacientes"("codigo");

-- CreateIndex
CREATE UNIQUE INDEX "medicamentos_catalogo_chaveNormalizada_key" ON "medicamentos_catalogo"("chaveNormalizada");

-- CreateIndex
CREATE INDEX "medicamentos_catalogo_areaSistema_idx" ON "medicamentos_catalogo"("areaSistema");

-- CreateIndex
CREATE INDEX "medicamentos_catalogo_areaSistema_ativo_idx" ON "medicamentos_catalogo"("areaSistema", "ativo");

-- CreateIndex
CREATE INDEX "medicamentos_catalogo_nome_idx" ON "medicamentos_catalogo"("nome");

-- CreateIndex
CREATE INDEX "medicamentos_catalogo_nomeComercial_idx" ON "medicamentos_catalogo"("nomeComercial");

-- CreateIndex
CREATE INDEX "medicamentos_catalogo_principioAtivo_idx" ON "medicamentos_catalogo"("principioAtivo");

-- CreateIndex
CREATE INDEX "medicamentos_catalogo_registroSanitario_idx" ON "medicamentos_catalogo"("registroSanitario");

-- CreateIndex
CREATE UNIQUE INDEX "prescricoes_odontologicas_codigoVerificacao_key" ON "prescricoes_odontologicas"("codigoVerificacao");

-- CreateIndex
CREATE UNIQUE INDEX "prescricoes_odontologicas_documentoEmitidoId_key" ON "prescricoes_odontologicas"("documentoEmitidoId");

-- CreateIndex
CREATE INDEX "prescricoes_odontologicas_areaSistema_idx" ON "prescricoes_odontologicas"("areaSistema");

-- CreateIndex
CREATE INDEX "prescricoes_odontologicas_pacienteId_idx" ON "prescricoes_odontologicas"("pacienteId");

-- CreateIndex
CREATE INDEX "prescricoes_odontologicas_profissionalId_idx" ON "prescricoes_odontologicas"("profissionalId");

-- CreateIndex
CREATE INDEX "prescricoes_odontologicas_tipo_idx" ON "prescricoes_odontologicas"("tipo");

-- CreateIndex
CREATE INDEX "prescricoes_odontologicas_status_idx" ON "prescricoes_odontologicas"("status");

-- CreateIndex
CREATE INDEX "prescricoes_odontologicas_createdAt_idx" ON "prescricoes_odontologicas"("createdAt");

-- CreateIndex
CREATE INDEX "prescricoes_odontologicas_itens_prescricaoId_idx" ON "prescricoes_odontologicas_itens"("prescricaoId");

-- CreateIndex
CREATE INDEX "prescricoes_odontologicas_itens_prescricaoId_ordem_idx" ON "prescricoes_odontologicas_itens"("prescricaoId", "ordem");

-- CreateIndex
CREATE INDEX "prescricoes_odontologicas_itens_medicamentoCatalogoId_idx" ON "prescricoes_odontologicas_itens"("medicamentoCatalogoId");

-- CreateIndex
CREATE INDEX "prescricoes_odontologicas_itens_tipo_idx" ON "prescricoes_odontologicas_itens"("tipo");

-- CreateIndex
CREATE UNIQUE INDEX "tipos_documentos_nome_key" ON "tipos_documentos"("nome");

-- CreateIndex
CREATE UNIQUE INDEX "tipos_documentos_codigo_key" ON "tipos_documentos"("codigo");

-- CreateIndex
CREATE INDEX "modelos_documentos_tipoDocumentoId_idx" ON "modelos_documentos"("tipoDocumentoId");

-- CreateIndex
CREATE INDEX "modelos_documentos_criadoPorId_idx" ON "modelos_documentos"("criadoPorId");

-- CreateIndex
CREATE INDEX "modelos_documentos_ativo_idx" ON "modelos_documentos"("ativo");

-- CreateIndex
CREATE INDEX "modelos_documentos_deletedAt_idx" ON "modelos_documentos"("deletedAt");

-- CreateIndex
CREATE INDEX "modelos_documentos_areaSistema_idx" ON "modelos_documentos"("areaSistema");

-- CreateIndex
CREATE INDEX "modelos_documentos_areaSistema_ativo_idx" ON "modelos_documentos"("areaSistema", "ativo");

-- CreateIndex
CREATE UNIQUE INDEX "modelos_documentos_nome_areaSistema_key" ON "modelos_documentos"("nome", "areaSistema");

-- CreateIndex
CREATE INDEX "modelos_documentos_versoes_modeloId_idx" ON "modelos_documentos_versoes"("modeloId");

-- CreateIndex
CREATE INDEX "modelos_documentos_versoes_criadoPorId_idx" ON "modelos_documentos_versoes"("criadoPorId");

-- CreateIndex
CREATE UNIQUE INDEX "modelos_documentos_versoes_modeloId_numero_key" ON "modelos_documentos_versoes"("modeloId", "numero");

-- CreateIndex
CREATE INDEX "documentos_emitidos_pacienteId_idx" ON "documentos_emitidos"("pacienteId");

-- CreateIndex
CREATE INDEX "documentos_emitidos_modeloId_idx" ON "documentos_emitidos"("modeloId");

-- CreateIndex
CREATE INDEX "documentos_emitidos_tipoDocumentoId_idx" ON "documentos_emitidos"("tipoDocumentoId");

-- CreateIndex
CREATE INDEX "documentos_emitidos_profissionalId_idx" ON "documentos_emitidos"("profissionalId");

-- CreateIndex
CREATE INDEX "documentos_emitidos_status_idx" ON "documentos_emitidos"("status");

-- CreateIndex
CREATE INDEX "documentos_emitidos_createdAt_idx" ON "documentos_emitidos"("createdAt");

-- CreateIndex
CREATE INDEX "documentos_emitidos_areaSistema_idx" ON "documentos_emitidos"("areaSistema");

-- CreateIndex
CREATE INDEX "documentos_emitidos_areaSistema_pacienteId_idx" ON "documentos_emitidos"("areaSistema", "pacienteId");

-- CreateIndex
CREATE INDEX "documentos_emitidos_areaSistema_createdAt_idx" ON "documentos_emitidos"("areaSistema", "createdAt");

-- CreateIndex
CREATE INDEX "anamneses_odontologicas_areaSistema_idx" ON "anamneses_odontologicas"("areaSistema");

-- CreateIndex
CREATE INDEX "anamneses_odontologicas_pacienteId_idx" ON "anamneses_odontologicas"("pacienteId");

-- CreateIndex
CREATE INDEX "anamneses_odontologicas_status_idx" ON "anamneses_odontologicas"("status");

-- CreateIndex
CREATE INDEX "anamneses_odontologicas_areaSistema_pacienteId_status_idx" ON "anamneses_odontologicas"("areaSistema", "pacienteId", "status");

-- CreateIndex
CREATE INDEX "anamneses_odontologicas_profissionalId_idx" ON "anamneses_odontologicas"("profissionalId");

-- CreateIndex
CREATE INDEX "anamnese_odontologica_versoes_areaSistema_idx" ON "anamnese_odontologica_versoes"("areaSistema");

-- CreateIndex
CREATE INDEX "anamnese_odontologica_versoes_anamneseId_createdAt_idx" ON "anamnese_odontologica_versoes"("anamneseId", "createdAt");

-- CreateIndex
CREATE INDEX "anamnese_odontologica_versoes_reabertaPorId_idx" ON "anamnese_odontologica_versoes"("reabertaPorId");

-- CreateIndex
CREATE UNIQUE INDEX "anamnese_odontologica_versoes_anamneseId_numero_key" ON "anamnese_odontologica_versoes"("anamneseId", "numero");

-- CreateIndex
CREATE INDEX "prontuarios_odontologicos_areaSistema_idx" ON "prontuarios_odontologicos"("areaSistema");

-- CreateIndex
CREATE INDEX "prontuarios_odontologicos_areaSistema_status_idx" ON "prontuarios_odontologicos"("areaSistema", "status");

-- CreateIndex
CREATE INDEX "prontuarios_odontologicos_profissionalResponsavelId_idx" ON "prontuarios_odontologicos"("profissionalResponsavelId");

-- CreateIndex
CREATE UNIQUE INDEX "prontuarios_odontologicos_pacienteId_areaSistema_key" ON "prontuarios_odontologicos"("pacienteId", "areaSistema");

-- CreateIndex
CREATE INDEX "odontogramas_areaSistema_idx" ON "odontogramas"("areaSistema");

-- CreateIndex
CREATE INDEX "odontogramas_areaSistema_status_idx" ON "odontogramas"("areaSistema", "status");

-- CreateIndex
CREATE INDEX "odontogramas_prontuarioId_dataAvaliacao_idx" ON "odontogramas"("prontuarioId", "dataAvaliacao");

-- CreateIndex
CREATE INDEX "odontogramas_profissionalId_idx" ON "odontogramas"("profissionalId");

-- CreateIndex
CREATE UNIQUE INDEX "odontogramas_prontuarioId_versao_key" ON "odontogramas"("prontuarioId", "versao");

-- CreateIndex
CREATE INDEX "odontograma_dentes_areaSistema_idx" ON "odontograma_dentes"("areaSistema");

-- CreateIndex
CREATE INDEX "odontograma_dentes_areaSistema_numero_idx" ON "odontograma_dentes"("areaSistema", "numero");

-- CreateIndex
CREATE INDEX "odontograma_dentes_odontogramaId_tipoDente_idx" ON "odontograma_dentes"("odontogramaId", "tipoDente");

-- CreateIndex
CREATE UNIQUE INDEX "odontograma_dentes_odontogramaId_numero_key" ON "odontograma_dentes"("odontogramaId", "numero");

-- CreateIndex
CREATE INDEX "odontograma_faces_areaSistema_idx" ON "odontograma_faces"("areaSistema");

-- CreateIndex
CREATE INDEX "odontograma_faces_areaSistema_face_idx" ON "odontograma_faces"("areaSistema", "face");

-- CreateIndex
CREATE INDEX "odontograma_faces_denteId_idx" ON "odontograma_faces"("denteId");

-- CreateIndex
CREATE UNIQUE INDEX "odontograma_faces_denteId_face_key" ON "odontograma_faces"("denteId", "face");

-- CreateIndex
CREATE INDEX "odontograma_historicos_areaSistema_idx" ON "odontograma_historicos"("areaSistema");

-- CreateIndex
CREATE INDEX "odontograma_historicos_odontogramaId_createdAt_idx" ON "odontograma_historicos"("odontogramaId", "createdAt");

-- CreateIndex
CREATE INDEX "odontograma_historicos_denteId_idx" ON "odontograma_historicos"("denteId");

-- CreateIndex
CREATE INDEX "odontograma_historicos_faceId_idx" ON "odontograma_historicos"("faceId");

-- CreateIndex
CREATE INDEX "odontograma_historicos_usuarioId_idx" ON "odontograma_historicos"("usuarioId");

-- CreateIndex
CREATE INDEX "planos_tratamento_odontologicos_areaSistema_idx" ON "planos_tratamento_odontologicos"("areaSistema");

-- CreateIndex
CREATE INDEX "planos_tratamento_odontologicos_areaSistema_status_idx" ON "planos_tratamento_odontologicos"("areaSistema", "status");

-- CreateIndex
CREATE INDEX "planos_tratamento_odontologicos_prontuarioId_dataPlano_idx" ON "planos_tratamento_odontologicos"("prontuarioId", "dataPlano");

-- CreateIndex
CREATE INDEX "planos_tratamento_odontologicos_profissionalResponsavelId_idx" ON "planos_tratamento_odontologicos"("profissionalResponsavelId");

-- CreateIndex
CREATE INDEX "planos_tratamento_odontologicos_criadoPorId_idx" ON "planos_tratamento_odontologicos"("criadoPorId");

-- CreateIndex
CREATE INDEX "plano_tratamento_odontologico_itens_areaSistema_idx" ON "plano_tratamento_odontologico_itens"("areaSistema");

-- CreateIndex
CREATE INDEX "plano_tratamento_odontologico_itens_areaSistema_status_idx" ON "plano_tratamento_odontologico_itens"("areaSistema", "status");

-- CreateIndex
CREATE INDEX "plano_tratamento_odontologico_itens_planoId_etapa_ordem_idx" ON "plano_tratamento_odontologico_itens"("planoId", "etapa", "ordem");

-- CreateIndex
CREATE INDEX "plano_tratamento_odontologico_itens_procedimentoId_idx" ON "plano_tratamento_odontologico_itens"("procedimentoId");

-- CreateIndex
CREATE INDEX "plano_tratamento_odontologico_itens_odontogramaId_idx" ON "plano_tratamento_odontologico_itens"("odontogramaId");

-- CreateIndex
CREATE INDEX "plano_tratamento_odontologico_itens_denteId_idx" ON "plano_tratamento_odontologico_itens"("denteId");

-- CreateIndex
CREATE INDEX "plano_tratamento_odontologico_itens_faceId_idx" ON "plano_tratamento_odontologico_itens"("faceId");

-- CreateIndex
CREATE INDEX "plano_tratamento_odontologico_itens_prioridade_idx" ON "plano_tratamento_odontologico_itens"("prioridade");

-- CreateIndex
CREATE INDEX "plano_tratamento_odontologico_itens_statusFechamentoFinance_idx" ON "plano_tratamento_odontologico_itens"("statusFechamentoFinanceiro");

-- CreateIndex
CREATE INDEX "plano_tratamento_odontologico_itens_fechadoFinanceiroEm_idx" ON "plano_tratamento_odontologico_itens"("fechadoFinanceiroEm");

-- CreateIndex
CREATE INDEX "plano_tratamento_odontologico_itens_profissionalResponsavel_idx" ON "plano_tratamento_odontologico_itens"("profissionalResponsavelId");

-- CreateIndex
CREATE INDEX "producoes_profissionais_areaSistema_idx" ON "producoes_profissionais"("areaSistema");

-- CreateIndex
CREATE INDEX "producoes_profissionais_profissionalId_idx" ON "producoes_profissionais"("profissionalId");

-- CreateIndex
CREATE INDEX "producoes_profissionais_pacienteId_idx" ON "producoes_profissionais"("pacienteId");

-- CreateIndex
CREATE INDEX "producoes_profissionais_procedimentoId_idx" ON "producoes_profissionais"("procedimentoId");

-- CreateIndex
CREATE INDEX "producoes_profissionais_statusRepasse_idx" ON "producoes_profissionais"("statusRepasse");

-- CreateIndex
CREATE INDEX "producoes_profissionais_fechamentoRepasseId_idx" ON "producoes_profissionais"("fechamentoRepasseId");

-- CreateIndex
CREATE INDEX "producoes_profissionais_produzidoEm_idx" ON "producoes_profissionais"("produzidoEm");

-- CreateIndex
CREATE INDEX "producoes_profissionais_profissionalId_produzidoEm_idx" ON "producoes_profissionais"("profissionalId", "produzidoEm");

-- CreateIndex
CREATE INDEX "producoes_profissionais_areaSistema_produzidoEm_idx" ON "producoes_profissionais"("areaSistema", "produzidoEm");

-- CreateIndex
CREATE UNIQUE INDEX "producoes_profissionais_origem_origemRegistroId_key" ON "producoes_profissionais"("origem", "origemRegistroId");

-- CreateIndex
CREATE UNIQUE INDEX "fechamentos_repasse_profissionais_contaPagarId_key" ON "fechamentos_repasse_profissionais"("contaPagarId");

-- CreateIndex
CREATE INDEX "fechamentos_repasse_profissionais_profissionalId_idx" ON "fechamentos_repasse_profissionais"("profissionalId");

-- CreateIndex
CREATE INDEX "fechamentos_repasse_profissionais_status_idx" ON "fechamentos_repasse_profissionais"("status");

-- CreateIndex
CREATE INDEX "fechamentos_repasse_profissionais_periodoInicio_idx" ON "fechamentos_repasse_profissionais"("periodoInicio");

-- CreateIndex
CREATE INDEX "fechamentos_repasse_profissionais_periodoFim_idx" ON "fechamentos_repasse_profissionais"("periodoFim");

-- CreateIndex
CREATE INDEX "fechamentos_repasse_profissionais_fechadoEm_idx" ON "fechamentos_repasse_profissionais"("fechadoEm");

-- CreateIndex
CREATE INDEX "fechamentos_repasse_profissionais_liquidadoEm_idx" ON "fechamentos_repasse_profissionais"("liquidadoEm");

-- CreateIndex
CREATE UNIQUE INDEX "fechamentos_repasse_profissionais_profissionalId_numero_key" ON "fechamentos_repasse_profissionais"("profissionalId", "numero");

-- CreateIndex
CREATE INDEX "custos_profissionais_procedimentos_areaSistema_idx" ON "custos_profissionais_procedimentos"("areaSistema");

-- CreateIndex
CREATE INDEX "custos_profissionais_procedimentos_itemPlanoId_idx" ON "custos_profissionais_procedimentos"("itemPlanoId");

-- CreateIndex
CREATE INDEX "custos_profissionais_procedimentos_producaoId_idx" ON "custos_profissionais_procedimentos"("producaoId");

-- CreateIndex
CREATE INDEX "custos_profissionais_procedimentos_profissionalId_idx" ON "custos_profissionais_procedimentos"("profissionalId");

-- CreateIndex
CREATE INDEX "custos_profissionais_procedimentos_tipo_idx" ON "custos_profissionais_procedimentos"("tipo");

-- CreateIndex
CREATE INDEX "custos_profissionais_procedimentos_status_idx" ON "custos_profissionais_procedimentos"("status");

-- CreateIndex
CREATE INDEX "custos_profissionais_procedimentos_vencimento_idx" ON "custos_profissionais_procedimentos"("vencimento");

-- CreateIndex
CREATE UNIQUE INDEX "pedidos_compra_numero_key" ON "pedidos_compra"("numero");

-- CreateIndex
CREATE INDEX "pedidos_compra_areaSistema_status_idx" ON "pedidos_compra"("areaSistema", "status");

-- CreateIndex
CREATE INDEX "pedidos_compra_fornecedorId_idx" ON "pedidos_compra"("fornecedorId");

-- CreateIndex
CREATE INDEX "pedidos_compra_dataPedido_idx" ON "pedidos_compra"("dataPedido");

-- CreateIndex
CREATE INDEX "pedidos_compra_itens_produtoId_idx" ON "pedidos_compra_itens"("produtoId");

-- CreateIndex
CREATE UNIQUE INDEX "pedidos_compra_itens_pedidoCompraId_produtoId_key" ON "pedidos_compra_itens"("pedidoCompraId", "produtoId");

-- CreateIndex
CREATE INDEX "recebimentos_compra_areaSistema_recebidoEm_idx" ON "recebimentos_compra"("areaSistema", "recebidoEm");

-- CreateIndex
CREATE INDEX "recebimentos_compra_estornadoPorId_idx" ON "recebimentos_compra"("estornadoPorId");

-- CreateIndex
CREATE UNIQUE INDEX "recebimentos_compra_pedidoCompraId_chaveIdempotencia_key" ON "recebimentos_compra"("pedidoCompraId", "chaveIdempotencia");

-- CreateIndex
CREATE UNIQUE INDEX "recebimentos_compra_itens_movimentacaoEstoqueId_key" ON "recebimentos_compra_itens"("movimentacaoEstoqueId");

-- CreateIndex
CREATE UNIQUE INDEX "recebimentos_compra_itens_movimentacaoEstornoId_key" ON "recebimentos_compra_itens"("movimentacaoEstornoId");

-- CreateIndex
CREATE INDEX "recebimentos_compra_itens_recebimentoCompraId_idx" ON "recebimentos_compra_itens"("recebimentoCompraId");

-- CreateIndex
CREATE INDEX "recebimentos_compra_itens_pedidoCompraItemId_idx" ON "recebimentos_compra_itens"("pedidoCompraItemId");

-- CreateIndex
CREATE INDEX "produto_estoque_areaSistema_idx" ON "produto_estoque"("areaSistema");

-- CreateIndex
CREATE INDEX "produto_estoque_produtoId_idx" ON "produto_estoque"("produtoId");

-- CreateIndex
CREATE UNIQUE INDEX "produto_estoque_produtoId_areaSistema_key" ON "produto_estoque"("produtoId", "areaSistema");

-- CreateIndex
CREATE INDEX "movimentacoes_estoque_produtoId_idx" ON "movimentacoes_estoque"("produtoId");

-- CreateIndex
CREATE INDEX "movimentacoes_estoque_areaSistema_idx" ON "movimentacoes_estoque"("areaSistema");

-- CreateIndex
CREATE INDEX "movimentacoes_estoque_tipoMovimentacao_idx" ON "movimentacoes_estoque"("tipoMovimentacao");

-- CreateIndex
CREATE INDEX "movimentacoes_estoque_createdAt_idx" ON "movimentacoes_estoque"("createdAt");

-- CreateIndex
CREATE INDEX "movimentacoes_estoque_produtoId_areaSistema_createdAt_idx" ON "movimentacoes_estoque"("produtoId", "areaSistema", "createdAt");

-- CreateIndex
CREATE INDEX "produto_lote_produtoId_idx" ON "produto_lote"("produtoId");

-- CreateIndex
CREATE INDEX "produto_lote_produtoId_areaSistema_ativo_dataValidade_idx" ON "produto_lote"("produtoId", "areaSistema", "ativo", "dataValidade");

-- CreateIndex
CREATE INDEX "produto_lote_produtoId_areaSistema_saldoAtual_idx" ON "produto_lote"("produtoId", "areaSistema", "saldoAtual");

-- CreateIndex
CREATE UNIQUE INDEX "produto_lote_produtoId_areaSistema_numeroLote_key" ON "produto_lote"("produtoId", "areaSistema", "numeroLote");

-- CreateIndex
CREATE INDEX "movimentacao_estoque_lote_movimentacaoEstoqueId_idx" ON "movimentacao_estoque_lote"("movimentacaoEstoqueId");

-- CreateIndex
CREATE INDEX "movimentacao_estoque_lote_produtoLoteId_idx" ON "movimentacao_estoque_lote"("produtoLoteId");

-- CreateIndex
CREATE INDEX "movimentacao_estoque_lote_areaSistema_idx" ON "movimentacao_estoque_lote"("areaSistema");

-- CreateIndex
CREATE UNIQUE INDEX "movimentacao_estoque_lote_movimentacaoEstoqueId_produtoLote_key" ON "movimentacao_estoque_lote"("movimentacaoEstoqueId", "produtoLoteId");

-- CreateIndex
CREATE INDEX "procedimento_insumo_procedimentoId_idx" ON "procedimento_insumo"("procedimentoId");

-- CreateIndex
CREATE INDEX "procedimento_insumo_produtoId_idx" ON "procedimento_insumo"("produtoId");

-- CreateIndex
CREATE INDEX "procedimento_insumo_procedimentoId_areaSistema_idx" ON "procedimento_insumo"("procedimentoId", "areaSistema");

-- CreateIndex
CREATE INDEX "procedimento_insumo_produtoId_areaSistema_idx" ON "procedimento_insumo"("produtoId", "areaSistema");

-- CreateIndex
CREATE UNIQUE INDEX "procedimento_insumo_procedimentoId_produtoId_areaSistema_key" ON "procedimento_insumo"("procedimentoId", "produtoId", "areaSistema");

-- CreateIndex
CREATE INDEX "consumo_estoque_procedimento_procedimentoId_idx" ON "consumo_estoque_procedimento"("procedimentoId");

-- CreateIndex
CREATE INDEX "consumo_estoque_procedimento_procedimentoId_areaSistema_idx" ON "consumo_estoque_procedimento"("procedimentoId", "areaSistema");

-- CreateIndex
CREATE UNIQUE INDEX "consumo_estoque_procedimento_areaSistema_origemTipo_origemR_key" ON "consumo_estoque_procedimento"("areaSistema", "origemTipo", "origemRegistroId");

-- CreateIndex
CREATE INDEX "consumo_estoque_procedimento_movimentacao_consumoEstoquePro_idx" ON "consumo_estoque_procedimento_movimentacao"("consumoEstoqueProcedimentoId");

-- CreateIndex
CREATE INDEX "consumo_estoque_procedimento_movimentacao_areaSistema_idx" ON "consumo_estoque_procedimento_movimentacao"("areaSistema");

-- CreateIndex
CREATE UNIQUE INDEX "consumo_estoque_procedimento_movimentacao_movimentacaoEstoq_key" ON "consumo_estoque_procedimento_movimentacao"("movimentacaoEstoqueId");

-- CreateIndex
CREATE UNIQUE INDEX "MarketingCampanha_metaId_key" ON "MarketingCampanha"("metaId");

-- CreateIndex
CREATE INDEX "MarketingCampanha_integracaoId_idx" ON "MarketingCampanha"("integracaoId");

-- CreateIndex
CREATE INDEX "MarketingCampanha_status_idx" ON "MarketingCampanha"("status");

-- CreateIndex
CREATE INDEX "MarketingCampanha_objetivo_idx" ON "MarketingCampanha"("objetivo");

-- CreateIndex
CREATE UNIQUE INDEX "MarketingConjuntoAnuncio_metaId_key" ON "MarketingConjuntoAnuncio"("metaId");

-- CreateIndex
CREATE INDEX "MarketingConjuntoAnuncio_integracaoId_idx" ON "MarketingConjuntoAnuncio"("integracaoId");

-- CreateIndex
CREATE INDEX "MarketingConjuntoAnuncio_campanhaId_idx" ON "MarketingConjuntoAnuncio"("campanhaId");

-- CreateIndex
CREATE INDEX "MarketingConjuntoAnuncio_status_idx" ON "MarketingConjuntoAnuncio"("status");

-- CreateIndex
CREATE UNIQUE INDEX "MarketingCriativo_metaId_key" ON "MarketingCriativo"("metaId");

-- CreateIndex
CREATE INDEX "MarketingCriativo_integracaoId_idx" ON "MarketingCriativo"("integracaoId");

-- CreateIndex
CREATE INDEX "MarketingCriativo_videoMetaId_idx" ON "MarketingCriativo"("videoMetaId");

-- CreateIndex
CREATE UNIQUE INDEX "MarketingAnuncio_metaId_key" ON "MarketingAnuncio"("metaId");

-- CreateIndex
CREATE INDEX "MarketingAnuncio_integracaoId_idx" ON "MarketingAnuncio"("integracaoId");

-- CreateIndex
CREATE INDEX "MarketingAnuncio_campanhaId_idx" ON "MarketingAnuncio"("campanhaId");

-- CreateIndex
CREATE INDEX "MarketingAnuncio_conjuntoId_idx" ON "MarketingAnuncio"("conjuntoId");

-- CreateIndex
CREATE INDEX "MarketingAnuncio_criativoId_idx" ON "MarketingAnuncio"("criativoId");

-- CreateIndex
CREATE INDEX "MarketingAnuncio_status_idx" ON "MarketingAnuncio"("status");

-- CreateIndex
CREATE UNIQUE INDEX "MarketingInsight_chaveUnica_key" ON "MarketingInsight"("chaveUnica");

-- CreateIndex
CREATE INDEX "MarketingInsight_integracaoId_idx" ON "MarketingInsight"("integracaoId");

-- CreateIndex
CREATE INDEX "MarketingInsight_nivel_idx" ON "MarketingInsight"("nivel");

-- CreateIndex
CREATE INDEX "MarketingInsight_objetoMetaId_idx" ON "MarketingInsight"("objetoMetaId");

-- CreateIndex
CREATE INDEX "MarketingInsight_data_idx" ON "MarketingInsight"("data");

-- CreateIndex
CREATE INDEX "MarketingInsight_data_hora_idx" ON "MarketingInsight"("data", "hora");

-- CreateIndex
CREATE UNIQUE INDEX "MarketingLead_metaLeadId_key" ON "MarketingLead"("metaLeadId");

-- CreateIndex
CREATE INDEX "MarketingLead_integracaoId_idx" ON "MarketingLead"("integracaoId");

-- CreateIndex
CREATE INDEX "MarketingLead_pacienteId_idx" ON "MarketingLead"("pacienteId");

-- CreateIndex
CREATE INDEX "MarketingLead_agendamentoId_idx" ON "MarketingLead"("agendamentoId");

-- CreateIndex
CREATE INDEX "MarketingLead_campanhaMetaId_idx" ON "MarketingLead"("campanhaMetaId");

-- CreateIndex
CREATE INDEX "MarketingLead_anuncioMetaId_idx" ON "MarketingLead"("anuncioMetaId");

-- CreateIndex
CREATE INDEX "MarketingLead_status_idx" ON "MarketingLead"("status");

-- CreateIndex
CREATE INDEX "MarketingLead_capturadoEm_idx" ON "MarketingLead"("capturadoEm");

-- CreateIndex
CREATE INDEX "MarketingSincronizacao_integracaoId_idx" ON "MarketingSincronizacao"("integracaoId");

-- CreateIndex
CREATE INDEX "MarketingSincronizacao_tipo_idx" ON "MarketingSincronizacao"("tipo");

-- CreateIndex
CREATE INDEX "MarketingSincronizacao_status_idx" ON "MarketingSincronizacao"("status");

-- CreateIndex
CREATE INDEX "MarketingSincronizacao_iniciadoEm_idx" ON "MarketingSincronizacao"("iniciadoEm");

-- AddForeignKey
ALTER TABLE "Paciente" ADD CONSTRAINT "Paciente_origemPacienteId_fkey" FOREIGN KEY ("origemPacienteId") REFERENCES "origens_pacientes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Paciente" ADD CONSTRAINT "Paciente_responsavelAtendimentoId_fkey" FOREIGN KEY ("responsavelAtendimentoId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paciente_areas" ADD CONSTRAINT "paciente_areas_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Anamnese" ADD CONSTRAINT "Anamnese_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnamneseFoto" ADD CONSTRAINT "AnamneseFoto_anamneseId_fkey" FOREIGN KEY ("anamneseId") REFERENCES "Anamnese"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EvolucaoClinica" ADD CONSTRAINT "EvolucaoClinica_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EvolucaoClinica" ADD CONSTRAINT "EvolucaoClinica_procedimentoId_fkey" FOREIGN KEY ("procedimentoId") REFERENCES "procedimentos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FotoPaciente" ADD CONSTRAINT "FotoPaciente_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Orcamento" ADD CONSTRAINT "Orcamento_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrcamentoItem" ADD CONSTRAINT "OrcamentoItem_orcamentoId_fkey" FOREIGN KEY ("orcamentoId") REFERENCES "Orcamento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrcamentoPontoAplicacao" ADD CONSTRAINT "OrcamentoPontoAplicacao_orcamentoId_fkey" FOREIGN KEY ("orcamentoId") REFERENCES "Orcamento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContaReceber" ADD CONSTRAINT "ContaReceber_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContaReceber" ADD CONSTRAINT "ContaReceber_orcamentoId_fkey" FOREIGN KEY ("orcamentoId") REFERENCES "Orcamento"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContaReceber" ADD CONSTRAINT "ContaReceber_planoTratamentoOdontologicoItemId_fkey" FOREIGN KEY ("planoTratamentoOdontologicoItemId") REFERENCES "plano_tratamento_odontologico_itens"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ParcelaReceber" ADD CONSTRAINT "ParcelaReceber_contaReceberId_fkey" FOREIGN KEY ("contaReceberId") REFERENCES "ContaReceber"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PagamentoReceber" ADD CONSTRAINT "PagamentoReceber_contaReceberId_fkey" FOREIGN KEY ("contaReceberId") REFERENCES "ContaReceber"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PagamentoReceber" ADD CONSTRAINT "PagamentoReceber_parcelaId_fkey" FOREIGN KEY ("parcelaId") REFERENCES "ParcelaReceber"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recibos_pagamento" ADD CONSTRAINT "recibos_pagamento_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recibos_pagamento" ADD CONSTRAINT "recibos_pagamento_pagamentoReceberId_fkey" FOREIGN KEY ("pagamentoReceberId") REFERENCES "PagamentoReceber"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recibos_pagamento" ADD CONSTRAINT "recibos_pagamento_documentoEmitidoId_fkey" FOREIGN KEY ("documentoEmitidoId") REFERENCES "documentos_emitidos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recibos_pagamento" ADD CONSTRAINT "recibos_pagamento_criadoPorId_fkey" FOREIGN KEY ("criadoPorId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recibos_pagamento" ADD CONSTRAINT "recibos_pagamento_canceladoPorId_fkey" FOREIGN KEY ("canceladoPorId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Agendamento" ADD CONSTRAINT "Agendamento_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Agendamento" ADD CONSTRAINT "Agendamento_profissionalId_fkey" FOREIGN KEY ("profissionalId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BloqueioAgenda" ADD CONSTRAINT "BloqueioAgenda_profissionalId_fkey" FOREIGN KEY ("profissionalId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CategoriaFinanceira" ADD CONSTRAINT "CategoriaFinanceira_categoriaPaiId_fkey" FOREIGN KEY ("categoriaPaiId") REFERENCES "CategoriaFinanceira"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContaPagar" ADD CONSTRAINT "ContaPagar_categoriaId_fkey" FOREIGN KEY ("categoriaId") REFERENCES "CategoriaFinanceira"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContaPagar" ADD CONSTRAINT "ContaPagar_fornecedorId_fkey" FOREIGN KEY ("fornecedorId") REFERENCES "Fornecedor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContaPagar" ADD CONSTRAINT "ContaPagar_pedidoCompraId_fkey" FOREIGN KEY ("pedidoCompraId") REFERENCES "pedidos_compra"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContaPagar" ADD CONSTRAINT "ContaPagar_recebimentoCompraId_fkey" FOREIGN KEY ("recebimentoCompraId") REFERENCES "recebimentos_compra"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ParcelaPagar" ADD CONSTRAINT "ParcelaPagar_contaPagarId_fkey" FOREIGN KEY ("contaPagarId") REFERENCES "ContaPagar"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PagamentoPagar" ADD CONSTRAINT "PagamentoPagar_contaPagarId_fkey" FOREIGN KEY ("contaPagarId") REFERENCES "ContaPagar"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PagamentoPagar" ADD CONSTRAINT "PagamentoPagar_parcelaId_fkey" FOREIGN KEY ("parcelaId") REFERENCES "ParcelaPagar"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PagamentoPagar" ADD CONSTRAINT "PagamentoPagar_registradoPorId_fkey" FOREIGN KEY ("registradoPorId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PagamentoPagar" ADD CONSTRAINT "PagamentoPagar_estornadoPorId_fkey" FOREIGN KEY ("estornadoPorId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "produtos" ADD CONSTRAINT "produtos_categoriaId_fkey" FOREIGN KEY ("categoriaId") REFERENCES "categorias_produtos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "produtos" ADD CONSTRAINT "produtos_marcaId_fkey" FOREIGN KEY ("marcaId") REFERENCES "marcas_produtos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "produtos" ADD CONSTRAINT "produtos_fornecedorId_fkey" FOREIGN KEY ("fornecedorId") REFERENCES "Fornecedor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "produtos" ADD CONSTRAINT "produtos_unidadeMedidaId_fkey" FOREIGN KEY ("unidadeMedidaId") REFERENCES "unidades_medida"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescricoes_odontologicas" ADD CONSTRAINT "prescricoes_odontologicas_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescricoes_odontologicas" ADD CONSTRAINT "prescricoes_odontologicas_profissionalId_fkey" FOREIGN KEY ("profissionalId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescricoes_odontologicas" ADD CONSTRAINT "prescricoes_odontologicas_documentoEmitidoId_fkey" FOREIGN KEY ("documentoEmitidoId") REFERENCES "documentos_emitidos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescricoes_odontologicas_itens" ADD CONSTRAINT "prescricoes_odontologicas_itens_prescricaoId_fkey" FOREIGN KEY ("prescricaoId") REFERENCES "prescricoes_odontologicas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescricoes_odontologicas_itens" ADD CONSTRAINT "prescricoes_odontologicas_itens_medicamentoCatalogoId_fkey" FOREIGN KEY ("medicamentoCatalogoId") REFERENCES "medicamentos_catalogo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "modelos_documentos" ADD CONSTRAINT "modelos_documentos_tipoDocumentoId_fkey" FOREIGN KEY ("tipoDocumentoId") REFERENCES "tipos_documentos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "modelos_documentos" ADD CONSTRAINT "modelos_documentos_criadoPorId_fkey" FOREIGN KEY ("criadoPorId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "modelos_documentos_versoes" ADD CONSTRAINT "modelos_documentos_versoes_modeloId_fkey" FOREIGN KEY ("modeloId") REFERENCES "modelos_documentos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "modelos_documentos_versoes" ADD CONSTRAINT "modelos_documentos_versoes_criadoPorId_fkey" FOREIGN KEY ("criadoPorId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documentos_emitidos" ADD CONSTRAINT "documentos_emitidos_modeloId_fkey" FOREIGN KEY ("modeloId") REFERENCES "modelos_documentos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documentos_emitidos" ADD CONSTRAINT "documentos_emitidos_tipoDocumentoId_fkey" FOREIGN KEY ("tipoDocumentoId") REFERENCES "tipos_documentos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documentos_emitidos" ADD CONSTRAINT "documentos_emitidos_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documentos_emitidos" ADD CONSTRAINT "documentos_emitidos_profissionalId_fkey" FOREIGN KEY ("profissionalId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "anamneses_odontologicas" ADD CONSTRAINT "anamneses_odontologicas_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "anamnese_odontologica_versoes" ADD CONSTRAINT "anamnese_odontologica_versoes_anamneseId_fkey" FOREIGN KEY ("anamneseId") REFERENCES "anamneses_odontologicas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prontuarios_odontologicos" ADD CONSTRAINT "prontuarios_odontologicos_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prontuarios_odontologicos" ADD CONSTRAINT "prontuarios_odontologicos_profissionalResponsavelId_fkey" FOREIGN KEY ("profissionalResponsavelId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "odontogramas" ADD CONSTRAINT "odontogramas_prontuarioId_fkey" FOREIGN KEY ("prontuarioId") REFERENCES "prontuarios_odontologicos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "odontogramas" ADD CONSTRAINT "odontogramas_profissionalId_fkey" FOREIGN KEY ("profissionalId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "odontograma_dentes" ADD CONSTRAINT "odontograma_dentes_odontogramaId_fkey" FOREIGN KEY ("odontogramaId") REFERENCES "odontogramas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "odontograma_faces" ADD CONSTRAINT "odontograma_faces_denteId_fkey" FOREIGN KEY ("denteId") REFERENCES "odontograma_dentes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "odontograma_historicos" ADD CONSTRAINT "odontograma_historicos_odontogramaId_fkey" FOREIGN KEY ("odontogramaId") REFERENCES "odontogramas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "odontograma_historicos" ADD CONSTRAINT "odontograma_historicos_denteId_fkey" FOREIGN KEY ("denteId") REFERENCES "odontograma_dentes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "odontograma_historicos" ADD CONSTRAINT "odontograma_historicos_faceId_fkey" FOREIGN KEY ("faceId") REFERENCES "odontograma_faces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "odontograma_historicos" ADD CONSTRAINT "odontograma_historicos_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "planos_tratamento_odontologicos" ADD CONSTRAINT "planos_tratamento_odontologicos_prontuarioId_fkey" FOREIGN KEY ("prontuarioId") REFERENCES "prontuarios_odontologicos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "planos_tratamento_odontologicos" ADD CONSTRAINT "planos_tratamento_odontologicos_profissionalResponsavelId_fkey" FOREIGN KEY ("profissionalResponsavelId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "planos_tratamento_odontologicos" ADD CONSTRAINT "planos_tratamento_odontologicos_criadoPorId_fkey" FOREIGN KEY ("criadoPorId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plano_tratamento_odontologico_itens" ADD CONSTRAINT "plano_tratamento_odontologico_itens_planoId_fkey" FOREIGN KEY ("planoId") REFERENCES "planos_tratamento_odontologicos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plano_tratamento_odontologico_itens" ADD CONSTRAINT "plano_tratamento_odontologico_itens_procedimentoId_fkey" FOREIGN KEY ("procedimentoId") REFERENCES "procedimentos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plano_tratamento_odontologico_itens" ADD CONSTRAINT "plano_tratamento_odontologico_itens_odontogramaId_fkey" FOREIGN KEY ("odontogramaId") REFERENCES "odontogramas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plano_tratamento_odontologico_itens" ADD CONSTRAINT "plano_tratamento_odontologico_itens_denteId_fkey" FOREIGN KEY ("denteId") REFERENCES "odontograma_dentes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plano_tratamento_odontologico_itens" ADD CONSTRAINT "plano_tratamento_odontologico_itens_faceId_fkey" FOREIGN KEY ("faceId") REFERENCES "odontograma_faces"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "producoes_profissionais" ADD CONSTRAINT "producoes_profissionais_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "producoes_profissionais" ADD CONSTRAINT "producoes_profissionais_profissionalId_fkey" FOREIGN KEY ("profissionalId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "producoes_profissionais" ADD CONSTRAINT "producoes_profissionais_procedimentoId_fkey" FOREIGN KEY ("procedimentoId") REFERENCES "procedimentos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "producoes_profissionais" ADD CONSTRAINT "producoes_profissionais_contaReceberId_fkey" FOREIGN KEY ("contaReceberId") REFERENCES "ContaReceber"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "producoes_profissionais" ADD CONSTRAINT "producoes_profissionais_fechamentoRepasseId_fkey" FOREIGN KEY ("fechamentoRepasseId") REFERENCES "fechamentos_repasse_profissionais"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fechamentos_repasse_profissionais" ADD CONSTRAINT "fechamentos_repasse_profissionais_profissionalId_fkey" FOREIGN KEY ("profissionalId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fechamentos_repasse_profissionais" ADD CONSTRAINT "fechamentos_repasse_profissionais_contaPagarId_fkey" FOREIGN KEY ("contaPagarId") REFERENCES "ContaPagar"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "custos_profissionais_procedimentos" ADD CONSTRAINT "custos_profissionais_procedimentos_itemPlanoId_fkey" FOREIGN KEY ("itemPlanoId") REFERENCES "plano_tratamento_odontologico_itens"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "custos_profissionais_procedimentos" ADD CONSTRAINT "custos_profissionais_procedimentos_producaoId_fkey" FOREIGN KEY ("producaoId") REFERENCES "producoes_profissionais"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pedidos_compra" ADD CONSTRAINT "pedidos_compra_fornecedorId_fkey" FOREIGN KEY ("fornecedorId") REFERENCES "Fornecedor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pedidos_compra" ADD CONSTRAINT "pedidos_compra_criadoPorId_fkey" FOREIGN KEY ("criadoPorId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pedidos_compra" ADD CONSTRAINT "pedidos_compra_aprovadoPorId_fkey" FOREIGN KEY ("aprovadoPorId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pedidos_compra_itens" ADD CONSTRAINT "pedidos_compra_itens_pedidoCompraId_fkey" FOREIGN KEY ("pedidoCompraId") REFERENCES "pedidos_compra"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pedidos_compra_itens" ADD CONSTRAINT "pedidos_compra_itens_produtoId_fkey" FOREIGN KEY ("produtoId") REFERENCES "produtos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recebimentos_compra" ADD CONSTRAINT "recebimentos_compra_pedidoCompraId_fkey" FOREIGN KEY ("pedidoCompraId") REFERENCES "pedidos_compra"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recebimentos_compra" ADD CONSTRAINT "recebimentos_compra_criadoPorId_fkey" FOREIGN KEY ("criadoPorId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recebimentos_compra" ADD CONSTRAINT "recebimentos_compra_estornadoPorId_fkey" FOREIGN KEY ("estornadoPorId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recebimentos_compra_itens" ADD CONSTRAINT "recebimentos_compra_itens_recebimentoCompraId_fkey" FOREIGN KEY ("recebimentoCompraId") REFERENCES "recebimentos_compra"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recebimentos_compra_itens" ADD CONSTRAINT "recebimentos_compra_itens_pedidoCompraItemId_fkey" FOREIGN KEY ("pedidoCompraItemId") REFERENCES "pedidos_compra_itens"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recebimentos_compra_itens" ADD CONSTRAINT "recebimentos_compra_itens_movimentacaoEstoqueId_fkey" FOREIGN KEY ("movimentacaoEstoqueId") REFERENCES "movimentacoes_estoque"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recebimentos_compra_itens" ADD CONSTRAINT "recebimentos_compra_itens_movimentacaoEstornoId_fkey" FOREIGN KEY ("movimentacaoEstornoId") REFERENCES "movimentacoes_estoque"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "produto_estoque" ADD CONSTRAINT "produto_estoque_produtoId_fkey" FOREIGN KEY ("produtoId") REFERENCES "produtos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimentacoes_estoque" ADD CONSTRAINT "movimentacoes_estoque_produtoId_fkey" FOREIGN KEY ("produtoId") REFERENCES "produtos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "produto_lote" ADD CONSTRAINT "produto_lote_produtoId_fkey" FOREIGN KEY ("produtoId") REFERENCES "produtos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimentacao_estoque_lote" ADD CONSTRAINT "movimentacao_estoque_lote_movimentacaoEstoqueId_fkey" FOREIGN KEY ("movimentacaoEstoqueId") REFERENCES "movimentacoes_estoque"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimentacao_estoque_lote" ADD CONSTRAINT "movimentacao_estoque_lote_produtoLoteId_fkey" FOREIGN KEY ("produtoLoteId") REFERENCES "produto_lote"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "procedimento_insumo" ADD CONSTRAINT "procedimento_insumo_procedimentoId_fkey" FOREIGN KEY ("procedimentoId") REFERENCES "procedimentos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "procedimento_insumo" ADD CONSTRAINT "procedimento_insumo_produtoId_fkey" FOREIGN KEY ("produtoId") REFERENCES "produtos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consumo_estoque_procedimento" ADD CONSTRAINT "consumo_estoque_procedimento_procedimentoId_fkey" FOREIGN KEY ("procedimentoId") REFERENCES "procedimentos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consumo_estoque_procedimento_movimentacao" ADD CONSTRAINT "consumo_estoque_procedimento_movimentacao_consumoEstoquePr_fkey" FOREIGN KEY ("consumoEstoqueProcedimentoId") REFERENCES "consumo_estoque_procedimento"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consumo_estoque_procedimento_movimentacao" ADD CONSTRAINT "consumo_estoque_procedimento_movimentacao_movimentacaoEsto_fkey" FOREIGN KEY ("movimentacaoEstoqueId") REFERENCES "movimentacoes_estoque"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketingCampanha" ADD CONSTRAINT "MarketingCampanha_integracaoId_fkey" FOREIGN KEY ("integracaoId") REFERENCES "MarketingMetaIntegracao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketingConjuntoAnuncio" ADD CONSTRAINT "MarketingConjuntoAnuncio_integracaoId_fkey" FOREIGN KEY ("integracaoId") REFERENCES "MarketingMetaIntegracao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketingConjuntoAnuncio" ADD CONSTRAINT "MarketingConjuntoAnuncio_campanhaId_fkey" FOREIGN KEY ("campanhaId") REFERENCES "MarketingCampanha"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketingCriativo" ADD CONSTRAINT "MarketingCriativo_integracaoId_fkey" FOREIGN KEY ("integracaoId") REFERENCES "MarketingMetaIntegracao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketingAnuncio" ADD CONSTRAINT "MarketingAnuncio_integracaoId_fkey" FOREIGN KEY ("integracaoId") REFERENCES "MarketingMetaIntegracao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketingAnuncio" ADD CONSTRAINT "MarketingAnuncio_campanhaId_fkey" FOREIGN KEY ("campanhaId") REFERENCES "MarketingCampanha"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketingAnuncio" ADD CONSTRAINT "MarketingAnuncio_conjuntoId_fkey" FOREIGN KEY ("conjuntoId") REFERENCES "MarketingConjuntoAnuncio"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketingAnuncio" ADD CONSTRAINT "MarketingAnuncio_criativoId_fkey" FOREIGN KEY ("criativoId") REFERENCES "MarketingCriativo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketingInsight" ADD CONSTRAINT "MarketingInsight_integracaoId_fkey" FOREIGN KEY ("integracaoId") REFERENCES "MarketingMetaIntegracao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketingLead" ADD CONSTRAINT "MarketingLead_integracaoId_fkey" FOREIGN KEY ("integracaoId") REFERENCES "MarketingMetaIntegracao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketingSincronizacao" ADD CONSTRAINT "MarketingSincronizacao_integracaoId_fkey" FOREIGN KEY ("integracaoId") REFERENCES "MarketingMetaIntegracao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

