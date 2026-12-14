// Overrides por ambiente do recibo (varredura 8): SEM padrão
// presumido. Nome/endereço/cidade do recibo vêm da identidade
// cadastrada da clínica (utils/nome-sistema.js); estas variáveis só
// entram quando a instalação as define explicitamente. Sem
// identidade e sem ambiente, o recibo omite cidade/endereço e usa
// o nome genérico neutro — nunca a cidade da clínica original.
const recibosConfig = {
  organizacao:
    process.env.RECIBOS_NOME_ORGANIZACAO ||
    null,

  cidade:
    process.env.RECIBOS_CIDADE ||
    null,

  uf:
    process.env.RECIBOS_UF ||
    null,
};

export default recibosConfig;
