import axios from "axios";

import {
  type DragEvent,
  type FormEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  FiAlignCenter,
  FiAlignJustify,
  FiAlignLeft,
  FiAlignRight,
  FiBold,
  FiClock,
  FiEdit2,
  FiEye,
  FiFileText,
  FiItalic,
  FiList,
  FiRefreshCw,
  FiSave,
  FiSearch,
  FiTrash2,
  FiType,
  FiUnderline,
  FiX,
} from "react-icons/fi";

import Swal from "sweetalert2";

import {
  useAuth,
} from "../../contexts/AuthContext";

import {
  alterarStatusModeloDocumento,
  atualizarModeloDocumento,
  criarModeloDocumento,
  excluirModeloDocumento,
  listarTodosModelosDocumentos,
  listarTiposDocumentosParaModelo,
} from "../../services/modelos-documentos";

import type {
  DadosModeloDocumento,
  ModeloDocumento,
  TipoDocumentoModelo,
} from "../../types/modelos-documentos";

import { exemplosPorArea } from "../../utils/area-sistema";
import {
  quebrasPreservadas,
  TAMANHOS_FONTE_DOCUMENTO,
} from "../../utils/tamanho-fonte-editor";
import {
  erroModeloClinicoSemCampo,
  rotuloModeloComArea,
  seloAreaModelo,
} from "../PacienteDetalhes/DocumentosPaciente/documentos-unificados";
import "./modelos-documentos.css";

interface ParametroDocumento {
  chave: string;
  rotulo: string;
  grupo: string;
  exemplo: string;
}

interface FormularioModelo {
  nome: string;
  descricao: string;
  tipoDocumentoId: string;
  // "AMBAS" grava areaSistema null; senão a área escolhida.
  areaSistema: string;
  orientacao: string;
  exigeAssinaturaPaciente: boolean;
  exigeAssinaturaProfissional: boolean;
  ativo: boolean;
}

// Conteúdo inicial NEUTRO (varredura 13): o texto genérico de
// declaração que vinha aqui virava modelo de receita/atestado sem
// o campo clínico quando a pessoa só trocava o título.
const conteudoInicial = `
  <h1 style="text-align: center;">Título do documento</h1>
  <p><br></p>
  <p>{{paciente.nome}}</p>
  <p><br></p>
  <p>{{documento.data_extenso}}</p>
`;

const formularioInicial: FormularioModelo = {
  nome: "",
  descricao: "",
  tipoDocumentoId: "",
  areaSistema: "AMBAS",
  orientacao: "RETRATO",
  exigeAssinaturaPaciente: false,
  exigeAssinaturaProfissional: false,
  ativo: true,
};

const parametrosDocumento: ParametroDocumento[] = [
  {
    grupo: "Paciente",
    chave: "paciente.nome",
    rotulo: "Nome completo",
    exemplo: "Maria da Silva",
  },
  {
    grupo: "Paciente",
    chave: "paciente.primeiro_nome",
    rotulo: "Primeiro nome",
    exemplo: "Maria",
  },
  {
    grupo: "Paciente",
    chave: "paciente.cpf",
    rotulo: "CPF",
    exemplo: "000.000.000-00",
  },
  {
    grupo: "Paciente",
    chave: "paciente.rg",
    rotulo: "RG",
    exemplo: "00.000.000",
  },
  {
    grupo: "Paciente",
    chave: "paciente.data_nascimento",
    rotulo: "Data de nascimento",
    exemplo: "01/01/1990",
  },
  {
    grupo: "Paciente",
    chave: "paciente.idade",
    rotulo: "Idade",
    exemplo: "36 anos",
  },
  {
    grupo: "Paciente",
    chave: "paciente.telefone",
    rotulo: "Telefone",
    exemplo: "(61) 0000-0000",
  },
  {
    grupo: "Paciente",
    chave: "paciente.whatsapp",
    rotulo: "WhatsApp",
    exemplo: "(61) 90000-0000",
  },
  {
    grupo: "Paciente",
    chave: "paciente.email",
    rotulo: "E-mail",
    exemplo: "paciente@email.com",
  },
  {
    grupo: "Paciente",
    chave: "paciente.endereco",
    rotulo: "Endereço completo",
    exemplo: "Rua Exemplo, 100, Centro",
  },
  {
    grupo: "Paciente",
    chave: "paciente.cidade",
    rotulo: "Cidade",
    exemplo: "Cidade do paciente",
  },
  {
    grupo: "Paciente",
    chave: "paciente.estado",
    rotulo: "Estado",
    exemplo: "GO",
  },
  {
    grupo: "Profissional",
    chave: "profissional.nome",
    rotulo: "Nome do profissional",
    exemplo: "Ana Souza",
  },
  {
    grupo: "Profissional",
    chave: "profissional.email",
    rotulo: "E-mail do profissional",
    exemplo: "profissional@clinica.com",
  },
  {
    grupo: "Profissional",
    chave: "profissional.conselho",
    rotulo: "Conselho profissional",
    exemplo: "CRO",
  },
  {
    grupo: "Profissional",
    chave: "profissional.numero_registro",
    rotulo: "Número do registro",
    exemplo: "12345",
  },
  {
    grupo: "Profissional",
    chave: "profissional.uf_registro",
    rotulo: "UF do registro",
    exemplo: "GO",
  },
  {
    grupo: "Profissional",
    chave: "profissional.especialidade",
    rotulo: "Especialidade profissional",
    exemplo: "Cirurgiã-dentista",
  },
  {
    grupo: "Profissional",
    chave: "profissional.registro",
    rotulo: "Registro profissional completo",
    exemplo: "CRO-GO 12345",
  },
  {
    grupo: "Profissional",
    chave: "profissional.cro",
    rotulo: "CRO completo — compatibilidade",
    exemplo: "CRO-GO 12345",
  },
  {
    grupo: "Clínica",
    chave: "clinica.nome",
    rotulo: "Nome da clínica",
    exemplo:
      "Nome da Clínica",
  },
  {
    grupo: "Clínica",
    chave: "clinica.subtitulo",
    rotulo: "Subtítulo da área (Odontologia/Harmonização Facial)",
    exemplo: "Harmonização Facial",
  },
  {
    grupo: "Clínica",
    chave: "clinica.linha_contato",
    rotulo: "Linha de contato completa (endereço, telefone e CNPJ cadastrados)",
    exemplo: "Rua Exemplo, 100 · Telefone: (62) 3000-0000 · CNPJ: 00.000.000/0001-00",
  },
  {
    grupo: "Clínica",
    chave: "clinica.endereco_completo",
    rotulo: "Endereço completo cadastrado",
    exemplo: "Rua Exemplo, 100 — Cidade Exemplo/GO",
  },
  {
    grupo: "Clínica",
    chave: "clinica.cnpj",
    rotulo: "CNPJ da clínica",
    exemplo: "00.000.000/0001-00",
  },
  {
    grupo: "Clínica",
    chave: "clinica.endereco",
    rotulo: "Endereço da clínica",
exemplo: "Rua Exemplo, nº 100, Centro",
  },
  {
    grupo: "Clínica",
    chave: "clinica.cidade",
    rotulo: "Cidade da clínica",
    exemplo: "Cidade da clínica",
  },
  {
    grupo: "Clínica",
    chave: "clinica.estado",
    rotulo: "UF da clínica",
    exemplo: "UF",
  },
  {
    grupo: "Clínica",
    chave: "clinica.telefone",
    rotulo: "Telefone da clínica",
    exemplo: "(61) 90000-0000",
  },
  {
    grupo: "Procedimento",
    chave: "procedimento.nome",
    rotulo: "Nome do procedimento",
    exemplo: "Preenchimento labial",
  },
  {
    grupo: "Procedimento",
    chave: "procedimento.descricao",
    rotulo: "Descrição do procedimento",
    exemplo: "Descrição do tratamento realizado",
  },
  {
    grupo: "Procedimento",
    chave: "procedimento.valor",
    rotulo: "Valor do procedimento",
    exemplo: "R$ 850,00",
  },
  {
    grupo: "Orçamento",
    chave: "orcamento.titulo",
    rotulo: "Título do orçamento",
    exemplo: "Plano de tratamento",
  },
  {
    grupo: "Orçamento",
    chave: "orcamento.valor_total",
    rotulo: "Valor total",
    exemplo: "R$ 1.500,00",
  },
  {
    grupo: "Orçamento",
    chave: "orcamento.entrada",
    rotulo: "Valor de entrada",
    exemplo: "R$ 300,00",
  },
  {
    grupo: "Orçamento",
    chave: "orcamento.parcelas",
    rotulo: "Número de parcelas",
    exemplo: "5 parcelas",
  },
  {
    grupo: "Orçamento",
    chave: "orcamento.forma_pagamento",
    rotulo: "Forma de pagamento",
    exemplo: "Cartão de crédito",
  },
  {
    grupo: "Documento",
    chave: "documento.data",
    rotulo: "Data atual",
    exemplo: "data de hoje",
  },
  {
    grupo: "Documento",
    chave: "documento.data_extenso",
    rotulo: "Data por extenso",
    exemplo: "cidade, data de hoje por extenso",
  },
  {
    grupo: "Documento",
    chave: "documento.codigo",
    rotulo: "Código do documento",
    exemplo: "DOC-2026-0001",
  },
  {
    grupo: "Campos adicionais",
    chave: "campo.regiao_tratada",
    rotulo: "Região tratada",
    exemplo: "Lábios",
  },
  {
    grupo: "Campos adicionais",
    chave: "campo.produto_utilizado",
    rotulo: "Produto utilizado",
    exemplo: "Ácido hialurônico",
  },
  {
    grupo: "Campos adicionais",
    chave: "campo.lote",
    rotulo: "Lote do produto",
    exemplo: "LOTE-001",
  },
  {
    grupo: "Campos adicionais",
    chave: "campo.quantidade_sessoes",
    rotulo: "Quantidade de sessões",
    exemplo: "3 sessões",
  },
  {
    grupo: "Documento clínico",
    chave: "receituario.prescricao",
    rotulo: "Medicamentos e posologia da receita (editor estruturado)",
    exemplo: "1. Dipirona monoidratada 500 mg\nQuantidade: 1 caixa\n1 comprimido de 6/6h por 3 dias",
  },
  {
    grupo: "Documento clínico",
    chave: "formula.composicao",
    rotulo: "Composição da fórmula (editor estruturado)",
    exemplo: "Fórmula manipulada\nComponentes e concentrações",
  },
  {
    grupo: "Documento clínico",
    chave: "solicitacao.itens",
    rotulo: "Exames solicitados (editor estruturado)",
    exemplo: "1. Exame: Radiografia panorâmica",
  },
  {
    grupo: "Documento clínico",
    chave: "atestado.texto",
    rotulo: "Texto do atestado (editor estruturado)",
    exemplo: "Texto clínico do atestado",
  },
  {
    grupo: "Documento clínico",
    chave: "atestado.finalidade",
    rotulo: "Finalidade do atestado",
    exemplo: "Afastamento de atividades",
  },
  {
    grupo: "Documento clínico",
    chave: "atestado.periodo",
    rotulo: "Período/afastamento do atestado",
    exemplo: "3 dias a partir de hoje",
  },
  {
    grupo: "Documento clínico",
    chave: "consentimento.procedimento",
    rotulo: "Procedimento do termo de consentimento",
    exemplo: "Procedimento realizado",
  },
  {
    grupo: "Assinaturas",
    chave: "assinatura.paciente",
    rotulo: "Assinatura do paciente",
    exemplo: "Espaço da assinatura",
  },
  {
    grupo: "Assinaturas",
    chave: "assinatura.profissional",
    rotulo: "Assinatura do profissional",
    exemplo: "Espaço da assinatura",
  },
];

// Exemplo da prévia: data atual de Brasília, nunca data fixa.
function exemploParametro(parametro: ParametroDocumento): string {
  const agora = new Date();
  if (parametro.chave === "documento.data") {
    return new Intl.DateTimeFormat("pt-BR", {
      timeZone: "America/Sao_Paulo",
    }).format(agora);
  }
  if (parametro.chave === "documento.data_extenso") {
    const extenso = new Intl.DateTimeFormat("pt-BR", {
      timeZone: "America/Sao_Paulo",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(agora);
    return extenso;
  }
  return parametro.exemplo;
}

function obterMensagemErro(erro: unknown) {
  if (axios.isAxiosError(erro)) {
    const dados = erro.response?.data as
      | {
          erro?: string;
          mensagem?: string;
        }
      | undefined;

    return (
      dados?.erro ||
      dados?.mensagem ||
      erro.message
    );
  }

  if (erro instanceof Error) {
    return erro.message;
  }

  return "Não foi possível concluir a operação.";
}

function textoOuNull(texto: string) {
  const valor = texto.trim();

  return valor || null;
}

function escaparHtml(valor: string) {
  return valor
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function formatarData(valor: string) {
  return new Date(valor).toLocaleString(
    "pt-BR",
  );
}

function ModelosDocumentos() {
  const { usuario, areaAtiva } = useAuth();

  const editorRef =
    useRef<HTMLDivElement | null>(null);

  const selecaoEditorRef =
    useRef<Range | null>(null);

  const [tamanhoFonte, setTamanhoFonte] =
    useState("12");

  const [modelos, setModelos] =
    useState<ModeloDocumento[]>([]);

  const [
    tiposDocumentos,
    setTiposDocumentos,
  ] = useState<TipoDocumentoModelo[]>([]);

  const [formulario, setFormulario] =
    useState<FormularioModelo>({
      ...formularioInicial,
      areaSistema: areaAtiva || "AMBAS",
    });

  const [
    modeloEmEdicao,
    setModeloEmEdicao,
  ] = useState<ModeloDocumento | null>(null);

  const [busca, setBusca] = useState("");
  const [escopoFiltro, setEscopoFiltro] = useState<"" | "PROPRIA" | "AMBAS">("");
  // Backend já filtra por área (null = Ambas): frontend não esconde
  // modelo por área/nome. O filtro abaixo é só o recorte que a
  // própria pessoa escolheu no seletor de área da listagem.
  const modelosExibidos = modelos.filter((modelo) => {
    if (!escopoFiltro) return true;
    const selo = seloAreaModelo(modelo.areaSistema);
    if (escopoFiltro === "AMBAS") return selo === "Ambas";
    return selo !== "Ambas";
  });
  const [grupoParametro, setGrupoParametro] =
    useState("Paciente");

  const [carregando, setCarregando] =
    useState(true);

  const [salvando, setSalvando] =
    useState(false);

  const [erro, setErro] = useState("");

  const gruposParametros = useMemo(
    () => [
      ...new Set(
        parametrosDocumento.map(
          (parametro) => parametro.grupo,
        ),
      ),
    ],
    [],
  );

  const parametrosFiltrados = useMemo(
    () =>
      parametrosDocumento.filter(
        (parametro) =>
          parametro.grupo === grupoParametro,
      ),
    [grupoParametro],
  );

  async function carregarDados() {
    try {
      setCarregando(true);
      setErro("");

      const [
        respostaModelos,
        respostaTipos,
      ] = await Promise.all([
        listarTodosModelosDocumentos({
          busca: busca.trim() || undefined,
        }),

        listarTiposDocumentosParaModelo(),
      ]);

      setModelos(
        [...respostaModelos.itens].sort(
          (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
        ),
      );
      setTiposDocumentos(respostaTipos);
    }
    catch (erroCarregamento) {
      console.error(erroCarregamento);

      setErro(
        obterMensagemErro(
          erroCarregamento,
        ),
      );
    }
    finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    void carregarDados();
    const aoVoltar = () => {
      if (document.visibilityState === "visible") void carregarDados();
    };
    window.addEventListener("focus", aoVoltar);
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      window.removeEventListener("focus", aoVoltar);
      document.removeEventListener("visibilitychange", aoVoltar);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (editorRef.current) {
      editorRef.current.innerHTML =
        conteudoInicial;
    }
  }, []);

  // Envolve cada nó de texto da seleção num elemento novo, sem
  // tocar em blocos/<br>/espaços: formatação nunca junta frases
  // removendo quebra (varredura 18, "PDF.TESTE"). Se todos os nós
  // já estão dentro da mesma tag, desembrulha (liga/desliga).
  function envolverSelecao(
    criarElemento: () => HTMLElement,
    tagDesembrulhar?: string,
  ): boolean {
    const editor = editorRef.current;
    const selecao = window.getSelection();

    if (
      !editor ||
      !selecao ||
      selecao.rangeCount === 0 ||
      selecao.isCollapsed ||
      !editor.contains(selecao.anchorNode)
    ) {
      return false;
    }

    const range = selecao.getRangeAt(0);

    // Parte os nós de texto nas bordas da seleção (fim primeiro
    // para não deslocar o início).
    if (
      range.endContainer.nodeType === Node.TEXT_NODE &&
      range.endOffset > 0 &&
      range.endOffset <
        (range.endContainer.textContent || "").length
    ) {
      (range.endContainer as Text).splitText(range.endOffset);
    }
    if (
      range.startContainer.nodeType === Node.TEXT_NODE &&
      range.startOffset > 0 &&
      range.startOffset <
        (range.startContainer.textContent || "").length
    ) {
      const restante = (range.startContainer as Text).splitText(
        range.startOffset,
      );
      range.setStart(restante, 0);
    }

    const nos: Text[] = [];
    const caminhante = document.createTreeWalker(
      editor,
      NodeFilter.SHOW_TEXT,
    );
    let noAtual = caminhante.nextNode();
    while (noAtual) {
      const texto = noAtual as Text;
      if (
        range.intersectsNode(texto) &&
        (texto.textContent || "").trim()
      ) {
        nos.push(texto);
      }
      noAtual = caminhante.nextNode();
    }

    if (nos.length === 0) {
      return false;
    }

    const ancestrais = tagDesembrulhar
      ? nos.map((no) => {
          let atual: Node | null = no.parentNode;
          while (atual && atual !== editor) {
            if (
              atual instanceof HTMLElement &&
              atual.tagName === tagDesembrulhar
            ) {
              return atual;
            }
            atual = atual.parentNode;
          }
          return null;
        })
      : [];

    if (
      tagDesembrulhar &&
      ancestrais.every((ancestral) => ancestral !== null)
    ) {
      for (const ancestral of new Set(ancestrais)) {
        const pai = ancestral?.parentNode;
        if (!ancestral || !pai) continue;
        while (ancestral.firstChild) {
          pai.insertBefore(ancestral.firstChild, ancestral);
        }
        pai.removeChild(ancestral);
      }
      salvarSelecaoEditor();
      return true;
    }

    const envolvidos: HTMLElement[] = [];
    for (const no of nos) {
      const elemento = criarElemento();
      no.parentNode?.insertBefore(elemento, no);
      elemento.appendChild(no);
      envolvidos.push(elemento);
    }

    const novoRange = document.createRange();
    novoRange.setStartBefore(envolvidos[0]);
    novoRange.setEndAfter(envolvidos[envolvidos.length - 1]);
    selecao.removeAllRanges();
    selecao.addRange(novoRange);
    salvarSelecaoEditor();
    return true;
  }

  function executarComando(
    comando: string,
    valor?: string,
  ) {
    const editor = editorRef.current;
    if (!editor) {
      return;
    }
    editor.focus();

    // Formatação inline manual (sem execCommand): preserva
    // quebra/espaço entre frases por construção.
    const tagsInline: Record<string, string> = {
      bold: "STRONG",
      italic: "EM",
      underline: "U",
    };
    const tag = tagsInline[comando];
    if (tag) {
      const htmlAntes = editor.innerHTML;
      if (
        envolverSelecao(
          () => document.createElement(tag),
          tag,
        )
      ) {
        if (!quebrasPreservadas(htmlAntes, editor.innerHTML)) {
          editor.innerHTML = htmlAntes;
        }
        return;
      }
      // Sem seleção: cai no execCommand (estilo de digitação).
    }

    const htmlAntes = editor.innerHTML;
    document.execCommand(
      comando,
      false,
      valor,
    );
    // Guarda: comando de bloco que juntar frases é desfeito —
    // preservar o texto vale mais que aplicar a formatação.
    if (!quebrasPreservadas(htmlAntes, editor.innerHTML)) {
      editor.innerHTML = htmlAntes;
    }
    salvarSelecaoEditor();
  }

  function salvarSelecaoEditor() {
    const selecao = window.getSelection();

    if (
      selecao &&
      selecao.rangeCount > 0 &&
      editorRef.current?.contains(
        selecao.anchorNode,
      )
    ) {
      selecaoEditorRef.current =
        selecao.getRangeAt(0).cloneRange();
    }
  }

  function aplicarTamanhoFonte(
    tamanhoPt: number,
  ) {
    const editor = editorRef.current;

    if (!editor) {
      return;
    }

    editor.focus();

    const selecao = window.getSelection();
    const salva = selecaoEditorRef.current;

    if (selecao && salva) {
      selecao.removeAllRanges();
      selecao.addRange(salva);
    }

    if (
      !selecao ||
      selecao.rangeCount === 0 ||
      !editor.contains(selecao.anchorNode)
    ) {
      return;
    }

    if (selecao.isCollapsed) {
      // Sem seleção, o tamanho vale para o parágrafo/bloco inteiro.
      let bloco: Node | null =
        selecao.anchorNode;

      while (
        bloco &&
        bloco !== editor &&
        !(
          bloco instanceof HTMLElement &&
          /^(P|H1|H2|H3|LI|DIV)$/.test(
            bloco.tagName,
          )
        )
      ) {
        bloco = bloco.parentNode;
      }

      if (
        bloco instanceof HTMLElement &&
        bloco !== editor
      ) {
        bloco.style.fontSize =
          `${tamanhoPt}pt`;
      }

      salvarSelecaoEditor();
      return;
    }

    // Wrap manual por nó de texto (varredura 18): o caminho antigo
    // (execCommand fontSize + reescrever innerHTML) podia remover
    // a quebra entre frases ("PDF.TESTE"). Blocos, <br> e espaços
    // ficam intactos; só o texto selecionado ganha o tamanho.
    const htmlAntes = editor.innerHTML;
    const aplicado = envolverSelecao(() => {
      const span = document.createElement("span");
      span.style.fontSize = `${tamanhoPt}pt`;
      return span;
    });

    if (aplicado && !quebrasPreservadas(htmlAntes, editor.innerHTML)) {
      editor.innerHTML = htmlAntes;
    }

    salvarSelecaoEditor();
  }

  function inserirParametro(chave: string) {
    editorRef.current?.focus();

    document.execCommand(
      "insertText",
      false,
      `{{${chave}}}`,
    );
  }

  function iniciarArraste(
    evento: DragEvent<HTMLButtonElement>,
    chave: string,
  ) {
    evento.dataTransfer.setData(
      "text/plain",
      `{{${chave}}}`,
    );

    evento.dataTransfer.effectAllowed =
      "copy";
  }

  function soltarNoEditor(
    evento: DragEvent<HTMLDivElement>,
  ) {
    evento.preventDefault();

    const texto = evento.dataTransfer.getData(
      "text/plain",
    );

    if (!texto) {
      return;
    }

    const documentoComCaret =
      document as Document & {
        caretRangeFromPoint?: (
          x: number,
          y: number,
        ) => Range | null;
      };

    const range =
      documentoComCaret.caretRangeFromPoint?.(
        evento.clientX,
        evento.clientY,
      );

    const selecao = window.getSelection();

    if (range && selecao) {
      selecao.removeAllRanges();
      selecao.addRange(range);
    }

    editorRef.current?.focus();

    document.execCommand(
      "insertText",
      false,
      texto,
    );
  }

  function limparFormulario() {
    setFormulario({ ...formularioInicial, areaSistema: areaAtiva || "AMBAS" });
    setModeloEmEdicao(null);
    setErro("");

    if (editorRef.current) {
      editorRef.current.innerHTML =
        conteudoInicial;
    }
  }

  function editarModelo(
    modelo: ModeloDocumento,
  ) {
    setModeloEmEdicao(modelo);

    setFormulario({
      nome: modelo.nome,
      descricao: modelo.descricao || "",
      tipoDocumentoId:
        modelo.tipoDocumentoId,
      areaSistema: modelo.areaSistema || "AMBAS",
      orientacao: modelo.orientacao,
      exigeAssinaturaPaciente:
        modelo.exigeAssinaturaPaciente,
      exigeAssinaturaProfissional:
        modelo.exigeAssinaturaProfissional,
      ativo: modelo.ativo,
    });

    requestAnimationFrame(() => {
      if (editorRef.current) {
        editorRef.current.innerHTML =
          modelo.conteudoHtml;
      }

      window.scrollTo({
        top: 0,
        behavior: "smooth",
      });
    });
  }

  function selecionarTipoDocumento(
    tipoDocumentoId: string,
  ) {
    const tipo = tiposDocumentos.find(
      (item) =>
        item.id === tipoDocumentoId,
    );

    setFormulario((atual) => ({
      ...atual,
      tipoDocumentoId,

      exigeAssinaturaPaciente:
        tipo?.assinaturaPaciente ??
        atual.exigeAssinaturaPaciente,

      exigeAssinaturaProfissional:
        tipo?.assinaturaProfissional ??
        atual.exigeAssinaturaProfissional,
    }));
  }

  async function salvarModelo(
    evento: FormEvent<HTMLFormElement>,
  ) {
    evento.preventDefault();

    const conteudoHtml =
      editorRef.current?.innerHTML.trim() ||
      "";

    if (!formulario.nome.trim()) {
      setErro("Informe o nome do modelo.");
      return;
    }

    if (!formulario.tipoDocumentoId) {
      setErro(
        "Selecione o tipo de documento.",
      );

      return;
    }

    if (
      !conteudoHtml ||
      conteudoHtml === "<br>"
    ) {
      setErro(
        "Digite o conteúdo do documento.",
      );

      return;
    }

    const tipoSelecionado = tiposDocumentos.find(
      (item) => item.id === formulario.tipoDocumentoId,
    );
    const erroClinico = erroModeloClinicoSemCampo({
      nome: formulario.nome.trim(),
      conteudoHtml,
      parametros: [],
      tipoDocumento: tipoSelecionado
        ? {
            codigo: tipoSelecionado.codigo,
            categoriaDocumento: tipoSelecionado.categoriaDocumento,
          }
        : null,
    });
    if (erroClinico) {
      setErro(erroClinico);
      return;
    }

    const dados: DadosModeloDocumento = {
      nome: formulario.nome.trim(),

      descricao: textoOuNull(
        formulario.descricao,
      ),

      tipoDocumentoId:
        formulario.tipoDocumentoId,

      conteudoHtml,
      cabecalhoHtml: null,
      rodapeHtml: null,
      orientacao: formulario.orientacao,
      tamanhoPapel: "A4",

      margens: {
        superior: 20,
        direita: 20,
        inferior: 20,
        esquerda: 20,
      },

      exigeAssinaturaPaciente:
        formulario.exigeAssinaturaPaciente,

      exigeAssinaturaProfissional:
        formulario
          .exigeAssinaturaProfissional,

      ativo: formulario.ativo,
      areaSistema:
        formulario.areaSistema,
    };

    try {
      setSalvando(true);
      setErro("");

      if (modeloEmEdicao) {
        await atualizarModeloDocumento(
          modeloEmEdicao.id,
          dados,
        );
      }
      else {
        await criarModeloDocumento(dados);
      }

      await Swal.fire({
        icon: "success",

        title: modeloEmEdicao
          ? "Modelo atualizado"
          : "Modelo criado",

        text: modeloEmEdicao
          ? "Uma nova versão do modelo foi registrada."
          : "O modelo já está disponível para emissão.",
      });

      limparFormulario();
      await carregarDados();
    }
    catch (erroSalvamento) {
      console.error(erroSalvamento);

      setErro(
        obterMensagemErro(
          erroSalvamento,
        ),
      );
    }
    finally {
      setSalvando(false);
    }
  }

  function visualizarModelo() {
    const conteudo =
      editorRef.current?.innerHTML || "";

    const parametrosExemplo =
      Object.fromEntries(
        parametrosDocumento.map(
          (parametro) => [
            parametro.chave,
            exemploParametro(parametro),
          ],
        ),
      ) as Record<string, string>;

    const preenchido = conteudo.replace(
      /\{\{([a-zA-Z0-9_.-]+)\}\}/g,
      (
        marcador,
        chave: string,
      ) =>
        escaparHtml(
          parametrosExemplo[chave] ||
          marcador,
        ),
    );

    const janela = window.open(
      "",
      "_blank",
      "width=900,height=900",
    );

    if (!janela) {
      setErro(
        "O navegador bloqueou a janela de pré-visualização.",
      );

      return;
    }

    janela.document.write(`
      <!doctype html>
      <html lang="pt-BR">
        <head>
          <meta charset="UTF-8">
          <title>Pré-visualização</title>
          <style>
            body {
              margin: 0;
              padding: 30px;
              background: #ece9e2;
              color: #202420;
              font-family: Arial, sans-serif;
            }

            .pagina {
              width: 210mm;
              min-height: 297mm;
              box-sizing: border-box;
              margin: 0 auto;
              padding: 20mm;
              background: #fff;
              box-shadow:
                0 15px 45px
                rgba(0, 0, 0, .18);
              line-height: 1.6;
            }
          </style>
        </head>

        <body>
          <article class="pagina">
            ${preenchido}
          </article>
        </body>
      </html>
    `);

    janela.document.close();
  }

  async function alternarStatus(
    modelo: ModeloDocumento,
  ) {
    try {
      await alterarStatusModeloDocumento(
        modelo.id,
        !modelo.ativo,
      );

      await carregarDados();
    }
    catch (erroStatus) {
      await Swal.fire({
        icon: "error",
        title:
          "Não foi possível alterar",

        text:
          obterMensagemErro(erroStatus),
      });
    }
  }

  async function removerModelo(
    modelo: ModeloDocumento,
  ) {
    const confirmacao =
      await Swal.fire({
        icon: "warning",
        title: "Excluir modelo?",

        text:
          "Modelos que já possuem documentos emitidos serão apenas inativados.",

        showCancelButton: true,
        confirmButtonText: "Excluir",
        cancelButtonText: "Cancelar",
        confirmButtonColor: "#b84242",
      });

    if (!confirmacao.isConfirmed) {
      return;
    }

    try {
      await excluirModeloDocumento(
        modelo.id,
      );

      await carregarDados();
    }
    catch (erroExclusao) {
      await Swal.fire({
        icon: "error",

        title:
          "Não foi possível excluir",

        text:
          obterMensagemErro(
            erroExclusao,
          ),
      });
    }
  }

  const podeEditar =
    usuario?.perfil === "ADMIN" ||
    usuario?.perfil === "PROFISSIONAL";

  return (
    <main className="modelos-documentos">
      <header className="modelos-documentos__cabecalho">
        <div>
          <span>
            Documentos clínicos e administrativos
          </span>

          <h1>
            Modelos de Documentos
          </h1>

        </div>

        <button
          type="button"
          onClick={() =>
            void carregarDados()
          }
          disabled={carregando}
        >
          <FiRefreshCw />
          Atualizar
        </button>
      </header>

      {erro && (
        <div
          className="modelos-documentos__erro"
          role="alert"
        >
          {erro}
        </div>
      )}

      {podeEditar && (
        <form
          className="modelos-documentos__editor-card"
          onSubmit={salvarModelo}
        >
          <div className="modelos-documentos__editor-topo">
            <div>
              <FiFileText />

              <div>
                <h2>
                  {modeloEmEdicao
                    ? `Editando: ${modeloEmEdicao.nome}`
                    : "Criar modelo de documento"}
                </h2>

              </div>
            </div>

            {modeloEmEdicao && (
              <button
                type="button"
                className="secundario"
                onClick={limparFormulario}
              >
                <FiX />
                Cancelar edição
              </button>
            )}
          </div>

          <div className="modelos-documentos__dados">
            <label className="campo-duplo">
              <span>
                Nome do modelo *
              </span>

              <input
                value={formulario.nome}
                onChange={(evento) =>
                  setFormulario(
                    (atual) => ({
                      ...atual,
                      nome:
                        evento.target.value,
                    }),
                  )
                }
                placeholder={exemplosPorArea.modeloDocumento(areaAtiva)}
                required
              />
            </label>

            <label>
              <span>
                Tipo de documento *
              </span>

              <select
                value={
                  formulario.tipoDocumentoId
                }
                onChange={(evento) =>
                  selecionarTipoDocumento(
                    evento.target.value,
                  )
                }
                required
              >
                <option value="">
                  Selecione
                </option>

                {tiposDocumentos.map((tipo) => (
                  <option
                    key={tipo.id}
                    value={tipo.id}
                    title={rotuloModeloComArea(tipo.nome, tipo.areaSistema)}
                  >
                    {rotuloModeloComArea(tipo.nome, tipo.areaSistema)}
                  </option>
                ))}
              </select>
              {tiposDocumentos.length === 0 && (
                <small>
                  Nenhum tipo ativo encontrado. Cadastre/ative em{" "}
                  <a href="/tipos-documentos">Tipos de Documentos</a> e
                  clique em Atualizar.
                </small>
              )}
            </label>

            <label>
              <span>Área do modelo *</span>
              <select
                value={formulario.areaSistema}
                onChange={(evento) =>
                  setFormulario((atual) => ({
                    ...atual,
                    areaSistema: evento.target.value,
                  }))
                }
              >
                <option value={areaAtiva || "AMBAS"}>
                  {areaAtiva === "ODONTOLOGIA" ? "Odontologia" : "Harmonização"}{" "}
                  (esta área)
                </option>
                <option value="AMBAS">Ambas as áreas</option>
                {formulario.areaSistema !== "AMBAS" &&
                  formulario.areaSistema !== areaAtiva && (
                    <option value={formulario.areaSistema}>
                      {seloAreaModelo(formulario.areaSistema)} (área atual do
                      modelo)
                    </option>
                  )}
              </select>
            </label>

            <label>
              <span>
                Orientação
              </span>

              <select
                value={formulario.orientacao}
                onChange={(evento) =>
                  setFormulario(
                    (atual) => ({
                      ...atual,

                      orientacao:
                        evento.target.value,
                    }),
                  )
                }
              >
                <option value="RETRATO">
                  Retrato
                </option>

                <option value="PAISAGEM">
                  Paisagem
                </option>
              </select>
            </label>

            <label className="campo-completo">
              <span>
                Descrição
              </span>

              <input
                value={formulario.descricao}
                onChange={(evento) =>
                  setFormulario(
                    (atual) => ({
                      ...atual,

                      descricao:
                        evento.target.value,
                    }),
                  )
                }
                placeholder="Explique quando este modelo deve ser utilizado"
              />
            </label>

            <label className="checkbox">
              <input
                type="checkbox"
                checked={
                  formulario
                    .exigeAssinaturaPaciente
                }
                onChange={(evento) =>
                  setFormulario(
                    (atual) => ({
                      ...atual,

                      exigeAssinaturaPaciente:
                        evento.target.checked,
                    }),
                  )
                }
              />

              <span>
                Exige assinatura do paciente
              </span>
            </label>

            <label className="checkbox">
              <input
                type="checkbox"
                checked={
                  formulario
                    .exigeAssinaturaProfissional
                }
                onChange={(evento) =>
                  setFormulario(
                    (atual) => ({
                      ...atual,

                      exigeAssinaturaProfissional:
                        evento.target.checked,
                    }),
                  )
                }
              />

              <span>
                Exige assinatura do profissional
              </span>
            </label>

            <label className="checkbox">
              <input
                type="checkbox"
                checked={formulario.ativo}
                onChange={(evento) =>
                  setFormulario(
                    (atual) => ({
                      ...atual,
                      ativo:
                        evento.target.checked,
                    }),
                  )
                }
              />

              <span>
                Modelo ativo
              </span>
            </label>
          </div>

          <section className="modelos-documentos__parametros">
            <header>
              <FiType />

              <div>
                <h3>
                  Parâmetros utilizáveis
                </h3>

              </div>
            </header>

            <div className="modelos-documentos__grupos">
              {gruposParametros.map(
                (grupo) => (
                  <button
                    key={grupo}
                    type="button"
                    className={
                      grupoParametro === grupo
                        ? "ativo"
                        : ""
                    }
                    onClick={() =>
                      setGrupoParametro(grupo)
                    }
                  >
                    {grupo}
                  </button>
                ),
              )}
            </div>

            <div className="modelos-documentos__chips">
              {parametrosFiltrados.map(
                (parametro) => (
                  <button
                    key={parametro.chave}
                    type="button"
                    draggable
                    title={`Exemplo: ${exemploParametro(parametro)}`}
                    onDragStart={(evento) =>
                      iniciarArraste(
                        evento,
                        parametro.chave,
                      )
                    }
                    onClick={() =>
                      inserirParametro(
                        parametro.chave,
                      )
                    }
                  >
                    {parametro.rotulo}
                  </button>
                ),
              )}
            </div>
          </section>

          <div className="modelos-documentos__barra">
            <button
              type="button"
              title="Negrito"
              onClick={() =>
                executarComando("bold")
              }
            >
              <FiBold />
            </button>

            <button
              type="button"
              title="Itálico"
              onClick={() =>
                executarComando("italic")
              }
            >
              <FiItalic />
            </button>

            <button
              type="button"
              title="Sublinhado"
              onClick={() =>
                executarComando("underline")
              }
            >
              <FiUnderline />
            </button>

            <span />

            <button
              type="button"
              title="Alinhar à esquerda"
              onClick={() =>
                executarComando(
                  "justifyLeft",
                )
              }
            >
              <FiAlignLeft />
            </button>

            <button
              type="button"
              title="Centralizar"
              onClick={() =>
                executarComando(
                  "justifyCenter",
                )
              }
            >
              <FiAlignCenter />
            </button>

            <button
              type="button"
              title="Alinhar à direita"
              onClick={() =>
                executarComando(
                  "justifyRight",
                )
              }
            >
              <FiAlignRight />
            </button>

            <button
              type="button"
              title="Justificar"
              onClick={() =>
                executarComando(
                  "justifyFull",
                )
              }
            >
              <FiAlignJustify />
            </button>

            <span />

            <button
              type="button"
              title="Lista"
              onClick={() =>
                executarComando(
                  "insertUnorderedList",
                )
              }
            >
              <FiList />
            </button>

            <span />

            <select
              aria-label="Tamanho da fonte"
              title="Tamanho da fonte"
              value={tamanhoFonte}
              onChange={(evento) => {
                setTamanhoFonte(
                  evento.target.value,
                );
                aplicarTamanhoFonte(
                  Number(evento.target.value),
                );
              }}
            >
              {TAMANHOS_FONTE_DOCUMENTO.map(
                (tamanho) => (
                  <option
                    key={tamanho}
                    value={tamanho}
                  >
                    {tamanho}
                  </option>
                ),
              )}
            </select>

            <select
              aria-label="Formato do texto"
              defaultValue="p"
              onChange={(evento) =>
                executarComando(
                  "formatBlock",
                  evento.target.value,
                )
              }
            >
              <option value="p">
                Parágrafo
              </option>

              <option value="h1">
                Título 1
              </option>

              <option value="h2">
                Título 2
              </option>

              <option value="h3">
                Título 3
              </option>
            </select>
          </div>

          <div
            className={`modelos-documentos__pagina ${
              formulario.orientacao ===
              "PAISAGEM"
                ? "paisagem"
                : ""
            }`}
          >
            <div
              ref={editorRef}
              className="modelos-documentos__area-editavel"
              contentEditable
              suppressContentEditableWarning
              onMouseUp={salvarSelecaoEditor}
              onKeyUp={salvarSelecaoEditor}
              onBlur={salvarSelecaoEditor}
              onDragOver={(evento) =>
                evento.preventDefault()
              }
              onDrop={soltarNoEditor}
            />
          </div>

          <footer className="modelos-documentos__acoes">
            <button
              type="button"
              className="secundario"
              onClick={limparFormulario}
              disabled={salvando}
            >
              Limpar
            </button>

            <button
              type="button"
              className="secundario"
              onClick={visualizarModelo}
            >
              <FiEye />
              Visualizar
            </button>

            <button
              type="submit"
              disabled={salvando}
            >
              <FiSave />

              {salvando
                ? "Salvando..."
                : modeloEmEdicao
                  ? "Salvar nova versão"
                  : "Salvar modelo"}
            </button>
          </footer>
        </form>
      )}

      <section className="modelos-documentos__listagem">
        <header>
          <div>
            <FiFileText />

            <div>
              <h2>
                Modelos cadastrados
              </h2>

            </div>
          </div>

          <div className="modelos-documentos__pesquisa">
            <select
              aria-label="Área do modelo"
              value={escopoFiltro}
              onChange={(evento) =>
                setEscopoFiltro(evento.target.value as "" | "PROPRIA" | "AMBAS")
              }
            >
              <option value="">Área: esta área + Ambas</option>
              <option value="PROPRIA">Somente esta área</option>
              <option value="AMBAS">Ambas as áreas (compartilhado/legado)</option>
            </select>
            <input
              value={busca}
              onChange={(evento) =>
                setBusca(evento.target.value)
              }
              placeholder="Pesquisar modelos"
              onKeyDown={(evento) => {
                if (evento.key === "Enter") {
                  void carregarDados();
                }
              }}
            />

            <button
              type="button"
              onClick={() =>
                void carregarDados()
              }
            >
              <FiSearch />
              Pesquisar
            </button>
          </div>
        </header>

        {carregando ? (
          <div className="modelos-documentos__vazio">
            Carregando modelos...
          </div>
        ) : modelosExibidos.length === 0 ? (
          <div className="modelos-documentos__vazio">
            Nenhum modelo cadastrado.
          </div>
        ) : (
          <div className="modelos-documentos__cards">
            {modelosExibidos.map((modelo) => (
              <article
                key={modelo.id}
                className={
                  modelo.ativo
                    ? ""
                    : "inativo"
                }
              >
                <header>
                  <div>
                    <FiFileText />

                    <span
                      className={
                        modelo.ativo
                          ? "status ativo"
                          : "status inativo"
                      }
                    >
                      {modelo.ativo
                        ? "Ativo"
                        : "Inativo"}
                    </span>
                  </div>

                  <strong>
                    Versão {modelo.versaoAtual}
                  </strong>
                </header>

                <h3>
                  {modelo.nome}
                </h3>

                <p>
                  {modelo.descricao ||
                    "Sem descrição informada."}
                </p>

                <dl>
                  <div>
                    <dt>Tipo</dt>

                    <dd>
                      {modelo.tipoDocumento.nome} ·{" "}
                      {seloAreaModelo(modelo.areaSistema)}
                    </dd>
                  </div>

                  <div>
                    <dt>Parâmetros</dt>

                    <dd>
                      {modelo.parametros.length}
                    </dd>
                  </div>

                  <div>
                    <dt>
                      Documentos emitidos
                    </dt>

                    <dd>
                      {
                        modelo._count
                          ?.documentos || 0
                      }
                    </dd>
                  </div>

                  <div>
                    <dt>Atualização</dt>

                    <dd>
                      {formatarData(
                        modelo.updatedAt,
                      )}
                    </dd>
                  </div>
                </dl>

                <footer>
                  {podeEditar && (
                    <button
                      type="button"
                      className="editar"
                      onClick={() =>
                        editarModelo(modelo)
                      }
                    >
                      <FiEdit2 />
                      Editar
                    </button>
                  )}

                  {podeEditar && (
                    <button
                      type="button"
                      className="status"
                      onClick={() =>
                        void alternarStatus(
                          modelo,
                        )
                      }
                    >
                      <FiClock />

                      {modelo.ativo
                        ? "Inativar"
                        : "Ativar"}
                    </button>
                  )}

                  {usuario?.perfil ===
                    "ADMIN" && (
                    <button
                      type="button"
                      className="excluir"
                      onClick={() =>
                        void removerModelo(
                          modelo,
                        )
                      }
                    >
                      <FiTrash2 />
                      Excluir
                    </button>
                  )}
                </footer>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

export default ModelosDocumentos;