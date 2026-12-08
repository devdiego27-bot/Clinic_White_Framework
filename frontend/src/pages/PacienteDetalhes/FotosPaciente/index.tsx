import axios from "axios";

import {
  useEffect,
  useMemo,
  useState,
} from "react";

import type {
  ChangeEvent,
  FormEvent,
} from "react";

import api from "../../../services/api";

import type {
  FotoPaciente,
  FotoPacienteFormData,
  TipoFotoPaciente,
} from "../../../types/foto-paciente";

import "./fotos-paciente.css";

interface FotosPacienteProps {
  pacienteId: string;
}

type TipoFotoFormulario =
  | ""
  | TipoFotoPaciente;

interface FormularioFotoState
  extends Omit<
    FotoPacienteFormData,
    "tipo"
  > {
  tipo: TipoFotoFormulario;
}

const LIMITE_ARQUIVO_BYTES =
  10 * 1024 * 1024;

const TIPOS_IMAGEM_PERMITIDOS =
  new Set([
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/heic",
    "image/heif",
  ]);

const EXTENSOES_PERMITIDAS =
  new Set([
    "jpg",
    "jpeg",
    "png",
    "webp",
    "heic",
    "heif",
  ]);

const nomesTipos: Record<
  TipoFotoPaciente,
  string
> = {
  ANTES: "Antes",
  DEPOIS: "Depois",
  FRONTAL: "Frontal",
  PERFIL: "Perfil",
  ANGULO_45: "Ângulo de 45°",
  SORRISO: "Sorriso",
  INTRAORAL: "Intraoral",
  OUTRA: "Outra",
};

const tiposFotos: Array<{
  valor: TipoFotoPaciente;
  nome: string;
}> = [
  {
    valor: "ANTES",
    nome: "Antes",
  },
  {
    valor: "DEPOIS",
    nome: "Depois",
  },
  {
    valor: "FRONTAL",
    nome: "Frontal",
  },
  {
    valor: "PERFIL",
    nome: "Perfil",
  },
  {
    valor: "ANGULO_45",
    nome: "Ângulo de 45°",
  },
  {
    valor: "SORRISO",
    nome: "Sorriso",
  },
  {
    valor: "INTRAORAL",
    nome: "Intraoral",
  },
  {
    valor: "OUTRA",
    nome: "Outra",
  },
];

function obterDataLocalAtual() {
  const agora = new Date();

  const local = new Date(
    agora.getTime() -
      agora.getTimezoneOffset() *
        60 *
        1000,
  );

  return local
    .toISOString()
    .slice(0, 10);
}

function criarFormularioFoto(): FormularioFotoState {
  return {
    tipo: "",
    titulo: "",
    descricao: "",
    dataFoto:
      obterDataLocalAtual(),
  };
}

function formatarData(
  data: string,
) {
  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      timeZone: "UTC",
    },
  ).format(new Date(data));
}

function formatarTamanho(
  bytes: number,
) {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (
    bytes <
    1024 * 1024
  ) {
    return `${(
      bytes / 1024
    ).toFixed(1)} KB`;
  }

  return `${(
    bytes /
    (1024 * 1024)
  ).toFixed(1)} MB`;
}

function obterExtensaoArquivo(
  nomeArquivo: string,
) {
  const partes =
    nomeArquivo
      .toLowerCase()
      .split(".");

  if (partes.length < 2) {
    return "";
  }

  return partes.at(-1) ?? "";
}

function arquivoEhImagemValida(
  arquivo: File,
) {
  const mimeTypeValido =
    TIPOS_IMAGEM_PERMITIDOS.has(
      arquivo.type,
    );

  const extensaoValida =
    EXTENSOES_PERMITIDAS.has(
      obterExtensaoArquivo(
        arquivo.name,
      ),
    );

  return (
    mimeTypeValido ||
    extensaoValida
  );
}

function FotosPaciente({
  pacienteId,
}: FotosPacienteProps) {
  const [
    fotos,
    setFotos,
  ] =
    useState<FotoPaciente[]>(
      [],
    );

  const [
    urlsFotos,
    setUrlsFotos,
  ] =
    useState<
      Record<string, string>
    >({});

  function obterUrlFoto(
    foto: FotoPaciente,
  ) {
    return (
      urlsFotos[
        foto.id
      ] || ""
    );
  }

  const [
    formulario,
    setFormulario,
  ] =
    useState<FormularioFotoState>(
      criarFormularioFoto(),
    );

  const [
    arquivo,
    setArquivo,
  ] =
    useState<File | null>(
      null,
    );

  const [
    previewArquivo,
    setPreviewArquivo,
  ] = useState("");

  const [
    fotoEmEdicao,
    setFotoEmEdicao,
  ] =
    useState<string | null>(
      null,
    );

  const [
    fotoAmpliada,
    setFotoAmpliada,
  ] =
    useState<FotoPaciente | null>(
      null,
    );

  const [
    filtro,
    setFiltro,
  ] =
    useState<
      | "TODAS"
      | TipoFotoPaciente
    >("TODAS");

  const [
    fotoAntesId,
    setFotoAntesId,
  ] = useState("");

  const [
    fotoDepoisId,
    setFotoDepoisId,
  ] = useState("");

  const [
    carregando,
    setCarregando,
  ] = useState(true);

  const [
    salvando,
    setSalvando,
  ] = useState(false);

  const [
    mensagem,
    setMensagem,
  ] = useState("");

  const [
    erro,
    setErro,
  ] = useState("");

  const [
    chaveInput,
    setChaveInput,
  ] = useState(0);

  const fotosFiltradas =
    useMemo(() => {
      if (
        filtro === "TODAS"
      ) {
        return fotos;
      }

      return fotos.filter(
        (foto) =>
          foto.tipo === filtro,
      );
    }, [filtro, fotos]);

  const fotosAntes =
    useMemo(
      () =>
        fotos.filter(
          (foto) =>
            foto.tipo ===
            "ANTES",
        ),
      [fotos],
    );

  const fotosDepois =
    useMemo(
      () =>
        fotos.filter(
          (foto) =>
            foto.tipo ===
            "DEPOIS",
        ),
      [fotos],
    );

  const fotoAntesSelecionada =
    fotosAntes.find(
      (foto) =>
        foto.id ===
        fotoAntesId,
    ) ?? null;

  const fotoDepoisSelecionada =
    fotosDepois.find(
      (foto) =>
        foto.id ===
        fotoDepoisId,
    ) ?? null;

  async function carregarFotos(
    mostrarCarregamento = true,
  ) {
    try {
      if (
        mostrarCarregamento
      ) {
        setCarregando(true);
      }

      setErro("");

      const response =
        await api.get<
          FotoPaciente[]
        >(
          `/pacientes/${pacienteId}/fotos`,
        );

      const fotosRecebidas =
        response.data;

      const arquivosFotos =
        await Promise.all(
          fotosRecebidas.map(
            async (foto) => {
              const respostaArquivo =
                await api.get<Blob>(
                  `/fotos/${foto.id}/arquivo`,
                  {
                    responseType:
                      "blob",
                  },
                );

              return {
                fotoId:
                  foto.id,

                blob:
                  respostaArquivo.data,
              };
            },
          ),
        );

      const novasUrls:
        Record<
          string,
          string
        > = {};

      for (
        const arquivoFoto of
        arquivosFotos
      ) {
        novasUrls[
          arquivoFoto.fotoId
        ] =
          URL.createObjectURL(
            arquivoFoto.blob,
          );
      }

      setUrlsFotos(
        novasUrls,
      );

      setFotos(
        fotosRecebidas,
      );

      const primeiraAntes =
        fotosRecebidas.find(
          (foto) =>
            foto.tipo ===
            "ANTES",
        );

      const primeiraDepois =
        fotosRecebidas.find(
          (foto) =>
            foto.tipo ===
            "DEPOIS",
        );

      setFotoAntesId(
        (idAtual) => {
          const aindaExiste =
            fotosRecebidas.some(
              (foto) =>
                foto.id ===
                  idAtual &&
                foto.tipo ===
                  "ANTES",
            );

          return aindaExiste
            ? idAtual
            : primeiraAntes?.id ??
                "";
        },
      );

      setFotoDepoisId(
        (idAtual) => {
          const aindaExiste =
            fotosRecebidas.some(
              (foto) =>
                foto.id ===
                  idAtual &&
                foto.tipo ===
                  "DEPOIS",
            );

          return aindaExiste
            ? idAtual
            : primeiraDepois?.id ??
                "";
        },
      );
    } catch (error) {
      console.error(error);

      setErro(
        "Não foi possível carregar as fotos do paciente.",
      );
    } finally {
      if (
        mostrarCarregamento
      ) {
        setCarregando(false);
      }
    }
  }

  useEffect(() => {
    setFotos(
      [],
    );

    setUrlsFotos(
      {},
    );

    setFotoAntesId(
      "",
    );

    setFotoDepoisId(
      "",
    );

    setFotoAmpliada(
      null,
    );

    void carregarFotos();
  }, [pacienteId]);

  useEffect(() => {
    return () => {
      for (
        const url of
        Object.values(
          urlsFotos,
        )
      ) {
        URL.revokeObjectURL(
          url,
        );
      }
    };
  }, [urlsFotos]);

  useEffect(() => {
    return () => {
      if (previewArquivo) {
        URL.revokeObjectURL(
          previewArquivo,
        );
      }
    };
  }, [previewArquivo]);

  function alterarCampo<
    Campo extends keyof FormularioFotoState,
  >(
    campo: Campo,
    valor:
      FormularioFotoState[Campo],
  ) {
    setFormulario(
      (estadoAtual) => ({
        ...estadoAtual,
        [campo]: valor,
      }),
    );
  }

  function selecionarArquivo(
    event:
      ChangeEvent<HTMLInputElement>,
  ) {
    const novoArquivo =
      event.target
        .files?.[0] ?? null;

    setMensagem("");
    setErro("");

    if (previewArquivo) {
      URL.revokeObjectURL(
        previewArquivo,
      );
    }

    if (!novoArquivo) {
      setArquivo(null);
      setPreviewArquivo("");

      return;
    }

    if (
      !arquivoEhImagemValida(
        novoArquivo,
      )
    ) {
      setArquivo(null);
      setPreviewArquivo("");

      setChaveInput(
        (valorAtual) =>
          valorAtual + 1,
      );

      setErro(
        "Formato inválido. Envie JPG, JPEG, PNG, WEBP, HEIC ou HEIF.",
      );

      return;
    }

    if (
      novoArquivo.size >
      LIMITE_ARQUIVO_BYTES
    ) {
      setArquivo(null);
      setPreviewArquivo("");

      setChaveInput(
        (valorAtual) =>
          valorAtual + 1,
      );

      setErro(
        "A imagem deve possuir no máximo 10 MB.",
      );

      return;
    }

    setArquivo(
      novoArquivo,
    );

    setPreviewArquivo(
      URL.createObjectURL(
        novoArquivo,
      ),
    );
  }

  function limparAvisos() {
    setMensagem("");
    setErro("");
  }

  function limparFormulario() {
    if (previewArquivo) {
      URL.revokeObjectURL(
        previewArquivo,
      );
    }

    setFormulario(
      criarFormularioFoto(),
    );

    setArquivo(null);
    setPreviewArquivo("");
    setFotoEmEdicao(null);

    setChaveInput(
      (valorAtual) =>
        valorAtual + 1,
    );

    limparAvisos();
  }

  function iniciarEdicao(
    foto: FotoPaciente,
  ) {
    setFotoEmEdicao(
      foto.id,
    );

    setFormulario({
      tipo: foto.tipo,

      titulo:
        foto.titulo ?? "",

      descricao:
        foto.descricao ?? "",

      dataFoto:
        foto.dataFoto.slice(
          0,
          10,
        ),
    });

    setArquivo(null);

    if (previewArquivo) {
      URL.revokeObjectURL(
        previewArquivo,
      );
    }

    setPreviewArquivo("");
    limparAvisos();

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }

  async function salvarFoto(
    event: FormEvent,
  ) {
    event.preventDefault();

    const tipoSelecionado =
      formulario.tipo;

    if (!tipoSelecionado) {
      setErro(
        "Selecione o tipo da foto antes de salvar.",
      );

      return;
    }

    if (
      !fotoEmEdicao &&
      !arquivo
    ) {
      setErro(
        "Selecione uma imagem para enviar.",
      );

      return;
    }

    try {
      setSalvando(true);
      limparAvisos();

      const dataFoto =
        formulario.dataFoto
          ? `${formulario.dataFoto}T12:00:00`
          : undefined;

      if (fotoEmEdicao) {
        await api.put(
          `/fotos/${fotoEmEdicao}`,
          {
            tipo:
              tipoSelecionado,

            titulo:
              formulario.titulo,

            descricao:
              formulario.descricao,

            dataFoto,
          },
        );

        setMensagem(
          "Informações da foto atualizadas com sucesso.",
        );
      } else {
        const arquivoSelecionado =
          arquivo;

        if (!arquivoSelecionado) {
          setErro(
            "Selecione uma imagem para enviar.",
          );

          return;
        }

        const dados =
          new FormData();

        dados.append(
          "arquivo",
          arquivoSelecionado,
          arquivoSelecionado.name,
        );

        dados.append(
          "tipo",
          tipoSelecionado,
        );

        dados.append(
          "titulo",
          formulario.titulo,
        );

        dados.append(
          "descricao",
          formulario.descricao,
        );

        if (dataFoto) {
          dados.append(
            "dataFoto",
            dataFoto,
          );
        }

        await api.postForm(
          `/pacientes/${pacienteId}/fotos`,
          dados,
          {
            timeout:
              60000,

            headers: {
              Accept:
                "application/json",
            },
          },
        );

        setMensagem(
          `Foto classificada como "${nomesTipos[tipoSelecionado]}" adicionada com sucesso.`,
        );
      }

      if (previewArquivo) {
        URL.revokeObjectURL(
          previewArquivo,
        );
      }

      setFormulario(
        criarFormularioFoto(),
      );

      setArquivo(null);
      setPreviewArquivo("");
      setFotoEmEdicao(null);

      setChaveInput(
        (valorAtual) =>
          valorAtual + 1,
      );

      await carregarFotos(
        false,
      );
    } catch (error) {
      console.error(error);

      if (
        axios.isAxiosError(
          error,
        )
      ) {
        setErro(
          error.response?.data
            ?.erro ||
            "Não foi possível salvar a foto.",
        );
      } else {
        setErro(
          "Não foi possível salvar a foto.",
        );
      }
    } finally {
      setSalvando(false);
    }
  }

  async function excluirFoto(
    foto: FotoPaciente,
  ) {
    const confirmou =
      window.confirm(
        `Tem certeza que deseja excluir a foto "${
          foto.titulo ||
          nomesTipos[
            foto.tipo
          ]
        }"?`,
      );

    if (!confirmou) {
      return;
    }

    try {
      limparAvisos();

      await api.delete(
        `/fotos/${foto.id}`,
      );

      if (
        fotoEmEdicao ===
        foto.id
      ) {
        limparFormulario();
      }

      if (
        fotoAmpliada?.id ===
        foto.id
      ) {
        setFotoAmpliada(
          null,
        );
      }

      setMensagem(
        "Foto excluída com sucesso.",
      );

      await carregarFotos(
        false,
      );
    } catch (error) {
      console.error(error);

      if (
        axios.isAxiosError(
          error,
        )
      ) {
        setErro(
          error.response?.data
            ?.erro ||
            "Não foi possível excluir a foto.",
        );
      } else {
        setErro(
          "Não foi possível excluir a foto.",
        );
      }
    }
  }

  if (carregando) {
    return (
      <section className="profile-card photos-loading">
        Carregando fotos...
      </section>
    );
  }

  return (
    <>
      {mensagem && (
        <div className="profile-alert success">
          {mensagem}
        </div>
      )}

      {erro && (
        <div className="profile-alert error">
          {erro}
        </div>
      )}

      <div className="photos-layout">
        <section className="profile-card photo-form-card">
          <div className="profile-section-header">
            <div>
              <h2>
                {fotoEmEdicao
                  ? "Editar foto"
                  : "Adicionar foto"}
              </h2>

              <p>
                Envie registros clínicos
                e organize o antes e
                depois.
              </p>
            </div>

            {fotoEmEdicao && (
              <button
                type="button"
                className="profile-button secondary"
                onClick={
                  limparFormulario
                }
              >
                Cancelar edição
              </button>
            )}
          </div>

          <form
            onSubmit={
              salvarFoto
            }
            encType="multipart/form-data"
          >
            {!fotoEmEdicao && (
              <label className="photo-upload-area">
                <input
                  key={
                    chaveInput
                  }
                  type="file"
                  name="arquivo"
                  accept=".jpg,.jpeg,.png,.webp,.heic,.heif,image/jpeg,image/png,image/webp,image/heic,image/heif"
                  onChange={
                    selecionarArquivo
                  }
                />

                {previewArquivo ? (
                  <img
                    src={
                      previewArquivo
                    }
                    alt="Pré-visualização"
                  />
                ) : (
                  <div className="photo-upload-placeholder">
                    <span>＋</span>

                    <strong>
                      Selecionar imagem
                    </strong>

                    <small>
                      JPG, JPEG, PNG,
                      WEBP, HEIC ou HEIF
                      de até 10 MB
                    </small>
                  </div>
                )}
              </label>
            )}

            {arquivo && (
              <div className="selected-file">
                <strong>
                  {arquivo.name}
                </strong>

                <span>
                  {formatarTamanho(
                    arquivo.size,
                  )}
                </span>
              </div>
            )}

            <div className="photo-form-grid">
              <label className="profile-field">
                <span>
                  Tipo da foto *
                </span>

                <select
                  required
                  value={
                    formulario.tipo
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "tipo",
                      event.target
                        .value as
                        TipoFotoFormulario,
                    )
                  }
                >
                  <option
                    value=""
                    disabled
                  >
                    Selecione o tipo
                  </option>

                  {tiposFotos.map(
                    (tipo) => (
                      <option
                        key={
                          tipo.valor
                        }
                        value={
                          tipo.valor
                        }
                      >
                        {tipo.nome}
                      </option>
                    ),
                  )}
                </select>
              </label>

              <label className="profile-field">
                <span>
                  Data da foto
                </span>

                <input
                  type="date"
                  value={
                    formulario.dataFoto
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "dataFoto",
                      event.target
                        .value,
                    )
                  }
                />
              </label>
            </div>

            {formulario.tipo && (
              <div className="selected-file">
                <strong>
                  Classificação selecionada
                </strong>

                <span>
                  {
                    nomesTipos[
                      formulario.tipo
                    ]
                  }
                </span>
              </div>
            )}

            <label className="profile-field full-field">
              <span>
                Título
              </span>

              <input
                value={
                  formulario.titulo
                }
                onChange={(
                  event,
                ) =>
                  alterarCampo(
                    "titulo",
                    event.target
                      .value,
                  )
                }
                placeholder="Ex.: Depois do preenchimento labial"
              />
            </label>

            <label className="profile-field full-field">
              <span>
                Descrição
              </span>

              <textarea
                rows={4}
                value={
                  formulario.descricao
                }
                onChange={(
                  event,
                ) =>
                  alterarCampo(
                    "descricao",
                    event.target
                      .value,
                  )
                }
                placeholder="Informações sobre o procedimento, região ou evolução observada."
              />
            </label>

            <div className="profile-form-actions">
              <button
                type="button"
                className="profile-button secondary"
                onClick={
                  limparFormulario
                }
              >
                Limpar
              </button>

              <button
                type="submit"
                className="profile-button primary"
                disabled={
                  salvando
                }
              >
                {salvando
                  ? "Salvando..."
                  : fotoEmEdicao
                    ? "Atualizar foto"
                    : "Enviar foto"}
              </button>
            </div>
          </form>
        </section>

        <section className="profile-card photo-summary-card">
          <h2>
            Resumo fotográfico
          </h2>

          <div className="photo-summary-grid">
            <div>
              <strong>
                {fotos.length}
              </strong>

              <span>
                Total de fotos
              </span>
            </div>

            <div>
              <strong>
                {fotosAntes.length}
              </strong>

              <span>
                Fotos de antes
              </span>
            </div>

            <div>
              <strong>
                {fotosDepois.length}
              </strong>

              <span>
                Fotos de depois
              </span>
            </div>
          </div>

          <div className="photo-type-summary">
            {tiposFotos.map(
              (tipo) => {
                const quantidade =
                  fotos.filter(
                    (foto) =>
                      foto.tipo ===
                      tipo.valor,
                  ).length;

                return (
                  <div
                    key={
                      tipo.valor
                    }
                  >
                    <span>
                      {tipo.nome}
                    </span>

                    <strong>
                      {
                        quantidade
                      }
                    </strong>
                  </div>
                );
              },
            )}
          </div>
        </section>
      </div>

      <section className="profile-card comparison-card">
        <div className="profile-section-header">
          <div>
            <h2>
              Comparação antes e depois
            </h2>

            <p>
              Selecione duas imagens
              para realizar a
              comparação.
            </p>
          </div>
        </div>

        <div className="comparison-selectors">
          <label className="profile-field">
            <span>
              Foto de antes
            </span>

            <select
              value={
                fotoAntesId
              }
              onChange={(
                event,
              ) =>
                setFotoAntesId(
                  event.target
                    .value,
                )
              }
            >
              <option value="">
                Selecione uma foto
              </option>

              {fotosAntes.map(
                (foto) => (
                  <option
                    key={
                      foto.id
                    }
                    value={
                      foto.id
                    }
                  >
                    {foto.titulo ||
                      formatarData(
                        foto.dataFoto,
                      )}
                  </option>
                ),
              )}
            </select>
          </label>

          <label className="profile-field">
            <span>
              Foto de depois
            </span>

            <select
              value={
                fotoDepoisId
              }
              onChange={(
                event,
              ) =>
                setFotoDepoisId(
                  event.target
                    .value,
                )
              }
            >
              <option value="">
                Selecione uma foto
              </option>

              {fotosDepois.map(
                (foto) => (
                  <option
                    key={
                      foto.id
                    }
                    value={
                      foto.id
                    }
                  >
                    {foto.titulo ||
                      formatarData(
                        foto.dataFoto,
                      )}
                  </option>
                ),
              )}
            </select>
          </label>
        </div>

        {fotoAntesSelecionada &&
        fotoDepoisSelecionada ? (
          <div className="before-after-grid">
            <button
              type="button"
              className="comparison-photo"
              onClick={() =>
                setFotoAmpliada(
                  fotoAntesSelecionada,
                )
              }
            >
              <span>
                Antes
              </span>

              <img
                src={obterUrlFoto(
                  fotoAntesSelecionada,
                )}
                alt="Foto de antes"
              />

              <strong>
                {fotoAntesSelecionada.titulo ||
                  "Registro anterior"}
              </strong>

              <small>
                {formatarData(
                  fotoAntesSelecionada.dataFoto,
                )}
              </small>
            </button>

            <button
              type="button"
              className="comparison-photo"
              onClick={() =>
                setFotoAmpliada(
                  fotoDepoisSelecionada,
                )
              }
            >
              <span>
                Depois
              </span>

              <img
                src={obterUrlFoto(
                  fotoDepoisSelecionada,
                )}
                alt="Foto de depois"
              />

              <strong>
                {fotoDepoisSelecionada.titulo ||
                  "Registro posterior"}
              </strong>

              <small>
                {formatarData(
                  fotoDepoisSelecionada.dataFoto,
                )}
              </small>
            </button>
          </div>
        ) : (
          <div className="profile-empty">
            Cadastre pelo menos uma
            foto classificada como
            Antes e uma classificada
            como Depois.
          </div>
        )}
      </section>

      <section className="profile-card photo-gallery-card">
        <div className="gallery-header">
          <div>
            <h2>
              Galeria do paciente
            </h2>

            <p>
              {
                fotosFiltradas.length
              }{" "}
              {fotosFiltradas.length ===
              1
                ? "foto encontrada"
                : "fotos encontradas"}
            </p>
          </div>

          <label className="gallery-filter">
            <span>
              Filtrar
            </span>

            <select
              value={filtro}
              onChange={(
                event,
              ) =>
                setFiltro(
                  event.target
                    .value as
                    | "TODAS"
                    | TipoFotoPaciente,
                )
              }
            >
              <option value="TODAS">
                Todas
              </option>

              {tiposFotos.map(
                (tipo) => (
                  <option
                    key={
                      tipo.valor
                    }
                    value={
                      tipo.valor
                    }
                  >
                    {tipo.nome}
                  </option>
                ),
              )}
            </select>
          </label>
        </div>

        {fotosFiltradas.length ===
        0 ? (
          <div className="profile-empty">
            Nenhuma foto encontrada
            para este filtro.
          </div>
        ) : (
          <div className="patient-photo-grid">
            {fotosFiltradas.map(
              (foto) => (
                <article
                  className="patient-photo-card"
                  key={
                    foto.id
                  }
                >
                  <button
                    type="button"
                    className="patient-photo-image"
                    onClick={() =>
                      setFotoAmpliada(
                        foto,
                      )
                    }
                  >
                    <img
                      src={obterUrlFoto(
                        foto,
                      )}
                      alt={
                        foto.titulo ||
                        nomesTipos[
                          foto.tipo
                        ]
                      }
                    />

                    <span>
                      {
                        nomesTipos[
                          foto.tipo
                        ]
                      }
                    </span>
                  </button>

                  <div className="patient-photo-content">
                    <h3>
                      {foto.titulo ||
                        nomesTipos[
                          foto.tipo
                        ]}
                    </h3>

                    <div className="photo-metadata">
                      <span>
                        {formatarData(
                          foto.dataFoto,
                        )}
                      </span>

                      <span>
                        {formatarTamanho(
                          foto.tamanhoBytes,
                        )}
                      </span>
                    </div>

                    {foto.descricao && (
                      <p>
                        {
                          foto.descricao
                        }
                      </p>
                    )}

                    <div className="history-actions">
                      <button
                        type="button"
                        onClick={() =>
                          iniciarEdicao(
                            foto,
                          )
                        }
                      >
                        Editar
                      </button>

                      <button
                        type="button"
                        className="danger"
                        onClick={() =>
                          excluirFoto(
                            foto,
                          )
                        }
                      >
                        Excluir
                      </button>
                    </div>
                  </div>
                </article>
              ),
            )}
          </div>
        )}
      </section>

      {fotoAmpliada && (
        <div
          className="photo-modal"
          role="dialog"
          aria-modal="true"
          onClick={() =>
            setFotoAmpliada(
              null,
            )
          }
        >
          <div
            className="photo-modal-content"
            onClick={(
              event,
            ) =>
              event.stopPropagation()
            }
          >
            <button
              type="button"
              className="photo-modal-close"
              onClick={() =>
                setFotoAmpliada(
                  null,
                )
              }
              aria-label="Fechar imagem"
            >
              ×
            </button>

            <img
              src={obterUrlFoto(
                fotoAmpliada,
              )}
              alt={
                fotoAmpliada.titulo ||
                nomesTipos[
                  fotoAmpliada.tipo
                ]
              }
            />

            <div className="photo-modal-info">
              <span>
                {
                  nomesTipos[
                    fotoAmpliada.tipo
                  ]
                }
              </span>

              <h2>
                {fotoAmpliada.titulo ||
                  nomesTipos[
                    fotoAmpliada.tipo
                  ]}
              </h2>

              <p>
                {fotoAmpliada.descricao ||
                  "Sem descrição registrada."}
              </p>

              <small>
                {formatarData(
                  fotoAmpliada.dataFoto,
                )}
                {" • "}
                {formatarTamanho(
                  fotoAmpliada.tamanhoBytes,
                )}
              </small>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default FotosPaciente;