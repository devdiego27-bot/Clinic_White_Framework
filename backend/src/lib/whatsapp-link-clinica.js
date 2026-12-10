// Link wa.me da própria clínica (+ QR code para o paciente abrir a
// conversa com a clínica no app ou no WhatsApp Web).
//
// NÃO é login por QR nem sessão do WhatsApp Web: o QR só codifica o
// link público wa.me do número de atendimento da clínica. É oficial e
// seguro — não conecta sessão nenhuma e não passa pela Meta além do
// link. O número fica na tabela WhatsAppLinkClinica, separada
// da conexão oficial: a clínica pode ter o link/QR mesmo sem ter
// conectado a Cloud API.

function criarErro(mensagem) {
  return new Error(mensagem);
}

// Normaliza o número informado pela clínica para o formato do wa.me:
// só dígitos, com código do país (55). Aceita "(61) 99999-8888",
// "+55 61 99999-8888", "5561999998888", "61999998888" e "0055...".
// Devolve "5561999998888" (13 dígitos, celular) ou "556133334444"
// (12 dígitos, fixo). Qualquer outra coisa lança erro claro.
export function normalizarNumeroWhatsapp(entrada) {
  let digitos = String(entrada ?? "").replace(/\D/g, "");

  if (!digitos) {
    throw criarErro(
      "Informe o número do WhatsApp da clínica (DDD + número).",
    );
  }

  // Prefixo internacional "00" (ex.: 0055 61 99999-8888).
  if (digitos.startsWith("00")) {
    digitos = digitos.slice(2);
  }

  // Sem código do país: DDD + número (10 dígitos fixo, 11 celular).
  if (digitos.length === 10 || digitos.length === 11) {
    digitos = `55${digitos}`;
  }

  // 55 + DDD (2 dígitos, sem 0 no início) + 8 (fixo) ou 9 (celular).
  if (!/^55[1-9]\d\d{8,9}$/.test(digitos)) {
    throw criarErro(
      "Número inválido: informe DDD + número (ex.: (61) 99999-8888).",
    );
  }

  return digitos;
}

// Link wa.me do número, com a mensagem inicial opcional já
// pré-preenchida (o paciente só aperta enviar).
export function montarLinkWaMe(numeroNormalizado, mensagemInicial) {
  const base = `https://wa.me/${numeroNormalizado}`;
  const texto = String(mensagemInicial ?? "").trim();

  if (!texto) return base;

  return `${base}?text=${encodeURIComponent(texto)}`;
}

// "(61) 99999-8888" (celular) ou "(61) 3333-4444" (fixo).
export function formatarNumeroWhatsapp(numeroNormalizado) {
  const digitos = String(numeroNormalizado || "");
  const ddd = digitos.slice(2, 4);
  const resto = digitos.slice(4);

  if (resto.length === 9) {
    return `(${ddd}) ${resto.slice(0, 5)}-${resto.slice(5)}`;
  }

  return `(${ddd}) ${resto.slice(0, 4)}-${resto.slice(4)}`;
}

export function serializarLinkClinica(registro) {
  if (!registro?.numeroContato) {
    return {
      numero: null,
      numeroFormatado: null,
      mensagemInicial: null,
      link: null,
    };
  }

  const numero = registro.numeroContato;
  const mensagemInicial = registro.mensagemInicial || null;

  return {
    numero,
    numeroFormatado: formatarNumeroWhatsapp(numero),
    mensagemInicial,
    link: montarLinkWaMe(numero, mensagemInicial),
  };
}
