import { useEffect, useRef, useState } from "react";
import { FiCheck, FiRefreshCw, FiSave, FiSliders } from "react-icons/fi";
import Swal from "sweetalert2";
import { useAuth } from "../../contexts/AuthContext";
import api from "../../services/api";
import type { UsuarioAutenticado } from "../../types/auth";
import { aplicarTema, COR_PRINCIPAL_PADRAO, corPrincipalValida, marcarTemaUsuarioExplicito, resolverCorTema } from "../../utils/tema";
import "./aparencia.css";

const presets = [
  ["Dourado", "#C6A96B"], ["Azul", "#2563EB"], ["Azul claro", "#0EA5E9"],
  ["Verde", "#16A34A"], ["Esmeralda", "#059669"], ["Roxo", "#7C3AED"],
  ["Violeta", "#8B5CF6"], ["Rosa", "#DB2777"], ["Vermelho", "#DC2626"],
  ["Laranja", "#EA580C"], ["Grafite", "#475569"],
] as const;

export default function Aparencia() {
  const { usuario, atualizarUsuario, contextoTenant } = useAuth();
  const corSalva = usuario?.corPrincipal || COR_PRINCIPAL_PADRAO;
  const [cor, setCor] = useState(corSalva);
  const [salvando, setSalvando] = useState(false);
  const corSalvaRef = useRef(corSalva);
  corSalvaRef.current = corSalva;

  // A cor aplicada de verdade (usuário salvo vence a clínica).
  const corAplicada = resolverCorTema({
    corUsuario: corSalva,
    corClinica: contextoTenant?.tema.corPrimaria,
    usuarioId: usuario?.id,
  });
  const corAplicadaRef = useRef(corAplicada);
  corAplicadaRef.current = corAplicada;
  const alterada = cor.toUpperCase() !== corAplicada.toUpperCase();

  // Sessão carregada depois da montagem: acompanha a cor salva
  // enquanto a pessoa ainda não mexeu na prévia.
  const tocouRef = useRef(false);
  useEffect(() => {
    if (!tocouRef.current) setCor(corAplicada);
  }, [corAplicada]);

  // Prévia não é salvamento: sair da tela sem salvar volta à cor
  // aplicada (a mesma que o restante do sistema usa).
  useEffect(() => () => aplicarTema(corAplicadaRef.current), []);

  function cancelar() {
    tocouRef.current = false;
    setCor(corAplicada);
    aplicarTema(corAplicada);
  }

  function visualizar(novaCor: string) {
    tocouRef.current = true;
    const normalizada = novaCor.toUpperCase();
    setCor(normalizada);
    if (corPrincipalValida(normalizada)) aplicarTema(normalizada);
  }

  async function persistir(novaCor = cor) {
    if (!corPrincipalValida(novaCor)) {
      await Swal.fire("Cor inválida", "Use o formato #RRGGBB.", "error");
      return;
    }
    setSalvando(true);
    try {
      const resposta = await api.patch<{ usuario: UsuarioAutenticado }>("/auth/preferencia-tema", { corPrincipal: novaCor.toUpperCase() });
      // Marca antes de atualizar o usuário: o efeito do AuthContext
      // já resolve a cor salva como vencedora sobre o tema da
      // clínica, sem depender de recarregar a página.
      marcarTemaUsuarioExplicito(
        resposta.data.usuario.id,
        resposta.data.usuario.corPrincipal,
      );
      atualizarUsuario(resposta.data.usuario);
      aplicarTema(resposta.data.usuario.corPrincipal);
      tocouRef.current = false;
      setCor(resposta.data.usuario.corPrincipal);
      await Swal.fire("Tema salvo", "Sua preferência foi aplicada à sua conta.", "success");
    } catch {
      // Não salvou: a prévia não pode fingir que valeu.
      tocouRef.current = false;
      setCor(corAplicadaRef.current);
      aplicarTema(corAplicadaRef.current);
      await Swal.fire("Não foi possível salvar", "A cor anterior foi mantida. Confira a conexão e tente novamente.", "error");
    } finally {
      setSalvando(false);
    }
  }

  return <main className="appearance-page">
    <header><span><FiSliders /> Configurações</span><h1>Aparência</h1><p>Escolha a cor do sistema para o seu usuário.</p></header>
    <section className="appearance-card" aria-labelledby="cor-sistema">
      <div><h2 id="cor-sistema">Cor do sistema</h2><p>A prévia é imediata, mas só vale depois de clicar em Salvar aparência. Cancelar volta à cor anterior.</p></div>
      <div className="appearance-origem">
        <div><span className="appearance-origem-cor" style={{ backgroundColor: corSalva }} /><strong>Sua preferência (seu usuário)</strong><small>{corSalva} — vale só para você, em qualquer aparelho em que entrar com a sua conta. Salvar aqui não muda a cor da clínica nem a dos outros usuários.</small></div>
        <div><span className="appearance-origem-cor" style={{ backgroundColor: contextoTenant?.tema.corPrimaria || COR_PRINCIPAL_PADRAO }} /><strong>Cor da clínica</strong><small>{contextoTenant?.tema.corPrimaria || COR_PRINCIPAL_PADRAO} — identidade da clínica, definida na configuração dela (painel do dono) e vista antes do login. Ela só aparece para você se você nunca salvou uma preferência própria: a sua preferência salva sempre vence a cor da clínica.</small></div>
      </div>
      <div className="appearance-presets">
        {presets.map(([nome, valor]) => <button key={valor} type="button" className={cor === valor ? "selected" : ""} onClick={() => visualizar(valor)} aria-label={`Usar ${nome}`}>
          <span style={{ backgroundColor: valor }}>{cor === valor && <FiCheck />}</span><strong>{nome}</strong><small>{valor}</small>
        </button>)}
      </div>
      <label className="appearance-custom"><span>Cor personalizada</span><div><input type="color" value={corPrincipalValida(cor) ? cor : COR_PRINCIPAL_PADRAO} onChange={(e) => visualizar(e.target.value)} /><input aria-label="Código hexadecimal" value={cor} maxLength={7} onChange={(e) => visualizar(e.target.value)} /></div></label>
      <div className="appearance-preview"><span>Prévia</span><button type="button">Botão principal</button><a href="#cor-sistema">Link principal</a><span className="appearance-preview-badge">Destaque</span></div>
      <footer><button type="button" className="appearance-reset" onClick={() => visualizar(COR_PRINCIPAL_PADRAO)}><FiRefreshCw /> Restaurar padrão (prévia)</button><button type="button" className="appearance-reset" disabled={!alterada || salvando} onClick={cancelar}>Cancelar</button><button type="button" className="appearance-save" disabled={salvando || !alterada || !corPrincipalValida(cor)} onClick={() => void persistir()}><FiSave /> {salvando ? "Salvando..." : "Salvar aparência"}</button></footer>
    </section>
  </main>;
}
