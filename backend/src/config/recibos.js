const recibosConfig = {
  organizacao:
    process.env.RECIBOS_NOME_ORGANIZACAO ||
    "Marcella Caetano Odontologia e Estética",

  cidade:
    process.env.RECIBOS_CIDADE ||
    "Formosa",

  uf:
    process.env.RECIBOS_UF ||
    "GO",
};

export default recibosConfig;
