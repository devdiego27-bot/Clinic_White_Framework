// Autenticação do painel do Diego (super-admin do framework).
// JWT próprio, sem relação com o login das clínicas:
// issuer/audience "clinic-framework-painel" e segredo PAINEL_JWT_SECRET
// (quando ausente, usa JWT_SECRET — nunca o mesmo token de clínica, porque
// issuer e audience diferem).

import jwt from "jsonwebtoken";

function obterSegredoPainel() {
  return String(
    process.env.PAINEL_JWT_SECRET || process.env.JWT_SECRET || "",
  ).trim();
}

export function assinarTokenPainel(usuarioPainel) {
  const segredo = obterSegredoPainel();

  if (!segredo || segredo.length < 32) {
    throw new Error(
      "PAINEL_JWT_SECRET (ou JWT_SECRET) com ao menos 32 caracteres é obrigatório.",
    );
  }

  return jwt.sign(
    { sub: usuarioPainel.id, email: usuarioPainel.email },
    segredo,
    {
      issuer: "clinic-framework-painel",
      audience: "clinic-framework-painel",
      expiresIn: "8h",
    },
  );
}

export function autenticarPainel(request, response, next) {
  try {
    const cabecalho = request.headers.authorization;

    if (!cabecalho) {
      return response.status(401).json({
        erro: "Token de autenticação não informado.",
      });
    }

    const [tipo, token] = cabecalho.trim().split(/\s+/);

    if (tipo?.toLowerCase() !== "bearer" || !token) {
      return response.status(401).json({
        erro: "Token de autenticação inválido.",
      });
    }

    let payload;

    try {
      payload = jwt.verify(token, obterSegredoPainel(), {
        issuer: "clinic-framework-painel",
        audience: "clinic-framework-painel",
      });
    } catch {
      return response.status(401).json({
        erro: "Sua sessão expirou ou o token é inválido.",
      });
    }

    if (typeof payload !== "object" || !payload.sub) {
      return response.status(401).json({
        erro: "Token de autenticação inválido.",
      });
    }

    request.usuarioPainel = {
      id: String(payload.sub),
      email: payload.email,
    };

    return next();
  } catch (error) {
    console.error("Erro na autenticação do painel:", error);

    return response.status(500).json({
      erro: "Não foi possível validar a autenticação.",
    });
  }
}
