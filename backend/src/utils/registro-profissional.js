// Registro profissional para documentos (varredura 9): formato único
// "CRO-GO 12345" / "CRBM-GO 6789" a partir do cadastro do profissional
// ESCOLHIDO. Sem conselho/número cadastrados, devolve "" para o
// documento omitir a linha — nunca "Não informado" disfarçando dado
// que existe em outro profissional (logado/responsável errado).

function textoLimpo(valor) {
  return String(valor ?? "").trim();
}

export function montarRegistroProfissional(profissional) {
  const conselho = textoLimpo(profissional?.conselhoProfissional);
  const numero = textoLimpo(profissional?.numeroRegistroProfissional);
  const uf = textoLimpo(profissional?.ufRegistroProfissional).toUpperCase();
  const conselhoComUf = [conselho, uf].filter(Boolean).join("-");
  return [conselhoComUf, numero].filter(Boolean).join(" ");
}

export function possuiRegistroProfissional(profissional) {
  return Boolean(
    textoLimpo(profissional?.conselhoProfissional) &&
      textoLimpo(profissional?.numeroRegistroProfissional),
  );
}
