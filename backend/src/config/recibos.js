const recibosConfig = {
  organizacao:
    process.env.RECIBOS_NOME_ORGANIZACAO ||
    "Sistema da clínica",

  cidade:
    process.env.RECIBOS_CIDADE ||
    "Formosa",

  uf:
    process.env.RECIBOS_UF ||
    "GO",
};

export default recibosConfig;
