import { useEffect, useRef, useState } from "react";
import { FiCheck, FiRefreshCw, FiSave, FiSliders } from "react-icons/fi";
import Swal from "sweetalert2";
import { useAuth } from "../../contexts/AuthContext";
import api from "../../services/api";
import type { UsuarioAutenticado } from "../../types/auth";
import { aplicarTema, COR_PRINCIPAL_PADRAO, corPrincipalValida } from "../../utils/tema";
import "./aparencia.css";

const presets = [
  ["Dourado", "#C6A96B"], ["Azul", "#2563EB"], ["Azul claro", "#0EA5E9"],
  ["Verde", "#16A34A"], ["Esmeralda", "#059669"], ["Roxo", "#7C3AED"],
  ["Violeta", "#8B5CF6"], ["Rosa", "#DB2777"], ["Vermelho", "#DC2626"],
  ["Laranja", "#EA580C"], ["Grafite", "#475569"],
] as const;

export default function Aparencia() {
  const { usuario, atualizarUsuario } = useAuth();
  const corSalva = usuario?.corPrincipal || COR_PRINCIPAL_PADRAO;
  const [cor, setCor] = useState(corSalva);
  const [salvando, setSalvando] = useState(false);
  const corSalvaRef = useRef(corSalva);
  corSalvaRef.current = corSalva;
  const alterada = cor.toUpperCase() !== corSalva.toUpperCase();

  // Prévia não é salvamento: sair da tela sem salvar volta à cor salva.
  useEffect(() => () => aplicarTema(corSalvaRef.current), []);

  function cancelar() {
    setCor(corSalva);
    aplicarTema(corSalva);
  }

  function visualizar(novaCor: string) {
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
      const resposta = await api.patch<{ usuario: UsuarioAutenticado }>("/auth/preferencia-tema", { corPrincipal: novaCor });
      atualizarUsuario(resposta.data.usuario);
      aplicarTema(resposta.data.usuario.corPrincipal);
      setCor(resposta.data.usuario.corPrincipal);
      await Swal.fire("Tema salvo", "Sua preferência foi aplicada à sua conta.", "success");
    } finally {
      setSalvando(false);
    }
  }

  return <main className="appearance-page">
    <header><span><FiSliders /> Configurações</span><h1>Aparência</h1><p>Escolha a identidade principal do sistema.</p></header>
    <section className="appearance-card" aria-labelledby="cor-sistema">
      <div><h2 id="cor-sistema">Cor do sistema</h2><p>A prévia é imediata, mas só vale depois de clicar em Salvar aparência. Cancelar volta à cor anterior. A preferência pertence somente ao seu usuário.</p></div>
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
