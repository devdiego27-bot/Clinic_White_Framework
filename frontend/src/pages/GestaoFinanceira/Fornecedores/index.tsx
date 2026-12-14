import axios from "axios";

import {
  useEffect,
  useMemo,
  useState,
} from "react";

import type {
  FormEvent,
} from "react";

import {
  FiCheckCircle,
  FiEdit2,
  FiPlus,
  FiRefreshCw,
  FiSearch,
  FiTrash2,
  FiTruck,
  FiX,
} from "react-icons/fi";

import Swal from "sweetalert2";

import {
  alterarStatusFornecedor,
  atualizarFornecedor,
  criarFornecedor,
  excluirFornecedor,
  listarFornecedores,
} from "../../../services/fornecedores";

import type {
  DadosFornecedor,
  FiltrosFornecedores,
  Fornecedor,
  ResumoFornecedores,
} from "../../../types/fornecedores";

import { useAuth } from "../../../contexts/AuthContext";
import "./fornecedores.css";

const estados = [
  "AC",
  "AL",
  "AP",
  "AM",
  "BA",
  "CE",
  "DF",
  "ES",
  "GO",
  "MA",
  "MT",
  "MS",
  "MG",
  "PA",
  "PB",
  "PR",
  "PE",
  "PI",
  "RJ",
  "RN",
  "RS",
  "RO",
  "RR",
  "SC",
  "SP",
  "SE",
  "TO",
];

interface FormularioFornecedor {
  nomeFantasia: string;
  razaoSocial: string;
  cpfCnpj: string;

  telefone: string;
  whatsapp: string;
  email: string;

  cep: string;
  rua: string;
  numero: string;
  bairro: string;
  cidade: string;
  estado: string;
  complemento: string;

  contatoResponsavel: string;
  observacoes: string;

  ativo: boolean;
  areaSistema: string;
}

const formularioInicial: FormularioFornecedor = {
  nomeFantasia:
    "",

  razaoSocial:
    "",

  cpfCnpj:
    "",

  telefone:
    "",

  whatsapp:
    "",

  email:
    "",

  cep:
    "",

  rua:
    "",

  numero:
    "",

  bairro:
    "",

  cidade:
    "",

  estado:
    "",

  complemento:
    "",

  contatoResponsavel:
    "",

  observacoes:
    "",

  ativo:
    true,

  areaSistema:
    "",
};

const resumoInicial: ResumoFornecedores = {
  total:
    0,

  ativos:
    0,

  inativos:
    0,

  vinculadosContasPagar:
    0,
};

function somenteDigitos(
  valor: string,
) {
  return valor.replace(
    /\D/g,
    "",
  );
}

function formatarCpfCnpj(
  valor:
    string |
    null,
) {
  const digitos =
    somenteDigitos(
      valor ||
      "",
    );

  if (
    digitos.length <=
    11
  ) {
    return digitos
      .replace(
        /(\d{3})(\d)/,
        "$1.$2",
      )
      .replace(
        /(\d{3})(\d)/,
        "$1.$2",
      )
      .replace(
        /(\d{3})(\d{1,2})$/,
        "$1-$2",
      );
  }

  return digitos
    .slice(
      0,
      14,
    )
    .replace(
      /^(\d{2})(\d)/,
      "$1.$2",
    )
    .replace(
      /^(\d{2})\.(\d{3})(\d)/,
      "$1.$2.$3",
    )
    .replace(
      /\.(\d{3})(\d)/,
      ".$1/$2",
    )
    .replace(
      /(\d{4})(\d)/,
      "$1-$2",
    );
}

function formatarCep(
  valor:
    string |
    null,
) {
  return somenteDigitos(
    valor ||
    "",
  )
    .slice(
      0,
      8,
    )
    .replace(
      /(\d{5})(\d)/,
      "$1-$2",
    );
}

function formatarTelefone(
  valor:
    string |
    null,
) {
  const digitos =
    somenteDigitos(
      valor ||
      "",
    ).slice(
      0,
      11,
    );

  if (
    digitos.length <=
    10
  ) {
    return digitos
      .replace(
        /^(\d{2})(\d)/,
        "($1) $2",
      )
      .replace(
        /(\d{4})(\d)/,
        "$1-$2",
      );
  }

  return digitos
    .replace(
      /^(\d{2})(\d)/,
      "($1) $2",
    )
    .replace(
      /(\d{5})(\d)/,
      "$1-$2",
    );
}

function valorOuNull(
  valor:
    string,
) {
  const texto =
    valor.trim();

  return texto ||
    null;
}

function obterMensagemErro(
  erro:
    unknown,
) {
  if (
    axios.isAxiosError(
      erro,
    )
  ) {
    const dados =
      erro.response
        ?.data as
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

  if (
    erro instanceof
    Error
  ) {
    return erro.message;
  }

  return "Não foi possível concluir a operação.";
}

function converterFornecedorEmFormulario(
  fornecedor:
    Fornecedor,
): FormularioFornecedor {
  return {
    nomeFantasia:
      fornecedor.nomeFantasia ||
      "",

    razaoSocial:
      fornecedor.razaoSocial ||
      "",

    cpfCnpj:
      formatarCpfCnpj(
        fornecedor.cpfCnpj,
      ),

    telefone:
      formatarTelefone(
        fornecedor.telefone,
      ),

    whatsapp:
      formatarTelefone(
        fornecedor.whatsapp,
      ),

    email:
      fornecedor.email ||
      "",

    cep:
      formatarCep(
        fornecedor.cep,
      ),

    rua:
      fornecedor.rua ||
      "",

    numero:
      fornecedor.numero ||
      "",

    bairro:
      fornecedor.bairro ||
      "",

    cidade:
      fornecedor.cidade ||
      "",

    estado:
      fornecedor.estado ||
      "",

    complemento:
      fornecedor.complemento ||
      "",

    contatoResponsavel:
      fornecedor.contatoResponsavel ||
      "",

    observacoes:
      fornecedor.observacoes ||
      "",

    ativo:
      fornecedor.ativo,

    areaSistema:
      fornecedor.areaSistema || "AMBAS",
  };
}

function montarDadosFornecedor(
  formulario:
    FormularioFornecedor,
): DadosFornecedor {
  return {
    nomeFantasia:
      formulario.nomeFantasia
        .trim(),

    razaoSocial:
      valorOuNull(
        formulario.razaoSocial,
      ),

    cpfCnpj:
      valorOuNull(
        somenteDigitos(
          formulario.cpfCnpj,
        ),
      ),

    telefone:
      valorOuNull(
        formulario.telefone,
      ),

    whatsapp:
      valorOuNull(
        formulario.whatsapp,
      ),

    email:
      valorOuNull(
        formulario.email,
      ),

    cep:
      valorOuNull(
        somenteDigitos(
          formulario.cep,
        ),
      ),

    rua:
      valorOuNull(
        formulario.rua,
      ),

    numero:
      valorOuNull(
        formulario.numero,
      ),

    bairro:
      valorOuNull(
        formulario.bairro,
      ),

    cidade:
      valorOuNull(
        formulario.cidade,
      ),

    estado:
      valorOuNull(
        formulario.estado,
      ),

    complemento:
      valorOuNull(
        formulario.complemento,
      ),

    contatoResponsavel:
      valorOuNull(
        formulario.contatoResponsavel,
      ),

    observacoes:
      valorOuNull(
        formulario.observacoes,
      ),

    ativo:
      formulario.ativo,

    areaSistema:
      formulario.areaSistema || undefined,
  };
}

function Fornecedores({
  aoAlterar,
}: {
  aoAlterar?: () => void | Promise<void>;
} = {}) {
  const { areaAtiva } = useAuth();
  const [
    fornecedores,
    setFornecedores,
  ] =
    useState<Fornecedor[]>(
      [],
    );

  const [
    resumo,
    setResumo,
  ] =
    useState<ResumoFornecedores>(
      resumoInicial,
    );

  const [
    formulario,
    setFormulario,
  ] =
    useState<FormularioFornecedor>(
      formularioInicial,
    );

  const [
    filtros,
    setFiltros,
  ] =
    useState<FiltrosFornecedores>({
      busca:
        "",

      cidade:
        "",

      estado:
        "",

      ativo:
        "",
    });

  const [
    filtrosAplicados,
    setFiltrosAplicados,
  ] =
    useState<FiltrosFornecedores>(
      {},
    );

  const [
    fornecedorEmEdicao,
    setFornecedorEmEdicao,
  ] =
    useState<Fornecedor | null>(
      null,
    );

  const [
    carregando,
    setCarregando,
  ] =
    useState(
      true,
    );

  const [
    salvando,
    setSalvando,
  ] =
    useState(
      false,
    );

  const [
    erro,
    setErro,
  ] =
    useState(
      "",
    );

  const tituloFormulario =
    fornecedorEmEdicao
      ? "Editar fornecedor"
      : "Cadastrar fornecedor";

  const possuiFiltros =
    useMemo(
      () =>
        Object.values(
          filtrosAplicados,
        ).some(
          (
            valor,
          ) =>
            Boolean(
              valor,
            ),
        ),

      [
        filtrosAplicados,
      ],
    );

  async function carregarFornecedores(
    filtrosConsulta:
      FiltrosFornecedores =
        filtrosAplicados,
  ) {
    try {
      setCarregando(
        true,
      );

      setErro(
        "",
      );

      const resposta =
        await listarFornecedores(
          filtrosConsulta,
        );

      setFornecedores(
        [...new Map(resposta.fornecedores.map((f) => [f.id, f])).values()].sort(
          (a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime(),
        ),
      );

      setResumo(
        resposta.resumo,
      );
    } catch (
      erroCarregamento
    ) {
      console.error(
        erroCarregamento,
      );

      setErro(
        obterMensagemErro(
          erroCarregamento,
        ),
      );
    } finally {
      setCarregando(
        false,
      );
    }
  }

  useEffect(
    () => {
      void carregarFornecedores(
        filtrosAplicados,
      );
    },

    [
      filtrosAplicados,
      // Trocar de ambiente recarrega: fornecedor de uma área só
      // não aparece na outra.
      areaAtiva,
    ],
  );

  function atualizarCampo<
    Chave extends
      keyof FormularioFornecedor,
  >(
    campo:
      Chave,

    valor:
      FormularioFornecedor[Chave],
  ) {
    setFormulario(
      (
        atual,
      ) => ({
        ...atual,

        [campo]:
          valor,
      }),
    );
  }

  function limparFormulario() {
    setFormulario(
      formularioInicial,
    );

    setFornecedorEmEdicao(
      null,
    );

    setErro(
      "",
    );
  }

  function iniciarEdicao(
    fornecedor:
      Fornecedor,
  ) {
    setFornecedorEmEdicao(
      fornecedor,
    );

    setFormulario(
      converterFornecedorEmFormulario(
        fornecedor,
      ),
    );

    setErro(
      "",
    );

    document
      .getElementById(
        "formulario-fornecedor",
      )
      ?.scrollIntoView({
        behavior:
          "smooth",

        block:
          "start",
      });
  }

  async function salvarFornecedor(
    evento:
      FormEvent<HTMLFormElement>,
  ) {
    evento.preventDefault();

    if (
      !formulario.nomeFantasia
        .trim()
    ) {
      setErro(
        "Informe o nome fantasia ou o nome do fornecedor.",
      );

      return;
    }

    if (!(formulario.areaSistema || areaAtiva)) {
      setErro("Selecione a área do fornecedor (Odontologia, Harmonização ou Ambas).");
      return;
    }
    try {
      setSalvando(true);
      setErro("");
      const dados = montarDadosFornecedor({
        ...formulario,
        areaSistema: formulario.areaSistema || areaAtiva || "",
      });

      if (
        fornecedorEmEdicao
      ) {
        await atualizarFornecedor(
          fornecedorEmEdicao.id,
          dados,
        );
      }
      else {
        await criarFornecedor(
          dados,
        );
      }

      await Swal.fire({
        icon:
          "success",

        title:
          fornecedorEmEdicao
            ? "Fornecedor atualizado"
            : "Fornecedor cadastrado",

        text:
          fornecedorEmEdicao
            ? "Os dados do fornecedor foram atualizados."
            : "O fornecedor foi cadastrado com sucesso.",

        confirmButtonText:
          "Continuar",
      });

      limparFormulario();

      await carregarFornecedores(
        filtrosAplicados,
      );
      if (aoAlterar) await aoAlterar();
    } catch (
      erroSalvamento
    ) {
      console.error(
        erroSalvamento,
      );

      setErro(
        obterMensagemErro(
          erroSalvamento,
        ),
      );
    } finally {
      setSalvando(
        false,
      );
    }
  }

  async function alternarStatus(
    fornecedor:
      Fornecedor,
  ) {
    const novoStatus =
      !fornecedor.ativo;

    const confirmacao =
      await Swal.fire({
        icon:
          "question",

        title:
          novoStatus
            ? "Ativar fornecedor?"
            : "Desativar fornecedor?",

        text:
          novoStatus
            ? "O fornecedor poderá ser selecionado novamente nas contas a pagar."
            : "O fornecedor deixará de aparecer nas novas contas a pagar.",

        showCancelButton:
          true,

        confirmButtonText:
          novoStatus
            ? "Ativar"
            : "Desativar",

        cancelButtonText:
          "Cancelar",
      });

    if (
      !confirmacao.isConfirmed
    ) {
      return;
    }

    try {
      await alterarStatusFornecedor(
        fornecedor.id,
        novoStatus,
      );

      await carregarFornecedores(
        filtrosAplicados,
      );
      if (aoAlterar) await aoAlterar();
    } catch (
      erroStatus
    ) {
      await Swal.fire({
        icon:
          "error",

        title:
          "Não foi possível alterar",

        text:
          obterMensagemErro(
            erroStatus,
          ),
      });
    }
  }

  async function removerFornecedor(
    fornecedor:
      Fornecedor,
  ) {
    const confirmacao =
      await Swal.fire({
        icon:
          "warning",

        title:
          "Excluir fornecedor?",

        text:
          "Esta ação só será permitida quando não existirem contas a pagar vinculadas.",

        showCancelButton:
          true,

        confirmButtonText:
          "Excluir",

        cancelButtonText:
          "Cancelar",

        confirmButtonColor:
          "#b84242",
      });

    if (
      !confirmacao.isConfirmed
    ) {
      return;
    }

    try {
      await excluirFornecedor(
        fornecedor.id,
      );

      await Swal.fire({
        icon:
          "success",

        title:
          "Fornecedor excluído",

        text:
          "O cadastro foi removido com sucesso.",
      });

      await carregarFornecedores(
        filtrosAplicados,
      );
      if (aoAlterar) await aoAlterar();
    } catch (
      erroExclusao
    ) {
      await Swal.fire({
        icon:
          "error",

        title:
          "Não foi possível excluir",

        text:
          obterMensagemErro(
            erroExclusao,
          ),
      });
    }
  }

  function aplicarFiltros() {
    setFiltrosAplicados({
      busca:
        filtros.busca
          ?.trim(),

      cidade:
        filtros.cidade
          ?.trim(),

      estado:
        filtros.estado,

      ativo:
        filtros.ativo,
    });
  }

  function limparFiltros() {
    const filtrosVazios:
      FiltrosFornecedores = {
        busca:
          "",

        cidade:
          "",

        estado:
          "",

        ativo:
          "",
      };

    setFiltros(
      filtrosVazios,
    );

    setFiltrosAplicados(
      {},
    );
  }

  return (
    <section className="fornecedores-financeiro">
      <header className="fornecedores-financeiro__cabecalho">
        <div>
          <span className="fornecedores-financeiro__etiqueta">
            Cadastro integrado
          </span>

          <h2>
            Fornecedores
          </h2>

          <p>
            Gerencie fornecedores utilizados no financeiro,
            compras e futuras movimentações de estoque.
          </p>
        </div>

        <button
          type="button"
          className="fornecedores-financeiro__atualizar"
          onClick={
            () =>
              void carregarFornecedores(
                filtrosAplicados,
              )
          }
          disabled={
            carregando
          }
        >
          <FiRefreshCw />

          {carregando
            ? "Atualizando..."
            : "Atualizar"}
        </button>
      </header>

      <div className="fornecedores-financeiro__resumo">
        <article>
          <span>
            Total
          </span>

          <strong>
            {resumo.total}
          </strong>
        </article>

        <article>
          <span>
            Ativos
          </span>

          <strong>
            {resumo.ativos}
          </strong>
        </article>

        <article>
          <span>
            Inativos
          </span>

          <strong>
            {resumo.inativos}
          </strong>
        </article>

        <article>
          <span>
            Com contas a pagar nesta área
          </span>

          <strong>
            {resumo.vinculadosContasPagar}
          </strong>
        </article>
      </div>

      {erro && (
        <div
          className="fornecedores-financeiro__erro"
          role="alert"
        >
          {erro}
        </div>
      )}

      <form
        id="formulario-fornecedor"
        className="fornecedores-financeiro__formulario"
        onSubmit={
          salvarFornecedor
        }
      >
        <div className="fornecedores-financeiro__titulo-secao">
          <div>
            <FiTruck />

            <div>
              <h3>
                {tituloFormulario}
              </h3>

              <p>
                Os campos com asterisco são obrigatórios.
              </p>
            </div>
          </div>

          {fornecedorEmEdicao && (
            <button
              type="button"
              className="fornecedores-financeiro__cancelar"
              onClick={
                limparFormulario
              }
            >
              <FiX />

              Cancelar edição
            </button>
          )}
        </div>

        <div className="fornecedores-financeiro__grade-formulario">
          <label>
            <span>
              Nome fantasia ou nome *
            </span>

            <input
              value={
                formulario.nomeFantasia
              }
              onChange={(
                evento,
              ) =>
                atualizarCampo(
                  "nomeFantasia",
                  evento.target.value,
                )
              }
              maxLength={150}
              placeholder="Ex.: Distribuidora Saúde"
              required
            />
          </label>

          <label>
            <span>
              Área do fornecedor *
            </span>

            <select
              required
              data-cadastro-rapido-ignorar="true"
              aria-label="Área do fornecedor"
              value={formulario.areaSistema || areaAtiva || ""}
              onChange={(evento) =>
                atualizarCampo("areaSistema", evento.target.value)
              }
            >
{/* Área travada no ambiente ativo: só área atual ou Ambas. */}
              <option value="">Selecione a área</option>
              {areaAtiva && (
                <option value={areaAtiva}>
                  {areaAtiva === "ODONTOLOGIA"
                    ? "Somente Odontologia"
                    : "Somente Harmonização"}
                </option>
              )}
              <option value="AMBAS">Ambas (compartilhado)</option>
            </select>
          </label>

          <label>
            <span>
              Razão social
            </span>

            <input
              value={
                formulario.razaoSocial
              }
              onChange={(
                evento,
              ) =>
                atualizarCampo(
                  "razaoSocial",
                  evento.target.value,
                )
              }
              maxLength={180}
              placeholder="Razão social da empresa"
            />
          </label>

          <label>
            <span>
              CPF ou CNPJ
            </span>

            <input
              value={
                formulario.cpfCnpj
              }
              onChange={(
                evento,
              ) =>
                atualizarCampo(
                  "cpfCnpj",
                  formatarCpfCnpj(
                    evento.target.value,
                  ),
                )
              }
              maxLength={18}
              placeholder="CPF ou CNPJ"
            />
          </label>

          <label>
            <span>
              Contato responsável
            </span>

            <input
              value={
                formulario.contatoResponsavel
              }
              onChange={(
                evento,
              ) =>
                atualizarCampo(
                  "contatoResponsavel",
                  evento.target.value,
                )
              }
              maxLength={120}
              placeholder="Nome do vendedor ou representante"
            />
          </label>

          <label>
            <span>
              Telefone
            </span>

            <input
              value={
                formulario.telefone
              }
              onChange={(
                evento,
              ) =>
                atualizarCampo(
                  "telefone",
                  formatarTelefone(
                    evento.target.value,
                  ),
                )
              }
              maxLength={15}
              placeholder="(00) 0000-0000"
            />
          </label>

          <label>
            <span>
              WhatsApp
            </span>

            <input
              value={
                formulario.whatsapp
              }
              onChange={(
                evento,
              ) =>
                atualizarCampo(
                  "whatsapp",
                  formatarTelefone(
                    evento.target.value,
                  ),
                )
              }
              maxLength={15}
              placeholder="(00) 00000-0000"
            />
          </label>

          <label>
            <span>
              E-mail
            </span>

            <input
              type="email"
              value={
                formulario.email
              }
              onChange={(
                evento,
              ) =>
                atualizarCampo(
                  "email",
                  evento.target.value,
                )
              }
              placeholder="contato@fornecedor.com.br"
            />
          </label>

          <label>
            <span>
              Situação
            </span>

            <select
              value={
                formulario.ativo
                  ? "true"
                  : "false"
              }
              onChange={(
                evento,
              ) =>
                atualizarCampo(
                  "ativo",
                  evento.target.value ===
                    "true",
                )
              }
            >
              <option value="true">
                Ativo
              </option>

              <option value="false">
                Inativo
              </option>
            </select>
          </label>
        </div>

        <div className="fornecedores-financeiro__subtitulo">
          Endereço
        </div>

        <div className="fornecedores-financeiro__grade-formulario">
          <label>
            <span>
              CEP
            </span>

            <input
              value={
                formulario.cep
              }
              onChange={(
                evento,
              ) =>
                atualizarCampo(
                  "cep",
                  formatarCep(
                    evento.target.value,
                  ),
                )
              }
              maxLength={9}
              placeholder="00000-000"
            />
          </label>

          <label className="campo-duplo">
            <span>
              Rua
            </span>

            <input
              value={
                formulario.rua
              }
              onChange={(
                evento,
              ) =>
                atualizarCampo(
                  "rua",
                  evento.target.value,
                )
              }
              placeholder="Rua ou avenida"
            />
          </label>

          <label>
            <span>
              Número
            </span>

            <input
              value={
                formulario.numero
              }
              onChange={(
                evento,
              ) =>
                atualizarCampo(
                  "numero",
                  evento.target.value,
                )
              }
              placeholder="Número"
            />
          </label>

          <label>
            <span>
              Bairro
            </span>

            <input
              value={
                formulario.bairro
              }
              onChange={(
                evento,
              ) =>
                atualizarCampo(
                  "bairro",
                  evento.target.value,
                )
              }
              placeholder="Bairro"
            />
          </label>

          <label>
            <span>
              Cidade
            </span>

            <input
              value={
                formulario.cidade
              }
              onChange={(
                evento,
              ) =>
                atualizarCampo(
                  "cidade",
                  evento.target.value,
                )
              }
              placeholder="Cidade"
            />
          </label>

          <label>
            <span>
              Estado
            </span>

            <select
              value={
                formulario.estado
              }
              onChange={(
                evento,
              ) =>
                atualizarCampo(
                  "estado",
                  evento.target.value,
                )
              }
            >
              <option value="">
                Selecione
              </option>

              {estados.map(
                (
                  estado,
                ) => (
                  <option
                    key={
                      estado
                    }
                    value={
                      estado
                    }
                  >
                    {estado}
                  </option>
                ),
              )}
            </select>
          </label>

          <label className="campo-duplo">
            <span>
              Complemento
            </span>

            <input
              value={
                formulario.complemento
              }
              onChange={(
                evento,
              ) =>
                atualizarCampo(
                  "complemento",
                  evento.target.value,
                )
              }
              placeholder="Complemento ou referência"
            />
          </label>

          <label className="campo-completo">
            <span>
              Observações
            </span>

            <textarea
              rows={4}
              value={
                formulario.observacoes
              }
              onChange={(
                evento,
              ) =>
                atualizarCampo(
                  "observacoes",
                  evento.target.value,
                )
              }
              placeholder="Condições comerciais e outras informações"
            />
          </label>
        </div>

        <footer className="fornecedores-financeiro__acoes-formulario">
          <button
            type="button"
            className="fornecedores-financeiro__limpar"
            onClick={
              limparFormulario
            }
            disabled={
              salvando
            }
          >
            Limpar
          </button>

          <button
            type="submit"
            className="fornecedores-financeiro__salvar"
            disabled={
              salvando
            }
          >
            {fornecedorEmEdicao
              ? <FiCheckCircle />
              : <FiPlus />}

            {salvando
              ? "Salvando..."
              : fornecedorEmEdicao
                ? "Salvar alterações"
                : "Cadastrar fornecedor"}
          </button>
        </footer>
      </form>

      <section className="fornecedores-financeiro__listagem">
        <div className="fornecedores-financeiro__titulo-secao">
          <div>
            <FiSearch />

            <div>
              <h3>
                Fornecedores cadastrados
              </h3>

              <p>
                Pesquise, filtre e gerencie os registros.
              </p>
            </div>
          </div>
        </div>

        <div className="fornecedores-financeiro__filtros">
          <label>
            <span>
              Pesquisar
            </span>

            <input
              value={
                filtros.busca ||
                ""
              }
              onChange={(
                evento,
              ) =>
                setFiltros(
                  (
                    atual,
                  ) => ({
                    ...atual,

                    busca:
                      evento.target.value,
                  }),
                )
              }
              placeholder="Nome, documento, contato ou telefone"
              onKeyDown={(
                evento,
              ) => {
                if (
                  evento.key ===
                  "Enter"
                ) {
                  aplicarFiltros();
                }
              }}
            />
          </label>

          <label>
            <span>
              Cidade
            </span>

            <input
              value={
                filtros.cidade ||
                ""
              }
              onChange={(
                evento,
              ) =>
                setFiltros(
                  (
                    atual,
                  ) => ({
                    ...atual,

                    cidade:
                      evento.target.value,
                  }),
                )
              }
              placeholder="Cidade"
            />
          </label>

          <label>
            <span>
              Estado
            </span>

            <select
              value={
                filtros.estado ||
                ""
              }
              onChange={(
                evento,
              ) =>
                setFiltros(
                  (
                    atual,
                  ) => ({
                    ...atual,

                    estado:
                      evento.target.value,
                  }),
                )
              }
            >
              <option value="">Estado (UF): todos</option>

              {estados.map(
                (
                  estado,
                ) => (
                  <option
                    key={
                      estado
                    }
                    value={
                      estado
                    }
                  >
                    {estado}
                  </option>
                ),
              )}
            </select>
          </label>

          <label>
            <span>
              Situação
            </span>

            <select
              value={
                filtros.ativo ||
                ""
              }
              onChange={(
                evento,
              ) =>
                setFiltros(
                  (
                    atual,
                  ) => ({
                    ...atual,

                    ativo:
                      evento.target.value as
                        | ""
                        | "true"
                        | "false",
                  }),
                )
              }
            >
              <option value="">Situação: todas (ativos e inativos)</option>

              <option value="true">
                Ativos
              </option>

              <option value="false">
                Inativos
              </option>
            </select>
          </label>

          <div className="fornecedores-financeiro__acoes-filtro">
            <button
              type="button"
              onClick={
                aplicarFiltros
              }
            >
              <FiSearch />

              Filtrar
            </button>

            <button
              type="button"
              className="secundario"
              onClick={
                limparFiltros
              }
              disabled={
                !possuiFiltros &&
                !Object.values(
                  filtros,
                ).some(
                  Boolean,
                )
              }
            >
              Limpar
            </button>
          </div>
        </div>

        {carregando ? (
          <div className="fornecedores-financeiro__vazio">
            Carregando fornecedores...
          </div>
        ) : fornecedores.length ===
          0 ? (
          <div className="fornecedores-financeiro__vazio">
            Nenhum fornecedor encontrado.
          </div>
        ) : (
          <div className="fornecedores-financeiro__tabela-container">
            <table>
              <thead>
                <tr>
                  <th>
                    Fornecedor
                  </th>

                  <th>
                    CPF/CNPJ
                  </th>

                  <th>
                    Contato
                  </th>

                  <th>
                    Localização
                  </th>

                  <th>
                    Contas nesta área
                  </th>

                  <th>
                    Situação
                  </th>

                  <th>
                    Ações
                  </th>
                </tr>
              </thead>

              <tbody>
                {fornecedores.map(
                  (
                    fornecedor,
                  ) => (
                    <tr
                      key={
                        fornecedor.id
                      }
                    >
                      <td>
                        <strong>
                          {fornecedor.nomeFantasia}
                        </strong>

                        {fornecedor.razaoSocial && (
                          <small>
                            {fornecedor.razaoSocial}
                          </small>
                        )}
                        <small>
                          {fornecedor.areaSistema === "ODONTOLOGIA"
                            ? "Somente Odontologia"
                            : fornecedor.areaSistema === "HARMONIZACAO"
                              ? "Somente Harmonização"
                              : "Ambas as áreas (compartilhado)"}
                        </small>
                      </td>

                      <td>
                        {fornecedor.cpfCnpj
                          ? formatarCpfCnpj(
                              fornecedor.cpfCnpj,
                            )
                          : "Não informado"}
                      </td>

                      <td>
                        <span>
                          {fornecedor.contatoResponsavel ||
                            fornecedor.telefone ||
                            fornecedor.whatsapp ||
                            "Não informado"}
                        </span>

                        {fornecedor.email && (
                          <small>
                            {fornecedor.email}
                          </small>
                        )}
                      </td>

                      <td>
                        {[
                          fornecedor.cidade,
                          fornecedor.estado,
                        ]
                          .filter(
                            Boolean,
                          )
                          .join(
                            " - ",
                          ) ||
                          "Não informado"}
                      </td>

                      <td>
                        {fornecedor.contasPagarAreaAtiva ??
                          fornecedor._count?.contasPagar ??
                          0}
                      </td>

                      <td>
                        <button
                          type="button"
                          className={
                            fornecedor.ativo
                              ? "fornecedores-financeiro__status ativo"
                              : "fornecedores-financeiro__status inativo"
                          }
                          onClick={
                            () =>
                              void alternarStatus(
                                fornecedor,
                              )
                          }
                        >
                          {fornecedor.ativo
                            ? "Ativo"
                            : "Inativo"}
                        </button>
                      </td>

                      <td>
                        <div className="fornecedores-financeiro__acoes-tabela">
                          <button
                            type="button"
                            className="editar"
                            onClick={
                              () =>
                                iniciarEdicao(
                                  fornecedor,
                                )
                            }
                            title="Editar fornecedor"
                          >
                            <FiEdit2 />

                            Editar
                          </button>

                          <button
                            type="button"
                            className="excluir"
                            onClick={
                              () =>
                                void removerFornecedor(
                                  fornecedor,
                                )
                            }
                            title="Excluir fornecedor"
                          >
                            <FiTrash2 />

                            Excluir
                          </button>
                        </div>
                      </td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </section>
  );
}

export default Fornecedores;