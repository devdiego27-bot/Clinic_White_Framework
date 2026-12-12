// Validação de formato da conexão Meta no navegador, espelhando a do
// servidor: o erro de preenchimento aparece no campo, antes de salvar
// ou de chamar a Meta. O token nunca é exibido nem registrado aqui.

export interface ValidacaoCampoMeta {
  ok: boolean;
  mensagem: string;
}

export function validarIdContaAnuncios(valor: string): ValidacaoCampoMeta {
  const contaId = valor.trim().replace(/^act_/, "");
  if (!contaId) {
    return { ok: false, mensagem: "Informe o ID da conta de anúncios." };
  }
  if (!/^\d+$/.test(contaId)) {
    return {
      ok: false,
      mensagem:
        "Só números (ex.: 123456789012345). Não é o nome da conta nem o ID do Gerenciador de Negócios.",
    };
  }
  if (contaId.length < 5 || contaId.length > 20) {
    return {
      ok: false,
      mensagem:
        "Confira se copiou o número completo, sem faltar dígito.",
    };
  }
  return { ok: true, mensagem: "Formato do ID conferido." };
}

export function validarTokenMeta(valor: string): ValidacaoCampoMeta {
  const token = valor.trim();
  if (!token) {
    return {
      ok: false,
      mensagem: "Cole o token de usuário de sistema gerado na Meta.",
    };
  }
  if (/\s/.test(token)) {
    return {
      ok: false,
      mensagem:
        "O token tem espaços no meio: copie de novo, inteiro, sem quebrar a linha.",
    };
  }
  if (token.length < 20) {
    return {
      ok: false,
      mensagem:
        "Token curto demais para ser da Meta: gere um novo e cole inteiro.",
    };
  }
  return {
    ok: true,
    mensagem: "Formato do token conferido. Ele fica criptografado e não aparece na tela.",
  };
}
