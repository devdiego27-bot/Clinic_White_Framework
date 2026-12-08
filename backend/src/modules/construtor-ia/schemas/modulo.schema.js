import * as z from "zod";

export const perfisUsuarioPermitidos = [
  "ADMIN",
  "RECEPCAO",
  "PROFISSIONAL",
  "FINANCEIRO",
];

export const tiposCampoPermitidos = [
  "texto",
  "texto_longo",
  "email",
  "telefone",
  "cpf",
  "cnpj",
  "data",
  "data_hora",
  "inteiro",
  "decimal",
  "moeda",
  "booleano",
  "selecao",
  "relacao",
];

export const metodosAcaoPermitidos = [
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
];

export const modosMultiAreaPermitidos = [
  "GLOBAL",
  "DIRETO",
];

export const secoesMenuPermitidas = [
  "GESTAO",
  "CLINICA",
  "FINANCEIRO",
  "ADMINISTRACAO",
];

const camposReservados =
  new Set([
    "id",
    "deletedAt",
    "criadoEm",
    "atualizadoEm",
    "excluidoEm",
    "areaSistema",
  ]);

const perfilUsuarioSchema =
  z.enum(
    perfisUsuarioPermitidos,
  );

const tipoCampoSchema =
  z.enum(
    tiposCampoPermitidos,
  );

const secaoMenuSchema =
  z.enum(
    secoesMenuPermitidas,
  );

const nomeModuloSchema =
  z
    .string()
    .trim()
    .min(
      2,
      "O nome técnico do módulo deve possuir pelo menos 2 caracteres.",
    )
    .max(
      60,
      "O nome técnico do módulo deve possuir no máximo 60 caracteres.",
    )
    .regex(
      /^[A-Z][A-Za-z0-9]*$/,
      "O nome técnico deve usar PascalCase. Exemplo: ConveniosOdontologicos.",
    );

const nomeCampoSchema =
  z
    .string()
    .trim()
    .min(
      2,
      "O nome do campo deve possuir pelo menos 2 caracteres.",
    )
    .max(
      60,
      "O nome do campo deve possuir no máximo 60 caracteres.",
    )
    .regex(
      /^[a-z][A-Za-z0-9]*$/,
      "O nome do campo deve usar camelCase. Exemplo: percentualRepasse.",
    )
    .refine(
      (
        nome,
      ) =>
        !camposReservados.has(
          nome,
        ),
      {
        message:
          "Este nome de campo é reservado pelo sistema.",
      },
    );

const nomeTabelaSchema =
  z
    .string()
    .trim()
    .min(
      2,
      "O nome da tabela deve possuir pelo menos 2 caracteres.",
    )
    .max(
      70,
      "O nome da tabela deve possuir no máximo 70 caracteres.",
    )
    .regex(
      /^[a-z][a-z0-9_]*$/,
      "O nome da tabela deve usar letras minúsculas, números e underscore.",
    );

const rotaModuloSchema =
  z
    .string()
    .trim()
    .min(
      2,
      "A rota deve possuir pelo menos 2 caracteres.",
    )
    .max(
      70,
      "A rota deve possuir no máximo 70 caracteres.",
    )
    .regex(
      /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/,
      "A rota deve usar letras minúsculas, números e hífens.",
    );

const opcaoSelecaoSchema =
  z
    .string()
    .trim()
    .min(
      1,
      "Uma opção de seleção não pode estar vazia.",
    )
    .max(
      80,
      "Uma opção de seleção deve possuir no máximo 80 caracteres.",
    );

const nomeCampoIndiceSchema =
  z
    .string()
    .trim()
    .regex(
      /^[a-z][A-Za-z0-9]*$/,
      "O campo do indice deve usar camelCase.",
    );

const relacaoCampoSchema = z.object({
  modelo: nomeModuloSchema,
  campoValor: z.string().trim().regex(/^[a-z][A-Za-z0-9]*$/).default("id"),
  campoRotulo: z.string().trim().regex(/^[a-z][A-Za-z0-9]*$/),
  rota: rotaModuloSchema.optional(),
}).strict();

export const campoModuloSchema =
  z
    .object({
      nome:
        nomeCampoSchema,

      rotulo:
        z
          .string()
          .trim()
          .min(
            2,
            "O rótulo do campo deve possuir pelo menos 2 caracteres.",
          )
          .max(
            80,
            "O rótulo do campo deve possuir no máximo 80 caracteres.",
          ),

      tipo:
        tipoCampoSchema,

      obrigatorio:
        z
          .boolean()
          .default(
            false,
          ),

      unico:
        z
          .boolean()
          .default(
            false,
          ),

      exibirNaListagem:
        z
          .boolean()
          .default(
            true,
          ),

      permitirFiltro:
        z
          .boolean()
          .default(
            false,
          ),

      permitirPesquisa:
        z
          .boolean()
          .default(
            false,
          ),

      somenteLeitura:
        z.boolean().default(false),

      precisao:
        z.number().int().positive().optional(),

      escala:
        z.number().int().min(0).optional(),

      relacao:
        relacaoCampoSchema.optional(),

      placeholder:
        z
          .string()
          .trim()
          .max(
            120,
            "O placeholder deve possuir no máximo 120 caracteres.",
          )
          .optional(),

      opcoes:
        z
          .array(
            opcaoSelecaoSchema,
          )
          .min(
            1,
            "Campos do tipo seleção devem possuir pelo menos uma opção.",
          )
          .max(
            30,
            "Campos do tipo seleção devem possuir no máximo 30 opções.",
          )
          .optional(),
    })
    .strict()
    .refine(
      (
        campo,
      ) => {
        if (
          campo.tipo !==
          "selecao"
        ) {
          return true;
        }

        return (
          Array.isArray(
            campo.opcoes,
          ) &&
          campo.opcoes.length >
            0
        );
      },
      {
        message:
          "Campos do tipo seleção precisam informar a propriedade opcoes.",
        path: [
          "opcoes",
        ],
      },
    )
    .refine(
      (campo) => campo.tipo === "relacao" ? Boolean(campo.relacao) : !campo.relacao,
      {
        message: "Campos do tipo relacao precisam informar a propriedade relacao, exclusiva desse tipo.",
        path: ["relacao"],
      },
    )
    .refine(
      (campo) => {
        const possuiPrecisao = campo.precisao !== undefined;
        const possuiEscala = campo.escala !== undefined;
        if (!possuiPrecisao && !possuiEscala) return true;
        return ["decimal", "moeda"].includes(campo.tipo) && possuiPrecisao && possuiEscala;
      },
      {
        message: "Precisao e escala devem ser informadas juntas e somente em campos decimal ou moeda.",
        path: ["precisao"],
      },
    )
    .refine(
      (campo) => campo.escala === undefined || campo.precisao === undefined || campo.escala <= campo.precisao,
      {
        message: "A escala nao pode ser maior que a precisao.",
        path: ["escala"],
      },
    );

const indiceModeloSchema = z.object({
  campos: z.array(nomeCampoIndiceSchema).min(1).refine(
    (campos) => new Set(campos).size === campos.length,
    { message: "Um indice nao pode repetir campos." },
  ),
  unico: z.boolean().default(false),
}).strict();

export const campoEntradaAcaoSchema = z.object({
  nome: nomeCampoSchema,
  rotulo: z.string().trim().min(2).max(80),
  tipo: tipoCampoSchema,
  obrigatorio: z.boolean().default(false),
  placeholder: z.string().trim().max(120).optional(),
  opcoes: z.array(opcaoSelecaoSchema).min(1).max(30).optional(),
  relacao: relacaoCampoSchema.optional(),
}).strict()
  .refine(
    (campo) => campo.tipo === "selecao" ? Boolean(campo.opcoes?.length) : !campo.opcoes,
    { message: "Campos de action do tipo selecao precisam informar opcoes, exclusiva desse tipo.", path: ["opcoes"] },
  )
  .refine(
    (campo) => campo.tipo === "relacao" || !campo.relacao,
    { message: "A propriedade relacao so pode ser usada em campos de action do tipo relacao.", path: ["relacao"] },
  );

export const acaoModuloSchema = z.object({
  nome: z.string().trim().regex(/^[a-z][A-Za-z0-9]*$/),
  rotulo: z.string().trim().min(2).max(80),
  metodo: z.enum(metodosAcaoPermitidos).default("POST"),
  rota: rotaModuloSchema,
  perfis: z.array(perfilUsuarioSchema).min(1),
  campos: z.array(campoEntradaAcaoSchema).max(30).default([]),
  confirmacao: z.string().trim().min(2).max(240).optional(),
  visivelNoFrontend: z.boolean().default(true),
  handler: z.string().trim().regex(/^[a-z][A-Za-z0-9]*$/),
  transacional: z.boolean().default(false),
}).strict();

export const multiAreaModuloSchema = z.object({
  modo: z.enum(modosMultiAreaPermitidos).default("GLOBAL"),
}).strict();

export const modeloModuloSchema =
  z
    .object({
      nome:
        nomeModuloSchema,

      tabela:
        nomeTabelaSchema,

      campos:
        z
          .array(
            campoModuloSchema,
          )
          .min(
            1,
            "O módulo deve possuir pelo menos um campo.",
          )
          .max(
            40,
            "O módulo deve possuir no máximo 40 campos na primeira versão.",
          ),

      indices:
        z.array(indiceModeloSchema).max(20).default([]),
    })
    .strict()
    .refine(
      (
        modelo,
      ) => {
        const nomes =
          modelo.campos.map(
            (
              campo,
            ) =>
              campo.nome,
          );

        return (
          new Set(
            nomes,
          ).size ===
          nomes.length
        );
      },
      {
        message:
          "Existem campos com nomes duplicados.",
        path: [
          "campos",
        ],
      },
    );

const permissoesModuloSchema =
  z
    .object({
      visualizar:
        z
          .array(
            perfilUsuarioSchema,
          )
          .min(
            1,
            "Informe pelo menos um perfil para visualizar.",
          )
          .default([
            "ADMIN",
          ]),

      criar:
        z
          .array(
            perfilUsuarioSchema,
          )
          .min(
            1,
            "Informe pelo menos um perfil para criar.",
          )
          .default([
            "ADMIN",
          ]),

      editar:
        z
          .array(
            perfilUsuarioSchema,
          )
          .min(
            1,
            "Informe pelo menos um perfil para editar.",
          )
          .default([
            "ADMIN",
          ]),

      excluir:
        z
          .array(
            perfilUsuarioSchema,
          )
          .min(
            1,
            "Informe pelo menos um perfil para excluir.",
          )
          .default([
            "ADMIN",
          ]),
    })
    .strict();

const recursosModuloSchema =
  z
    .object({
      listagem:
        z
          .boolean()
          .default(
            true,
          ),

      cadastro:
        z
          .boolean()
          .default(
            true,
          ),

      edicao:
        z
          .boolean()
          .default(
            true,
          ),

      exclusao:
        z
          .boolean()
          .default(
            true,
          ),

      filtros:
        z
          .boolean()
          .default(
            true,
          ),

      paginacao:
        z
          .boolean()
          .default(
            true,
          ),

      auditoria:
        z
          .boolean()
          .default(
            true,
          ),

      exclusaoLogica:
        z
          .boolean()
          .default(
            true,
          ),
    })
    .strict();

const menuModuloSchema =
  z
    .object({
      titulo:
        z
          .string()
          .trim()
          .min(
            2,
            "O título do menu deve possuir pelo menos 2 caracteres.",
          )
          .max(
            40,
            "O título do menu deve possuir no máximo 40 caracteres.",
          ),

      secao:
        secaoMenuSchema,

      ordem:
        z
          .number()
          .int(
            "A ordem do menu deve ser um número inteiro.",
          )
          .min(
            1,
            "A ordem do menu deve ser maior que zero.",
          )
          .max(
            999,
            "A ordem do menu deve ser menor que 1000.",
          ),

      icone:
        z
          .string()
          .trim()
          .min(
            2,
            "Informe o nome do ícone.",
          )
          .max(
            60,
            "O nome do ícone deve possuir no máximo 60 caracteres.",
          )
          .default(
            "FiGrid",
          ),
    })
    .strict();

export const especificacaoModuloSchema =
  z
    .object({
      versao:
        z
          .literal(
            "1.0",
          )
          .default(
            "1.0",
          ),

      nome:
        nomeModuloSchema,

      titulo:
        z
          .string()
          .trim()
          .min(
            2,
            "O título do módulo deve possuir pelo menos 2 caracteres.",
          )
          .max(
            80,
            "O título do módulo deve possuir no máximo 80 caracteres.",
          ),

      descricao:
        z
          .string()
          .trim()
          .min(
            10,
            "A descrição deve possuir pelo menos 10 caracteres.",
          )
          .max(
            500,
            "A descrição deve possuir no máximo 500 caracteres.",
          ),

      rota:
        rotaModuloSchema,

      modelo:
        modeloModuloSchema,

      menu:
        menuModuloSchema
          .optional(),

      permissoes:
        permissoesModuloSchema,

      recursos:
        recursosModuloSchema,

      acoes:
        z.array(acaoModuloSchema).max(30).default([]),

      multiArea:
        multiAreaModuloSchema.default({ modo: "GLOBAL" }),
    })
    .strict()
    .superRefine((especificacao, contexto) => {
      const nomes = especificacao.acoes.map((acao) => acao.nome);
      const rotas = especificacao.acoes.map((acao) => acao.rota);
      if (new Set(nomes).size !== nomes.length) {
        contexto.addIssue({ code: "custom", path: ["acoes"], message: "Existem acoes com nomes duplicados." });
      }
      if (new Set(rotas).size !== rotas.length) {
        contexto.addIssue({ code: "custom", path: ["acoes"], message: "Existem acoes com rotas duplicadas." });
      }
      especificacao.acoes.forEach((acao, indiceAcao) => {
        acao.campos.forEach((campo, indiceCampo) => {
          if (campo.tipo !== "relacao" || campo.relacao) return;
          const campoModelo = especificacao.modelo.campos.find((item) => item.nome === campo.nome);
          if (campoModelo?.tipo !== "relacao" || !campoModelo.relacao) {
            contexto.addIssue({
              code: "custom",
              path: ["acoes", indiceAcao, "campos", indiceCampo, "relacao"],
              message: `A relacao da action para o campo ${campo.nome} nao pode ser resolvida. Informe relacao ou declare um campo relacional de mesmo nome no modelo.`,
            });
          }
        });
      });

      const camposGerados = new Set([
        "id",
        "createdAt",
        "updatedAt",
        ...especificacao.modelo.campos.map((campo) => campo.nome),
      ]);
      if (especificacao.recursos.exclusaoLogica) camposGerados.add("deletedAt");
      if (especificacao.multiArea.modo === "DIRETO") camposGerados.add("areaSistema");

      const composicoes = new Set();
      const composicoesUnicas = new Set();
      especificacao.modelo.indices.forEach((indice, indiceIndice) => {
        const composicao = indice.campos.join("\u0000");
        const composicaoUnica = [...indice.campos].sort().join("\u0000");
        if (composicoes.has(composicao) || (indice.unico && composicoesUnicas.has(composicaoUnica))) {
          contexto.addIssue({ code: "custom", path: ["modelo", "indices", indiceIndice], message: "Existe outro indice com a mesma composicao de campos." });
        }
        composicoes.add(composicao);
        if (indice.unico) composicoesUnicas.add(composicaoUnica);
        indice.campos.forEach((nomeCampo, indiceCampo) => {
          if (!camposGerados.has(nomeCampo)) {
            contexto.addIssue({ code: "custom", path: ["modelo", "indices", indiceIndice, "campos", indiceCampo], message: `O campo ${nomeCampo} nao e gerado pelo modelo.` });
          }
          if (nomeCampo === "areaSistema" && especificacao.multiArea.modo !== "DIRETO") {
            contexto.addIssue({ code: "custom", path: ["modelo", "indices", indiceIndice, "campos", indiceCampo], message: "areaSistema so pode participar de indices em modulos multiArea DIRETO." });
          }
        });
      });
    })
    .transform((especificacao) => ({
      ...especificacao,
      acoes: especificacao.acoes.map((acao) => ({
        ...acao,
        campos: acao.campos.map((campo) => {
          if (campo.tipo !== "relacao" || campo.relacao) return campo;
          const campoModelo = especificacao.modelo.campos.find((item) => item.nome === campo.nome);
          return { ...campo, relacao: campoModelo.relacao };
        }),
      })),
    }));
