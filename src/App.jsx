import React, { useState, useEffect, useMemo } from 'react';
import {
  PlusCircle, Trash2, Moon, Sun, PiggyBank, Plane, Wallet, Settings, Mic, MicOff,
  LogOut, Lock, Mail, Sparkles, PieChart, Users, CheckCircle2, Utensils, Edit3, X,
  Calendar, ArrowRightLeft, Filter, Fingerprint, KeyRound, Zap, Plus, AlertTriangle,
  Repeat, BellRing, BarChart3, TrendingUp, Unlock, RotateCcw, ChevronDown,
  ChevronRight, SlidersHorizontal, Eye, EyeOff
} from 'lucide-react';
import { initializeApp } from 'firebase/app';
import {
  getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut,
  onAuthStateChanged, sendPasswordResetEmail, updatePassword
} from 'firebase/auth';
import {
  getFirestore, collection, addDoc, getDocs, deleteDoc, doc, setDoc, getDoc, updateDoc
} from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyDeo0qlg76LOaUGMbqVwNZqLRURc1Qie5o",
  authDomain: "nosso-bolso-efd5a.firebaseapp.com",
  projectId: "nosso-bolso-efd5a",
  storageBucket: "nosso-bolso-efd5a.firebasestorage.app",
  messagingSenderId: "869567181107",
  appId: "1:869567181107:web:f4d1da08c2c766489ece46"
};

let auth, db;
try {
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
} catch {
  // Modo offline/demonstração
}

const CATEGORIAS_PADRAO = [
  'Moradia', 'Mercado & Casa (Salário)', 'Mercado & Casa (VA)',
  'Contas da Casa (Luz/Água/Net)', 'Carro', 'Gatos / Pets',
  'Alimentação / Delivery', 'Vestuário & Cuidados', 'Lazer & Superfaturados',
  'Saúde & Farmácia', 'Investimentos / Aportes', 'Renda Extra / Serviços (Aporte)',
  'Autofinanciamento (Devolução)', 'Férias / 13º / 1/3 (Viagens)', 'Outros'
];

const ATALHOS_PADRAO = [
  { label: '☕ Café', descricao: 'Café', categoria: 'Alimentação / Delivery' },
  { label: '🥐 Padaria', descricao: 'Padaria', categoria: 'Alimentação / Delivery' },
  { label: '🚗 Uber', descricao: 'Uber', categoria: 'Carro' },
  { label: '🛒 Mercado', descricao: 'Supermercado', categoria: 'Mercado & Casa (Salário)' }
];

const COLAPSOS_PADRAO = {
  dashPixDetalhes: false, dashPrevisoes: true, dashCategoriasLista: true,
  lancAtalhos: false, lancOpcoesAvancadas: false, fixasFiltros: true,
  relVA: true, relProporcao: true, relCategorias: true, viagensHistorico: true,
  configPrevisoes: true, configParametros: false, configCategorias: false, configSeguranca: false
};

const PERFIS_PADRAO = {
  pequeno: { nome: 'Pequeno', salario: '6.000,00', va: '800,00', metaInvestimento: '800,00', emailVinculado: '' },
  pequena: { nome: 'Pequena', salario: '6.000,00', va: '800,00', metaInvestimento: '800,00', emailVinculado: '' }
};

const r2 = (v) => Math.round((Number(v || 0) + Number.EPSILON) * 100) / 100;
const sortPt = (a, b) => String(a).localeCompare(String(b), 'pt-BR', { sensitivity: 'base' });
const isAluguel = (c = '') => {
  const n = String(c).trim().toLowerCase().replace(/[()]/g, ' ');
  return n === 'moradia aluguel' || (n.includes('moradia') && n.includes('aluguel'));
};
const normCat = (c = '') => (isAluguel(c) ? 'Moradia' : String(c).trim());
const isVA = (c = '') => {
  const n = String(c).trim().toLowerCase();
  return n === 'va' || n.includes('(va)') || n.includes('vale alimentação') || n.includes('vale alimentacao');
};
const isPrevisaoOculta = (c = '') => {
  const n = String(c).trim().toLowerCase();
  return n.includes('moradia condomino') || n.includes('moradia condômino') || isVA(n);
};

const hojeISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const mesAtualISO = () => hojeISO().slice(0, 7);
const mesAnteriorISO = (m) => {
  if (!m?.includes('-')) return '';
  const [a, mm] = m.split('-').map(Number);
  if (!a || !mm) return '';
  const prev = new Date(a, mm - 2, 1);
  return `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;
};
const naCompetencia = (t, comp) => comp && (t.mesCompetencia ? String(t.mesCompetencia).slice(0, 7) === comp : Boolean(t.data && String(t.data).startsWith(comp)));
const dataCurta = (d) => (d && d.split('-').length >= 3 ? `${d.split('-')[2].slice(0, 2)}/${d.split('-')[1]}` : d || '');
const descBase = (d = '') => d.replace(/\s*\(\d+\/\d+\)\s*$/, '').trim().toLowerCase();

const fmtInput = (v) => {
  const digits = String(v || '').replace(/\D/g, '');
  return digits ? (Number(digits) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
};
const parseMoeda = (v) => (v ? String(v).replace(/\./g, '').replace(',', '.').replace(/[^\d.]/g, '') : '');
const fmtBRL = (v, oculto = false) =>
  oculto ? 'R$ •••••' : `R$ ${Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const lerJSON = (chave, fallback) => {
  try {
    const raw = localStorage.getItem(chave);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};
const salvarJSON = (chave, valor) => {
  try {
    localStorage.setItem(chave, JSON.stringify(valor));
  } catch {
    // Ignora falha de storage
  }
};

const sanitizarLimites = (mapa = {}) => {
  const out = {};
  Object.entries(mapa || {}).forEach(([k, v]) => {
    const cat = normCat(k);
    const num = r2(v);
    if (cat && !isPrevisaoOculta(cat) && num > 0) {
      out[cat] = isAluguel(k) ? r2((out[cat] || 0) + num) : num;
    }
  });
  return out;
};

const sanitizarPorMes = (mapa = {}) => {
  const out = {};
  Object.entries(mapa || {}).forEach(([mes, p]) => {
    if (!mes || !p || typeof p !== 'object') return;
    const pequeno = sanitizarLimites(p.pequeno);
    const pequena = sanitizarLimites(p.pequena);
    if (Object.keys(pequeno).length || Object.keys(pequena).length) {
      out[mes] = { pequeno, pequena };
    }
  });
  return out;
};

const mesesIntervalo = (ini, fim) => {
  if (!ini) return [];
  if (!fim || fim <= ini) return [ini];
  const [a1, m1] = ini.split('-').map(Number);
  const [a2, m2] = fim.split('-').map(Number);
  if (!a1 || !m1 || !a2 || !m2) return [ini];
  const arr = [];
  let cur = new Date(a1, m1 - 1, 1);
  const end = new Date(a2, m2 - 1, 1);
  while (cur <= end && arr.length < 60) {
    arr.push(`${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}`);
    cur = new Date(cur.getFullYear(), cur.getMonth() + 1, 1);
  }
  return arr;
};

const extrairVoz = (texto, cats) => {
  const low = texto.toLowerCase();
  const match = low.match(/(\d+(?:[.,]\d{1,2})?)/);
  const centavos = match ? Math.round(parseFloat(match[1].replace(',', '.')) * 100) : 0;
  const pagador = low.includes('pequena') ? 'pequena' : low.includes('pequeno') ? 'pequeno' : '';
  const tipoDivisao = low.includes('dividir') || low.includes('50/50') || low.includes('meio a meio')
    ? '50/50'
    : low.includes('reembolso') || low.includes('devolver') || low.includes('adiantamento')
      ? 'reembolso_integral'
      : 'individual';
  const categoria = cats.find((c) => c.toLowerCase().split(/[\/\s()&]+/).some((p) => p.length > 3 && low.includes(p))) || null;
  return { valorFormatado: centavos > 0 ? fmtInput(String(centavos)) : '', pagador, tipoDivisao, categoria };
};

const formVazio = (pagador, mes) => ({
  descricao: '', observacao: '', dataAnotacao: hojeISO(), valor: '', modoValor: 'fixo',
  categoria: '', pagador, tipoDivisao: 'individual', meioPagamento: 'salario',
  eFixoRecorrente: false, eParcelado: false, parcelas: 2, diaVencimento: '',
  eAutofinanciamento: false, eReceita: false, mesCompetencia: mes
});

function SecaoColapsavel({ id, titulo, subtitulo, badge, icone: Icone, aberto, onToggle, modoEscuro, children }) {
  return (
    <section className={`rounded-2xl border ${modoEscuro ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'} shadow-md overflow-hidden`}>
      <button
        type="button"
        onClick={() => onToggle(id)}
        aria-expanded={aberto}
        className={`w-full p-4 sm:p-5 flex items-center justify-between gap-3 text-left transition-colors ${modoEscuro ? 'hover:bg-slate-700/40' : 'hover:bg-slate-50'}`}
      >
        <div className="flex items-center gap-3 min-w-0">
          {Icone && (
            <div className={`p-2.5 rounded-xl shrink-0 ${modoEscuro ? 'bg-slate-700 text-cyan-400' : 'bg-cyan-50 text-cyan-600'}`}>
              <Icone className="w-5 h-5" />
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-bold text-sm sm:text-base truncate">{titulo}</h3>
              {badge && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
                  {badge}
                </span>
              )}
            </div>
            {subtitulo && <p className="text-[11px] text-slate-400 truncate mt-0.5">{subtitulo}</p>}
          </div>
        </div>
        <div className={`p-1.5 rounded-lg shrink-0 ${modoEscuro ? 'bg-slate-700/70 text-slate-300' : 'bg-slate-100 text-slate-600'}`}>
          {aberto ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
        </div>
      </button>
      {aberto && (
        <div className={`px-4 sm:px-5 pb-4 sm:pb-5 pt-1 border-t ${modoEscuro ? 'border-slate-700/70' : 'border-slate-100'}`}>
          {children}
        </div>
      )}
    </section>
  );
}

export default function App() {
  const [usuario, setUsuario] = useState(null);
  const [carregandoAuth, setCarregandoAuth] = useState(true);
  const [emailLogin, setEmailLogin] = useState('');
  const [senhaLogin, setSenhaLogin] = useState('');
  const [erroAuth, setErroAuth] = useState('');
  const [msgAuth, setMsgAuth] = useState('');
  const [modoEsqueciSenha, setModoEsqueciSenha] = useState(false);

  const [avisoUI, setAvisoUI] = useState(null);
  const mostrarAviso = (texto, tipo = 'info') => {
    setAvisoUI({ texto, tipo, id: Date.now() });
  };
  useEffect(() => {
    if (!avisoUI) return;
    const timer = setTimeout(() => setAvisoUI(null), 4500);
    return () => clearTimeout(timer);
  }, [avisoUI]);

  const [ocultarSalarios, setOcultarSalarios] = useState(() => localStorage.getItem('nossoBolso_ocultarSalariosDash') === 'true');
  const toggleOcultarSalarios = () => setOcultarSalarios((prev) => {
    const next = !prev;
    localStorage.setItem('nossoBolso_ocultarSalariosDash', String(next));
    return next;
  });

  const [colapsos, setColapsos] = useState(() => ({ ...COLAPSOS_PADRAO, ...lerJSON('nossobolso_ui_collapse', {}) }));
  const toggleColapso = (k, forcarAberto = false) => setColapsos((prev) => {
    const next = { ...prev, [k]: forcarAberto ? true : !prev[k] };
    salvarJSON('nossobolso_ui_collapse', next);
    return next;
  });

  const [perfis, setPerfis] = useState(PERFIS_PADRAO);
  const perfilLogadoKey = useMemo(() => {
    const mail = usuario?.email?.toLowerCase();
    if (!mail) return 'pequeno';
    if (perfis.pequena.emailVinculado && mail === perfis.pequena.emailVinculado.toLowerCase()) return 'pequena';
    return mail.includes('pequena') || mail.includes('wife') ? 'pequena' : 'pequeno';
  }, [usuario, perfis]);

  const [filtroPessoa, setFiltroPessoa] = useState('pequeno');
  useEffect(() => { if (usuario) setFiltroPessoa(perfilLogadoKey); }, [usuario, perfilLogadoKey]);

  const [categorias, setCategorias] = useState(() => {
    const base = lerJSON('nossobolso_categorias', CATEGORIAS_PADRAO);
    return [...new Set([...(Array.isArray(base) && base.length ? base : CATEGORIAS_PADRAO), 'Moradia'].map(normCat).filter(Boolean))].sort(sortPt);
  });

  const [limitesOrcamento, setLimitesOrcamento] = useState(() => {
    const raw = lerJSON('nossobolso_limites_orcamento', { pequeno: {}, pequena: {} });
    return raw && ('pequeno' in raw || 'pequena' in raw)
      ? { pequeno: sanitizarLimites(raw.pequeno), pequena: sanitizarLimites(raw.pequena) }
      : { pequeno: sanitizarLimites(raw), pequena: {} };
  });
  const [previsoesPorMes, setPrevisoesPorMes] = useState(() => sanitizarPorMes(lerJSON('nossobolso_previsoes_por_mes', {})));
  const [sobrasLiberadas, setSobrasLiberadas] = useState(() => lerJSON('nossobolso_sobras_liberadas', {}));

  const [perfilLimiteSel, setPerfilLimiteSel] = useState('pequeno');
  const [catLimiteSel, setCatLimiteSel] = useState(() => [...CATEGORIAS_PADRAO].filter((c) => !isPrevisaoOculta(c)).sort(sortPt)[0] || '');
  const [valorLimiteInput, setValorLimiteInput] = useState('');
  const [editandoPrevisaoChave, setEditandoPrevisaoChave] = useState(null);

  const [mesFiltro, setMesFiltro] = useState(mesAtualISO);
  const [escopoPrevisao, setEscopoPrevisao] = useState('padrao');
  const [mesPrevisaoAlvo, setMesPrevisaoAlvo] = useState(mesAtualISO);
  const [mesPrevisaoFim, setMesPrevisaoFim] = useState(mesAtualISO);

  const [transacoes, setTransacoes] = useState(() => {
    const lista = lerJSON('nossobolso_transacoes', []);
    return Array.isArray(lista) ? lista.map((t) => ({ ...t, categoria: normCat(t.categoria || 'Outros') })) : [];
  });
  useEffect(() => salvarJSON('nossobolso_transacoes', transacoes), [transacoes]);

  const [abaAtiva, setAbaAtiva] = useState('dashboard');
  const [modoDash, setModoDash] = useState('mes');
  const [editandoTransacao, setEditandoTransacao] = useState(null);
  const [confirmRemocaoId, setConfirmRemocaoId] = useState(null);

  const [modoEscuro, setModoEscuro] = useState(() => {
    const s = localStorage.getItem('nossobolso_tema');
    return s !== null ? s === 'escuro' : Boolean(window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  });
  const toggleTema = () => setModoEscuro((prev) => {
    localStorage.setItem('nossobolso_tema', !prev ? 'escuro' : 'claro');
    return !prev;
  });

  const [anoFiltro, setAnoFiltro] = useState(() => String(new Date().getFullYear()));
  const [filtroCatLanc, setFiltroCatLanc] = useState('todas');
  const [filtroPessoaLanc, setFiltroPessoaLanc] = useState('meus');

  const [ouvindoVoz, setOuvindoVoz] = useState(false);
  const [novaSenhaConfig, setNovaSenhaConfig] = useState('');
  const [novaCategoriaInput, setNovaCategoriaInput] = useState('');

  const [atalhosPequeno, setAtalhosPequeno] = useState(() => lerJSON('nossobolso_atalhos_pequeno', ATALHOS_PADRAO));
  const [atalhosPequena, setAtalhosPequena] = useState(() => lerJSON('nossobolso_atalhos_pequena', ATALHOS_PADRAO));
  const [novoAtalhoLabel, setNovoAtalhoLabel] = useState('');
  const [mostrandoAddAtalho, setMostrandoAddAtalho] = useState(false);
  const [editandoAtalhoIdx, setEditandoAtalhoIdx] = useState(null);

  const [form, setForm] = useState(() => formVazio(perfilLogadoKey, mesAtualISO()));

  useEffect(() => {
    if (!editandoTransacao) setForm((prev) => ({ ...prev, pagador: perfilLogadoKey }));
  }, [perfilLogadoKey, editandoTransacao]);

  useEffect(() => {
    if (!editandoPrevisaoChave && (filtroPessoa === 'pequeno' || filtroPessoa === 'pequena')) {
      setPerfilLimiteSel(filtroPessoa);
    }
  }, [filtroPessoa, editandoPrevisaoChave]);

  useEffect(() => {
    if (!editandoPrevisaoChave && escopoPrevisao === 'mes_unico') {
      setMesPrevisaoAlvo(mesFiltro);
    }
  }, [mesFiltro, escopoPrevisao, editandoPrevisaoChave]);

  const categoriasOrdenadas = useMemo(
    () => [...new Set([...categorias, 'Moradia'].map(normCat).filter(Boolean))].sort(sortPt),
    [categorias]
  );
  const categoriasPrevisao = useMemo(
    () => categoriasOrdenadas.filter((c) => !isPrevisaoOculta(c)),
    [categoriasOrdenadas]
  );

  useEffect(() => {
    if (categoriasPrevisao.length && !categoriasPrevisao.includes(catLimiteSel)) {
      setCatLimiteSel(categoriasPrevisao[0]);
    }
  }, [categoriasPrevisao, catLimiteSel]);

  useEffect(() => {
    if (!auth) return setCarregandoAuth(false);
    return onAuthStateChanged(auth, (u) => { setUsuario(u); setCarregandoAuth(false); });
  }, []);

  useEffect(() => {
    if (!usuario || !db) return;
    (async () => {
      try {
        const snap = await getDocs(collection(db, 'transacoes'));
        const lista = [];
        const migracoes = [];
        snap.forEach((d) => {
          const raw = d.data();
          const catOrig = raw.categoria || 'Outros';
          const catNorm = normCat(catOrig);
          if (isAluguel(catOrig) && d.id) {
            migracoes.push(updateDoc(doc(db, 'transacoes', d.id), { categoria: catNorm }).catch(() => {}));
          }
          lista.push({ id: d.id, ...raw, categoria: catNorm });
        });
        if (migracoes.length) await Promise.all(migracoes);
        setTransacoes(lista);
        salvarJSON('nossobolso_transacoes', lista);

        let pCarregados = perfis;
        let lCarregados = { pequeno: {}, pequena: {} };
        let mCarregado = {};
        let sCarregadas = {};
        let cCarregadas = [...CATEGORIAS_PADRAO].sort(sortPt);

        const cfgDoc = await getDoc(doc(db, 'configuracoes', 'geral'));
        if (cfgDoc.exists()) {
          const dados = cfgDoc.data();
          if (dados.perfis) { pCarregados = dados.perfis; setPerfis(dados.perfis); }
          if (dados.limitesOrcamento) {
            lCarregados = ('pequeno' in dados.limitesOrcamento || 'pequena' in dados.limitesOrcamento)
              ? { pequeno: sanitizarLimites(dados.limitesOrcamento.pequeno), pequena: sanitizarLimites(dados.limitesOrcamento.pequena) }
              : { pequeno: sanitizarLimites(dados.limitesOrcamento), pequena: {} };
          }
          if (dados.previsoesPorMes) mCarregado = sanitizarPorMes(dados.previsoesPorMes);
          if (dados.sobrasLiberadas && typeof dados.sobrasLiberadas === 'object') sCarregadas = dados.sobrasLiberadas;
          if (Array.isArray(dados.categorias)) cCarregadas = [...new Set([...dados.categorias, 'Moradia'].map(normCat).filter(Boolean))].sort(sortPt);
          if (Array.isArray(dados.atalhosPequeno)) { setAtalhosPequeno(dados.atalhosPequeno); salvarJSON('nossobolso_atalhos_pequeno', dados.atalhosPequeno); }
          if (Array.isArray(dados.atalhosPequena)) { setAtalhosPequena(dados.atalhosPequena); salvarJSON('nossobolso_atalhos_pequena', dados.atalhosPequena); }
        }

        setLimitesOrcamento(lCarregados);
        setPrevisoesPorMes(mCarregado);
        setSobrasLiberadas(sCarregadas);
        setCategorias(cCarregadas);
        salvarJSON('nossobolso_limites_orcamento', lCarregados);
        salvarJSON('nossobolso_previsoes_por_mes', mCarregado);
        salvarJSON('nossobolso_sobras_liberadas', sCarregadas);
        salvarJSON('nossobolso_categorias', cCarregadas);

        await setDoc(doc(db, 'configuracoes', 'geral'), {
          perfis: pCarregados, categorias: cCarregadas, limitesOrcamento: lCarregados,
          previsoesPorMes: mCarregado, sobrasLiberadas: sCarregadas
        }, { merge: true });
      } catch (e) {
        console.error('Erro ao carregar dados:', e);
        mostrarAviso('Não foi possível sincronizar todos os dados com a nuvem.', 'erro');
      }
    })();
  }, [usuario]);

  const salvarConfig = async (
    nPerfis = perfis,
    nCats = categoriasOrdenadas,
    nLimites = limitesOrcamento,
    nSobras = sobrasLiberadas,
    nPorMes = previsoesPorMes,
    nAtP = atalhosPequeno,
    nAtPa = atalhosPequena,
    notificar = false
  ) => {
    const catsOrd = [...new Set([...nCats, 'Moradia'].map(normCat).filter(Boolean))].sort(sortPt);
    const limSan = { pequeno: sanitizarLimites(nLimites?.pequeno), pequena: sanitizarLimites(nLimites?.pequena) };
    const mesSan = sanitizarPorMes(nPorMes);

    salvarJSON('nossobolso_categorias', catsOrd);
    salvarJSON('nossobolso_limites_orcamento', limSan);
    salvarJSON('nossobolso_previsoes_por_mes', mesSan);
    salvarJSON('nossobolso_sobras_liberadas', nSobras || {});
    salvarJSON('nossobolso_atalhos_pequeno', nAtP);
    salvarJSON('nossobolso_atalhos_pequena', nAtPa);

    if (db && usuario) {
      try {
        await setDoc(doc(db, 'configuracoes', 'geral'), {
          perfis: nPerfis, categorias: cCarregadasOrFallback(catsOrd), limitesOrcamento: limSan,
          previsoesPorMes: mesSan, sobrasLiberadas: nSobras || {},
          atalhosPequeno: nAtP, atalhosPequena: nAtPa
        }, { merge: true });
        if (notificar) mostrarAviso('Configurações salvas e sincronizadas!', 'sucesso');
      } catch (e) {
        console.error('Erro ao sincronizar configurações:', e);
        mostrarAviso('Salvo localmente; houve falha ao sincronizar na nuvem.', 'aviso');
      }
    } else if (notificar) {
      mostrarAviso('Configurações salvas localmente!', 'sucesso');
    }
  };

  function cCarregadasOrFallback(catsOrd) {
    return Array.isArray(catsOrd) ? catsOrd : categoriasOrdenadas;
  }

  const perfilAtalhoAlvo = form.pagador === 'pequena' ? 'pequena' : 'pequeno';
  const atalhosAtuais = perfilAtalhoAlvo === 'pequena' ? atalhosPequena : atalhosPequeno;

  const salvarAtalho = async (e) => {
    e.preventDefault();
    if (!novoAtalhoLabel.trim()) return;
    const item = {
      label: novoAtalhoLabel.trim(),
      descricao: novoAtalhoLabel.trim().replace(/^[^\w\s]+/, '').trim() || 'Gasto',
      categoria: normCat(form.categoria) || categorias[0] || ''
    };
    const listaBase = perfilAtalhoAlvo === 'pequena' ? [...atalhosPequena] : [...atalhosPequeno];
    if (editandoAtalhoIdx !== null) listaBase[editandoAtalhoIdx] = item;
    else listaBase.push(item);

    const nextP = perfilAtalhoAlvo === 'pequeno' ? listaBase : atalhosPequeno;
    const nextPa = perfilAtalhoAlvo === 'pequena' ? listaBase : atalhosPequena;
    setAtalhosPequeno(nextP);
    setAtalhosPequena(nextPa);
    setEditandoAtalhoIdx(null);
    setNovoAtalhoLabel('');
    setMostrandoAddAtalho(false);
    await salvarConfig(perfis, categoriasOrdenadas, limitesOrcamento, sobrasLiberadas, previsoesPorMes, nextP, nextPa);
    mostrarAviso(`Atalho salvo para ${perfilAtalhoAlvo === 'pequena' ? 'Pequena' : 'Pequeno'}.`, 'sucesso');
  };

  const removerAtalho = async (idx) => {
    const nextP = perfilAtalhoAlvo === 'pequeno' ? atalhosPequeno.filter((_, i) => i !== idx) : atalhosPequeno;
    const nextPa = perfilAtalhoAlvo === 'pequena' ? atalhosPequena.filter((_, i) => i !== idx) : atalhosPequena;
    setAtalhosPequeno(nextP);
    setAtalhosPequena(nextPa);
    if (editandoAtalhoIdx === idx) { setEditandoAtalhoIdx(null); setNovoAtalhoLabel(''); setMostrandoAddAtalho(false); }
    await salvarConfig(perfis, categoriasOrdenadas, limitesOrcamento, sobrasLiberadas, previsoesPorMes, nextP, nextPa);
    mostrarAviso('Atalho removido.', 'info');
  };

  const previsoesEfetivasMes = (comp, pKey) => ({
    ...sanitizarLimites(limitesOrcamento?.[pKey]),
    ...sanitizarLimites(previsoesPorMes?.[comp]?.[pKey])
  });

  const iniciarEdicaoPrevisao = (pAlvo, catKey, val, mesEsp = null) => {
    const cat = normCat(catKey);
    if (!cat || isPrevisaoOculta(cat)) return;
    toggleColapso('configPrevisoes', true);
    setPerfilLimiteSel(pAlvo);
    setCatLimiteSel(cat);
    const cent = Math.round(r2(val) * 100);
    setValorLimiteInput(cent > 0 ? fmtInput(String(cent)) : '');
    if (mesEsp) {
      setEscopoPrevisao('mes_unico');
      setMesPrevisaoAlvo(mesEsp);
      setMesPrevisaoFim(mesEsp);
      setEditandoPrevisaoChave(`${pAlvo}::${cat}::${mesEsp}`);
    } else {
      setEscopoPrevisao('padrao');
      setEditandoPrevisaoChave(`${pAlvo}::${cat}::padrao`);
    }
  };

  const cancelarEdicaoPrevisao = () => { setEditandoPrevisaoChave(null); setValorLimiteInput(''); };

  const salvarLimite = async (e) => {
    e.preventDefault();
    const cat = normCat(catLimiteSel);
    if (!cat || isPrevisaoOculta(cat)) return;
    const num = r2(parseMoeda(valorLimiteInput));
    const nLim = { pequeno: sanitizarLimites(limitesOrcamento?.pequeno), pequena: sanitizarLimites(limitesOrcamento?.pequena) };
    const nMes = sanitizarPorMes(previsoesPorMes);

    if (escopoPrevisao === 'padrao') {
      if (num > 0) nLim[perfilLimiteSel][cat] = num;
      else delete nLim[perfilLimiteSel][cat];
    } else {
      const ini = mesPrevisaoAlvo || mesFiltro;
      const alvos = escopoPrevisao === 'mes_unico' ? [ini] : mesesIntervalo(ini, mesPrevisaoFim || ini);
      alvos.forEach((m) => {
        if (!m) return;
        const mapa = { pequeno: sanitizarLimites(nMes[m]?.pequeno), pequena: sanitizarLimites(nMes[m]?.pequena) };
        if (num > 0) mapa[perfilLimiteSel][cat] = num;
        else delete mapa[perfilLimiteSel][cat];
        if (!Object.keys(mapa.pequeno).length && !Object.keys(mapa.pequena).length) delete nMes[m];
        else nMes[m] = mapa;
      });
    }

    setLimitesOrcamento(nLim);
    setPrevisoesPorMes(nMes);
    await salvarConfig(perfis, categoriasOrdenadas, nLim, sobrasLiberadas, nMes);
    cancelarEdicaoPrevisao();
    mostrarAviso('Previsão atualizada!', 'sucesso');
  };

  const removerLimite = async (pAlvo, catKey, mesEsp = null) => {
    const cat = normCat(catKey);
    if (mesEsp) {
      const nMes = sanitizarPorMes(previsoesPorMes);
      if (nMes[mesEsp]?.[pAlvo]) {
        delete nMes[mesEsp][pAlvo][cat];
        if (!Object.keys(nMes[mesEsp].pequeno || {}).length && !Object.keys(nMes[mesEsp].pequena || {}).length) delete nMes[mesEsp];
      }
      if (editandoPrevisaoChave === `${pAlvo}::${cat}::${mesEsp}`) cancelarEdicaoPrevisao();
      setPrevisoesPorMes(nMes);
      await salvarConfig(perfis, categoriasOrdenadas, limitesOrcamento, sobrasLiberadas, nMes);
      mostrarAviso(`Ajuste de ${mesEsp} removido.`, 'info');
      return;
    }
    const nLim = { pequeno: sanitizarLimites(limitesOrcamento?.pequeno), pequena: sanitizarLimites(limitesOrcamento?.pequena) };
    delete nLim[pAlvo]?.[cat];
    if (editandoPrevisaoChave === `${pAlvo}::${cat}::padrao`) cancelarEdicaoPrevisao();
    setLimitesOrcamento(nLim);
    await salvarConfig(perfis, categoriasOrdenadas, nLim, sobrasLiberadas, previsoesPorMes);
    mostrarAviso('Previsão padrão removida.', 'info');
  };

  const alternarSobra = (comp, pAlvo, catKey, liberar) => {
    const cat = normCat(catKey);
    if (isPrevisaoOculta(cat)) return;
    const pMap = { ...(sobrasLiberadas?.[comp]?.[pAlvo] || {}) };
    if (liberar) pMap[cat] = true;
    else delete pMap[cat];
    const nSobras = { ...(sobrasLiberadas || {}), [comp]: { ...(sobrasLiberadas?.[comp] || {}), [pAlvo]: pMap } };
    setSobrasLiberadas(nSobras);
    salvarConfig(perfis, categoriasOrdenadas, limitesOrcamento, nSobras, previsoesPorMes);
  };

  const aportarSobra = (comp, pAlvo, catKey, valor) => {
    const cat = normCat(catKey);
    const lim = r2(valor);
    if (isPrevisaoOculta(cat) || lim <= 0) return;
    alternarSobra(comp, pAlvo, cat, true);
    const catAporte = categoriasOrdenadas.find((c) => c.toLowerCase().includes('investimento') || c.toLowerCase().includes('aporte')) || '';
    setEditandoTransacao(null);
    setConfirmRemocaoId(null);
    setForm({
      ...formVazio(pAlvo, comp),
      descricao: `Aporte sobra previsão - ${cat}`,
      observacao: `Liberado de ${cat} (${comp})`,
      valor: fmtInput(String(Math.round(lim * 100))),
      categoria: catAporte
    });
    setFiltroPessoaLanc(pAlvo === perfilLogadoKey ? 'meus' : 'outro');
    setAbaAtiva('lancamentos');
    mostrarAviso(`Sobra de ${cat} preparada para aporte em Lançamentos.`, 'info');
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setErroAuth(''); setMsgAuth('');
    if (!auth) return setUsuario({ email: emailLogin });
    try {
      const res = await signInWithEmailAndPassword(auth, emailLogin, senhaLogin);
      localStorage.setItem('nossobolso_ultimo_email', emailLogin);
      setUsuario(res.user);
    } catch {
      try {
        const resReg = await createUserWithEmailAndPassword(auth, emailLogin, senhaLogin);
        localStorage.setItem('nossobolso_ultimo_email', emailLogin);
        setUsuario(resReg.user);
      } catch {
        setErroAuth('Erro de login ou senha incorreta.');
      }
    }
  };

  const handleRecuperar = async (e) => {
    e.preventDefault();
    setErroAuth(''); setMsgAuth('');
    if (!emailLogin) return setErroAuth('Digite seu e-mail.');
    try {
      if (auth) await sendPasswordResetEmail(auth, emailLogin);
      setMsgAuth(`E-mail de recuperação enviado para ${emailLogin}!`);
    } catch {
      setErroAuth('Não foi possível enviar o e-mail.');
    }
  };

  const handleAlterarSenha = async (e) => {
    e.preventDefault();
    if (!novaSenhaConfig || novaSenhaConfig.length < 6) {
      return mostrarAviso('A nova senha deve ter no mínimo 6 caracteres.', 'aviso');
    }
    if (auth?.currentUser) {
      try {
        await updatePassword(auth.currentUser, novaSenhaConfig);
        setNovaSenhaConfig('');
        mostrarAviso('Senha alterada com sucesso!', 'sucesso');
      } catch {
        mostrarAviso('Para alterar a senha, faça login novamente antes de tentar.', 'aviso');
      }
    }
  };

  const transacoesDoMes = useMemo(() => transacoes.filter((t) =>
    naCompetencia(t, mesFiltro) && (filtroCatLanc === 'todas' || normCat(t.categoria || 'Outros') === normCat(filtroCatLanc))
  ), [transacoes, mesFiltro, filtroCatLanc]);

  const ocorrenciaPorId = useMemo(() => {
    const total = {};
    transacoesDoMes.forEach((t) => {
      const k = `${t.pagador || ''}|${descBase(t.descricao)}`;
      total[k] = (total[k] || 0) + 1;
    });
    const dec = { ...total };
    const map = {};
    transacoesDoMes.forEach((t) => {
      const k = `${t.pagador || ''}|${descBase(t.descricao)}`;
      if (total[k] > 1) { map[t.id] = { ordem: dec[k], total: total[k] }; dec[k] -= 1; }
    });
    return map;
  }, [transacoesDoMes]);

  const transacoesLancFiltradas = useMemo(() => transacoesDoMes.filter((t) => {
    if (filtroPessoaLanc === 'meus') return t.pagador === perfilLogadoKey;
    if (filtroPessoaLanc === 'outro') return t.pagador === (perfilLogadoKey === 'pequeno' ? 'pequena' : 'pequeno');
    return true;
  }), [transacoesDoMes, filtroPessoaLanc, perfilLogadoKey]);

  const contasFixasDoMes = useMemo(() => transacoes.filter((t) =>
    naCompetencia(t, mesFiltro) && t.eFixoRecorrente && (filtroPessoa === 'todos' || t.pagador === filtroPessoa || t.tipoDivisao === '50/50')
  ), [transacoes, mesFiltro, filtroPessoa]);

  const totalContasFixasMes = useMemo(() => contasFixasDoMes.reduce((acc, t) => r2(acc + r2(t.valor)), 0), [contasFixasDoMes]);

  const contasProximasVenc = useMemo(() => {
    if (modoDash !== 'mes' || mesFiltro !== mesAtualISO()) return [];
    const diaHoje = new Date().getDate();
    return transacoesDoMes.filter((t) => {
      if (t.diaVencimento == null || t.diaVencimento === '') return false;
      if (filtroPessoa !== 'todos' && t.pagador !== filtroPessoa && t.tipoDivisao !== '50/50') return false;
      const diff = Number(t.diaVencimento) - diaHoje;
      return diff >= 0 && diff <= 5;
    });
  }, [transacoesDoMes, mesFiltro, filtroPessoa, modoDash]);

  const lancamentosViagem = useMemo(() => transacoes.filter((t) =>
    normCat(t.categoria || 'Outros').includes('Férias / 13º') && (filtroPessoa === 'todos' || t.pagador === filtroPessoa)
  ), [transacoes, filtroPessoa]);

  const transacoesDash = useMemo(() => {
    if (modoDash === 'mes') return transacoesDoMes;
    return transacoes.filter((t) => (t.mesCompetencia ? String(t.mesCompetencia).split('-')[0] : t.data ? String(t.data).split('-')[0] : '') === anoFiltro);
  }, [transacoes, transacoesDoMes, modoDash, anoFiltro]);

  const calculos = useMemo(() => {
    let gPeSal = 0, gPaSal = 0, gPeVA = 0, gPaVA = 0;
    let totalAlimentacaoSalario = 0;
    let pago50Pe = 0, pago50Pa = 0, reembPe = 0, reembPa = 0;
    const gastosPorCategoria = {}, gPrevPe = {}, gPrevPa = {};

    const caixinhaViagens = lancamentosViagem.reduce((acc, t) => (t.eReceita ? r2(acc + r2(t.valor)) : acc), 0);

    transacoesDoMes.forEach((t) => {
      if (t.eReceita) return;
      const v = r2(t.valor);
      if (t.tipoDivisao === '50/50') {
        if (t.pagador === 'pequeno') pago50Pe = r2(pago50Pe + v);
        else if (t.pagador === 'pequena') pago50Pa = r2(pago50Pa + v);
      } else if (t.tipoDivisao === 'reembolso_integral') {
        if (t.pagador === 'pequeno') reembPe = r2(reembPe + v);
        else if (t.pagador === 'pequena') reembPa = r2(reembPa + v);
      }
    });

    transacoesDash.forEach((t) => {
      if (t.eReceita) return;
      const v = r2(t.valor);
      const cat = normCat(t.categoria || 'Outros');
      const ehVA = t.meioPagamento === 'va' || isVA(cat);

      let pPe = 0, pPa = 0;
      if (t.tipoDivisao === '50/50') { pPe = r2(v / 2); pPa = r2(v / 2); }
      else if (t.tipoDivisao === 'reembolso_integral') { if (t.pagador === 'pequeno') pPa = v; else pPe = v; }
      else { if (t.pagador === 'pequeno') pPe = v; if (t.pagador === 'pequena') pPa = v; }

      if (!isPrevisaoOculta(cat)) {
        if (pPe > 0) gPrevPe[cat] = r2((gPrevPe[cat] || 0) + pPe);
        if (pPa > 0) gPrevPa[cat] = r2((gPrevPa[cat] || 0) + pPa);
      }

      if (ehVA) {
        gPeVA = r2(gPeVA + pPe);
        gPaVA = r2(gPaVA + pPa);
      } else {
        gPeSal = r2(gPeSal + pPe);
        gPaSal = r2(gPaSal + pPa);
        const vFiltro = filtroPessoa === 'pequeno' ? pPe : filtroPessoa === 'pequena' ? pPa : r2(pPe + pPa);
        if (vFiltro > 0) gastosPorCategoria[cat] = r2((gastosPorCategoria[cat] || 0) + vFiltro);
        if (vFiltro > 0 && (cat.toLowerCase().includes('mercado') || cat.toLowerCase().includes('alimentação') || cat.toLowerCase().includes('delivery'))) {
          totalAlimentacaoSalario = r2(totalAlimentacaoSalario + vFiltro);
        }
      }
    });

    const mult = modoDash === 'ano' ? 12 : 1;
    const salPe = Number(parseMoeda(perfis.pequeno.salario)) || 0;
    const salPa = Number(parseMoeda(perfis.pequena.salario)) || 0;
    const vaPe = Number(parseMoeda(perfis.pequeno.va)) || 0;
    const vaPa = Number(parseMoeda(perfis.pequena.va)) || 0;
    const metaPe = Number(parseMoeda(perfis.pequeno.metaInvestimento)) || 0;
    const metaPa = Number(parseMoeda(perfis.pequena.metaInvestimento)) || 0;

    const vaDisponivelPequeno = r2(vaPe * mult - gPeVA);
    const vaDisponivelPequena = r2(vaPa * mult - gPaVA);
    const vaDisponivelCasal = r2(vaDisponivelPequeno + vaDisponivelPequena);

    const prevPe = modoDash === 'mes' ? previsoesEfetivasMes(mesFiltro, 'pequeno') : sanitizarLimites(limitesOrcamento?.pequeno);
    const prevPa = modoDash === 'mes' ? previsoesEfetivasMes(mesFiltro, 'pequena') : sanitizarLimites(limitesOrcamento?.pequena);
    const libPe = modoDash === 'mes' ? (sobrasLiberadas?.[mesFiltro]?.pequeno || {}) : {};
    const libPa = modoDash === 'mes' ? (sobrasLiberadas?.[mesFiltro]?.pequena || {}) : {};

    const calcComprometido = (gSal, gCatPrev, prevMap, libMap) => {
      const reserva = Object.keys(prevMap || {}).filter((c) => !isPrevisaoOculta(c)).reduce((acc, c) => {
        const limMensal = r2(prevMap[c]);
        const limPer = r2(limMensal * mult);
        const real = r2(gCatPrev[c] || 0);
        return !libMap?.[c] && limPer > real ? r2(acc + (limPer - real)) : acc;
      }, 0);
      return r2(gSal + reserva);
    };

    const orcamentoLivrePequeno = r2(salPe * mult - metaPe * mult - calcComprometido(gPeSal, gPrevPe, prevPe, libPe));
    const orcamentoLivrePequena = r2(salPa * mult - metaPa * mult - calcComprometido(gPaSal, gPrevPa, prevPa, libPa));

    const gastosSalarioTotais = filtroPessoa === 'pequeno' ? gPeSal : filtroPessoa === 'pequena' ? gPaSal : r2(gPeSal + gPaSal);
    const totalGasto5050Mes = r2(pago50Pe + pago50Pa);
    const saldoLiquidoPequeno = r2((pago50Pe - r2(totalGasto5050Mes / 2)) + reembPe - reembPa);

    return {
      gastosSalarioTotais, caixinhaViagens, totalAlimentacaoConsolidado: totalAlimentacaoSalario,
      vaDisponivelPequeno, vaDisponivelPequena, vaDisponivelCasal,
      orcamentoLivrePequeno, orcamentoLivrePequena,
      gastosPorCategoria, gPrevPe, gPrevPa,
      totalPagoPeloPequenoEm50_50: pago50Pe, totalPagoPelaPequenaEm50_50: pago50Pa,
      totalGasto5050Mes, reembolsoIntegralPequenoRecebe: reembPe, reembolsoIntegralPequenaRecebe: reembPa,
      saldoLiquidoPequeno
    };
  }, [transacoes, lancamentosViagem, transacoesDoMes, transacoesDash, perfis, limitesOrcamento, previsoesPorMes, sobrasLiberadas, mesFiltro, filtroPessoa, modoDash]);

  const dadosRelatorio = useMemo(() => {
    const mesAnterior = mesAnteriorISO(mesFiltro);
    const vaBasePe = r2(Number(parseMoeda(perfis.pequeno.va)) || 0);
    const vaBasePa = r2(Number(parseMoeda(perfis.pequena.va)) || 0);

    const resumir = (comp) => {
      let tPe = 0, tPa = 0, tSal = 0, tVA = 0, vaGPe = 0, vaGPa = 0, tAp = 0, t50 = 0, tInd = 0, tRe = 0;
      const porCat = {};
      transacoes.filter((t) => naCompetencia(t, comp) && !t.eReceita).forEach((t) => {
        const v = r2(t.valor);
        const cat = normCat(t.categoria || 'Outros');
        const ehVA = t.meioPagamento === 'va' || isVA(cat);
        if (cat.toLowerCase().includes('investimento') || cat.toLowerCase().includes('aporte')) tAp = r2(tAp + v);

        let pPe = 0, pPa = 0;
        if (t.tipoDivisao === '50/50') { pPe = r2(v / 2); pPa = r2(v / 2); t50 = r2(t50 + v); }
        else if (t.tipoDivisao === 'reembolso_integral') { tRe = r2(tRe + v); if (t.pagador === 'pequeno') pPa = v; else pPe = v; }
        else { tInd = r2(tInd + v); if (t.pagador === 'pequeno') pPe = v; if (t.pagador === 'pequena') pPa = v; }

        if (ehVA) { tVA = r2(tVA + v); vaGPe = r2(vaGPe + pPe); vaGPa = r2(vaGPa + pPa); }
        else tSal = r2(tSal + v);

        tPe = r2(tPe + pPe);
        tPa = r2(tPa + pPa);
        const vF = filtroPessoa === 'pequeno' ? pPe : filtroPessoa === 'pequena' ? pPa : r2(pPe + pPa);
        if (vF > 0) porCat[cat] = r2((porCat[cat] || 0) + vF);
      });

      const totalCasal = r2(tPe + tPa);
      const totalEscopo = filtroPessoa === 'pequeno' ? tPe : filtroPessoa === 'pequena' ? tPa : totalCasal;
      return {
        totalPequeno: tPe, totalPequena: tPa, totalCasal, totalEscopo,
        totalSalarioPeriodo: tSal, totalVAPeriodo: tVA,
        vaGastoPequeno: vaGPe, vaGastoPequena: vaGPa,
        vaSaldoPequeno: r2(vaBasePe - vaGPe), vaSaldoPequena: r2(vaBasePa - vaGPa),
        totalAportesPeriodo: tAp, total5050Periodo: t50, totalIndividualPeriodo: tInd, totalReembolsoPeriodo: tRe,
        porCat
      };
    };

    const atual = resumir(mesFiltro);
    const ant = resumir(mesAnterior);
    const variacaoValor = r2(atual.totalEscopo - ant.totalEscopo);
    const variacaoPercentual = ant.totalEscopo > 0 ? ((atual.totalEscopo - ant.totalEscopo) / ant.totalEscopo) * 100 : null;
    const rankingCategorias = Object.entries(atual.porCat)
      .map(([cat, valor]) => ({ cat, valor, perc: atual.totalEscopo > 0 ? (valor / atual.totalEscopo) * 100 : 0 }))
      .sort((a, b) => b.valor - a.valor);

    return {
      mesAnterior, ...atual,
      percPequeno: atual.totalCasal > 0 ? (atual.totalPequeno / atual.totalCasal) * 100 : 0,
      percPequena: atual.totalCasal > 0 ? (atual.totalPequena / atual.totalCasal) * 100 : 0,
      totalEscopoAtual: atual.totalEscopo, totalEscopoAnterior: ant.totalEscopo,
      variacaoValor, variacaoPercentual,
      vaBasePequenoMensal: vaBasePe, vaBasePequenaMensal: vaBasePa,
      vaSaldoCasal: r2(atual.vaSaldoPequeno + atual.vaSaldoPequena),
      rankingCategorias
    };
  }, [transacoes, mesFiltro, filtroPessoa, perfis]);

  const previsoesDash = useMemo(() => {
    const prevPe = modoDash === 'mes' ? previsoesEfetivasMes(mesFiltro, 'pequeno') : sanitizarLimites(limitesOrcamento?.pequeno);
    const prevPa = modoDash === 'mes' ? previsoesEfetivasMes(mesFiltro, 'pequena') : sanitizarLimites(limitesOrcamento?.pequena);
    const ovPe = modoDash === 'mes' ? sanitizarLimites(previsoesPorMes?.[mesFiltro]?.pequeno) : {};
    const ovPa = modoDash === 'mes' ? sanitizarLimites(previsoesPorMes?.[mesFiltro]?.pequena) : {};
    const libPe = sobrasLiberadas?.[mesFiltro]?.pequeno || {};
    const libPa = sobrasLiberadas?.[mesFiltro]?.pequena || {};
    const fat = modoDash === 'ano' ? 12 : 1;

    if (filtroPessoa === 'pequeno' || filtroPessoa === 'pequena') {
      const ehPe = filtroPessoa === 'pequeno';
      const mapa = ehPe ? prevPe : prevPa;
      const gMapa = ehPe ? calculos.gPrevPe : calculos.gPrevPa;
      const lMapa = ehPe ? libPe : libPa;
      const oMapa = ehPe ? ovPe : ovPa;
      return Object.entries(mapa)
        .filter(([cat, val]) => !isPrevisaoOculta(cat) && Number(val) > 0)
        .sort(([a], [b]) => sortPt(a, b))
        .map(([cat, val]) => {
          const limMensal = r2(val);
          const limite = r2(limMensal * fat);
          const gastoAtual = r2(gMapa[cat] || 0);
          return {
            cat, limite, gastoAtual,
            sobraDisponivel: r2(Math.max(0, limMensal - gastoAtual)),
            liberada: Boolean(lMapa[cat]),
            temOverrideMes: oMapa[cat] !== undefined,
            perfilKey: filtroPessoa,
            detalhePessoa: ehPe ? 'Pequeno' : 'Pequena'
          };
        });
    }

    return Array.from(new Set([...Object.keys(prevPe), ...Object.keys(prevPa)]))
      .filter((cat) => !isPrevisaoOculta(cat))
      .sort(sortPt)
      .map((cat) => {
        const lPe = r2(prevPe[cat] || 0);
        const lPa = r2(prevPa[cat] || 0);
        const limite = r2((lPe + lPa) * fat);
        const gPe = r2(calculos.gPrevPe[cat] || 0);
        const gPa = r2(calculos.gPrevPa[cat] || 0);
        const sobraDisponivel = r2((libPe[cat] ? 0 : Math.max(0, lPe - gPe)) + (libPa[cat] ? 0 : Math.max(0, lPa - gPa)));
        const quem = [...(lPe > 0 ? ['Pequeno'] : []), ...(lPa > 0 ? ['Pequena'] : [])];
        return {
          cat, limite, gastoAtual: r2(gPe + gPa), sobraDisponivel,
          liberada: (lPe <= 0 || Boolean(libPe[cat])) && (lPa <= 0 || Boolean(libPa[cat])),
          temOverrideMes: ovPe[cat] !== undefined || ovPa[cat] !== undefined,
          perfilKey: null, detalhePessoa: quem.join(' + ')
        };
      })
      .filter((item) => item.limite > 0);
  }, [limitesOrcamento, previsoesPorMes, sobrasLiberadas, mesFiltro, filtroPessoa, calculos, modoDash]);

  const resumoPrevisoes = useMemo(() => ({
    total: previsoesDash.length,
    dentro: previsoesDash.filter((i) => i.limite > 0 && i.gastoAtual / i.limite < 1).length,
    sobraTotal: r2(previsoesDash.reduce((acc, i) => acc + (i.liberada ? 0 : i.sobraDisponivel), 0))
  }), [previsoesDash]);

  const ajustesMesLista = useMemo(() => {
    const mapaMes = previsoesPorMes?.[mesFiltro];
    if (!mapaMes || typeof mapaMes !== 'object') return [];
    return ['pequeno', 'pequena'].flatMap((pKey) =>
      Object.entries(sanitizarLimites(mapaMes[pKey]))
        .sort(([a], [b]) => sortPt(a, b))
        .map(([cat, valorMes]) => ({
          perfilKey: pKey,
          nomePerfil: pKey === 'pequeno' ? 'Pequeno' : 'Pequena',
          cat,
          valorMes: r2(valorMes),
          valorPadrao: r2(limitesOrcamento?.[pKey]?.[cat] || 0)
        }))
    );
  }, [previsoesPorMes, mesFiltro, limitesOrcamento]);

  const cancelarEdicaoTransacao = () => {
    setEditandoTransacao(null);
    setConfirmRemocaoId(null);
    setForm(formVazio(perfilLogadoKey, mesFiltro));
  };

  const salvarTransacao = async (e) => {
    e.preventDefault();
    if (!form.pagador) return mostrarAviso('Selecione quem pagou a despesa.', 'aviso');
    if (!form.categoria) return mostrarAviso('Selecione a categoria do gasto.', 'aviso');

    const categoriaFinal = normCat(form.categoria);
    const valorNumerico = r2(parseFloat(parseMoeda(form.valor)));
    if (!form.descricao.trim() || isNaN(valorNumerico) || valorNumerico <= 0) {
      return mostrarAviso('Informe uma descrição e um valor maior que zero.', 'aviso');
    }

    const dataAnotacaoFinal = form.dataAnotacao || hojeISO();
    const observacaoLimpa = form.observacao?.trim() || '';
    const competenciaAlvo = form.mesCompetencia || mesFiltro;

    if (editandoTransacao) {
      const propaga = Boolean(editandoTransacao.grupoId || editandoTransacao.parcelas > 1 || editandoTransacao.eFixoRecorrente);

      const dadosBase = {
        descricao: form.descricao.trim(),
        observacao: observacaoLimpa,
        valor: valorNumerico,
        categoria: categoriaFinal,
        pagador: form.pagador,
        tipoDivisao: form.tipoDivisao,
        meioPagamento: form.meioPagamento,
        diaVencimento: form.diaVencimento ? Number(form.diaVencimento) : null
      };

      if (propaga && editandoTransacao.grupoId) {
        const ref = editandoTransacao.parcelaAtual || 1;
        setTransacoes((prev) => prev.map((t) => {
          if (t.grupoId !== editandoTransacao.grupoId || (t.parcelaAtual && t.parcelaAtual < ref)) return t;
          const desc = t.eFixoRecorrente ? dadosBase.descricao : t.parcelas > 1 ? `${dadosBase.descricao} (${t.parcelaAtual}/${t.parcelas})` : dadosBase.descricao;
          const atualizada = { ...t, ...dadosBase, descricao: desc };
          if (db && usuario) {
            updateDoc(doc(db, 'transacoes', t.id), { ...dadosBase, descricao: desc }).catch(() => {});
          }
          return atualizada;
        }));
        mostrarAviso('Série atualizada deste mês em diante!', 'sucesso');
      } else {
        const dadosUnitarios = { ...dadosBase, data: dataAnotacaoFinal, mesCompetencia: competenciaAlvo };
        if (db && usuario) {
          try {
            await updateDoc(doc(db, 'transacoes', editandoTransacao.id), dadosUnitarios);
          } catch (err) {
            mostrarAviso('Erro ao atualizar na nuvem: ' + err.message, 'erro');
          }
        }
        setTransacoes((prev) => prev.map((t) => (t.id === editandoTransacao.id ? { ...t, ...dadosUnitarios } : t)));
        mostrarAviso('Lançamento atualizado!', 'sucesso');
      }
      setEditandoTransacao(null);
    } else {
      const numRep = form.eFixoRecorrente ? 12 : form.eParcelado ? Math.max(1, parseInt(form.parcelas, 10) || 1) : 1;
      const valorMes = form.modoValor === 'fixo' || form.eFixoRecorrente || !form.eParcelado ? valorNumerico : r2(valorNumerico / numRep);
      const [anoB, mesB] = competenciaAlvo.split('-').map(Number);
      const isAutofin = categoriaFinal === 'Autofinanciamento (Devolução)';
      const grupoId = numRep > 1 || form.eFixoRecorrente || isAutofin ? `grupo-${Date.now()}` : null;
      const criadas = [];

      for (let i = 0; i < numRep; i++) {
        const dt = new Date(anoB, mesB - 1 + i, 5);
        const comp = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
        const nova = {
          data: dataAnotacaoFinal, mesCompetencia: comp,
          descricao: form.eParcelado && numRep > 1 ? `${form.descricao.trim()} (${i + 1}/${numRep})` : form.descricao.trim(),
          observacao: observacaoLimpa, valor: valorMes, categoria: categoriaFinal,
          pagador: form.pagador, tipoDivisao: form.tipoDivisao, meioPagamento: form.meioPagamento,
          diaVencimento: form.diaVencimento ? Number(form.diaVencimento) : null,
          parcelas: form.eParcelado ? numRep : 1, parcelaAtual: form.eParcelado ? i + 1 : 1,
          eFixoRecorrente: form.eFixoRecorrente, grupoId, eAutofinanciamento: isAutofin, eReceita: form.eReceita
        };
        if (db && usuario) {
          try {
            const docRef = await addDoc(collection(db, 'transacoes'), nova);
            criadas.push({ id: docRef.id, ...nova });
            continue;
          } catch (err) {
            mostrarAviso('Falha ao salvar na nuvem; salvo localmente.', 'aviso');
          }
        }
        criadas.push({ id: `${Date.now()}-${i}`, ...nova });
      }
      setTransacoes((prev) => [...criadas, ...prev]);
      mostrarAviso(numRep > 1 ? `${numRep} competências registradas!` : 'Lançamento salvo!', 'sucesso');
    }

    setMesFiltro(competenciaAlvo);
    if (filtroPessoaLanc === 'meus' && form.pagador !== perfilLogadoKey) setFiltroPessoaLanc('todos');
    else if (filtroPessoaLanc === 'outro' && form.pagador === perfilLogadoKey) setFiltroPessoaLanc('todos');
    setForm(formVazio(perfilLogadoKey, competenciaAlvo));
  };

  const iniciarEdicaoTransacao = (t) => {
    setConfirmRemocaoId(null);
    setEditandoTransacao(t);
    if (t.observacao || t.diaVencimento || t.eFixoRecorrente || t.parcelas > 1 || t.meioPagamento === 'va') {
      toggleColapso('lancOpcoesAvancadas', true);
    }
    setForm({
      ...formVazio(t.pagador || perfilLogadoKey, t.mesCompetencia || mesFiltro),
      descricao: t.eFixoRecorrente ? t.descricao : t.descricao.replace(/\s*\(\d+\/\d+\)$/, ''),
      observacao: t.observacao || '',
      dataAnotacao: t.data || hojeISO(),
      valor: fmtInput(String(Math.round(r2(t.valor) * 100))),
      categoria: normCat(t.categoria || ''),
      tipoDivisao: t.tipoDivisao || 'individual',
      meioPagamento: t.meioPagamento || 'salario',
      eFixoRecorrente: Boolean(t.eFixoRecorrente),
      eParcelado: Boolean(t.parcelas && t.parcelas > 1),
      parcelas: t.parcelas || 2,
      diaVencimento: t.diaVencimento ? String(t.diaVencimento) : '',
      eAutofinanciamento: Boolean(t.eAutofinanciamento),
      eReceita: Boolean(t.eReceita)
    });
  };

  const executarRemocaoTransacao = async (tAlvo, excluirFuturos = false) => {
    const temSerie = Boolean(tAlvo.grupoId || tAlvo.parcelas > 1 || tAlvo.eFixoRecorrente);

    if (excluirFuturos && temSerie && tAlvo.grupoId) {
      const ref = tAlvo.parcelaAtual || 1;
      const alvos = transacoes.filter((t) => t.grupoId === tAlvo.grupoId && (!t.parcelaAtual || t.parcelaAtual >= ref));
      if (db && usuario) {
        await Promise.all(alvos.map((d) => deleteDoc(doc(db, 'transacoes', d.id)).catch(() => {})));
      }
      setTransacoes((prev) => prev.filter((t) => !(t.grupoId === tAlvo.grupoId && (!t.parcelaAtual || t.parcelaAtual >= ref))));
      mostrarAviso('Lançamento e meses futuros removidos.', 'info');
    } else {
      if (db && usuario) await deleteDoc(doc(db, 'transacoes', tAlvo.id)).catch(() => {});
      setTransacoes((prev) => prev.filter((t) => t.id !== tAlvo.id));
      mostrarAviso('Lançamento removido.', 'info');
    }
    setConfirmRemocaoId(null);
    if (editandoTransacao?.id === tAlvo.id) cancelarEdicaoTransacao();
  };

  const adicionarCategoria = (e) => {
    e.preventDefault();
    const nome = normCat(novaCategoriaInput);
    if (!nome) return;
    if (categorias.includes(nome)) {
      setNovaCategoriaInput('');
      return mostrarAviso('Essa categoria já existe.', 'aviso');
    }
    const next = [...categorias, nome].sort(sortPt);
    setCategorias(next);
    salvarConfig(perfis, next);
    setNovaCategoriaInput('');
    mostrarAviso(`Categoria "${nome}" adicionada.`, 'sucesso');
  };

  const removerCategoria = (cat) => {
    if (cat === 'Moradia') {
      return mostrarAviso("A categoria 'Moradia' é base do sistema e não pode ser removida.", 'aviso');
    }
    const next = categorias.filter((c) => c !== cat).sort(sortPt);
    setCategorias(next);
    salvarConfig(perfis, next);
    mostrarAviso(`Categoria "${cat}" removida.`, 'info');
  };

  const iniciarVoz = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return mostrarAviso('Seu navegador não suporta entrada por voz.', 'aviso');
    const rec = new SR();
    rec.lang = 'pt-BR';
    rec.onstart = () => setOuvindoVoz(true);
    rec.onend = () => setOuvindoVoz(false);
    rec.onerror = () => {
      setOuvindoVoz(false);
      mostrarAviso('Não foi possível capturar o áudio.', 'aviso');
    };
    rec.onresult = (ev) => {
      const fala = ev.results[0][0].transcript;
      const ex = extrairVoz(fala, categorias);
      setForm((prev) => ({
        ...prev,
        descricao: fala,
        valor: ex.valorFormatado || prev.valor,
        pagador: ex.pagador || prev.pagador,
        tipoDivisao: ex.tipoDivisao || prev.tipoDivisao,
        categoria: ex.categoria ? normCat(ex.categoria) : prev.categoria
      }));
    };
    rec.start();
  };

  if (carregandoAuth) {
    return (
      <div className={`min-h-screen ${modoEscuro ? 'bg-slate-900 text-slate-100' : 'bg-slate-50 text-slate-800'} flex items-center justify-center`}>
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-cyan-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs text-slate-400">Carregando Nosso Bolso...</p>
        </div>
      </div>
    );
  }

  if (!usuario) {
    return (
      <div className="min-h-screen bg-slate-900 text-slate-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-slate-800 p-6 sm:p-8 rounded-2xl border border-slate-700 shadow-xl space-y-6">
          <div className="text-center">
            <div className="w-14 h-14 bg-gradient-to-tr from-cyan-500 to-indigo-600 rounded-2xl mx-auto flex items-center justify-center mb-3 shadow-lg shadow-cyan-500/20">
              <Sparkles className="w-7 h-7 text-white" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight">Nosso Bolso</h1>
            <p className="text-xs text-slate-400 mt-1">Controle Financeiro Inteligente do Casal</p>
          </div>

          {erroAuth && <div className="p-3 bg-rose-500/20 border border-rose-500 text-rose-300 text-xs rounded-lg">{erroAuth}</div>}
          {msgAuth && <div className="p-3 bg-emerald-500/20 border border-emerald-500 text-emerald-300 text-xs rounded-lg">{msgAuth}</div>}

          {!modoEsqueciSenha ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-400 block mb-1">E-mail de Acesso</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                  <input type="email" required placeholder="casal@email.com" value={emailLogin} onChange={(e) => setEmailLogin(e.target.value)}
                    className="w-full pl-10 pr-3 py-2.5 text-sm rounded-lg bg-slate-700 border border-slate-600 text-white focus:outline-none focus:border-cyan-500" />
                </div>
              </div>
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-xs font-semibold text-slate-400">Senha</label>
                  <button type="button" onClick={() => { setModoEsqueciSenha(true); setErroAuth(''); setMsgAuth(''); }} className="text-xs text-cyan-400 hover:underline">
                    Esqueci minha senha
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                  <input type="password" required placeholder="••••••••" value={senhaLogin} onChange={(e) => setSenhaLogin(e.target.value)}
                    className="w-full pl-10 pr-3 py-2.5 text-sm rounded-lg bg-slate-700 border border-slate-600 text-white focus:outline-none focus:border-cyan-500" />
                </div>
              </div>
              <button type="submit" className="w-full bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-semibold py-3 rounded-lg text-sm transition-all shadow-lg shadow-blue-500/25">
                Entrar ou Cadastrar
              </button>
              <button type="button" onClick={() => {
                setErroAuth('');
                const salvo = localStorage.getItem('nossobolso_ultimo_email');
                if (!salvo) return setErroAuth('Faça o primeiro login com e-mail e senha.');
                setUsuario({ email: salvo });
              }} className="w-full bg-slate-700 hover:bg-slate-600 text-slate-200 font-semibold py-2.5 rounded-lg text-sm border border-slate-600 flex items-center justify-center gap-2 transition-all">
                <Fingerprint className="w-5 h-5 text-cyan-400" /> Entrar com Conta Salva no Aparelho
              </button>
            </form>
          ) : (
            <form onSubmit={handleRecuperar} className="space-y-4">
              <p className="text-xs text-slate-300">Digite seu e-mail cadastrado:</p>
              <input type="email" required placeholder="seuemail@email.com" value={emailLogin} onChange={(e) => setEmailLogin(e.target.value)}
                className="w-full px-3 py-2.5 text-sm rounded-lg bg-slate-700 border border-slate-600 text-white" />
              <button type="submit" className="w-full bg-cyan-600 hover:bg-cyan-500 text-white font-semibold py-3 rounded-lg text-sm">Enviar Link</button>
              <button type="button" onClick={() => setModoEsqueciSenha(false)} className="w-full text-xs text-slate-400 hover:text-white py-1">Voltar para o Login</button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const gradienteCasal = dadosRelatorio.totalCasal > 0
    ? `conic-gradient(#06b6d4 0% ${dadosRelatorio.percPequeno.toFixed(1)}%, #ec4899 ${dadosRelatorio.percPequeno.toFixed(1)}% 100%)`
    : 'conic-gradient(#475569 0% 100%)';

  const saldoVA = filtroPessoa === 'pequeno' ? calculos.vaDisponivelPequeno : filtroPessoa === 'pequena' ? calculos.vaDisponivelPequena : calculos.vaDisponivelCasal;

  const resumoPix = calculos.saldoLiquidoPequeno > 0
    ? `Pequena faz PIX de R$ ${calculos.saldoLiquidoPequeno.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} ao Pequeno`
    : calculos.saldoLiquidoPequeno < 0
      ? `Pequeno faz PIX de R$ ${Math.abs(calculos.saldoLiquidoPequeno).toLocaleString('pt-BR', { minimumFractionDigits: 2 })} à Pequena`
      : 'Contas acertadas • Sem PIX pendente';

  const catsDashOrd = Object.entries(calculos.gastosPorCategoria).sort(([a], [b]) => sortPt(a, b));
  const coresBarra = ['bg-cyan-500', 'bg-blue-500', 'bg-indigo-500', 'bg-purple-500', 'bg-pink-500', 'bg-rose-500', 'bg-amber-500', 'bg-emerald-500', 'bg-teal-500', 'bg-violet-500', 'bg-fuchsia-500'];

  const BotaoPrivacidade = ({ className = '' }) => (
    <button
      type="button"
      onClick={toggleOcultarSalarios}
      className={`text-slate-400 hover:text-cyan-400 p-0.5 rounded transition-colors ${className}`}
      title={ocultarSalarios ? 'Mostrar valores ligados a salário' : 'Ocultar valores ligados a salário'}
    >
      {ocultarSalarios ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
    </button>
  );

  return (
    <div className={`min-h-screen ${modoEscuro ? 'bg-slate-900 text-slate-100' : 'bg-slate-50 text-slate-800'} transition-colors duration-200 pb-12`}>
      <header className={`sticky top-0 z-50 ${modoEscuro ? 'bg-slate-800/90 border-slate-700' : 'bg-white/90 border-slate-200'} backdrop-blur-md border-b px-3 sm:px-4 py-3 flex items-center justify-between`}>
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="p-2 sm:p-2.5 bg-gradient-to-tr from-cyan-500 to-indigo-600 rounded-xl text-white shadow-md shadow-cyan-500/20 shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <h1 className="font-bold text-base sm:text-lg leading-tight tracking-tight">Nosso Bolso</h1>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          {abaAtiva === 'dashboard' && modoDash === 'ano' ? (
            <select value={anoFiltro} onChange={(e) => setAnoFiltro(e.target.value)}
              className={`text-xs sm:text-sm px-2 sm:px-3 py-1.5 rounded-lg border font-medium ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`}>
              <option value="2025">2025</option>
              <option value="2026">2026</option>
              <option value="2027">2027</option>
            </select>
          ) : (
            <input type="month" value={mesFiltro} onChange={(e) => setMesFiltro(e.target.value)}
              className={`text-xs sm:text-sm px-2 sm:px-3 py-1.5 rounded-lg border font-medium ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`} />
          )}

          <button type="button" onClick={toggleOcultarSalarios} aria-pressed={ocultarSalarios}
            className={`px-2.5 py-2 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              ocultarSalarios ? 'bg-amber-500/15 border-amber-500/40 text-amber-400 hover:bg-amber-500/25'
                : modoEscuro ? 'bg-slate-700 border-slate-600 text-slate-200 hover:bg-slate-600' : 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200'
            }`}>
            {ocultarSalarios ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            <span className="hidden sm:inline">{ocultarSalarios ? 'Mostrar salários' : 'Ocultar salários'}</span>
          </button>

          <button onClick={toggleTema} className={`p-2 rounded-lg border ${modoEscuro ? 'bg-slate-700 border-slate-600 text-yellow-400' : 'bg-slate-100 border-slate-300 text-slate-600'}`} title={modoEscuro ? 'Modo Claro' : 'Modo Escuro'}>
            {modoEscuro ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button onClick={async () => { if (auth) await signOut(auth); setUsuario(null); }} className="p-2 rounded-lg border bg-rose-500/10 text-rose-500 border-rose-500/30 hover:bg-rose-500/20" title="Sair">
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-3 sm:px-4 mt-4 sm:mt-6">
        {avisoUI && (
          <div role="status" className={`mb-4 px-3.5 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 shadow-sm ${
            avisoUI.tipo === 'sucesso' ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
              : avisoUI.tipo === 'erro' ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
              : avisoUI.tipo === 'aviso' ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
              : 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
          }`}>
            <span>{avisoUI.texto}</span>
            <button type="button" onClick={() => setAvisoUI(null)} className="opacity-70 hover:opacity-100 p-0.5" aria-label="Fechar aviso">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className={`p-3 rounded-xl border mb-4 sm:mb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 shadow-sm ${modoEscuro ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'}`}>
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-cyan-500 shrink-0" />
            <span className="text-xs font-semibold text-slate-500">Visualizar por:</span>
          </div>
          <div className="flex gap-1.5 w-full sm:w-auto">
            {[{ id: 'pequeno', label: 'Pequeno' }, { id: 'pequena', label: 'Pequena' }, { id: 'todos', label: 'Casal (Ambos)' }].map((f) => (
              <button key={f.id} onClick={() => setFiltroPessoa(f.id)}
                className={`flex-1 sm:flex-none px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  filtroPessoa === f.id ? 'bg-cyan-600 text-white shadow-sm' : modoEscuro ? 'bg-slate-700 text-slate-300 hover:bg-slate-600' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}>
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <nav className="flex items-center gap-1.5 sm:gap-2 mb-6 border-b border-slate-200 dark:border-slate-700 overflow-x-auto pb-2 scrollbar-none">
          {[
            { id: 'dashboard', label: 'Dashboard', icon: Wallet },
            { id: 'lancamentos', label: 'Lançamentos', icon: PlusCircle },
            { id: 'fixas', label: 'Contas Fixas', icon: Repeat },
            { id: 'relatorios', label: 'Relatórios', icon: BarChart3 },
            { id: 'viagens', label: 'Caixinha Viagem', icon: Plane },
            { id: 'config', label: 'Configurações', icon: Settings }
          ].map((aba) => {
            const Icon = aba.icon;
            return (
              <button key={aba.id} onClick={() => setAbaAtiva(aba.id)}
                className={`flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
                  abaAtiva === aba.id ? 'bg-blue-600 text-white shadow-sm' : modoEscuro ? 'text-slate-400 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-100'
                }`}>
                <Icon className="w-4 h-4" /> {aba.label}
              </button>
            );
          })}
          <a href="/investimentos/index.html" className="flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all whitespace-nowrap border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20">
            <TrendingUp className="w-4 h-4" /> 📊 Investimentos
          </a>
        </nav>

        {abaAtiva === 'dashboard' && (
          <div className="space-y-4 sm:space-y-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between bg-slate-200 dark:bg-slate-800 p-2 sm:p-1.5 rounded-xl border border-slate-300 dark:border-slate-700 gap-2">
              <div className="flex items-center gap-2 px-1">
                <Calendar className="w-4 h-4 text-cyan-500 shrink-0" />
                <span className="text-xs font-bold">Período de Análise:</span>
              </div>
              <div className="flex gap-1 w-full sm:w-auto">
                <button onClick={() => setModoDash('mes')} className={`flex-1 sm:flex-none px-3 sm:px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${modoDash === 'mes' ? 'bg-cyan-600 text-white shadow-md' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'}`}>
                  Mensal ({mesFiltro})
                </button>
                <button onClick={() => setModoDash('ano')} className={`flex-1 sm:flex-none px-3 sm:px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${modoDash === 'ano' ? 'bg-cyan-600 text-white shadow-md' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'}`}>
                  Anual ({anoFiltro})
                </button>
              </div>
            </div>

            {contasProximasVenc.length > 0 && (
              <div className="p-4 rounded-2xl border border-amber-500/50 bg-amber-500/10 shadow-md space-y-2">
                <div className="flex items-center gap-2 text-amber-400 font-bold text-xs sm:text-sm">
                  <BellRing className="w-4 h-4 animate-bounce" />
                  <span>Contas Próximas ao Vencimento {filtroPessoa !== 'todos' ? `(${filtroPessoa === 'pequeno' ? 'Pequeno' : 'Pequena'})` : '(Casal)'}</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  {contasProximasVenc.map((c) => {
                    const dias = c.diaVencimento - new Date().getDate();
                    return (
                      <div key={c.id} className="p-2.5 rounded-xl border border-amber-500/30 bg-slate-800/40 flex justify-between items-center text-xs">
                        <div>
                          <div className="flex items-center gap-1">
                            <span className={`text-[9px] px-1 rounded uppercase font-bold ${c.pagador === 'pequeno' ? 'bg-cyan-900 text-cyan-300' : 'bg-pink-900 text-pink-300'}`}>{c.pagador}</span>
                            <span className="font-bold text-slate-200">{c.descricao}</span>
                          </div>
                          <span className="text-[10px] text-amber-300 block mt-0.5">Vence dia {c.diaVencimento} ({dias === 0 ? 'Vence hoje!' : `Faltam ${dias} dia(s)`})</span>
                        </div>
                        <span className="font-bold text-amber-400">{fmtBRL(c.valor, c.meioPagamento !== 'va' && !isVA(c.categoria) && ocultarSalarios)}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className={`p-4 rounded-2xl border ${modoEscuro ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'} shadow-md border-l-4 border-l-cyan-500`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2.5 bg-cyan-100 text-cyan-600 rounded-xl shrink-0"><ArrowRightLeft className="w-5 h-5" /></div>
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase text-cyan-400 block">PIX de Acerto ({mesFiltro})</span>
                    <p className="font-bold text-xs sm:text-sm truncate">{resumoPix}</p>
                  </div>
                </div>
                <button type="button" onClick={() => toggleColapso('dashPixDetalhes')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 self-start sm:self-auto shrink-0 ${modoEscuro ? 'bg-slate-700 hover:bg-slate-600 text-slate-200' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'}`}>
                  {colapsos.dashPixDetalhes ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                  {colapsos.dashPixDetalhes ? 'Ocultar composição' : 'Ver composição'}
                </button>
              </div>
              {colapsos.dashPixDetalhes && (
                <div className={`mt-3 pt-3 border-t ${modoEscuro ? 'border-slate-700' : 'border-slate-200'} flex flex-col md:flex-row items-start md:items-center justify-between gap-3 text-xs`}>
                  <div className="space-y-1">
                    <p>• Pago pelo Pequeno (50/50): <strong>{fmtBRL(calculos.totalPagoPeloPequenoEm50_50)}</strong></p>
                    <p>• Pago pela Pequena (50/50): <strong>{fmtBRL(calculos.totalPagoPelaPequenaEm50_50)}</strong></p>
                    <p>• Parte ideal de cada um no 50/50: <strong>{fmtBRL(calculos.totalGasto5050Mes / 2)}</strong></p>
                    {calculos.reembolsoIntegralPequenoRecebe > 0 && <p className="text-[11px] text-cyan-300">• Adiantado pelo Pequeno (reembolso integral): <strong>{fmtBRL(calculos.reembolsoIntegralPequenoRecebe)}</strong></p>}
                    {calculos.reembolsoIntegralPequenaRecebe > 0 && <p className="text-[11px] text-cyan-300">• Adiantado pela Pequena (reembolso integral): <strong>{fmtBRL(calculos.reembolsoIntegralPequenaRecebe)}</strong></p>}
                  </div>
                  <button type="button" onClick={() => { setFiltroPessoaLanc('todos'); setFiltroCatLanc('todas'); setAbaAtiva('lancamentos'); }} className="text-[11px] font-semibold text-cyan-400 hover:underline shrink-0">
                    Conferir lançamentos do mês ➔
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-3 sm:gap-4">
              <div className={`p-3.5 sm:p-4 rounded-xl border ${modoEscuro ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'} shadow-sm`}>
                <div className="flex items-center justify-between gap-1">
                  <p className="text-[11px] sm:text-xs text-slate-500 font-medium">Gastos (Salário)</p>
                  <BotaoPrivacidade />
                </div>
                <p className="text-base sm:text-xl font-bold mt-1">{fmtBRL(calculos.gastosSalarioTotais, ocultarSalarios)}</p>
              </div>
              <div className={`p-3.5 sm:p-4 rounded-xl border ${modoEscuro ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'} shadow-sm border-l-4 border-l-amber-500`}>
                <div className="flex items-center justify-between gap-1">
                  <p className="text-[11px] sm:text-xs text-amber-500 font-semibold flex items-center gap-1"><Utensils className="w-3 h-3" /> Alimentação (Salário)</p>
                  <BotaoPrivacidade />
                </div>
                <p className="text-base sm:text-xl font-bold mt-1">{fmtBRL(calculos.totalAlimentacaoConsolidado, ocultarSalarios)}</p>
              </div>
              <div className={`p-3.5 sm:p-4 rounded-xl border ${modoEscuro ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'} shadow-sm border-l-4 border-l-emerald-500`}>
                <p className="text-[11px] sm:text-xs text-emerald-400 font-semibold flex items-center gap-1"><Utensils className="w-3 h-3" /> Saldo VA</p>
                <p className={`text-base sm:text-xl font-bold mt-1 ${saldoVA < 0 ? 'text-rose-400' : 'text-emerald-400'}`}>{fmtBRL(saldoVA)}</p>
              </div>
              <div className={`p-3.5 sm:p-4 rounded-xl border ${modoEscuro ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'} shadow-sm border-l-4 border-l-cyan-500`}>
                <div className="flex items-center justify-between gap-1">
                  <p className="text-[11px] sm:text-xs text-cyan-500 font-semibold">Livre Pequeno</p>
                  <BotaoPrivacidade />
                </div>
                <p className="text-sm sm:text-lg font-bold mt-1">{fmtBRL(calculos.orcamentoLivrePequeno, ocultarSalarios)}</p>
              </div>
              <div className={`p-3.5 sm:p-4 rounded-xl border ${modoEscuro ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'} shadow-sm border-l-4 border-l-pink-500`}>
                <div className="flex items-center justify-between gap-1">
                  <p className="text-[11px] sm:text-xs text-pink-500 font-semibold">Livre Pequena</p>
                  <BotaoPrivacidade />
                </div>
                <p className="text-sm sm:text-lg font-bold mt-1">{fmtBRL(calculos.orcamentoLivrePequena, ocultarSalarios)}</p>
              </div>
            </div>

            {previsoesDash.length > 0 && (
              <SecaoColapsavel
                id="dashPrevisoes"
                titulo={`Previsões ${modoDash === 'mes' ? `(${mesFiltro})` : `(Projeção Anual 12x • ${anoFiltro})`}`}
                subtitulo={`${resumoPrevisoes.dentro}/${resumoPrevisoes.total} dentro da meta • Sobra livre: ${fmtBRL(resumoPrevisoes.sobraTotal, ocultarSalarios)}`}
                badge={filtroPessoa === 'todos' ? 'Casal' : filtroPessoa === 'pequeno' ? 'Pequeno' : 'Pequena'}
                icone={AlertTriangle}
                aberto={Boolean(colapsos.dashPrevisoes)}
                onToggle={toggleColapso}
                modoEscuro={modoEscuro}
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  {previsoesDash.map(({ cat, limite, gastoAtual, sobraDisponivel, liberada, temOverrideMes, perfilKey, detalhePessoa }) => {
                    const pct = limite > 0 ? (gastoAtual / limite) * 100 : 0;
                    const corBarra = pct >= 100 ? 'bg-rose-500' : pct >= 80 ? 'bg-amber-500' : 'bg-emerald-500';
                    const corTexto = pct >= 100 ? 'text-rose-400' : pct >= 80 ? 'text-amber-400' : 'text-emerald-400';
                    const status = pct >= 100 ? '🚨 Acima do previsto!' : pct >= 80 ? '⚠️ Próximo ao previsto' : liberada ? 'Sobra liberada no mês' : 'Dentro do previsto';

                    return (
                      <div key={cat} className={`p-3 rounded-xl border ${modoEscuro ? 'bg-slate-700/30 border-slate-700' : 'bg-slate-50 border-slate-200'} space-y-2`}>
                        <div className="flex justify-between items-center text-xs gap-2">
                          <div className="truncate pr-1 flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold">{cat}</span>
                            {filtroPessoa === 'todos' && detalhePessoa && <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-500/20 text-slate-300 font-semibold">{detalhePessoa}</span>}
                            {modoDash === 'mes' && temOverrideMes && <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 font-semibold">Ajuste {mesFiltro}</span>}
                          </div>
                          <span className={`font-bold shrink-0 ${corTexto}`}>{fmtBRL(gastoAtual, ocultarSalarios)} / {fmtBRL(limite, ocultarSalarios)}</span>
                        </div>
                        <div className="w-full bg-slate-300 dark:bg-slate-700 h-2.5 rounded-full overflow-hidden">
                          <div className={`${corBarra} h-full transition-all duration-500`} style={{ width: `${Math.min(100, pct)}%` }} />
                        </div>
                        <div className="flex justify-between items-center text-[10px] gap-2 flex-wrap">
                          <span className={corTexto}>{status}</span>
                          <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                            {modoDash === 'mes' && perfilKey && !liberada && sobraDisponivel > 0 && (
                              <>
                                <button type="button" onClick={() => alternarSobra(mesFiltro, perfilKey, cat, true)} className="px-2 py-0.5 rounded bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/30 font-semibold flex items-center gap-1">
                                  <Unlock className="w-2.5 h-2.5" /> Liberar {fmtBRL(sobraDisponivel, ocultarSalarios)}
                                </button>
                                <button type="button" onClick={() => aportarSobra(mesFiltro, perfilKey, cat, sobraDisponivel)} className="px-2 py-0.5 rounded bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30 font-semibold flex items-center gap-1">
                                  <PiggyBank className="w-2.5 h-2.5" /> Aportar sobra
                                </button>
                              </>
                            )}
                            {modoDash === 'mes' && perfilKey && liberada && (
                              <button type="button" onClick={() => alternarSobra(mesFiltro, perfilKey, cat, false)} className="px-2 py-0.5 rounded bg-slate-500/15 hover:bg-slate-500/25 text-slate-300 border border-slate-500/30 font-semibold flex items-center gap-1">
                                <RotateCcw className="w-2.5 h-2.5" /> Restaurar
                              </button>
                            )}
                            <span className="text-slate-400 font-medium">{pct.toFixed(0)}% usado</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </SecaoColapsavel>
            )}

            <div className={`p-4 sm:p-6 rounded-2xl border ${modoEscuro ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'} shadow-md space-y-4`}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <PieChart className="w-5 h-5 text-cyan-500" />
                  <h3 className="font-bold text-sm sm:text-base">Distribuição por Categoria (Salário)</h3>
                </div>
                <div className="flex items-center gap-2">
                  <BotaoPrivacidade className="p-1.5" />
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-500">Total: {fmtBRL(calculos.gastosSalarioTotais, ocultarSalarios)}</span>
                  {catsDashOrd.length > 0 && (
                    <button type="button" onClick={() => toggleColapso('dashCategoriasLista')} className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 ${modoEscuro ? 'bg-slate-700 hover:bg-slate-600 text-slate-200' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'}`}>
                      {colapsos.dashCategoriasLista ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                      {colapsos.dashCategoriasLista ? 'Recolher lista' : 'Mostrar lista'}
                    </button>
                  )}
                </div>
              </div>

              {catsDashOrd.length === 0 ? (
                <p className="text-xs text-slate-400 italic py-6 text-center">Nenhum gasto registrado para este período.</p>
              ) : (
                <div className="space-y-4">
                  <div className="w-full bg-slate-200 dark:bg-slate-700 h-3.5 rounded-full overflow-hidden flex shadow-inner">
                    {catsDashOrd.map(([cat, val], idx) => {
                      const pct = calculos.gastosSalarioTotais > 0 ? (val / calculos.gastosSalarioTotais) * 100 : 0;
                      if (pct <= 0) return null;
                      return (
                        <div key={cat} className={`${coresBarra[idx % coresBarra.length]} h-full transition-all duration-500 cursor-pointer hover:opacity-80`}
                          onClick={() => { setFiltroCatLanc(cat); setAbaAtiva('lancamentos'); }} style={{ width: `${pct}%` }}
                          title={`${cat}: ${fmtBRL(val, ocultarSalarios)} (${pct.toFixed(1)}%)`} />
                      );
                    })}
                  </div>
                  {colapsos.dashCategoriasLista && (
                    <>
                      <p className="text-[11px] text-slate-400">💡 Dica: Clique em qualquer categoria abaixo para filtrar instantaneamente os lançamentos dela.</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                        {catsDashOrd.map(([cat, val]) => {
                          const pct = calculos.gastosSalarioTotais > 0 ? (val / calculos.gastosSalarioTotais) * 100 : 0;
                          return (
                            <div key={cat} onClick={() => { setFiltroCatLanc(cat); setAbaAtiva('lancamentos'); }}
                              className={`p-3 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${modoEscuro ? 'bg-slate-700/30 border-slate-700 hover:bg-slate-700/60 hover:border-cyan-500/50' : 'bg-slate-50 border-slate-200 hover:bg-slate-100 hover:border-cyan-500'}`}>
                              <span className="text-xs font-semibold truncate pr-2">{cat}</span>
                              <div className="text-right shrink-0">
                                <span className="text-xs font-bold block">{fmtBRL(val, ocultarSalarios)}</span>
                                <span className="text-[10px] text-cyan-400 font-semibold">{pct.toFixed(1)}% ➔</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {abaAtiva === 'fixas' && (
          <div className="space-y-4">
            <div className={`p-5 sm:p-6 rounded-2xl border ${modoEscuro ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'} shadow-md space-y-4`}>
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="p-3 bg-cyan-100 text-cyan-600 rounded-xl"><Repeat className="w-6 h-6" /></div>
                  <div>
                    <h2 className="text-base sm:text-lg font-bold">Resumo de Contas Fixas e Recorrentes</h2>
                    <p className="text-xs text-slate-400">Competência: {mesFiltro} {filtroPessoa !== 'todos' && `(${filtroPessoa})`}</p>
                  </div>
                </div>
                <div className="text-left sm:text-right w-full sm:w-auto p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/20">
                  <span className="text-[10px] text-cyan-400 font-semibold block uppercase">Total Comprometido (Fixas)</span>
                  <span className="text-base sm:text-xl font-bold text-cyan-400">{fmtBRL(totalContasFixasMes, ocultarSalarios)}</span>
                </div>
              </div>

              <div className="space-y-2.5 pt-2">
                {contasFixasDoMes.length === 0 ? (
                  <p className="text-xs text-slate-400 italic py-8 text-center">Nenhuma conta fixa ou recorrente encontrada para este período e filtro.</p>
                ) : contasFixasDoMes.map((t) => (
                  <div key={t.id} className={`p-3.5 rounded-xl border ${modoEscuro ? 'bg-slate-700/40 border-slate-600' : 'bg-slate-50 border-slate-200'} flex items-center justify-between shadow-sm`}>
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${t.pagador === 'pequeno' ? 'bg-cyan-100 text-cyan-800' : 'bg-pink-100 text-pink-800'}`}>{t.pagador === 'pequeno' ? 'Pequeno' : 'Pequena'}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">{t.categoria}</span>
                        {t.data && <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-500/15 text-slate-300 font-semibold">Anotado {dataCurta(t.data)}</span>}
                        {t.diaVencimento && <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 font-semibold border border-amber-500/30">Vence dia {t.diaVencimento}</span>}
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-400 font-bold border border-cyan-500/30 flex items-center gap-0.5"><Repeat className="w-2.5 h-2.5" /> Fixo Mensal</span>
                      </div>
                      <span className="font-semibold text-xs sm:text-sm block mt-1.5">{t.descricao}</span>
                      {t.observacao && <span className="text-[11px] text-slate-400 block mt-0.5">{t.observacao}</span>}
                    </div>
                    <div className="text-right">
                      <span className="font-bold text-xs sm:text-sm block">{fmtBRL(t.valor, t.meioPagamento !== 'va' && !isVA(t.categoria) && ocultarSalarios)}</span>
                      <button onClick={() => { iniciarEdicaoTransacao(t); setAbaAtiva('lancamentos'); }} className="text-[10px] text-cyan-400 hover:underline mt-1 block">Editar / Ver</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <SecaoColapsavel id="fixasFiltros" titulo="Acesso Rápido por Perfil nas Contas Fixas" subtitulo="Altere o escopo ativo de visualização para conferir fixas individuais ou do casal"
              badge={filtroPessoa === 'todos' ? 'Casal' : filtroPessoa === 'pequeno' ? 'Pequeno' : 'Pequena'} icone={SlidersHorizontal}
              aberto={Boolean(colapsos.fixasFiltros)} onToggle={toggleColapso} modoEscuro={modoEscuro}>
              <div className="flex flex-wrap gap-2 pt-2">
                {[{ id: 'pequeno', label: 'Apenas Pequeno' }, { id: 'pequena', label: 'Apenas Pequena' }, { id: 'todos', label: 'Casal (Ambos)' }].map((item) => (
                  <button key={item.id} type="button" onClick={() => setFiltroPessoa(item.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${filtroPessoa === item.id ? 'bg-cyan-600 text-white' : modoEscuro ? 'bg-slate-700 text-slate-300 hover:bg-slate-600' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>
                    {item.label}
                  </button>
                ))}
              </div>
            </SecaoColapsavel>
          </div>
        )}

        {abaAtiva === 'relatorios' && (
          <div className="space-y-4">
            <div className={`p-5 sm:p-6 rounded-2xl border ${modoEscuro ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'} shadow-md space-y-4`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="p-3 bg-indigo-100 text-indigo-600 rounded-xl"><BarChart3 className="w-6 h-6" /></div>
                  <div>
                    <h2 className="text-base sm:text-lg font-bold">Relatórios Proporcionais e Indicadores</h2>
                    <p className="text-xs text-slate-400">Competência {mesFiltro} • Escopo: {filtroPessoa === 'todos' ? 'Casal (Ambos)' : filtroPessoa === 'pequeno' ? 'Pequeno' : 'Pequena'}</p>
                  </div>
                </div>
                <span className="text-xs font-bold px-3 py-1.5 rounded-xl bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">Total do Escopo: {fmtBRL(dadosRelatorio.totalEscopoAtual, ocultarSalarios)}</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className={`p-3 rounded-xl border ${modoEscuro ? 'bg-slate-700/40 border-slate-600' : 'bg-slate-50 border-slate-200'}`}>
                  <span className="text-[11px] text-slate-400 block">Mês Anterior ({dadosRelatorio.mesAnterior})</span>
                  <strong className="text-sm sm:text-base font-bold mt-0.5 block">{fmtBRL(dadosRelatorio.totalEscopoAnterior, ocultarSalarios)}</strong>
                </div>
                <div className={`p-3 rounded-xl border ${modoEscuro ? 'bg-slate-700/40 border-slate-600' : 'bg-slate-50 border-slate-200'}`}>
                  <span className="text-[11px] text-slate-400 block">Mês Selecionado ({mesFiltro})</span>
                  <strong className="text-sm sm:text-base font-bold mt-0.5 block">{fmtBRL(dadosRelatorio.totalEscopoAtual, ocultarSalarios)}</strong>
                </div>
                <div className={`p-3 rounded-xl border ${modoEscuro ? 'bg-slate-700/40 border-slate-600' : 'bg-slate-50 border-slate-200'}`}>
                  <span className="text-[11px] text-slate-400 block">Variação (R$ / %)</span>
                  {ocultarSalarios ? <strong className="text-sm sm:text-base font-bold mt-0.5 block">R$ •••••</strong>
                    : dadosRelatorio.totalEscopoAnterior === 0 && dadosRelatorio.totalEscopoAtual === 0 ? <strong className="text-sm font-bold text-slate-400 mt-0.5 block">R$ 0,00 (0,0%)</strong>
                    : (
                      <strong className={`text-sm sm:text-base font-bold mt-0.5 block ${dadosRelatorio.variacaoValor > 0 ? 'text-rose-400' : dadosRelatorio.variacaoValor < 0 ? 'text-emerald-400' : 'text-slate-300'}`}>
                        {dadosRelatorio.variacaoValor > 0 ? '+' : ''}{fmtBRL(dadosRelatorio.variacaoValor)}{' '}
                        <span className="text-xs">({dadosRelatorio.variacaoPercentual === null ? 'sem base anterior' : `${dadosRelatorio.variacaoPercentual > 0 ? '+' : ''}${dadosRelatorio.variacaoPercentual.toFixed(1)}%`})</span>
                      </strong>
                    )}
                </div>
              </div>
            </div>

            <SecaoColapsavel id="relVA" titulo="Apuração Completa do VA por Perfil"
              subtitulo={`Saldo Casal: ${fmtBRL(dadosRelatorio.vaSaldoCasal)} • Gasto no período: ${fmtBRL(dadosRelatorio.totalVAPeriodo)}`}
              badge={mesFiltro} icone={Utensils} aberto={Boolean(colapsos.relVA)} onToggle={toggleColapso} modoEscuro={modoEscuro}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                {[
                  { key: 'pequeno', nome: 'Pequeno', cor: 'text-cyan-400', ativa: 'border-cyan-500/60 bg-cyan-500/10', base: dadosRelatorio.vaBasePequenoMensal, gasto: dadosRelatorio.vaGastoPequeno, saldo: dadosRelatorio.vaSaldoPequeno },
                  { key: 'pequena', nome: 'Pequena', cor: 'text-pink-400', ativa: 'border-pink-500/60 bg-pink-500/10', base: dadosRelatorio.vaBasePequenaMensal, gasto: dadosRelatorio.vaGastoPequena, saldo: dadosRelatorio.vaSaldoPequena }
                ].map((p) => (
                  <div key={p.key} className={`p-3.5 rounded-xl border ${filtroPessoa === p.key ? p.ativa : modoEscuro ? 'bg-slate-700/40 border-slate-600' : 'bg-slate-50 border-slate-200'} space-y-1`}>
                    <div className="flex items-center justify-between text-xs">
                      <span className={`font-bold ${p.cor}`}>{p.nome}</span>
                      <span className={`font-bold ${p.saldo < 0 ? 'text-rose-400' : 'text-emerald-400'}`}>Saldo: {fmtBRL(p.saldo)}</span>
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-400">
                      <span>Base: {fmtBRL(p.base)}</span>
                      <span>Gasto: {fmtBRL(p.gasto)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </SecaoColapsavel>

            <SecaoColapsavel id="relProporcao" titulo="Proporção do Casal e Composição"
              subtitulo={`Pequeno ${dadosRelatorio.percPequeno.toFixed(0)}% • Pequena ${dadosRelatorio.percPequena.toFixed(0)}% • Aportes: ${fmtBRL(dadosRelatorio.totalAportesPeriodo, ocultarSalarios)}`}
              badge={fmtBRL(dadosRelatorio.totalCasal, ocultarSalarios)} icone={Users} aberto={Boolean(colapsos.relProporcao)} onToggle={toggleColapso} modoEscuro={modoEscuro}>
              <div className="space-y-4 pt-2">
                <div className="flex flex-col sm:flex-row items-center gap-6">
                  <div className="relative w-32 h-32 rounded-full shrink-0 flex items-center justify-center shadow-inner" style={{ background: gradienteCasal }}>
                    <div className={`w-20 h-20 rounded-full flex flex-col items-center justify-center text-center ${modoEscuro ? 'bg-slate-800' : 'bg-white'}`}>
                      <span className="text-[10px] text-slate-400 font-semibold">Casal</span>
                      <span className="text-xs font-bold text-cyan-400">{dadosRelatorio.percPequeno.toFixed(0)}% / {dadosRelatorio.percPequena.toFixed(0)}%</span>
                    </div>
                  </div>
                  <div className="flex-1 w-full space-y-3">
                    {[
                      { label: 'Pequeno', corTexto: 'text-cyan-400', corDot: 'bg-cyan-500', val: dadosRelatorio.totalPequeno, pct: dadosRelatorio.percPequeno },
                      { label: 'Pequena', corTexto: 'text-pink-400', corDot: 'bg-pink-500', val: dadosRelatorio.totalPequena, pct: dadosRelatorio.percPequena }
                    ].map((row) => (
                      <div key={row.label} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className={`font-bold ${row.corTexto} flex items-center gap-1.5`}><span className={`w-2.5 h-2.5 rounded-full ${row.corDot} inline-block`} />{row.label}</span>
                          <span className="font-bold">{fmtBRL(row.val, ocultarSalarios)} ({row.pct.toFixed(1)}%)</span>
                        </div>
                        <div className="w-full h-2.5 rounded-full bg-slate-300 dark:bg-slate-700 overflow-hidden">
                          <div className={`h-full ${row.corDot} transition-all duration-500`} style={{ width: `${Math.min(100, row.pct)}%` }} />
                        </div>
                      </div>
                    ))}
                    <div className="grid grid-cols-3 gap-2 pt-1 text-[11px]">
                      <div className={`p-2 rounded-lg border ${modoEscuro ? 'bg-slate-700/40 border-slate-600' : 'bg-slate-50 border-slate-200'}`}>
                        <span className="text-slate-400 block text-[10px]">Individual</span>
                        <strong className="text-xs">{fmtBRL(dadosRelatorio.totalIndividualPeriodo, ocultarSalarios)}</strong>
                      </div>
                      <div className={`p-2 rounded-lg border ${modoEscuro ? 'bg-slate-700/40 border-slate-600' : 'bg-slate-50 border-slate-200'}`}>
                        <span className="text-amber-400 block text-[10px]">Divisão 50/50</span>
                        <strong className="text-xs">{fmtBRL(dadosRelatorio.total5050Periodo, ocultarSalarios)}</strong>
                      </div>
                      <div className={`p-2 rounded-lg border ${modoEscuro ? 'bg-slate-700/40 border-slate-600' : 'bg-slate-50 border-slate-200'}`}>
                        <span className="text-cyan-400 block text-[10px]">Reembolso PIX</span>
                        <strong className="text-xs">{fmtBRL(dadosRelatorio.totalReembolsoPeriodo, ocultarSalarios)}</strong>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className={`p-3.5 rounded-xl border ${modoEscuro ? 'bg-slate-700/30 border-slate-600' : 'bg-slate-50 border-slate-200'}`}>
                    <span className="text-[11px] text-slate-400 font-semibold block">Lançamentos via Salário</span>
                    <span className="text-base font-bold mt-1 block">{fmtBRL(dadosRelatorio.totalSalarioPeriodo, ocultarSalarios)}</span>
                  </div>
                  <div className={`p-3.5 rounded-xl border ${modoEscuro ? 'bg-slate-700/30 border-slate-600' : 'bg-slate-50 border-slate-200'}`}>
                    <span className="text-[11px] text-amber-400 font-semibold block">Lançamentos via VA</span>
                    <span className="text-base font-bold mt-1 block">{fmtBRL(dadosRelatorio.totalVAPeriodo)}</span>
                  </div>
                  <div className={`p-3.5 rounded-xl border ${modoEscuro ? 'bg-slate-700/30 border-slate-600' : 'bg-slate-50 border-slate-200'}`}>
                    <span className="text-[11px] text-emerald-400 font-semibold block">Aportes / Investimentos</span>
                    <span className="text-base font-bold text-emerald-400 mt-1 block">{fmtBRL(dadosRelatorio.totalAportesPeriodo, ocultarSalarios)}</span>
                  </div>
                </div>
              </div>
            </SecaoColapsavel>

            <SecaoColapsavel id="relCategorias" titulo="Ranking Proporcional por Categoria" subtitulo={`${dadosRelatorio.rankingCategorias.length} categoria(s) no escopo selecionado`}
              badge="% do escopo" icone={PieChart} aberto={Boolean(colapsos.relCategorias)} onToggle={toggleColapso} modoEscuro={modoEscuro}>
              <div className="space-y-3 pt-2">
                {dadosRelatorio.rankingCategorias.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">Nenhum dado para exibir neste mês e filtro.</p>
                ) : dadosRelatorio.rankingCategorias.map(({ cat, valor, perc }) => (
                  <div key={cat} className="space-y-1">
                    <div className="flex justify-between items-center text-xs gap-2">
                      <span className="font-semibold truncate">{cat}</span>
                      <span className="font-bold shrink-0">{fmtBRL(valor, !isVA(cat) && ocultarSalarios)} • <span className="text-cyan-400">{perc.toFixed(1)}%</span></span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-300 dark:bg-slate-700 overflow-hidden">
                      <div className="h-full bg-indigo-500 transition-all duration-500" style={{ width: `${Math.min(100, perc)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </SecaoColapsavel>
          </div>
        )}

        {abaAtiva === 'viagens' && (
          <div className="space-y-4">
            <div className={`p-5 sm:p-6 rounded-2xl border ${modoEscuro ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'} shadow-md`}>
              <div className="flex items-center gap-3 mb-3">
                <div className="p-3 bg-emerald-100 text-emerald-600 rounded-xl"><Plane className="w-6 h-6" /></div>
                <div>
                  <h2 className="text-base sm:text-lg font-bold">Caixinha de Viagem / Férias</h2>
                  <p className="text-xs text-slate-400">Acúmulo de reservas para viagens e 13º/férias.</p>
                </div>
              </div>
              <p className="text-xl font-bold text-emerald-600 mt-4">Total Acumulado: {fmtBRL(calculos.caixinhaViagens, ocultarSalarios)}</p>
            </div>

            <SecaoColapsavel id="viagensHistorico" titulo="Lançamentos Vinculados à Caixinha" subtitulo={`${lancamentosViagem.length} registro(s) encontrado(s)`}
              badge="Férias / 13º" icone={Plane} aberto={Boolean(colapsos.viagensHistorico)} onToggle={toggleColapso} modoEscuro={modoEscuro}>
              <div className="space-y-2 pt-2">
                {lancamentosViagem.length === 0 ? (
                  <p className="text-xs text-slate-400 italic py-4 text-center">Nenhum lançamento registrado na categoria Férias / 13º / 1/3 (Viagens).</p>
                ) : lancamentosViagem.map((item) => (
                  <div key={item.id} className={`p-3 rounded-xl border ${modoEscuro ? 'bg-slate-700/40 border-slate-600' : 'bg-slate-50 border-slate-200'} flex items-center justify-between text-xs`}>
                    <div>
                      <span className="font-bold block">{item.descricao}</span>
                      <span className="text-[11px] text-slate-400">{item.mesCompetencia || dataCurta(item.data)} • {item.pagador === 'pequeno' ? 'Pequeno' : 'Pequena'}</span>
                    </div>
                    <span className={`font-bold ${item.eReceita ? 'text-emerald-400' : 'text-rose-400'}`}>{item.eReceita ? '+' : '-'} {fmtBRL(item.valor, ocultarSalarios)}</span>
                  </div>
                ))}
              </div>
            </SecaoColapsavel>
          </div>
        )}

        {abaAtiva === 'config' && (
          <div className="space-y-4">
            <SecaoColapsavel id="configPrevisoes" titulo="Previsões Mensais por Perfil" subtitulo={`${ajustesMesLista.length} ajuste(s) ativo(s) em ${mesFiltro} • Padrão, 1 mês ou intervalo`}
              badge="1 mês / Intervalo" icone={AlertTriangle} aberto={Boolean(colapsos.configPrevisoes)} onToggle={toggleColapso} modoEscuro={modoEscuro}>
              <div className="space-y-4 pt-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <p className="text-xs text-slate-400">Defina o valor padrão ou altere apenas para 1 mês específico ou intervalo de meses. Categorias de VA não entram em previsões.</p>
                  <div className="flex gap-1.5 shrink-0">
                    {[{ id: 'pequeno', label: 'Pequeno' }, { id: 'pequena', label: 'Pequena' }].map((item) => (
                      <button key={item.id} type="button" onClick={() => {
                        setPerfilLimiteSel(item.id);
                        if (editandoPrevisaoChave && !editandoPrevisaoChave.startsWith(`${item.id}::`)) cancelarEdicaoPrevisao();
                      }} className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                        perfilLimiteSel === item.id ? item.id === 'pequeno' ? 'bg-cyan-600 text-white shadow-sm' : 'bg-pink-600 text-white shadow-sm'
                          : modoEscuro ? 'bg-slate-700 text-slate-300 hover:bg-slate-600' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}>
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                <form onSubmit={salvarLimite} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <select value={catLimiteSel} onChange={(e) => {
                      const nova = normCat(e.target.value);
                      setCatLimiteSel(nova);
                      const base = limitesOrcamento?.[perfilLimiteSel]?.[nova];
                      const mesVal = previsoesPorMes?.[mesPrevisaoAlvo]?.[perfilLimiteSel]?.[nova];
                      const ex = escopoPrevisao === 'padrao' ? base : (mesVal ?? base);
                      setValorLimiteInput(ex && Number(ex) > 0 ? fmtInput(String(Math.round(r2(ex) * 100))) : '');
                    }} className={`text-xs px-3 py-2 rounded-lg border font-semibold ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`}>
                      {categoriasPrevisao.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
                    </select>

                    <select value={escopoPrevisao} onChange={(e) => {
                      const esc = e.target.value;
                      setEscopoPrevisao(esc);
                      if (esc !== 'padrao' && !mesPrevisaoAlvo) setMesPrevisaoAlvo(mesFiltro);
                      if (esc === 'intervalo' && (!mesPrevisaoFim || mesPrevisaoFim < (mesPrevisaoAlvo || mesFiltro))) setMesPrevisaoFim(mesPrevisaoAlvo || mesFiltro);
                    }} className={`text-xs px-3 py-2 rounded-lg border font-semibold ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`}>
                      <option value="padrao">Padrão (todos os meses)</option>
                      <option value="mes_unico">Apenas 1 mês específico</option>
                      <option value="intervalo">Vários meses (intervalo)</option>
                    </select>

                    <input type="text" placeholder={`Valor ${perfilLimiteSel === 'pequeno' ? 'Pequeno' : 'Pequena'} (R$ 0,00)`} value={valorLimiteInput}
                      onChange={(e) => setValorLimiteInput(fmtInput(e.target.value))}
                      className={`text-xs px-3 py-2 rounded-lg border font-semibold ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`} />
                  </div>

                  {escopoPrevisao !== 'padrao' && (
                    <div className={`p-3 rounded-xl border grid grid-cols-1 ${escopoPrevisao === 'intervalo' ? 'sm:grid-cols-2' : ''} gap-2.5 ${modoEscuro ? 'bg-slate-700/40 border-slate-600' : 'bg-slate-50 border-slate-200'}`}>
                      <div>
                        <label className="text-[11px] font-semibold text-slate-400 block mb-1">{escopoPrevisao === 'mes_unico' ? 'Mês Específico' : 'Mês Inicial'}</label>
                        <input type="month" value={mesPrevisaoAlvo} onChange={(e) => {
                          setMesPrevisaoAlvo(e.target.value);
                          if (escopoPrevisao === 'intervalo' && mesPrevisaoFim < e.target.value) setMesPrevisaoFim(e.target.value);
                        }} className={`w-full text-xs px-3 py-2 rounded-lg border font-semibold ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`} />
                      </div>
                      {escopoPrevisao === 'intervalo' && (
                        <div>
                          <label className="text-[11px] font-semibold text-slate-400 block mb-1">Mês Final</label>
                          <input type="month" min={mesPrevisaoAlvo} value={mesPrevisaoFim} onChange={(e) => setMesPrevisaoFim(e.target.value)}
                            className={`w-full text-xs px-3 py-2 rounded-lg border font-semibold ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`} />
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex gap-1.5">
                    <button type="submit" className="flex-1 bg-amber-600 hover:bg-amber-700 text-white px-4 py-2 rounded-lg text-xs font-semibold">
                      {editandoPrevisaoChave ? 'Atualizar Previsão'
                        : escopoPrevisao === 'padrao' ? 'Salvar Previsão Padrão'
                        : escopoPrevisao === 'mes_unico' ? `Salvar Apenas para ${mesPrevisaoAlvo || mesFiltro}`
                        : `Salvar para ${mesesIntervalo(mesPrevisaoAlvo, mesPrevisaoFim).length} Mês(es)`}
                    </button>
                    {editandoPrevisaoChave && (
                      <button type="button" onClick={cancelarEdicaoPrevisao} className="px-3 py-2 rounded-lg text-xs font-semibold bg-slate-500/15 hover:bg-slate-500/25 text-slate-300 border border-slate-500/30">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </form>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {['pequeno', 'pequena'].map((pKey) => {
                    const listaCat = Object.entries(limitesOrcamento?.[pKey] || {})
                      .filter(([cat, val]) => !isPrevisaoOculta(cat) && Number(val) > 0)
                      .sort(([a], [b]) => sortPt(a, b));
                    const somaPerfil = listaCat.reduce((acc, [, v]) => r2(acc + Number(v)), 0);
                    return (
                      <div key={pKey} className={`p-3.5 rounded-xl border space-y-2.5 ${pKey === 'pequeno' ? 'border-cyan-500/30 bg-cyan-500/5' : 'border-pink-500/30 bg-pink-500/5'}`}>
                        <div className="flex items-center justify-between">
                          <span className={`text-xs font-bold ${pKey === 'pequeno' ? 'text-cyan-400' : 'text-pink-400'}`}>{pKey === 'pequeno' ? 'Pequeno' : 'Pequena'} (Padrão)</span>
                          <span className="text-[11px] font-bold text-amber-300">Base Mensal: {fmtBRL(somaPerfil)}</span>
                        </div>
                        {listaCat.length === 0 ? (
                          <p className="text-[11px] text-slate-400 italic py-2">Sem previsão padrão cadastrada (opcional).</p>
                        ) : (
                          <div className="space-y-1.5 max-h-56 overflow-y-auto">
                            {listaCat.map(([cat, limite]) => {
                              const emEd = editandoPrevisaoChave === `${pKey}::${cat}::padrao`;
                              return (
                                <div key={cat} className={`flex justify-between items-center p-2 rounded-lg border ${emEd ? 'border-amber-500 bg-amber-500/10' : modoEscuro ? 'bg-slate-800/70 border-slate-700' : 'bg-white border-slate-200'}`}>
                                  <div className="pr-2">
                                    <span className="text-xs font-medium block">{cat}</span>
                                    <span className="text-[11px] font-bold text-amber-400">{fmtBRL(limite)} / mês</span>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button type="button" onClick={() => iniciarEdicaoPrevisao(pKey, cat, limite)} className="text-slate-400 hover:text-amber-400 p-1"><Edit3 className="w-4 h-4" /></button>
                                    <button type="button" onClick={() => removerLimite(pKey, cat)} className="text-slate-400 hover:text-rose-500 p-1"><Trash2 className="w-4 h-4" /></button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className={`p-3.5 rounded-xl border space-y-2.5 ${modoEscuro ? 'bg-slate-700/30 border-slate-600' : 'bg-slate-50 border-slate-200'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-amber-300">Ajustes Específicos no Mês Selecionado ({mesFiltro})</span>
                    <span className="text-[11px] text-slate-400">{ajustesMesLista.length} ajuste(s) ativo(s)</span>
                  </div>
                  {ajustesMesLista.length === 0 ? (
                    <p className="text-[11px] text-slate-400 italic">Nenhum ajuste pontual para {mesFiltro}. Este mês está seguindo as previsões padrão.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {ajustesMesLista.map((item) => {
                        const emEd = editandoPrevisaoChave === `${item.perfilKey}::${item.cat}::${mesFiltro}`;
                        return (
                          <div key={`${item.perfilKey}-${item.cat}`} className={`flex justify-between items-center p-2 rounded-lg border ${emEd ? 'border-amber-500 bg-amber-500/10' : modoEscuro ? 'bg-slate-800/70 border-slate-700' : 'bg-white border-slate-200'}`}>
                            <div className="pr-2">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${item.perfilKey === 'pequeno' ? 'bg-cyan-500/20 text-cyan-300' : 'bg-pink-500/20 text-pink-300'}`}>{item.nomePerfil}</span>
                                <span className="text-xs font-medium">{item.cat}</span>
                              </div>
                              <span className="text-[11px] font-bold text-amber-400 block mt-0.5">
                                Em {mesFiltro}: {fmtBRL(item.valorMes)}
                                {item.valorPadrao > 0 && <span className="text-slate-400 font-normal"> (Padrão: {fmtBRL(item.valorPadrao)})</span>}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button type="button" onClick={() => iniciarEdicaoPrevisao(item.perfilKey, item.cat, item.valorMes, mesFiltro)} className="text-slate-400 hover:text-amber-400 p-1"><Edit3 className="w-4 h-4" /></button>
                              <button type="button" onClick={() => removerLimite(item.perfilKey, item.cat, mesFiltro)} className="text-slate-400 hover:text-rose-500 p-1"><Trash2 className="w-4 h-4" /></button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className={`p-3 rounded-xl border flex items-center justify-between text-xs ${modoEscuro ? 'bg-slate-700/40 border-slate-600' : 'bg-slate-50 border-slate-200'}`}>
                  <span className="font-semibold text-slate-300">Soma das Previsões Padrão Mensais do Casal:</span>
                  <span className="font-bold text-amber-400">
                    {fmtBRL(
                      ['pequeno', 'pequena'].reduce((tot, k) => tot + Object.entries(limitesOrcamento?.[k] || {})
                        .filter(([c]) => !isPrevisaoOculta(c))
                        .reduce((acc, [, v]) => r2(acc + Number(v || 0)), 0), 0)
                    )} / mês
                  </span>
                </div>
              </div>
            </SecaoColapsavel>

            <SecaoColapsavel id="configParametros" titulo="Parâmetros de Salários e VA" subtitulo="Salários, valores mensais de VA, metas de reserva e e-mails vinculados"
              badge="Perfis" icone={Settings} aberto={Boolean(colapsos.configParametros)} onToggle={toggleColapso} modoEscuro={modoEscuro}>
              <div className="space-y-4 pt-2">
                <div className="flex justify-end">
                  <button type="button" onClick={() => salvarConfig(perfis, categoriasOrdenadas, limitesOrcamento, sobrasLiberadas, previsoesPorMes, atalhosPequeno, atalhosPequena, true)} className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-4 py-2 rounded-lg text-xs shadow-md transition-all flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> Salvar Parâmetros
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {['pequeno', 'pequena'].map((pKey) => {
                    const p = perfis[pKey];
                    return (
                      <div key={pKey} className={`p-4 rounded-xl border ${pKey === 'pequeno' ? 'border-cyan-200 bg-cyan-50/20' : 'border-pink-200 bg-pink-50/25'} space-y-3`}>
                        <h3 className={`font-bold text-sm capitalize ${pKey === 'pequeno' ? 'text-cyan-600' : 'text-pink-600'}`}>Perfil {p.nome}</h3>
                        {[
                          { label: 'Salário (R$)', campo: 'salario', type: 'text', fmt: true },
                          { label: 'VA (R$)', campo: 'va', type: 'text', fmt: true },
                          { label: 'Meta de Reserva (R$)', campo: 'metaInvestimento', type: 'text', fmt: true },
                          { label: 'E-mail de Login Vinculado', campo: 'emailVinculado', type: 'email', fmt: false, ph: 'email@exemplo.com' }
                        ].map((inp) => (
                          <div key={inp.campo}>
                            <label className="text-xs text-slate-500 block">{inp.label}</label>
                            <input type={inp.type} placeholder={inp.ph} value={p[inp.campo] || ''}
                              onChange={(e) => setPerfis({ ...perfis, [pKey]: { ...p, [inp.campo]: inp.fmt ? fmtInput(e.target.value) : e.target.value } })}
                              className={`w-full px-3 py-1.5 text-sm rounded-lg border ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`} />
                          </div>
                        ))}
                      </div>
                    );
                  })}
                </div>
              </div>
            </SecaoColapsavel>

            <SecaoColapsavel id="configCategorias" titulo="Categorias de Gastos" subtitulo={`${categoriasOrdenadas.length} categoria(s) em ordem alfabética (Moradia Aluguel removido)`}
              badge="A-Z" icone={PieChart} aberto={Boolean(colapsos.configCategorias)} onToggle={toggleColapso} modoEscuro={modoEscuro}>
              <div className="space-y-4 pt-2">
                <form onSubmit={adicionarCategoria} className="flex gap-2">
                  <input type="text" placeholder="Nova categoria..." value={novaCategoriaInput} onChange={(e) => setNovaCategoriaInput(e.target.value)}
                    className={`flex-1 px-3 py-2 text-sm rounded-lg border ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`} />
                  <button type="submit" className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-xs font-semibold">Adicionar</button>
                </form>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto">
                  {categoriasOrdenadas.map((cat) => (
                    <div key={cat} className={`flex justify-between items-center p-2.5 rounded-lg border ${modoEscuro ? 'bg-slate-700/50 border-slate-600' : 'bg-slate-50 border-slate-200'}`}>
                      <span className="text-xs font-medium">{cat}</span>
                      {cat !== 'Moradia' && (
                        <button onClick={() => removerCategoria(cat)} className="text-slate-400 hover:text-rose-500 p-1"><Trash2 className="w-4 h-4" /></button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </SecaoColapsavel>

            <SecaoColapsavel id="configSeguranca" titulo="Segurança e Senha da Conta" subtitulo={usuario?.email || 'Conta autenticada'}
              badge="Acesso" icone={KeyRound} aberto={Boolean(colapsos.configSeguranca)} onToggle={toggleColapso} modoEscuro={modoEscuro}>
              <form onSubmit={handleAlterarSenha} className="space-y-3 max-w-md pt-2">
                <div>
                  <label className="text-xs font-semibold text-slate-400 block mb-1">Nova Senha</label>
                  <input type="password" required placeholder="Mínimo 6 caracteres" value={novaSenhaConfig} onChange={(e) => setNovaSenhaConfig(e.target.value)}
                    className={`w-full px-3 py-2 text-sm rounded-lg border ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`} />
                </div>
                <button type="submit" className="bg-cyan-600 hover:bg-cyan-700 text-white px-4 py-2 rounded-lg text-xs font-semibold">Atualizar Minha Senha</button>
              </form>
            </SecaoColapsavel>
          </div>
        )}

        {abaAtiva === 'lancamentos' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="space-y-4 h-fit">
              <div className={`p-4 rounded-xl border ${editandoTransacao ? 'border-amber-500 bg-amber-500/5' : modoEscuro ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'} shadow-sm space-y-4`}>
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-sm flex items-center gap-1.5">
                    {editandoTransacao ? <Edit3 className="w-4 h-4 text-amber-500" /> : <PlusCircle className="w-4 h-4 text-cyan-500" />}
                    {editandoTransacao ? 'Editando Lançamento' : 'Novo Gasto'}
                  </h3>
                  {editandoTransacao ? (
                    <button type="button" onClick={cancelarEdicaoTransacao} className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-500/10 text-slate-400 hover:bg-slate-500/20">
                      <X className="w-3.5 h-3.5" /> Cancelar
                    </button>
                  ) : (
                    <button type="button" onClick={iniciarVoz} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      ouvindoVoz ? 'bg-rose-500 text-white animate-pulse' : 'bg-cyan-500/10 text-cyan-600 border border-cyan-500/30 hover:bg-cyan-500/20'
                    }`}>
                      {ouvindoVoz ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                      {ouvindoVoz ? 'Ouvindo...' : 'Falar Gasto'}
                    </button>
                  )}
                </div>

                <form onSubmit={salvarTransacao} className="space-y-3">
                  <input type="text" required placeholder="Descrição (ex: Plano Celular ou Uber)" value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })}
                    className={`w-full px-3 py-2.5 text-sm rounded-lg border ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`} />

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] text-slate-400 block mb-1">Modo do Valor</label>
                      <select value={form.modoValor} onChange={(e) => setForm({ ...form, modoValor: e.target.value })}
                        className={`w-full px-2 py-2 text-xs sm:text-sm rounded-lg border font-semibold ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`}>
                        <option value="fixo">Valor p/ Mês</option>
                        <option value="dividir">Valor Total</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-400 block mb-1">{form.modoValor === 'fixo' ? 'Valor/Mês (R$)' : 'Valor Total (R$)'}</label>
                      <input type="text" required placeholder="0,00" value={form.valor} onChange={(e) => setForm({ ...form, valor: fmtInput(e.target.value) })}
                        className={`w-full px-3 py-2 text-sm rounded-lg border ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`} />
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold text-slate-400 block mb-1">Categoria *</label>
                    <select required value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })}
                      className={`w-full px-3 py-2 text-sm rounded-lg border font-semibold ${!form.categoria ? 'border-amber-500 text-amber-500' : ''} ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`}>
                      <option value="" disabled>Selecione a categoria...</option>
                      {categoriasOrdenadas.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] text-slate-400 block mb-1">Quem Pagou? *</label>
                      <select required value={form.pagador} onChange={(e) => setForm({ ...form, pagador: e.target.value })}
                        className={`w-full px-2 py-2 text-xs sm:text-sm rounded-lg border font-semibold ${!form.pagador ? 'border-amber-500 text-amber-500' : ''} ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`}>
                        <option value="" disabled>Selecione...</option>
                        <option value="pequeno">Pequeno</option>
                        <option value="pequena">Pequena</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-400 block mb-1">Tipo de Divisão</label>
                      <select value={form.tipoDivisao} onChange={(e) => setForm({ ...form, tipoDivisao: e.target.value })}
                        className={`w-full px-2 py-2 text-xs sm:text-sm rounded-lg border font-semibold ${form.tipoDivisao === '50/50' ? 'border-amber-500 text-amber-500' : form.tipoDivisao === 'reembolso_integral' ? 'border-cyan-500 text-cyan-400' : ''} ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`}>
                        <option value="individual">Individual (100%)</option>
                        <option value="50/50">Dividir 50/50 (Casal)</option>
                        <option value="reembolso_integral">Reembolso Integral (PIX)</option>
                      </select>
                    </div>
                  </div>

                  <div className={`rounded-xl border ${modoEscuro ? 'bg-slate-700/25 border-slate-700' : 'bg-slate-50 border-slate-200'} overflow-hidden`}>
                    <button type="button" onClick={() => toggleColapso('lancOpcoesAvancadas')} className="w-full px-3 py-2 flex items-center justify-between text-xs font-semibold text-slate-400 hover:text-cyan-400">
                      <span className="flex items-center gap-1.5"><SlidersHorizontal className="w-3.5 h-3.5" /> Data, VA, Fixo ou Parcelas</span>
                      {colapsos.lancOpcoesAvancadas ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                    </button>
                    {colapsos.lancOpcoesAvancadas && (
                      <div className="px-3 pb-3 pt-1 space-y-3 border-t border-slate-200/60 dark:border-slate-700/70">
                        <input type="text" placeholder="Contexto/Referência opcional (ex: Vivo / Posto Shell)" value={form.observacao} onChange={(e) => setForm({ ...form, observacao: e.target.value })}
                          className={`w-full px-3 py-2 text-xs rounded-lg border ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`} />
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[11px] font-semibold text-slate-400 block mb-1">Data da Anotação</label>
                            <input type="date" value={form.dataAnotacao} onChange={(e) => setForm({ ...form, dataAnotacao: e.target.value })}
                              className={`w-full px-2.5 py-1.5 text-xs rounded-lg border ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`} />
                          </div>
                          <div>
                            <label className="text-[11px] font-semibold text-slate-400 block mb-1">Competência Inicial</label>
                            <input type="month" value={form.mesCompetencia} onChange={(e) => setForm({ ...form, mesCompetencia: e.target.value })}
                              className={`w-full px-2.5 py-1.5 text-xs rounded-lg border ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`} />
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[11px] font-semibold text-slate-400 block mb-1">Meio de Pagamento</label>
                            <select value={form.meioPagamento} onChange={(e) => setForm({ ...form, meioPagamento: e.target.value })}
                              className={`w-full px-2 py-1.5 text-xs rounded-lg border font-semibold ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`}>
                              <option value="salario">Salário / Conta</option>
                              <option value="va">VA (Vale Alimentação)</option>
                            </select>
                          </div>
                          <div>
                            <label className="text-[11px] font-semibold text-slate-400 block mb-1">Dia Vencimento</label>
                            <input type="number" min="1" max="31" placeholder="Ex: 10" value={form.diaVencimento} onChange={(e) => setForm({ ...form, diaVencimento: e.target.value })}
                              className={`w-full px-2.5 py-1.5 text-xs rounded-lg border ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`} />
                          </div>
                        </div>
                        <div className="space-y-2 pt-1">
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input type="checkbox" checked={form.eFixoRecorrente} onChange={(e) => setForm({ ...form, eFixoRecorrente: e.target.checked, eParcelado: false })} className="w-4 h-4 text-cyan-600 rounded border-slate-300" />
                            <span className="text-xs font-bold flex items-center gap-1 text-cyan-400"><Repeat className="w-3.5 h-3.5" /> Despesa Fixa / Recorrente Mensal</span>
                          </label>
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input type="checkbox" checked={form.eParcelado} onChange={(e) => setForm({ ...form, eParcelado: e.target.checked, eFixoRecorrente: false })} className="w-4 h-4 text-blue-600 rounded border-slate-300" />
                            <span className="text-xs font-bold text-blue-400">📦 Compra parcelada</span>
                          </label>
                          {form.eParcelado && (
                            <div className="pt-1">
                              <label className="text-[10px] text-slate-400 block mb-1">Quantidade de Parcelas</label>
                              <input type="number" min="2" max="60" disabled={Boolean(editandoTransacao)} value={form.parcelas} onChange={(e) => setForm({ ...form, parcelas: e.target.value })}
                                className={`w-full px-3 py-1.5 text-xs rounded-lg border ${editandoTransacao ? 'opacity-50 cursor-not-allowed' : ''} ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`} />
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  <button type="submit" className={`w-full font-semibold py-3 rounded-lg text-sm shadow-md transition-colors text-white ${editandoTransacao ? 'bg-amber-600 hover:bg-amber-700' : 'bg-blue-600 hover:bg-blue-700'}`}>
                    {editandoTransacao ? 'Atualizar Lançamento' : 'Salvar Lançamento'}
                  </button>
                </form>
              </div>

              {!editandoTransacao && (
                <SecaoColapsavel id="lancAtalhos" titulo={`Atalhos Rápidos (${perfilAtalhoAlvo === 'pequena' ? 'Pequena' : 'Pequeno'})`}
                  subtitulo={`${atalhosAtuais.length} atalho(s) salvo(s)`} badge="1 clique" icone={Zap}
                  aberto={Boolean(colapsos.lancAtalhos)} onToggle={toggleColapso} modoEscuro={modoEscuro}>
                  <div className="space-y-2 pt-2">
                    <div className="flex justify-end">
                      <button type="button" onClick={() => { setMostrandoAddAtalho((p) => !p); setEditandoAtalhoIdx(null); setNovoAtalhoLabel(''); }}
                        className="text-[11px] text-cyan-400 hover:underline flex items-center gap-0.5">
                        <Plus className="w-3 h-3" /> {mostrandoAddAtalho ? 'Fechar' : 'Novo Atalho'}
                      </button>
                    </div>
                    {mostrandoAddAtalho && (
                      <form onSubmit={salvarAtalho} className="flex gap-1.5">
                        <input type="text" placeholder={editandoAtalhoIdx !== null ? 'Editar atalho...' : 'Ex: ☕ Café ou 🍔 Lanche'} value={novoAtalhoLabel} onChange={(e) => setNovoAtalhoLabel(e.target.value)}
                          className={`flex-1 px-2.5 py-1.5 text-xs rounded-lg border ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`} />
                        <button type="submit" className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white ${editandoAtalhoIdx !== null ? 'bg-amber-600 hover:bg-amber-700' : 'bg-cyan-600 hover:bg-cyan-700'}`}>
                          {editandoAtalhoIdx !== null ? 'Atualizar' : 'Salvar'}
                        </button>
                      </form>
                    )}
                    <div className="flex flex-col gap-1.5">
                      {atalhosAtuais.map((atalho, idx) => (
                        <div key={idx} className={`flex items-center justify-between p-2 rounded-lg border ${modoEscuro ? 'bg-slate-700/40 border-slate-600' : 'bg-slate-100 border-slate-200'}`}>
                          <button type="button" onClick={() => setForm((prev) => ({ ...prev, descricao: atalho.descricao, categoria: atalho.categoria ? normCat(atalho.categoria) : prev.categoria }))}
                            className="text-xs font-medium text-left truncate flex-1 pr-2 hover:text-cyan-400 transition-colors">
                            {atalho.label} <span className="text-[10px] opacity-60">({normCat(atalho.categoria)})</span>
                          </button>
                          <div className="flex items-center gap-1 shrink-0">
                            <button type="button" onClick={() => { toggleColapso('lancAtalhos', true); setEditandoAtalhoIdx(idx); setNovoAtalhoLabel(atalho.label); if (atalho.categoria) setForm((p) => ({ ...p, categoria: normCat(atalho.categoria) })); setMostrandoAddAtalho(true); }}
                              className="text-slate-400 hover:text-amber-400 p-1"><Edit3 className="w-3.5 h-3.5" /></button>
                            <button type="button" onClick={() => removerAtalho(idx)} className="text-slate-400 hover:text-rose-400 p-1"><Trash2 className="w-3.5 h-3.5" /></button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </SecaoColapsavel>
              )}
            </div>

            <div className="md:col-span-2 space-y-4">
              <div className={`p-3 rounded-xl border flex flex-col gap-2.5 ${modoEscuro ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'} shadow-sm`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-cyan-500 shrink-0" />
                    <span className="text-xs font-bold text-slate-500">Exibir Lançamentos de:</span>
                  </div>
                  <div className="flex gap-1">
                    {[{ id: 'meus', label: `Meus (${perfis[perfilLogadoKey].nome})` }, { id: 'outro', label: 'Outro' }, { id: 'todos', label: 'Todos do Casal' }].map((fp) => (
                      <button key={fp.id} onClick={() => setFiltroPessoaLanc(fp.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all ${filtroPessoaLanc === fp.id ? 'bg-cyan-600 text-white shadow-sm' : modoEscuro ? 'bg-slate-700 text-slate-300 hover:bg-slate-600' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
                        {fp.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                  <div className="flex items-center gap-2">
                    <Filter className="w-4 h-4 text-cyan-500 shrink-0" />
                    <span className="text-xs font-bold text-slate-500">Categoria:</span>
                  </div>
                  <div className="flex gap-2 w-full sm:w-auto">
                    <select value={filtroCatLanc} onChange={(e) => setFiltroCatLanc(e.target.value)}
                      className={`text-xs px-3 py-1.5 rounded-lg border font-semibold w-full sm:w-56 ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-slate-50 border-slate-300'}`}>
                      <option value="todas">Todas as Categorias</option>
                      {categoriasOrdenadas.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
                    </select>
                    {filtroCatLanc !== 'todas' && (
                      <button onClick={() => setFiltroCatLanc('todas')} className="px-2.5 py-1 text-xs rounded-lg bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 font-semibold">Limpar</button>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <h3 className="font-bold text-xs sm:text-sm text-slate-500">Lançamentos ({mesFiltro})</h3>
                <span className="text-[11px] font-semibold text-slate-400">{transacoesLancFiltradas.length} item(ns)</span>
              </div>

              {transacoesLancFiltradas.length === 0 ? (
                <p className="text-xs text-slate-400 italic py-6 text-center">Nenhum lançamento encontrado para este filtro e período.</p>
              ) : transacoesLancFiltradas.map((t) => {
                const vEx = t.tipoDivisao === '50/50' && filtroPessoa !== 'todos' ? r2(t.valor / 2) : t.valor;
                const oc = ocorrenciaPorId[t.id];
                const ehSal = t.meioPagamento !== 'va' && !isVA(t.categoria);
                const temSerie = Boolean(t.grupoId || t.parcelas > 1 || t.eFixoRecorrente);
                const pedindoConfirmacao = confirmRemocaoId === t.id;

                return (
                  <div key={t.id} className={`p-3 rounded-xl border ${editandoTransacao?.id === t.id ? 'border-amber-500 bg-amber-500/10' : t.tipoDivisao === 'reembolso_integral' ? 'border-cyan-400 bg-cyan-50/15' : modoEscuro ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'} flex flex-col gap-2 shadow-sm`}>
                    <div className="flex items-center justify-between">
                      <div className="pr-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${t.pagador === 'pequeno' ? 'bg-cyan-100 text-cyan-800' : 'bg-pink-100 text-pink-800'}`}>{t.pagador === 'pequeno' ? 'Pequeno' : 'Pequena'}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">{normCat(t.categoria)}</span>
                          {t.meioPagamento === 'va' && <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400 font-bold border border-amber-500/30">VA</span>}
                          {t.data && <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-500/15 text-slate-300 font-semibold flex items-center gap-0.5"><Calendar className="w-2.5 h-2.5 text-cyan-400" /> {dataCurta(t.data)}</span>}
                          {oc && <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300 font-semibold border border-indigo-500/30">{oc.ordem}º no mês</span>}
                          {t.diaVencimento && <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 font-semibold border border-amber-500/30">Vence dia {t.diaVencimento}</span>}
                          {t.eFixoRecorrente && <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-400 font-bold border border-cyan-500/30 flex items-center gap-0.5"><Repeat className="w-2.5 h-2.5" /> Fixo</span>}
                          {t.tipoDivisao === '50/50' && <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-500 font-bold border border-amber-500/30">50/50</span>}
                          {t.tipoDivisao === 'reembolso_integral' && <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-400 font-bold border border-cyan-500/30">Reembolso Integral (PIX)</span>}
                        </div>
                        <span className="font-semibold text-xs sm:text-sm block mt-1">{t.descricao}</span>
                        {t.observacao && <span className="text-[11px] text-slate-400 block mt-0.5">{t.observacao}</span>}
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="font-bold text-xs sm:text-sm">{fmtBRL(vEx, ehSal && ocultarSalarios)}</span>
                        <div className="flex items-center gap-0.5">
                          <button type="button" onClick={() => iniciarEdicaoTransacao(t)} className="text-slate-400 hover:text-amber-500 p-1" title="Editar"><Edit3 className="w-4 h-4" /></button>
                          <button type="button" onClick={() => setConfirmRemocaoId(pedindoConfirmacao ? null : t.id)} className="text-slate-400 hover:text-rose-500 p-1" title="Excluir"><Trash2 className="w-4 h-4" /></button>
                        </div>
                      </div>
                    </div>

                    {pedindoConfirmacao && (
                      <div className={`pt-2 border-t flex items-center justify-between gap-2 flex-wrap text-[11px] ${modoEscuro ? 'border-slate-700' : 'border-slate-200'}`}>
                        <span className="text-rose-300 font-semibold">{temSerie ? 'Excluir este lançamento ou também os meses futuros?' : 'Confirmar exclusão deste lançamento?'}</span>
                        <div className="flex items-center gap-1.5">
                          <button type="button" onClick={() => executarRemocaoTransacao(t, false)} className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold">
                            {temSerie ? 'Só este mês' : 'Excluir'}
                          </button>
                          {temSerie && t.grupoId && (
                            <button type="button" onClick={() => executarRemocaoTransacao(t, true)} className="px-2.5 py-1 rounded-lg bg-rose-800 hover:bg-rose-900 text-white font-semibold">
                              Este e futuros
                            </button>
                          )}
                          <button type="button" onClick={() => setConfirmRemocaoId(null)} className="px-2 py-1 rounded-lg bg-slate-600/40 hover:bg-slate-600/60 text-slate-200 font-semibold">
                            Cancelar
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
