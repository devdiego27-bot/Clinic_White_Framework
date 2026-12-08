import fs from "node:fs";
import path from "node:path";
import {
  fileURLToPath,
} from "node:url";

const arquivoAtual =
  fileURLToPath(
    import.meta.url,
  );

const pastaAtual =
  path.dirname(
    arquivoAtual,
  );

const raizFrontend =
  path.resolve(
    pastaAtual,
    "..",
  );

const caminhoAgenda =
  path.join(
    raizFrontend,
    "src",
    "pages",
    "Agenda",
    "index.tsx",
  );

if (
  !fs.existsSync(
    caminhoAgenda,
  )
) {
  console.error(
    `Arquivo da Agenda não encontrado: ${caminhoAgenda}`,
  );

  process.exit(1);
}

let conteudo =
  fs.readFileSync(
    caminhoAgenda,
    "utf8",
  );

const importComponente =
  'import WhatsAppAgendaActions from "../../components/WhatsAppAgendaActions";';

const ancoraImport =
  'import api from "../../services/api";';

const blocoComponente = `                {agendamentoEmEdicao && (
                  <WhatsAppAgendaActions
                    agendamento={
                      agendamentoEmEdicao
                    }
                  />
                )}

`;

let alterado =
  false;

if (
  !conteudo.includes(
    importComponente,
  )
) {
  if (
    !conteudo.includes(
      ancoraImport,
    )
  ) {
    console.error(
      "Não foi possível encontrar o import da API dentro da Agenda.",
    );

    process.exit(1);
  }

  conteudo =
    conteudo.replace(
      ancoraImport,
      `${ancoraImport}\n\n${importComponente}`,
    );

  alterado =
    true;
}

if (
  !conteudo.includes(
    "<WhatsAppAgendaActions",
  )
) {
  const ancoraAcoesRapidas =
    /(\s{16}\{agendamentoEmEdicao && \(\r?\n\s{18}<div className="agenda-quick-actions">)/;

  if (
    !ancoraAcoesRapidas.test(
      conteudo,
    )
  ) {
    console.error(
      "Não foi possível localizar o bloco de ações rápidas do agendamento.",
    );

    process.exit(1);
  }

  conteudo =
    conteudo.replace(
      ancoraAcoesRapidas,
      `${blocoComponente}$1`,
    );

  alterado =
    true;
}

if (!alterado) {
  console.log(
    "A integração do WhatsApp já está instalada na Agenda.",
  );

  process.exit(0);
}

const pastaBackup =
  path.join(
    raizFrontend,
    "backups",
  );

fs.mkdirSync(
  pastaBackup,
  {
    recursive:
      true,
  },
);

const identificadorBackup =
  new Date()
    .toISOString()
    .replace(
      /[:.]/g,
      "-",
    );

const caminhoBackup =
  path.join(
    pastaBackup,
    `agenda-antes-whatsapp-${identificadorBackup}.tsx`,
  );

fs.copyFileSync(
  caminhoAgenda,
  caminhoBackup,
);

fs.writeFileSync(
  caminhoAgenda,
  conteudo,
  "utf8",
);

console.log(
  "Integração do WhatsApp adicionada com sucesso.",
);

console.log(
  `Backup criado em: ${caminhoBackup}`,
);