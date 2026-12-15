import { rotuloOpcaoArea } from "../../utils/area-sistema";
import {
  useEffect,
  useMemo,
  useState,
} from "react";

import ModuloCrudGenerico from "../../components/ModuloCrudGenerico";

import type {
  ConfiguracaoModuloCrud,
} from "../../components/ModuloCrudGenerico";

import {
  useAuth,
} from "../../contexts/AuthContext";
import api from "../../services/api";
import "./procedimento-insumos.css";

interface Opcao {
  id: string;
  nome: string;
  ativo?: boolean;
  areaSistema?: string | null;
  estoqueAtual?: number;
  unidadeMedida?: string;
  status?: string;
}
interface Insumo { produtoId: string; quantidadePrevista: string; ativo: boolean; produto?: Opcao; }

function ConfiguracaoInsumos({ area }: { area: string }) {
  const [procedimentos, setProcedimentos] = useState<Opcao[]>([]);
  const [produtos, setProdutos] = useState<Opcao[]>([]);
  const [procedimentoId, setProcedimentoId] = useState("");
  const [itens, setItens] = useState<Insumo[]>([]);
  const [mensagem, setMensagem] = useState("");

  // Recarrega as listas ao abrir o seletor: procedimento/produto
  // recém-criado na mesma tela aparece sem precisar recarregar a página.
  // Busca todas as páginas: procedimento/produto recém-criado além
  // dos primeiros 100 também entra no select, sem recarregar a página.
  const buscarTodasPaginas = async (rota: string): Promise<Opcao[]> => {
    const itens: Opcao[] = [];
    for (let pagina = 1; pagina <= 20; pagina += 1) {
      const resposta = await api.get(rota, {
        params: { pagina, limite: 100, ativo: "true" },
      });
      const lote: Opcao[] = resposta.data.itens || resposta.data || [];
      itens.push(...lote);
      const totalPaginas = Number(resposta.data.paginacao?.totalPaginas || 1);
      if (pagina >= totalPaginas || lote.length === 0) break;
    }
    // Ordem alfabética consistente nos seletores.
    return [...new Map(itens.map((item) => [item.id, item])).values()]
      .filter(
        (item) =>
          item.ativo !== false &&
          (!item.areaSistema || item.areaSistema === area || item.areaSistema === "AMBAS"),
      )
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  };

  const recarregarListas = () => {
    void Promise.all([
      buscarTodasPaginas("/procedimentos"),
      // Só produtos ativos da área ativa; o saldo é o da área ativa.
      buscarTodasPaginas("/produtos"),
    ]).then(([listaProcedimentos, listaProdutos]) => {
      setProcedimentos(listaProcedimentos);
      setProdutos(listaProdutos);
    }).catch(() => undefined);
  };

  useEffect(() => {
    setProcedimentoId(""); setItens([]);
    recarregarListas();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [area]);

  // Select de insumos atualiza sem recarregar a página: produto ou
  // procedimento criado/editado no CRUD acima (ou cadastro rápido)
  // dispara o evento e as listas são recarregadas na hora.
  useEffect(() => {
    const aoAtualizar = () => recarregarListas();
    // Cadastro rápido (varredura 11) dispara outro evento: sem
    // ouvir, produto/procedimento recém-cadastrado não aparecia no
    // seletor da ficha até recarregar a página. Insere o registro
    // do evento na hora e reconcilia com a recarga.
    const aoCadastroRapido = (evento: Event) => {
      const detalhe = (evento as CustomEvent).detail as
        | { tipo?: string; registro?: Opcao }
        | undefined;
      const registro = detalhe?.registro;
      if (registro?.id && registro.nome) {
        const inserir = (lista: Opcao[]) =>
          [...lista.filter((item) => item.id !== registro.id), registro].sort(
            (a, b) => a.nome.localeCompare(b.nome, "pt-BR"),
          );
        if (/produto/i.test(detalhe?.tipo ?? "")) setProdutos(inserir);
        if (/procedimento/i.test(detalhe?.tipo ?? "")) {
          setProcedimentos(inserir);
        }
      }
      recarregarListas();
    };
    window.addEventListener("modulo-crud-atualizado", aoAtualizar);
    window.addEventListener("clinica:cadastro-rapido-criado", aoCadastroRapido);
    window.addEventListener("focus", aoAtualizar);
    return () => {
      window.removeEventListener("modulo-crud-atualizado", aoAtualizar);
      window.removeEventListener(
        "clinica:cadastro-rapido-criado",
        aoCadastroRapido,
      );
      window.removeEventListener("focus", aoAtualizar);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [area]);

  useEffect(() => {
    if (!procedimentoId) return;
    void api.get(`/procedimentos/${procedimentoId}/insumos`).then((resposta) =>
      setItens(resposta.data.itens.map((item: Insumo & { quantidadePrevista: unknown }) => ({
        ...item, quantidadePrevista: String(item.quantidadePrevista),
      }))),
    );
  }, [procedimentoId]);

  const adicionar = () => setItens((atuais) => [...atuais, { produtoId: "", quantidadePrevista: "1.000", ativo: true }]);
  const alterar = (indice: number, dados: Partial<Insumo>) => setItens((atuais) => atuais.map((item, i) => i === indice ? { ...item, ...dados } : item));
  const salvar = async () => {
    setMensagem("");
    try {
      const resposta = await api.put(`/procedimentos/${procedimentoId}/insumos`, { itens });
      setItens(resposta.data.itens.map((item: Insumo & { quantidadePrevista: unknown }) => ({ ...item, quantidadePrevista: String(item.quantidadePrevista) })));
      setMensagem("Insumos salvos para a área ativa.");
    } catch (erro) {
      setMensagem((erro as { response?: { data?: { erro?: string } } }).response?.data?.erro || "Não foi possível salvar os insumos.");
    }
  };

  return <section className="procedimento-insumos">
    <header><div><span>INSUMOS / CONSUMO DE ESTOQUE</span><h2>Ficha de insumos — baixa automática no estoque</h2>
    <p>A baixa automática só acontece para os produtos desta ficha, ao lançar o procedimento realizado. Sem ficha, nenhum produto é baixado — marcar “Controla estoque” no procedimento não substitui a ficha.</p></div></header>
    <label>Procedimento (ordem alfabética)
      <select value={procedimentoId} onFocus={recarregarListas} onChange={(evento) => setProcedimentoId(evento.target.value)}>
        <option value="">Selecione...</option>
        {procedimentos.map((item) => <option key={item.id} value={item.id}>{rotuloOpcaoArea(item.nome, item.areaSistema)}</option>)}
      </select>
    </label>
    {procedimentoId && <>
      <div className="procedimento-insumos__lista">
        {itens.map((item, indice) => <div key={`${item.produtoId}-${indice}`}>
          <select value={item.produtoId} onFocus={recarregarListas} onChange={(evento) => alterar(indice, { produtoId: evento.target.value })}>
            <option value="">Produto...</option>{produtos.map((produto) => <option key={produto.id} value={produto.id}>{rotuloOpcaoArea(produto.nome, produto.areaSistema)} — saldo na área: {produto.estoqueAtual ?? 0} {produto.unidadeMedida || ""}</option>)}
            {item.produtoId && !produtos.some((produto) => produto.id === item.produtoId) && (
              <option value={item.produtoId}>{rotuloOpcaoArea(item.produto?.nome || "Produto atual", item.produto?.areaSistema)} (atual)</option>
            )}
          </select>
          <input type="number" min="0.001" step="0.001" value={item.quantidadePrevista} onChange={(evento) => alterar(indice, { quantidadePrevista: evento.target.value })} />
          <label><input type="checkbox" checked={item.ativo} onChange={(evento) => alterar(indice, { ativo: evento.target.checked })} /> Ativo</label>
          <button type="button" onClick={() => setItens((atuais) => atuais.filter((_, i) => i !== indice))}>Remover</button>
        </div>)}
      </div>
      <footer><button type="button" onClick={adicionar}>Adicionar produto</button><button type="button" onClick={() => void salvar()}>Salvar insumos</button></footer>
      {itens.length === 0 && <p>Este procedimento ainda não tem ficha: nenhuma baixa automática ocorrerá até adicionar produtos e salvar.</p>}
      {mensagem && <p>{mensagem}</p>}
    </>}
  </section>;
}

// Categorias exibidas na tela = categorias aceitas pelo backend.
// As duas listas abaixo são a forma canônica (com acentuação); a
// validação do backend precisa aceitar exatamente estes valores,
// incluindo Periodontia, Prótese dentária, Implantodontia,
// Ortodontia, Odontopediatria, Radiologia odontológica e
// Urgência odontológica. Ao alterar uma lista, alterar a outra.
const categoriasHarmonizacao = [
  "Harmonização facial",
  "Toxina botulínica",
  "Preenchimento",
  "Bioestimulador",
  "Fios de PDO",
  "Microagulhamento",
  "Peeling",
  "Clareamento",
  "Outro",
];

const categoriasOdontologia = [
  "Avaliação",
  "Limpeza e prevenção",
  "Dentística",
  "Endodontia",
  "Cirurgia",
  "Periodontia",
  "Prótese dentária",
  "Implantodontia",
  "Ortodontia",
  "Odontopediatria",
  "Clareamento",
  "Radiologia odontológica",
  "Urgência odontológica",
  "Outro",
];

const configuracaoBase:
  ConfiguracaoModuloCrud = {
  titulo:
    "Procedimentos",

  descricao:
    "Cadastro dos procedimentos realizados pela clínica, incluindo preços, custos estimados, duração, retorno e controle de estoque.",

  rota:
    "procedimentos",

  secao:
    "CLINICA",

  campos: [
    {
      nome:
        "nome",

      rotulo:
        "Nome do procedimento",

      tipo:
        "texto",

      obrigatorio:
        true,

      unico:
        false,

      exibirNaListagem:
        true,

      permitirFiltro:
        false,

      permitirPesquisa:
        true,

      placeholder:
        "Ex.: Procedimento clínico",
    },

    {
      nome:
        "categoria",

      rotulo:
        "Categoria",

      tipo:
        "selecao",

      obrigatorio:
        true,

      unico:
        false,

      exibirNaListagem:
        true,

      permitirFiltro:
        true,

      permitirPesquisa:
        true,

      placeholder:
        "Selecione a categoria",

      opcoes:
        [],
    },

    {
      nome:
        "descricao",

      rotulo:
        "Descrição",

      tipo:
        "texto_longo",

      obrigatorio:
        false,

      unico:
        false,

      exibirNaListagem:
        false,

      permitirFiltro:
        false,

      permitirPesquisa:
        true,

      placeholder:
        "Descreva o procedimento e suas principais características",
    },

    {
      nome:
        "valorPadrao",

      rotulo:
        "Valor padrão",

      tipo:
        "moeda",

      obrigatorio:
        true,

      unico:
        false,

      exibirNaListagem:
        true,

      permitirFiltro:
        false,

      permitirPesquisa:
        false,

      placeholder:
        "0,00",
    },

    {
      nome:
        "custoEstimado",

      rotulo:
        "Custo estimado",

      tipo:
        "moeda",

      obrigatorio:
        false,

      unico:
        false,

      exibirNaListagem:
        true,

      permitirFiltro:
        false,

      permitirPesquisa:
        false,

      placeholder:
        "0,00",
    },

    {
      nome:
        "tipoRepasseProfissional",

      rotulo:
        "Tipo de repasse profissional",

      tipo:
        "selecao",

      obrigatorio:
        true,

      unico:
        false,

      exibirNaListagem:
        true,

      permitirFiltro:
        false,

      permitirPesquisa:
        false,

      ignorarCadastroRapido:
        true,
      opcoes: [
        {
          valor:
            "NENHUM",

          rotulo:
            "Sem repasse",
        },

        {
          valor:
            "PERCENTUAL",

          rotulo:
            "Percentual",
        },

        {
          valor:
            "VALOR_FIXO",

          rotulo:
            "Valor fixo",
        },
      ],
    },

    {
      nome:
        "baseCalculoRepasseProfissional",

      rotulo:
        "Base de c\u00e1lculo do repasse",

      tipo:
        "selecao",

      obrigatorio:
        true,

      unico:
        false,

      exibirNaListagem:
        false,

      permitirFiltro:
        false,

      permitirPesquisa:
        false,

      ignorarCadastroRapido:
        true,
      opcoes: [
        {
          valor:
            "VALOR_COBRADO",

          rotulo:
            "Valor efetivamente cobrado",
        },

        {
          valor:
            "VALOR_TABELA",

          rotulo:
            "Valor de tabela",
        },
      ],

      exibirQuando: {
        campo:
          "tipoRepasseProfissional",

        valores: [
          "PERCENTUAL",
          "VALOR_FIXO",
        ],
      },
    },

    {
      nome:
        "percentualRepasseProfissional",

      rotulo:
        "Percentual do repasse",

      tipo:
        "decimal",

      obrigatorio:
        false,

      unico:
        false,

      exibirNaListagem:
        true,

      permitirFiltro:
        false,

      permitirPesquisa:
        false,

      placeholder:
        "Ex.: 30",

      exibirQuando: {
        campo:
          "tipoRepasseProfissional",

        valores: [
          "PERCENTUAL",
        ],
      },
    },

    {
      nome:
        "valorFixoRepasseProfissional",

      rotulo:
        "Valor fixo do repasse",

      tipo:
        "moeda",

      obrigatorio:
        false,

      unico:
        false,

      exibirNaListagem:
        false,

      permitirFiltro:
        false,

      permitirPesquisa:
        false,

      placeholder:
        "0,00",

      exibirQuando: {
        campo:
          "tipoRepasseProfissional",

        valores: [
          "VALOR_FIXO",
        ],
      },
    },
    {
      nome:
        "duracaoMinutos",

      rotulo:
        "Duração em minutos",

      tipo:
        "inteiro",

      obrigatorio:
        true,

      unico:
        false,

      exibirNaListagem:
        true,

      permitirFiltro:
        false,

      permitirPesquisa:
        false,

      placeholder:
        "Ex.: 60",
    },

    {
      nome:
        "prazoRetornoDias",

      rotulo:
        "Retorno em dias",

      tipo:
        "inteiro",

      obrigatorio:
        false,

      unico:
        false,

      exibirNaListagem:
        false,

      permitirFiltro:
        false,

      permitirPesquisa:
        false,

      placeholder:
        "Ex.: 15",
    },

    {
      nome:
        "controlaEstoque",

      rotulo:
        "Controla estoque",

      tipo:
        "booleano",

      obrigatorio:
        true,

      unico:
        false,

      exibirNaListagem:
        false,

      permitirFiltro:
        true,

      permitirPesquisa:
        false,
    },

    {
      nome:
        "ativo",

      rotulo:
        "Situação do procedimento",

      tipo:
        "booleano",

      obrigatorio:
        true,

      unico:
        false,

      // Coluna "Status" do CRUD genérico já mostra; sem duplicar.
      exibirNaListagem:
        false,

      permitirFiltro:
        true,

      permitirPesquisa:
        false,
    },
  ],

  permissoes: {
    visualizar: [
      "ADMIN",
      "RECEPCAO",
      "PROFISSIONAL",
      "FINANCEIRO",
    ],

    criar: [
      "ADMIN",
    ],

    editar: [
      "ADMIN",
    ],

    excluir: [
      "ADMIN",
    ],
  },

  recursos: {
    listagem:
      true,

    cadastro:
      true,

    edicao:
      true,

    exclusao:
      true,

    filtros:
      true,

    paginacao:
      true,

    auditoria:
      true,

    exclusaoLogica:
      true,
  },
};

function Procedimentos() {
  const {
    usuario,
    areaAtiva,
  } =
    useAuth();

  const areaEfetiva =
    areaAtiva ||
    usuario
      ?.areaInicialEfetiva ||
    "HARMONIZACAO";

  const odontologia =
    areaEfetiva ===
    "ODONTOLOGIA";

  const configuracao =
    useMemo<ConfiguracaoModuloCrud>(
      () => ({
        ...configuracaoBase,

        titulo:
          odontologia
            ? "Procedimentos odontológicos"
            : "Procedimentos de harmonização",

        descricao:
          odontologia
            ? "Cadastro dos procedimentos utilizados exclusivamente no ambiente Odontologia."
            : "Cadastro dos procedimentos utilizados exclusivamente no ambiente Harmonização.",

        campos:
          configuracaoBase
            .campos
            .map(
              (
                campo,
              ) => {
                if (
                  campo.nome ===
                  "categoria"
                ) {
                  return {
                    ...campo,

                    opcoes:
                      odontologia
                        ? categoriasOdontologia
                        : categoriasHarmonizacao,
                  };
                }

                if (
                  campo.nome ===
                  "nome"
                ) {
                  return {
                    ...campo,

                    placeholder:
                      odontologia
                        ? "Ex.: Restauração em resina"
                        : "Ex.: Preenchimento labial",
                  };
                }

                return campo;
              },
            ),
      }),
      [
        odontologia,
      ],
    );

  return (
    <>
    <ModuloCrudGenerico
      key={
        areaEfetiva
      }
      configuracao={
        configuracao
      }
    />
    {usuario?.perfil === "ADMIN" && <ConfiguracaoInsumos area={areaEfetiva} />}
    </>
  );
}

export default Procedimentos;
