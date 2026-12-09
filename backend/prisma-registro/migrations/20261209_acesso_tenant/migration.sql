-- Modelo de acesso da clínica: assinatura ou vitalício.
-- VITALICIO nunca expira; ASSINATURA vale só dentro do período
-- (assinaturaInicio <= agora <= assinaturaFim). Clínicas existentes
-- nascem VITALICIO (preserva o comportamento anterior: ativas até
-- suspensão manual). A regra de bloqueio vive em
-- backend/src/lib/acesso-tenant.js.

-- CreateEnum
CREATE TYPE "ModeloAcesso" AS ENUM ('ASSINATURA', 'VITALICIO');

-- AlterTable
ALTER TABLE "Tenant" ADD COLUMN "modeloAcesso" "ModeloAcesso" NOT NULL DEFAULT 'VITALICIO',
ADD COLUMN "assinaturaInicio" TIMESTAMP(3),
ADD COLUMN "assinaturaFim" TIMESTAMP(3);
