import React, { useState, useEffect, useMemo } from 'react';
import { 
  PlusCircle, Trash2, Moon, Sun, 
  PiggyBank, Plane, Wallet, Settings, Mic, MicOff, LogOut, Lock, Mail, Sparkles, PieChart, Users, CheckCircle2, Utensils, Edit3, X, Calendar, ArrowRightLeft, Filter, Fingerprint, KeyRound, Zap, Plus, AlertTriangle, Repeat, BellRing, BarChart3, TrendingUp, Unlock, RotateCcw, ChevronDown, ChevronRight, SlidersHorizontal, Eye, EyeOff
} from 'lucide-react';

import { initializeApp } from "firebase/app";
import { 
  getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, onAuthStateChanged, sendPasswordResetEmail, updatePassword 
} from "firebase/auth";
import { getFirestore, collection, addDoc, getDocs, deleteDoc, doc, setDoc, getDoc, updateDoc } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyDeo0qlg76LOaUGMbqVwNZqLRURc1Qie5o",
  authDomain: "nosso-bolso-efd5a.firebaseapp.com",
  projectId: "nosso-bolso-efd5a",
  storageBucket: "nosso-bolso-efd5a.firebasestorage.app",
  messagingSenderId: "869567181107",
  appId: "1:869567181107:web:f4d1da08c2c766489ece46"
};

let app, auth, db;
try {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
} catch (e) {
  console.log("Modo offline/demonstração ativado");
}

const CATEGORIAS_PADRAO = [
  'Moradia',
  'Mercado & Casa (Salário)',
  'Mercado & Casa (VA)',
  'Contas da Casa (Luz/Água/Net)',
  'Carro',
  'Gatos / Pets',
  'Alimentação / Delivery',
  'Vestuário & Cuidados',
  'Lazer & Superfaturados',
  'Saúde & Farmácia',
  'Investimentos / Aportes',
  'Renda Extra / Serviços (Aporte)',
  'Autofinanciamento (Devolução)',
  'Férias / 13º / 1/3 (Viagens)',
  'Outros'
];

const ATALHOS_INICIAIS_PADRAO = [
  { label: '☕ Café', descricao: 'Café', categoria: 'Alimentação / Delivery' },
  { label: '🥐 Padaria', descricao: 'Padaria', categoria: 'Alimentação / Delivery' },
  { label: '🚗 Uber', descricao: 'Uber', categoria: 'Carro' },
  { label: '🛒 Mercado', descricao: 'Supermercado', categoria: 'Mercado & Casa (Salário)' }
];

const ESTADOS_COLAPSO_PADRAO = {
  dashPixDetalhes: false,
  dashPrevisoes: true,
  dashCategoriasLista: true,
  lancAtalhos: false,
  lancOpcoesAvancadas: false,
  fixasFiltros: true,
  relVA: true,
  relProporcao: true,
  relCategorias: true,
  viagensHistorico: true,
  configPrevisoes: true,
  configParametros: false,
  configCategorias: false,
  configSeguranca: false
};

const CATEGORIAS_PREVISAO_OCULTAS = ['moradia condomino', 'moradia condômino'];

const eCategoriaMoradiaAluguel = (cat = '') => {
  const normalizada = String(cat).trim().toLowerCase().replace(/[()]/g, ' ');
  return normalizada === 'moradia aluguel' || (normalizada.includes('moradia') && normalizada.includes('aluguel'));
};

const normalizarNomeCategoria = (cat = '') => {
  if (eCategoriaMoradiaAluguel(cat)) return 'Moradia';
  return String(cat).trim();
};

const eCategoriaVA = (cat = '') => {
  const normalizada = String(cat).trim().toLowerCase();
  return (
    normalizada === 'va' ||
    normalizada.includes('(va)') ||
    normalizada.includes(' vale alimentação') ||
    normalizada.startsWith('vale alimentação') ||
    normalizada.includes('vale alimentacao')
  );
};

const eCategoriaPrevisaoOculta = (cat = '') => {
  const normalizada = String(cat).trim().toLowerCase();
  return CATEGORIAS_PREVISAO_OCULTAS.some((ocultada) => normalizada.includes(ocultada)) || eCategoriaVA(normalizada);
};

const ordenarAlfabeticoPt = (a, b) => String(a).localeCompare(String(b), 'pt-BR', { sensitivity: 'base' });

const obterDataHojeISO = () => {
  const hoje = new Date();
  const ano = hoje.getFullYear();
  const mes = String(hoje.getMonth() + 1).padStart(2, '0');
  const dia = String(hoje.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
};

const obterMesAtualISO = () => {
  const hoje = new Date();
  const ano = hoje.getFullYear();
  const mes = String(hoje.getMonth() + 1).padStart(2, '0');
  return `${ano}-${mes}`;
};

const obterMesAnteriorISO = (mesStr) => {
  if (!mesStr || !mesStr.includes('-')) return '';
  const [anoStr, mesNumStr] = mesStr.split('-');
  const ano = Number(anoStr);
  const mes = Number(mesNumStr);
  if (!ano || !mes) return '';
  const dataAnterior = new Date(ano, mes - 2, 1);
  return `${dataAnterior.getFullYear()}-${String(dataAnterior.getMonth() + 1).padStart(2, '0')}`;
};

const pertenceAoMesCompetencia = (transacao, competenciaAlvo) => {
  if (!competenciaAlvo) return false;
  if (transacao.mesCompetencia) {
    return String(transacao.mesCompetencia).slice(0, 7) === competenciaAlvo;
  }
  return Boolean(transacao.data && String(transacao.data).startsWith(competenciaAlvo));
};

const formatarDataCurta = (dataStr) => {
  if (!dataStr) return '';
  const partes = dataStr.split('-');
  if (partes.length < 3) return dataStr;
  return `${partes[2].slice(0, 2)}/${partes[1]}`;
};

const normalizarDescricaoBase = (descricao = '') => {
  return descricao
    .replace(/\s*\(\d+\/\d+\)\s*$/, '')
    .trim()
    .toLowerCase();
};

const formatarMoedaInput = (valor) => {
  if (!valor) return '';
  const numeroLimpo = String(valor).replace(/\D/g, '');
  if (!numeroLimpo) return '';
  const numeroFormatado = (Number(numeroLimpo) / 100).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  return numeroFormatado;
};

const formatarMoedaBRL = (valor, oculto = false) => {
  if (oculto) return 'R$ •••••';
  const num = Number(valor) || 0;
  return `R$ ${num.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const parseMoedaInput = (valorFormatado) => {
  if (!valorFormatado) return '';
  const limpo = String(valorFormatado).replace(/\./g, '').replace(',', '.').replace(/[^\d.]/g, '');
  return limpo;
};

const arredondar2 = (valor) => {
  return Math.round((Number(valor) + Number.EPSILON) * 100) / 100;
};

const sanitizarMapaLimites = (mapa = {}) => {
  const limpo = {};
  Object.entries(mapa || {}).forEach(([catBruta, val]) => {
    const cat = normalizarNomeCategoria(catBruta);
    if (!cat || eCategoriaPrevisaoOculta(cat)) return;
    const num = arredondar2(Number(val));
    if (num > 0) {
      limpo[cat] = eCategoriaMoradiaAluguel(catBruta)
        ? arredondar2((limpo[cat] || 0) + num)
        : num;
    }
  });
  return limpo;
};

const sanitizarPrevisoesPorMes = (mapaPorMes = {}) => {
  const resultado = {};
  Object.entries(mapaPorMes || {}).forEach(([mesKey, perfisMes]) => {
    if (!mesKey || !perfisMes || typeof perfisMes !== 'object') return;
    const pSmall = sanitizarMapaLimites(perfisMes.pequeno);
    const pSmallFemale = sanitizarMapaLimites(perfisMes.pequena);
    if (Object.keys(pSmall).length > 0 || Object.keys(pSmallFemale).length > 0) {
      resultado[mesKey] = {
        pequeno: pSmall,
        pequena: pSmallFemale
      };
    }
  });
  return resultado;
};

const listarMesesIntervalo = (inicioISO, fimISO) => {
  if (!inicioISO) return [];
  if (!fimISO || fimISO <= inicioISO) return [inicioISO];

  const [anoIni, mesIni] = inicioISO.split('-').map(Number);
  const [anoFim, mesFim] = fimISO.split('-').map(Number);
  if (!anoIni || !mesIni || !anoFim || !mesFim) return [inicioISO];

  const meses = [];
  let cursor = new Date(anoIni, mesIni - 1, 1);
  const limite = new Date(anoFim, mesFim - 1, 1);
  let guarda = 0;

  while (cursor <= limite && guarda < 60) {
    meses.push(`${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`);
    cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
    guarda += 1;
  }
  return meses;
};

const extrairDadosPorVoz = (texto, categorias) => {
  const textoMinusculo = texto.toLowerCase();
  let valorCentavos = 0;
  
  const matchNumero = textoMinusculo.match(/(\d+(?:[\.,]\d{1,2})?)/);
  if (matchNumero) {
    const numStr = matchNumero[1].replace(',', '.');
    const num = parseFloat(numStr);
    if (!isNaN(num)) {
      valorCentavos = Math.round(num * 100);
    }
  }

  let pagador = '';
  if (textoMinusculo.includes('pequena')) pagador = 'pequena';
  if (textoMinusculo.includes('pequeno')) pagador = 'pequeno';

  let tipoDivisao = 'individual';
  if (textoMinusculo.includes('dividir') || textoMinusculo.includes('50/50') || textoMinusculo.includes('meio a meio')) {
    tipoDivisao = '50/50';
  } else if (textoMinusculo.includes('reembolso') || textoMinusculo.includes('devolver') || textoMinusculo.includes('adiantamento')) {
    tipoDivisao = 'reembolso_integral';
  }

  let categoriaEncontrada = null;
  for (const cat of categorias) {
    const palavrasCat = cat.toLowerCase().split(/[\/\s()&]+/);
    if (palavrasCat.some(p => p.length > 3 && textoMinusculo.includes(p))) {
      categoriaEncontrada = cat;
      break;
    }
  }

  return {
    valorFormatado: valorCentavos > 0 ? formatarMoedaInput(String(valorCentavos)) : '',
    pagador,
    tipoDivisao,
    categoria: categoriaEncontrada
  };
};

function SecaoColapsavel({
  id,
  titulo,
  subtitulo,
  badge,
  icone: Icone,
  aberto,
  onToggle,
  modoEscuro,
  children,
  className = ''
}) {
  return (
    <section
      className={`rounded-2xl border ${modoEscuro ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'} shadow-md overflow-hidden ${className}`}
    >
      <button
        type="button"
        onClick={() => onToggle(id)}
        aria-expanded={aberto}
        className={`w-full p-4 sm:p-5 flex items-center justify-between gap-3 text-left transition-colors ${
          modoEscuro ? 'hover:bg-slate-700/40' : 'hover:bg-slate-50'
        }`}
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
            {subtitulo && (
              <p className="text-[11px] text-slate-400 truncate mt-0.5">{subtitulo}</p>
            )}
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
  const [mensagemSucessoAuth, setMensagemSucessoAuth] = useState('');
  const [modoEsqueciSenha, setModoEsqueciSenha] = useState(false);

  const [ocultarSalariosDash, setOcultarSalariosDash] = useState(() => {
    try {
      return localStorage.getItem('nossoBolso_ocultarSalariosDash') === 'true';
    } catch (e) {
      return false;
    }
  });

  const alternarOcultarSalariosDash = () => {
    setOcultarSalariosDash(prev => {
      const proximo = !prev;
      try {
        localStorage.setItem('nossoBolso_ocultarSalariosDash', String(proximo));
      } catch (e) {
        console.error("Erro ao salvar preferência de privacidade de salários", e);
      }
      return proximo;
    });
  };

  const [colapsos, setColapsos] = useState(() => {
    try {
      const salvo = localStorage.getItem('nossobolso_ui_collapse');
      if (salvo) {
        return { ...ESTADOS_COLAPSO_PADRAO, ...JSON.parse(salvo) };
      }
    } catch (e) {
      console.error("Erro ao ler preferências de colapso", e);
    }
    return { ...ESTADOS_COLAPSO_PADRAO };
  });

  const alternarColapso = (chave) => {
    setColapsos(prev => {
      const proximo = { ...prev, [chave]: !prev[chave] };
      try {
        localStorage.setItem('nossobolso_ui_collapse', JSON.stringify(proximo));
      } catch (e) {
        console.error("Erro ao salvar preferência de colapso", e);
      }
      return proximo;
    });
  };

  const abrirSecao = (chave) => {
    setColapsos(prev => {
      if (prev[chave]) return prev;
      const proximo = { ...prev, [chave]: true };
      try {
        localStorage.setItem('nossobolso_ui_collapse', JSON.stringify(proximo));
      } catch (e) {
        console.error("Erro ao salvar preferência de colapso", e);
      }
      return proximo;
    });
  };

  const [perfis, setPerfis] = useState({
    pequeno: { nome: 'Pequeno', salario: '6.000,00', va: '800,00', metaInvestimento: '800,00', emailVinculado: '' },
    pequena: { nome: 'Pequena', salario: '6.000,00', va: '800,00', metaInvestimento: '800,00', emailVinculado: '' }
  });

  const perfilLogadoKey = useMemo(() => {
    if (!usuario || !usuario.email) return 'pequeno';
    const emailUser = usuario.email.toLowerCase();
    if (perfis.pequena.emailVinculado && emailUser === perfis.pequena.emailVinculado.toLowerCase()) {
      return 'pequena';
    }
    if (emailUser.includes('pequena') || emailUser.includes('wife')) return 'pequena';
    return 'pequeno';
  }, [usuario, perfis]);

  const [filtroPessoa, setFiltroPessoa] = useState('pequeno');

  useEffect(() => {
    if (usuario) {
      setFiltroPessoa(perfilLogadoKey);
    }
  }, [usuario, perfilLogadoKey]);

  const [categorias, setCategorias] = useState(() => {
    const salvo = localStorage.getItem('nossobolso_categorias');
    const base = salvo ? (() => {
      try {
        const parsed = JSON.parse(salvo);
        return Array.isArray(parsed) && parsed.length > 0 ? parsed : CATEGORIAS_PADRAO;
      } catch (e) {
        return CATEGORIAS_PADRAO;
      }
    })() : CATEGORIAS_PADRAO;

    const limpas = [...new Set([...base, 'Moradia'].map(normalizarNomeCategoria).filter(Boolean))].sort(ordenarAlfabeticoPt);
    return limpas;
  });

  const [limitesOrcamento, setLimitesOrcamento] = useState(() => {
    const salvo = localStorage.getItem('nossobolso_limites_orcamento');
    if (salvo) {
      try {
        const parsed = JSON.parse(salvo);
        if (parsed && typeof parsed === 'object' && ('pequeno' in parsed || 'pequena' in parsed)) {
          return {
            pequeno: sanitizarMapaLimites(parsed.pequeno),
            pequena: sanitizarMapaLimites(parsed.pequena)
          };
        }
        return {
          pequeno: sanitizarMapaLimites(parsed),
          pequena: {}
        };
      } catch (e) {
        return { pequeno: {}, pequena: {} };
      }
    }
    return {
      pequeno: {},
      pequena: {}
    };
  });

  const [previsoesPorMes, setPrevisoesPorMes] = useState(() => {
    const salvo = localStorage.getItem('nossobolso_previsoes_por_mes');
    if (salvo) {
      try {
        return sanitizarPrevisoesPorMes(JSON.parse(salvo));
      } catch (e) {
        return {};
      }
    }
    return {};
  });

  const [sobrasLiberadas, setSobrasLiberadas] = useState(() => {
    const salvo = localStorage.getItem('nossobolso_sobras_liberadas');
    if (salvo) {
      try {
        const parsed = JSON.parse(salvo);
        return parsed && typeof parsed === 'object' ? parsed : {};
      } catch (e) {
        return {};
      }
    }
    return {};
  });

  const [perfilLimiteSelecionado, setPerfilLimiteSelecionado] = useState('pequeno');
  const [categoriaSelecionadaLimite, setCategoriaSelecionadaLimite] = useState(() => [...CATEGORIAS_PADRAO].filter((c) => !eCategoriaPrevisaoOculta(c)).sort(ordenarAlfabeticoPt)[0] || '');
  const [valorLimiteInput, setValorLimiteInput] = useState('');
  const [editandoPrevisaoChave, setEditandoPrevisaoChave] = useState(null);

  const [mesFiltro, setMesFiltro] = useState(() => obterMesAtualISO());
  const [escopoPrevisao, setEscopoPrevisao] = useState('padrao');
  const [mesPrevisaoAlvo, setMesPrevisaoAlvo] = useState(() => obterMesAtualISO());
  const [mesPrevisaoFim, setMesPrevisaoFim] = useState(() => obterMesAtualISO());

  const [transacoes, setTransacoes] = useState(() => {
    const saved = localStorage.getItem('nossobolso_transacoes');
    if (saved) {
      try {
        const lista = JSON.parse(saved);
        if (!Array.isArray(lista)) return [];
        return lista.map(t => ({
          ...t,
          categoria: normalizarNomeCategoria(t.categoria || 'Outros')
        }));
      } catch (e) {
        return [];
      }
    }
    return [];
  });
  const [abaAtiva, setAbaAtiva] = useState('dashboard');
  const [modoVisualizacaoDashboard, setModoVisualizacaoDashboard] = useState('mes');
  const [editandoTransacao, setEditandoTransacao] = useState(null);

  const [modoEscuro, setModoEscuro] = useState(() => {
    const temaSalvo = localStorage.getItem('nossobolso_tema');
    if (temaSalvo !== null) return temaSalvo === 'escuro';
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  const [anoFiltro, setAnoFiltro] = useState(() => String(new Date().getFullYear()));
  const [filtroCategoriaLancamentos, setFiltroCategoriaLancamentos] = useState('todas');
  const [filtroPessoaLancamentos, setFiltroPessoaLancamentos] = useState('meus');

  const [ouvindoVoz, setOuvindoVoz] = useState(false);
  const [novaSenhaConfig, setNovaSenhaConfig] = useState('');
  const [novaCategoriaInput, setNovaCategoriaInput] = useState('');

  const [atalhosPequeno, setAtalhosPequeno] = useState(() => {
    const salvo = localStorage.getItem('nossobolso_atalhos_pequeno');
    if (salvo) return JSON.parse(salvo);
    return [...ATALHOS_INICIAIS_PADRAO];
  });

  const [atalhosPequena, setAtalhosPequena] = useState(() => {
    const salvo = localStorage.getItem('nossobolso_atalhos_pequena');
    if (salvo) return JSON.parse(salvo);
    return [...ATALHOS_INICIAIS_PADRAO];
  });

  const [novoAtalhosLabel, setNovoAtalhosLabel] = useState('');
  const [mostrandoAddAtalho, setMostrandoAddAtalho] = useState(false);
  const [editandoAtalhosIndex, setEditandoAtalhosIndex] = useState(null);

  const [form, setForm] = useState(() => ({
    descricao: '',
    observacao: '',
    dataAnotacao: obterDataHojeISO(),
    valor: '',
    modoValor: 'fixo',
    categoria: '', 
    pagador: perfilLogadoKey, 
    tipoDivisao: 'individual',
    meioPagamento: 'salario',
    eFixoRecorrente: false,
    eParcelado: false,
    parcelas: 2,
    diaVencimento: '',
    eAutofinanciamento: false,
    eReceita: false,
    mesCompetencia: obterMesAtualISO()
  }));

  useEffect(() => {
    try {
      localStorage.setItem('nossobolso_transacoes', JSON.stringify(transacoes));
    } catch (e) {
      console.error("Erro ao salvar transações no localStorage", e);
    }
  }, [transacoes]);

  useEffect(() => {
    if (!editandoTransacao) {
      setForm(prev => ({ ...prev, pagador: perfilLogadoKey }));
    }
  }, [perfilLogadoKey, editandoTransacao]);

  useEffect(() => {
    if (!editandoPrevisaoChave && (filtroPessoa === 'pequeno' || filtroPessoa === 'pequena')) {
      setPerfilLimiteSelecionado(filtroPessoa);
    }
  }, [filtroPessoa, editandoPrevisaoChave]);

  useEffect(() => {
    if (!editandoPrevisaoChave && escopoPrevisao === 'mes_unico') {
      setMesPrevisaoAlvo(mesFiltro);
    }
  }, [mesFiltro, escopoPrevisao, editandoPrevisaoChave]);

  const atalhosAtuais = form.pagador === 'pequena' ? atalhosPequena : atalhosPequeno;

  const sincronizarAtalhosNuvem = async (listaPequeno, listaPequena) => {
    localStorage.setItem('nossobolso_atalhos_pequeno', JSON.stringify(listaPequeno));
    localStorage.setItem('nossobolso_atalhos_pequena', JSON.stringify(listaPequena));

    if (db && usuario) {
      try {
        await setDoc(doc(db, "configuracoes", "geral"), {
          atalhosPequeno: listaPequeno,
          atalhosPequena: listaPequena
        }, { merge: true });
      } catch (err) {
        console.error("Erro ao sincronizar atalhos no Firestore:", err);
      }
    }
  };

  const salvarAtalhoPessoal = async (e) => {
    e.preventDefault();
    if (!novoAtalhosLabel.trim()) return;

    const atalhoProcessado = {
      label: novoAtalhosLabel.trim(),
      descricao: novoAtalhosLabel.trim().replace(/^[^\w\s]+/, '').trim() || 'Gasto',
      categoria: normalizarNomeCategoria(form.categoria) || categorias[0] || ''
    };

    if (form.pagador === 'pequena') {
      let atualizados;
      if (editandoAtalhosIndex !== null) {
        atualizados = [...atalhosPequena];
        atualizados[editandoAtalhosIndex] = atalhoProcessado;
      } else {
        atualizados = [...atalhosPequena, atalhoProcessado];
      }
      setAtalhosPequena(atualizados);
      setEditandoAtalhosIndex(null);
      setNovoAtalhosLabel('');
      setMostrandoAddAtalho(false);
      await sincronizarAtalhosNuvem(atalhosPequeno, atualizados);
    } else {
      let atualizados;
      if (editandoAtalhosIndex !== null) {
        atualizados = [...atalhosPequeno];
        atualizados[editandoAtalhosIndex] = atalhoProcessado;
      } else {
        atualizados = [...atalhosPequeno, atalhoProcessado];
      }
      setAtalhosPequeno(atualizados);
      setEditandoAtalhosIndex(null);
      setNovoAtalhosLabel('');
      setMostrandoAddAtalho(false);
      await sincronizarAtalhosNuvem(atualizados, atalhosPequena);
    }
  };

  const iniciarEdicaoAtalho = (index, atalho) => {
    abrirSecao('lancAtalhos');
    setEditandoAtalhosIndex(index);
    setNovoAtalhosLabel(atalho.label);
    if (atalho.categoria) {
      setForm(prev => ({ ...prev, categoria: normalizarNomeCategoria(atalho.categoria) }));
    }
    setMostrandoAddAtalho(true);
  };

  const removerAtalhoPessoal = async (indexRemover) => {
    if (form.pagador === 'pequena') {
      const atualizados = atalhosPequena.filter((_, idx) => idx !== indexRemover);
      setAtalhosPequena(atualizados);
      await sincronizarAtalhosNuvem(atalhosPequeno, atualizados);
    } else {
      const atualizados = atalhosPequeno.filter((_, idx) => idx !== indexRemover);
      setAtalhosPequeno(atualizados);
      await sincronizarAtalhosNuvem(atualizados, atalhosPequena);
    }
    if (editandoAtalhosIndex === indexRemover) {
      setEditandoAtalhosIndex(null);
      setNovoAtalhosLabel('');
      setMostrandoAddAtalho(false);
    }
  };

  const alternarTema = () => {
    setModoEscuro(prev => {
      const novoModo = !prev;
      localStorage.setItem('nossobolso_tema', novoModo ? 'escuro' : 'claro');
      return novoModo;
    });
  };

  const categoriasOrdenadas = useMemo(() => {
    return [...new Set([...categorias, 'Moradia'].map(normalizarNomeCategoria).filter(Boolean))].sort(ordenarAlfabeticoPt);
  }, [categorias]);

  const categoriasPrevisaoDisponiveis = useMemo(() => {
    return categoriasOrdenadas.filter((c) => !eCategoriaPrevisaoOculta(c));
  }, [categoriasOrdenadas]);

  useEffect(() => {
    if (categoriasPrevisaoDisponiveis.length > 0 && !categoriasPrevisaoDisponiveis.includes(categoriaSelecionadaLimite)) {
      setCategoriaSelecionadaLimite(categoriasPrevisaoDisponiveis[0]);
    }
  }, [categoriasPrevisaoDisponiveis, categoriaSelecionadaLimite]);

  useEffect(() => {
    if (!auth) {
      setCarregandoAuth(false);
      return;
    }
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setUsuario(user);
      setCarregandoAuth(false);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!usuario || !db) {
      return;
    }

    async function carregarDadosNuvem() {
      try {
        const querySnapshot = await getDocs(collection(db, "transacoes"));
        const lista = [];
        const migracoesTransacoes = [];

        querySnapshot.forEach((docSnap) => {
          const rawData = docSnap.data();
          const categoriaOriginal = rawData.categoria || 'Outros';
          const categoriaNormalizada = normalizarNomeCategoria(categoriaOriginal);

          if (eCategoriaMoradiaAluguel(categoriaOriginal) && docSnap.id) {
            migracoesTransacoes.push(
              updateDoc(doc(db, "transacoes", docSnap.id), { categoria: categoriaNormalizada }).catch(err => console.error(err))
            );
          }

          lista.push({
            id: docSnap.id,
            ...rawData,
            categoria: categoriaNormalizada
          });
        });

        if (migracoesTransacoes.length > 0) {
          await Promise.all(migracoesTransacoes);
        }

        setTransacoes(lista);
        localStorage.setItem('nossobolso_transacoes', JSON.stringify(lista));

        let perfisCarregados = perfis;
        let limitesCarregados = { pequeno: {}, pequena: {} };
        let porMesCarregado = {};
        let sobrasCarregadas = {};
        let categoriasCarregadas = [...CATEGORIAS_PADRAO].sort(ordenarAlfabeticoPt);

        const configDoc = await getDoc(doc(db, "configuracoes", "geral"));
        if (configDoc.exists()) {
          const dados = configDoc.data();
          if (dados.perfis) {
            perfisCarregados = dados.perfis;
            setPerfis(dados.perfis);
          }
          if (dados.limitesOrcamento) {
            limitesCarregados = ('pequeno' in dados.limitesOrcamento || 'pequena' in dados.limitesOrcamento)
              ? {
                  pequeno: sanitizarMapaLimites(dados.limitesOrcamento.pequeno),
                  pequena: sanitizarMapaLimites(dados.limitesOrcamento.pequena)
                }
              : { pequeno: sanitizarMapaLimites(dados.limitesOrcamento), pequena: {} };
          }
          if (dados.previsoesPorMes) {
            porMesCarregado = sanitizarPrevisoesPorMes(dados.previsoesPorMes);
          }
          if (dados.sobrasLiberadas && typeof dados.sobrasLiberadas === 'object') {
            sobrasCarregadas = dados.sobrasLiberadas;
          }
          if (dados.categorias && Array.isArray(dados.categorias)) {
            categoriasCarregadas = [...new Set([...dados.categorias, 'Moradia'].map(normalizarNomeCategoria).filter(Boolean))].sort(ordenarAlfabeticoPt);
          }
          if (dados.atalhosPequeno && Array.isArray(dados.atalhosPequeno)) {
            setAtalhosPequeno(dados.atalhosPequeno);
            localStorage.setItem('nossobolso_atalhos_pequeno', JSON.stringify(dados.atalhosPequeno));
          }
          if (dados.atalhosPequena && Array.isArray(dados.atalhosPequena)) {
            setAtalhosPequena(dados.atalhosPequena);
            localStorage.setItem('nossobolso_atalhos_pequena', JSON.stringify(dados.atalhosPequena));
          }
        }

        setLimitesOrcamento(limitesCarregados);
        setPrevisoesPorMes(porMesCarregado);
        setSobrasLiberadas(sobrasCarregadas);
        setCategorias(categoriasCarregadas);

        localStorage.setItem('nossobolso_limites_orcamento', JSON.stringify(limitesCarregados));
        localStorage.setItem('nossobolso_previsoes_por_mes', JSON.stringify(porMesCarregado));
        localStorage.setItem('nossobolso_sobras_liberadas', JSON.stringify(sobrasCarregadas));
        localStorage.setItem('nossobolso_categorias', JSON.stringify(categoriasCarregadas));

        await setDoc(doc(db, "configuracoes", "geral"), {
          perfis: perfisCarregados,
          categorias: categoriasCarregadas,
          limitesOrcamento: limitesCarregados,
          previsoesPorMes: porMesCarregado,
          sobrasLiberadas: sobrasCarregadas
        }, { merge: true });
      } catch (e) {
        console.error("Erro ao carregar do Firestore", e);
      }
    }
    carregarDadosNuvem();
  }, [usuario]);

  const salvarConfiguracoesNaNuvem = async (novosPerfis, novasCategorias, novosLimites, novasSobrasLiberadas, novasPrevisoesPorMes) => {
    const categoriasOrdenadasParaSalvar = [...new Set([...(novasCategorias || categorias), 'Moradia'].map(normalizarNomeCategoria).filter(Boolean))].sort(ordenarAlfabeticoPt);
    const limitesSanitizados = novosLimites
      ? {
          pequeno: sanitizarMapaLimites(novosLimites.pequeno),
          pequena: sanitizarMapaLimites(novosLimites.pequena)
        }
      : {
          pequeno: sanitizarMapaLimites(limitesOrcamento?.pequeno),
          pequena: sanitizarMapaLimites(limitesOrcamento?.pequena)
        };
    const porMesSanitizado = sanitizarPrevisoesPorMes(novasPrevisoesPorMes || previsoesPorMes);
    const sobrasParaSalvar = novasSobrasLiberadas || sobrasLiberadas;

    localStorage.setItem('nossobolso_categorias', JSON.stringify(categoriasOrdenadasParaSalvar));
    localStorage.setItem('nossobolso_limites_orcamento', JSON.stringify(limitesSanitizados));
    localStorage.setItem('nossobolso_previsoes_por_mes', JSON.stringify(porMesSanitizado));
    if (sobrasParaSalvar) {
      localStorage.setItem('nossobolso_sobras_liberadas', JSON.stringify(sobrasParaSalvar));
    }
    
    if (db && usuario) {
      try {
        await setDoc(doc(db, "configuracoes", "geral"), {
          perfis: novosPerfis || perfis,
          categorias: categoriasOrdenadasParaSalvar,
          limitesOrcamento: limitesSanitizados,
          previsoesPorMes: porMesSanitizado,
          sobrasLiberadas: sobrasParaSalvar,
          atalhosPequeno,
          atalhosPequena
        }, { merge: true });
      } catch (err) {
        console.error("Falha ao sincronizar com a nuvem.", err);
      }
    }
  };

  const obterPrevisoesEfetivasMes = (competenciaAlvo, perfilKey) => {
    const base = sanitizarMapaLimites(limitesOrcamento?.[perfilKey]);
    const overrideMes = sanitizarMapaLimites(previsoesPorMes?.[competenciaAlvo]?.[perfilKey]);
    return { ...base, ...overrideMes };
  };

  const iniciarEdicaoPrevisao = (perfilAlvo, catKey, valorAtual, mesEspecifico = null) => {
    const catLimpa = normalizarNomeCategoria(catKey);
    if (!catLimpa || eCategoriaPrevisaoOculta(catLimpa)) return;
    abrirSecao('configPrevisoes');
    setPerfilLimiteSelecionado(perfilAlvo);
    setCategoriaSelecionadaLimite(catLimpa);
    const centavos = Math.round(arredondar2(Number(valorAtual || 0)) * 100);
    setValorLimiteInput(centavos > 0 ? formatarMoedaInput(String(centavos)) : '');
    if (mesEspecifico) {
      setEscopoPrevisao('mes_unico');
      setMesPrevisaoAlvo(mesEspecifico);
      setMesPrevisaoFim(mesEspecifico);
      setEditandoPrevisaoChave(`${perfilAlvo}::${catLimpa}::${mesEspecifico}`);
    } else {
      setEscopoPrevisao('padrao');
      setEditandoPrevisaoChave(`${perfilAlvo}::${catLimpa}::padrao`);
    }
  };

  const cancelarEdicaoPrevisao = () => {
    setEditandoPrevisaoChave(null);
    setValorLimiteInput('');
  };

  const handleSalvarLimiteOrcamento = async (e) => {
    e.preventDefault();
    const catLimpa = normalizarNomeCategoria(categoriaSelecionadaLimite);
    if (!catLimpa || eCategoriaPrevisaoOculta(catLimpa)) return;

    const valNum = arredondar2(Number(parseMoedaInput(valorLimiteInput)) || 0);
    const novosLimites = {
      pequeno: sanitizarMapaLimites(limitesOrcamento?.pequeno),
      pequena: sanitizarMapaLimites(limitesOrcamento?.pequena)
    };
    const novasPorMes = sanitizarPrevisoesPorMes(previsoesPorMes);

    if (escopoPrevisao === 'padrao') {
      if (valNum > 0) {
        novosLimites[perfilLimiteSelecionado][catLimpa] = valNum;
      } else {
        delete novosLimites[perfilLimiteSelecionado][catLimpa];
      }
    } else {
      const mesInicial = mesPrevisaoAlvo || mesFiltro;
      const mesesAlvo = escopoPrevisao === 'mes_unico'
        ? [mesInicial]
        : listarMesesIntervalo(mesInicial, mesPrevisaoFim || mesInicial);

      mesesAlvo.forEach((m) => {
        if (!m) return;
        const mapaMes = {
          pequeno: sanitizarMapaLimites(novasPorMes[m]?.pequeno),
          pequena: sanitizarMapaLimites(novasPorMes[m]?.pequena)
        };

        if (valNum > 0) {
          mapaMes[perfilLimiteSelecionado][catLimpa] = valNum;
        } else {
          delete mapaMes[perfilLimiteSelecionado][catLimpa];
        }

        if (Object.keys(mapaMes.pequeno).length === 0 && Object.keys(mapaMes.pequena).length === 0) {
          delete novasPorMes[m];
        } else {
          novasPorMes[m] = mapaMes;
        }
      });
    }

    const limitesFinais = {
      pequeno: sanitizarMapaLimites(novosLimites.pequeno),
      pequena: sanitizarMapaLimites(novosLimites.pequena)
    };
    const porMesFinal = sanitizarPrevisoesPorMes(novasPorMes);

    setLimitesOrcamento(limitesFinais);
    setPrevisoesPorMes(porMesFinal);
    await salvarConfiguracoesNaNuvem(perfis, categoriasOrdenadas, limitesFinais, sobrasLiberadas, porMesFinal);
    setValorLimiteInput('');
    setEditandoPrevisaoChave(null);
  };

  const removerLimiteOrcamento = async (perfilAlvo, catKey, mesEspecifico = null) => {
    const catLimpa = normalizarNomeCategoria(catKey);
    if (mesEspecifico) {
      const novasPorMes = sanitizarPrevisoesPorMes(previsoesPorMes);
      if (novasPorMes[mesEspecifico]?.[perfilAlvo]) {
        delete novasPorMes[mesEspecifico][perfilAlvo][catLimpa];
        if (
          Object.keys(novasPorMes[mesEspecifico].pequeno || {}).length === 0 &&
          Object.keys(novasPorMes[mesEspecifico].pequena || {}).length === 0
        ) {
          delete novasPorMes[mesEspecifico];
        }
      }
      if (editandoPrevisaoChave === `${perfilAlvo}::${catLimpa}::${mesEspecifico}`) {
        cancelarEdicaoPrevisao();
      }
      setPrevisoesPorMes(novasPorMes);
      await salvarConfiguracoesNaNuvem(perfis, categoriasOrdenadas, limitesOrcamento, sobrasLiberadas, novasPorMes);
      return;
    }

    const novosLimites = {
      pequeno: sanitizarMapaLimites(limitesOrcamento?.pequeno),
      pequena: sanitizarMapaLimites(limitesOrcamento?.pequena)
    };
    if (novosLimites[perfilAlvo]) {
      delete novosLimites[perfilAlvo][catLimpa];
    }
    if (editandoPrevisaoChave === `${perfilAlvo}::${catLimpa}::padrao`) {
      cancelarEdicaoPrevisao();
    }
    setLimitesOrcamento(novosLimites);
    await salvarConfiguracoesNaNuvem(perfis, categoriasOrdenadas, novosLimites, sobrasLiberadas, previsoesPorMes);
  };

  const alternarLiberacaoSobraMes = (competenciaAlvo, perfilAlvo, catKey, liberar) => {
    const catLimpa = normalizarNomeCategoria(catKey);
    if (eCategoriaPrevisaoOculta(catLimpa)) return;
    const atualMes = sobrasLiberadas?.[competenciaAlvo] || {};
    const atualPerfil = atualMes?.[perfilAlvo] || {};
    const proximoPerfil = { ...atualPerfil };

    if (liberar) {
      proximoPerfil[catLimpa] = true;
    } else {
      delete proximoPerfil[catLimpa];
    }

    const proximoMes = {
      ...atualMes,
      [perfilAlvo]: proximoPerfil
    };

    const novasSobras = {
      ...(sobrasLiberadas || {}),
      [competenciaAlvo]: proximoMes
    };

    setSobrasLiberadas(novasSobras);
    salvarConfiguracoesNaNuvem(perfis, categoriasOrdenadas, limitesOrcamento, novasSobras, previsoesPorMes);
  };

  const liberarEAportarSobraMes = (competenciaAlvo, perfilAlvo, catKey, valorSobra) => {
    const catLimpa = normalizarNomeCategoria(catKey);
    if (eCategoriaPrevisaoOculta(catLimpa)) return;
    const valorLimpo = arredondar2(Number(valorSobra) || 0);
    if (valorLimpo <= 0) return;

    alternarLiberacaoSobraMes(competenciaAlvo, perfilAlvo, catLimpa, true);

    const categoriaAporte = categoriasOrdenadas.find(c => c.toLowerCase().includes('investimento') || c.toLowerCase().includes('aporte')) || '';
    const centavos = Math.round(valorLimpo * 100);

    setEditandoTransacao(null);
    setForm({
      descricao: `Aporte sobra previsão - ${catLimpa}`,
      observacao: `Liberado de ${catLimpa} (${competenciaAlvo})`,
      dataAnotacao: obterDataHojeISO(),
      valor: formatarMoedaInput(String(centavos)),
      modoValor: 'fixo',
      categoria: categoriaAporte,
      pagador: perfilAlvo,
      tipoDivisao: 'individual',
      meioPagamento: 'salario',
      eFixoRecorrente: false,
      eParcelado: false,
      parcelas: 2,
      diaVencimento: '',
      eAutofinanciamento: false,
      eReceita: false,
      mesCompetencia: competenciaAlvo
    });

    setFiltroPessoaLancamentos(perfilAlvo === perfilLogadoKey ? 'meus' : 'outro');
    setAbaAtiva('lancamentos');
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setErroAuth('');
    setMensagemSucessoAuth('');
    if (!auth) {
      setUsuario({ email: emailLogin });
      return;
    }
    try {
      const res = await signInWithEmailAndPassword(auth, emailLogin, senhaLogin);
      localStorage.setItem('nossobolso_ultimo_email', emailLogin);
      setUsuario(res.user);
    } catch (err) {
      try {
        const resReg = await createUserWithEmailAndPassword(auth, emailLogin, senhaLogin);
        localStorage.setItem('nossobolso_ultimo_email', emailLogin);
        setUsuario(resReg.user);
      } catch (err2) {
        setErroAuth('Erro de login ou senha incorreta.');
      }
    }
  };

  const handleEnviarRecuperacaoSenha = async (e) => {
    e.preventDefault();
    setErroAuth('');
    setMensagemSucessoAuth('');
    if (!emailLogin) {
      setErroAuth('Digite seu e-mail.');
      return;
    }
    try {
      if (auth) await sendPasswordResetEmail(auth, emailLogin);
      setMensagemSucessoAuth(`E-mail de recuperação enviado para ${emailLogin}!`);
    } catch (err) {
      setErroAuth('Não foi possível enviar o e-mail.');
    }
  };

  const handleLoginBiometria = async () => {
    setErroAuth('');
    const emailSalvo = localStorage.getItem('nossobolso_ultimo_email');
    if (!emailSalvo) {
      setErroAuth('Faça o primeiro login com e-mail e senha.');
      return;
    }
    setUsuario({ email: emailSalvo });
  };

  const handleAlterarSenhaLogado = async (e) => {
    e.preventDefault();
    if (!novaSenhaConfig || novaSenhaConfig.length < 6) {
      alert("Mínimo 6 caracteres.");
      return;
    }
    if (auth && auth.currentUser) {
      try {
        await updatePassword(auth.currentUser, novaSenhaConfig);
        alert("Senha alterada com sucesso!");
        setNovaSenhaConfig('');
      } catch (err) {
        alert("Faça o re-login para alterar a senha.");
      }
    }
  };

  const handleLogout = async () => {
    if (auth) await signOut(auth);
    setUsuario(null);
  };

  const transacoesDoMes = useMemo(() => {
    return transacoes.filter(t => {
      if (!pertenceAoMesCompetencia(t, mesFiltro)) return false;
      const catTransacao = normalizarNomeCategoria(t.categoria || 'Outros');
      if (filtroCategoriaLancamentos !== 'todas' && catTransacao !== normalizarNomeCategoria(filtroCategoriaLancamentos)) return false;
      return true;
    });
  }, [transacoes, mesFiltro, filtroCategoriaLancamentos]);

  const ocorrenciaPorId = useMemo(() => {
    const mapa = {};
    const totalPorChave = {};

    transacoesDoMes.forEach(t => {
      const chave = `${t.pagador || ''}|${normalizarDescricaoBase(t.descricao)}`;
      totalPorChave[chave] = (totalPorChave[chave] || 0) + 1;
    });

    const contadorDecrescente = { ...totalPorChave };

    transacoesDoMes.forEach(t => {
      const chave = `${t.pagador || ''}|${normalizarDescricaoBase(t.descricao)}`;
      const total = totalPorChave[chave] || 0;
      if (total > 1) {
        mapa[t.id] = {
          ordem: contadorDecrescente[chave],
          total
        };
        contadorDecrescente[chave] -= 1;
      }
    });

    return mapa;
  }, [transacoesDoMes]);

  const transacoesDoMesFiltradasPorPessoa = useMemo(() => {
    return transacoesDoMes.filter(t => {
      if (filtroPessoaLancamentos === 'meus') {
        if (t.pagador !== perfilLogadoKey) return false;
      } else if (filtroPessoaLancamentos === 'outro') {
        const outroPerfil = perfilLogadoKey === 'pequeno' ? 'pequena' : 'pequeno';
        if (t.pagador !== outroPerfil) return false;
      }
      return true;
    });
  }, [transacoesDoMes, filtroPessoaLancamentos, perfilLogadoKey]);

  const contasFixasDoMes = useMemo(() => {
    return transacoes.filter(t => {
      if (!pertenceAoMesCompetencia(t, mesFiltro) || !t.eFixoRecorrente) return false;
      if (filtroPessoa !== 'todos' && t.pagador !== filtroPessoa && t.tipoDivisao !== '50/50') return false;
      return true;
    });
  }, [transacoes, mesFiltro, filtroPessoa]);

  const totalContasFixasMes = useMemo(() => {
    return contasFixasDoMes.reduce((acc, t) => acc + arredondar2(t.valor), 0);
  }, [contasFixasDoMes]);

  const contasProximasVencimento = useMemo(() => {
    const hoje = new Date();
    const diaAtual = hoje.getDate();
    const mesAtualStr = obterMesAtualISO();

    if (mesFiltro !== mesAtualStr) return [];

    return transacoesDoMes.filter(t => {
      if (t.diaVencimento === null || t.diaVencimento === undefined || t.diaVencimento === '') return false;
      
      if (filtroPessoa !== 'todos' && t.pagador !== filtroPessoa && t.tipoDivisao !== '50/50') {
        return false;
      }

      const diaVenc = Number(t.diaVencimento);
      const diasRestantes = diaVenc - diaAtual;
      return diasRestantes >= 0 && diasRestantes <= 5;
    });
  }, [transacoesDoMes, mesFiltro, filtroPessoa]);

  const lancamentosCaixinhaViagem = useMemo(() => {
    return transacoes.filter(t => {
      const catItem = normalizarNomeCategoria(t.categoria || 'Outros');
      if (!catItem.includes('Férias / 13º')) return false;
      if (filtroPessoa !== 'todos' && t.pagador !== filtroPessoa) return false;
      return true;
    });
  }, [transacoes, filtroPessoa]);

  const transacoesDoAno = useMemo(() => {
    return transacoes.filter(t => {
      const anoTransacao = t.mesCompetencia ? String(t.mesCompetencia).split('-')[0] : (t.data ? String(t.data).split('-')[0] : '');
      if (anoTransacao !== anoFiltro) return false;
      return true;
    });
  }, [transacoes, anoFiltro]);

  const transacoesDashboardAtivas = modoVisualizacaoDashboard === 'mes' ? transacoesDoMes : transacoesDoAno;

  const calculos = useMemo(() => {
    let gastosPequenoSalario = 0;
    let gastosPequenaSalario = 0;
    let gastosPequenoVA = 0;
    let gastosPequenaVA = 0;
    let gastosConsolidadosPequeno = 0;
    let gastosConsolidadosPequena = 0;
    let totalAutofinanciamentoMes = 0;
    let caixinhaViagens = 0;
    let totalAlimentacaoSalario = 0;
    
    let totalInvestidoMes = 0;
    let investidoPequeno = 0;
    let investidoPequena = 0;
    let totalRendaExtraMes = 0;
    let rendaExtraPequeno = 0;
    let rendaExtraPequena = 0;
    
    let totalPagoPeloPequenoEm50_50 = 0;
    let totalPagoPelaPequenaEm50_50 = 0;

    let reembolsoIntegralPequenoRecebe = 0; 
    let reembolsoIntegralPequenaRecebe = 0; 

    let gastosPorCategoria = {};
    let gastosSalarioPorCategoriaPequeno = {};
    let gastosSalarioPorCategoriaPequena = {};

    let gastosPrevisaoPorCategoriaPequeno = {};
    let gastosPrevisaoPorCategoriaPequena = {};

    lancamentosCaixinhaViagem.forEach(t => {
      if (t.eReceita) {
        caixinhaViagens = arredondar2(caixinhaViagens + arredondar2(t.valor));
      }
    });

    transacoesDoMes.forEach(t => {
      if (t.eReceita) return;
      const valor = arredondar2(t.valor);
      
      if (t.tipoDivisao === '50/50') {
        if (t.pagador === 'pequeno') {
          totalPagoPeloPequenoEm50_50 += valor;
        } else if (t.pagador === 'pequena') {
          totalPagoPelaPequenaEm50_50 += valor;
        }
      } else if (t.tipoDivisao === 'reembolso_integral') {
        if (t.pagador === 'pequeno') {
          reembolsoIntegralPequenoRecebe += valor;
        } else if (t.pagador === 'pequena') {
          reembolsoIntegralPequenaRecebe += valor;
        }
      }
    });

    transacoesDashboardAtivas.forEach(t => {
      if (t.eReceita) return;
      const valorOriginal = arredondar2(t.valor);
      const cat = normalizarNomeCategoria(t.categoria || 'Outros');
      const isVA = t.meioPagamento === 'va' || eCategoriaVA(cat);

      if (t.eAutofinanciamento || cat.includes('Autofinanciamento')) {
        totalAutofinanciamentoMes += valorOriginal;
      }

      if (cat.toLowerCase().includes('investimento') || cat.toLowerCase().includes('aporte')) {
        totalInvestidoMes += valorOriginal;
        if (t.pagador === 'pequeno') investidoPequeno += valorOriginal;
        if (t.pagador === 'pequena') investidoPequena += valorOriginal;
      }

      if (cat.toLowerCase().includes('renda extra') || cat.toLowerCase().includes('serviços')) {
        totalRendaExtraMes += valorOriginal;
        if (t.pagador === 'pequeno') rendaExtraPequeno += valorOriginal;
        if (t.pagador === 'pequena') rendaExtraPequena += valorOriginal;
      }

      let pesoPequeno = 0;
      let pesoPequena = 0;

      if (t.tipoDivisao === '50/50') {
        pesoPequeno = arredondar2(valorOriginal / 2);
        pesoPequena = arredondar2(valorOriginal / 2);
      } else if (t.tipoDivisao === 'reembolso_integral') {
        if (t.pagador === 'pequeno') {
          pesoPequena = valorOriginal; 
        } else {
          pesoPequeno = valorOriginal; 
        }
      } else {
        if (t.pagador === 'pequeno') pesoPequeno = valorOriginal;
        if (t.pagador === 'pequena') pesoPequena = valorOriginal;
      }

      if (!eCategoriaPrevisaoOculta(cat)) {
        if (pesoPequeno > 0) {
          gastosPrevisaoPorCategoriaPequeno[cat] = arredondar2((gastosPrevisaoPorCategoriaPequeno[cat] || 0) + pesoPequeno);
        }
        if (pesoPequena > 0) {
          gastosPrevisaoPorCategoriaPequena[cat] = arredondar2((gastosPrevisaoPorCategoriaPequena[cat] || 0) + pesoPequena);
        }
      }

      if (isVA) {
        gastosPequenoVA = arredondar2(gastosPequenoVA + pesoPequeno);
        gastosPequenaVA = arredondar2(gastosPequenaVA + pesoPequena);
      } else {
        gastosPequenoSalario = arredondar2(gastosPequenoSalario + pesoPequeno);
        gastosPequenaSalario = arredondar2(gastosPequenaSalario + pesoPequena);

        gastosConsolidadosPequeno = arredondar2(gastosConsolidadosPequeno + pesoPequeno);
        gastosConsolidadosPequena = arredondar2(gastosConsolidadosPequena + pesoPequena);

        if (pesoPequeno > 0) {
          gastosSalarioPorCategoriaPequeno[cat] = arredondar2((gastosSalarioPorCategoriaPequeno[cat] || 0) + pesoPequeno);
        }
        if (pesoPequena > 0) {
          gastosSalarioPorCategoriaPequena[cat] = arredondar2((gastosSalarioPorCategoriaPequena[cat] || 0) + pesoPequena);
        }

        let valorParaGraficoEstatisticas = 0;
        if (filtroPessoa === 'pequeno') {
          valorParaGraficoEstatisticas = pesoPequeno;
        } else if (filtroPessoa === 'pequena') {
          valorParaGraficoEstatisticas = pesoPequena;
        } else {
          valorParaGraficoEstatisticas = arredondar2(pesoPequeno + pesoPequena);
        }

        if (valorParaGraficoEstatisticas > 0) {
          gastosPorCategoria[cat] = arredondar2((gastosPorCategoria[cat] || 0) + valorParaGraficoEstatisticas);
        }

        if (
          cat.toLowerCase().includes('mercado') || 
          cat.toLowerCase().includes('alimentação') || 
          cat.toLowerCase().includes('delivery')
        ) {
          totalAlimentacaoSalario += valorParaGraficoEstatisticas;
        }
      }
    });

    const salarioPequeno = Number(parseMoedaInput(perfis.pequeno.salario)) || 0;
    const salarioPequena = Number(parseMoedaInput(perfis.pequena.salario)) || 0;
    const vaBasePequeno = Number(parseMoedaInput(perfis.pequeno.va)) || 0;
    const vaBasePequena = Number(parseMoedaInput(perfis.pequena.va)) || 0;
    const metaPequeno = Number(parseMoedaInput(perfis.pequeno.metaInvestimento)) || 0;
    const metaPequena = Number(parseMoedaInput(perfis.pequena.metaInvestimento)) || 0;

    const fatorMultiplicador = modoVisualizacaoDashboard === 'ano' ? 12 : 1;

    const vaDisponivelPequeno = arredondar2((vaBasePequeno * fatorMultiplicador) - gastosPequenoVA);
    const vaDisponivelPequena = arredondar2((vaBasePequena * fatorMultiplicador) - gastosPequenaVA);
    const vaBaseCasal = arredondar2((vaBasePequeno + vaBasePequena) * fatorMultiplicador);
    const vaGastoCasal = arredondar2(gastosPequenoVA + gastosPequenaVA);
    const vaDisponivelCasal = arredondar2(vaBaseCasal - vaGastoCasal);

    const previsoesPequeno = modoVisualizacaoDashboard === 'mes'
      ? obterPrevisoesEfetivasMes(mesFiltro, 'pequeno')
      : sanitizarMapaLimites(limitesOrcamento?.pequeno);
    const previsoesPequena = modoVisualizacaoDashboard === 'mes'
      ? obterPrevisoesEfetivasMes(mesFiltro, 'pequena')
      : sanitizarMapaLimites(limitesOrcamento?.pequena);

    const liberadasMesPequeno = modoVisualizacaoDashboard === 'mes' ? (sobrasLiberadas?.[mesFiltro]?.pequeno || {}) : {};
    const liberadasMesPequena = modoVisualizacaoDashboard === 'mes' ? (sobrasLiberadas?.[mesFiltro]?.pequena || {}) : {};

    const calcularDescontoComPrevisoes = (totalSalarioGasto, gastosPorCatPrevisao, previsoesPessoa, liberadasPessoa) => {
      let reservaRestantePrevisoes = 0;
      const categoriasPrevistas = Object.keys(previsoesPessoa || {})
        .filter((cat) => !eCategoriaPrevisaoOculta(cat))
        .sort(ordenarAlfabeticoPt);

      categoriasPrevistas.forEach((cat) => {
        const previsaoMensalCat = arredondar2(Number(previsoesPessoa[cat]) || 0);
        if (previsaoMensalCat <= 0) return;

        const gastoRealCat = arredondar2(gastosPorCatPrevisao[cat] || 0);
        const sobraLiberada = Boolean(liberadasPessoa?.[cat]);
        const previsaoPeriodoCat = arredondar2(previsaoMensalCat * fatorMultiplicador);

        if (!sobraLiberada && previsaoPeriodoCat > gastoRealCat) {
          reservaRestantePrevisoes = arredondar2(
            reservaRestantePrevisoes + (previsaoPeriodoCat - gastoRealCat)
          );
        }
      });

      return arredondar2(totalSalarioGasto + reservaRestantePrevisoes);
    };

    const comprometidoSalarioPequeno = calcularDescontoComPrevisoes(
      gastosPequenoSalario,
      gastosPrevisaoPorCategoriaPequeno,
      previsoesPequeno,
      liberadasMesPequeno
    );
    const comprometidoSalarioPequena = calcularDescontoComPrevisoes(
      gastosPequenaSalario,
      gastosPrevisaoPorCategoriaPequena,
      previsoesPequena,
      liberadasMesPequena
    );

    const orcamentoLivrePequeno = arredondar2((salarioPequeno * fatorMultiplicador) - (metaPequeno * fatorMultiplicador) - comprometidoSalarioPequeno);
    const orcamentoLivrePequena = arredondar2((salarioPequena * fatorMultiplicador) - (metaPequena * fatorMultiplicador) - comprometidoSalarioPequena);

    let gastosSalarioTotais = 0;
    if (filtroPessoa === 'pequeno') gastosSalarioTotais = gastosPequenoSalario;
    else if (filtroPessoa === 'pequena') gastosSalarioTotais = gastosPequenaSalario;
    else gastosSalarioTotais = arredondar2(gastosPequenoSalario + gastosPequenaSalario);

    const totalGasto5050Mes = arredondar2(totalPagoPeloPequenoEm50_50 + totalPagoPelaPequenaEm50_50);
    const parteIdealCadaUm = arredondar2(totalGasto5050Mes / 2);
    
    const saldoLiquido5050Pequeno = arredondar2(totalPagoPeloPequenoEm50_50 - parteIdealCadaUm);
    const saldoLiquidoPequeno = arredondar2(
      saldoLiquido5050Pequeno + reembolsoIntegralPequenoRecebe - reembolsoIntegralPequenaRecebe
    );

    const totalCasalConsolidado = arredondar2(gastosConsolidadosPequeno + gastosConsolidadosPequena);
    const percPequenoCasal = totalCasalConsolidado > 0 ? (gastosConsolidadosPequeno / totalCasalConsolidado) * 100 : 0;
    const percPequenaCasal = totalCasalConsolidado > 0 ? (gastosConsolidadosPequena / totalCasalConsolidado) * 100 : 0;

    return {
      gastosSalarioTotais: arredondar2(gastosSalarioTotais),
      gastosPequenoSalario: arredondar2(gastosPequenoSalario),
      gastosPequenaSalario: arredondar2(gastosPequenaSalario),
      gastosPequenoVA: arredondar2(gastosPequenoVA),
      gastosPequenaVA: arredondar2(gastosPequenaVA),
      vaBasePequeno: arredondar2(vaBasePequeno * fatorMultiplicador),
      vaBasePequena: arredondar2(vaBasePequena * fatorMultiplicador),
      vaDisponivelPequeno,
      vaDisponivelPequena,
      vaBaseCasal,
      vaGastoCasal,
      vaDisponivelCasal,
      gastosConsolidadosPequeno: arredondar2(gastosConsolidadosPequeno),
      gastosConsolidadosPequena: arredondar2(gastosConsolidadosPequena),
      totalCasalConsolidado,
      percPequenoCasal,
      percPequenaCasal,
      comprometidoSalarioPequeno,
      comprometidoSalarioPequena,
      totalAutofinanciamentoMes: arredondar2(totalAutofinanciamentoMes),
      caixinhaViagens: arredondar2(caixinhaViagens),
      orcamentoLivrePequeno,
      orcamentoLivrePequena,
      totalAlimentacaoConsolidado: arredondar2(totalAlimentacaoSalario),
      totalInvestidoMes: arredondar2(totalInvestidoMes),
      investidoPequeno: arredondar2(investidoPequeno),
      investidoPequena: arredondar2(investidoPequena),
      totalRendaExtraMes: arredondar2(totalRendaExtraMes),
      rendaExtraPequeno: arredondar2(rendaExtraPequeno),
      rendaExtraPequena: arredondar2(rendaExtraPequena),
      gastosPorCategoria,
      gastosPrevisaoPorCategoriaPequeno,
      gastosPrevisaoPorCategoriaPequena,
      gastosSalarioPorCategoriaPequeno,
      gastosSalarioPorCategoriaPequena,
      totalPagoPeloPequenoEm50_50: arredondar2(totalPagoPeloPequenoEm50_50),
      totalPagoPelaPequenaEm50_50: arredondar2(totalPagoPelaPequenaEm50_50),
      totalGasto5050Mes,
      reembolsoIntegralPequenoRecebe: arredondar2(reembolsoIntegralPequenoRecebe),
      reembolsoIntegralPequenaRecebe: arredondar2(reembolsoIntegralPequenaRecebe),
      saldoLiquidoPequeno
    };
  }, [transacoes, lancamentosCaixinhaViagem, transacoesDoMes, transacoesDashboardAtivas, perfis, limitesOrcamento, previsoesPorMes, sobrasLiberadas, mesFiltro, filtroPessoa, modoVisualizacaoDashboard]);

  const dadosRelatorio = useMemo(() => {
    const mesAnterior = obterMesAnteriorISO(mesFiltro);
    const vaBasePequenoMensal = arredondar2(Number(parseMoedaInput(perfis.pequeno.va)) || 0);
    const vaBasePequenaMensal = arredondar2(Number(parseMoedaInput(perfis.pequena.va)) || 0);

    const resumirCompetencia = (competenciaAlvo) => {
      const lista = transacoes.filter(t => pertenceAoMesCompetencia(t, competenciaAlvo) && !t.eReceita);

      let totalPequeno = 0;
      let totalPequena = 0;
      let totalSalario = 0;
      let totalVA = 0;
      let vaGastoPequeno = 0;
      let vaGastoPequena = 0;
      let totalAportes = 0;
      let total5050 = 0;
      let totalIndividual = 0;
      let totalReembolso = 0;
      const porCategoriaFiltrado = {};

      lista.forEach(t => {
        const valor = arredondar2(t.valor);
        const cat = normalizarNomeCategoria(t.categoria || 'Outros');
        const isVA = t.meioPagamento === 'va' || eCategoriaVA(cat);
        const isAporte = cat.toLowerCase().includes('investimento') || cat.toLowerCase().includes('aporte');

        if (isAporte) {
          totalAportes = arredondar2(totalAportes + valor);
        }

        let pesoPequeno = 0;
        let pesoPequena = 0;

        if (t.tipoDivisao === '50/50') {
          pesoPequeno = arredondar2(valor / 2);
          pesoPequena = arredondar2(valor / 2);
          total5050 = arredondar2(total5050 + valor);
        } else if (t.tipoDivisao === 'reembolso_integral') {
          totalReembolso = arredondar2(totalReembolso + valor);
          if (t.pagador === 'pequeno') {
            pesoPequena = valor;
          } else {
            pesoPequeno = valor;
          }
        } else {
          totalIndividual = arredondar2(totalIndividual + valor);
          if (t.pagador === 'pequeno') pesoPequeno = valor;
          if (t.pagador === 'pequena') pesoPequena = valor;
        }

        if (isVA) {
          totalVA = arredondar2(totalVA + valor);
          vaGastoPequeno = arredondar2(vaGastoPequeno + pesoPequeno);
          vaGastoPequena = arredondar2(vaGastoPequena + pesoPequena);
        } else {
          totalSalario = arredondar2(totalSalario + valor);
        }

        totalPequeno = arredondar2(totalPequeno + pesoPequeno);
        totalPequena = arredondar2(totalPequena + pesoPequena);

        const valorFiltro = filtroPessoa === 'pequeno'
          ? pesoPequeno
          : filtroPessoa === 'pequena'
            ? pesoPequena
            : arredondar2(pesoPequeno + pesoPequena);

        if (valorFiltro > 0) {
          porCategoriaFiltrado[cat] = arredondar2((porCategoriaFiltrado[cat] || 0) + valorFiltro);
        }
      });

      const totalCasal = arredondar2(totalPequeno + totalPequena);
      const totalEscopo = filtroPessoa === 'pequeno'
        ? totalPequeno
        : filtroPessoa === 'pequena'
          ? totalPequena
          : totalCasal;

      return {
        totalPequeno,
        totalPequena,
        totalCasal,
        totalEscopo,
        totalSalario,
        totalVA,
        vaGastoPequeno,
        vaGastoPequena,
        vaSaldoPequeno: arredondar2(vaBasePequenoMensal - vaGastoPequeno),
        vaSaldoPequena: arredondar2(vaBasePequenaMensal - vaGastoPequena),
        totalAportes,
        total5050,
        totalIndividual,
        totalReembolso,
        porCategoriaFiltrado
      };
    };

    const atual = resumirCompetencia(mesFiltro);
    const anterior = resumirCompetencia(mesAnterior);

    const percPequeno = atual.totalCasal > 0 ? (atual.totalPequeno / atual.totalCasal) * 100 : 0;
    const percPequena = atual.totalCasal > 0 ? (atual.totalPequena / atual.totalCasal) * 100 : 0;

    const variacaoValor = arredondar2(atual.totalEscopo - anterior.totalEscopo);
    const variacaoPercentual = anterior.totalEscopo > 0
      ? ((atual.totalEscopo - anterior.totalEscopo) / anterior.totalEscopo) * 100
      : null;

    const rankingCategorias = Object.entries(atual.porCategoriaFiltrado)
      .map(([cat, valor]) => ({
        cat,
        valor,
        perc: atual.totalEscopo > 0 ? (valor / atual.totalEscopo) * 100 : 0
      }))
      .sort((a, b) => b.valor - a.valor);

    return {
      mesAnterior,
      totalPequeno: atual.totalPequeno,
      totalPequena: atual.totalPequena,
      totalCasal: atual.totalCasal,
      percPequeno,
      percPequena,
      totalEscopoAtual: atual.totalEscopo,
      totalEscopoAnterior: anterior.totalEscopo,
      variacaoValor,
      variacaoPercentual,
      totalSalarioPeriodo: atual.totalSalario,
      totalVAPeriodo: atual.totalVA,
      vaBasePequenoMensal,
      vaBasePequenaMensal,
      vaGastoPequeno: atual.vaGastoPequeno,
      vaGastoPequena: atual.vaGastoPequena,
      vaSaldoPequeno: atual.vaSaldoPequeno,
      vaSaldoPequena: atual.vaSaldoPequena,
      vaBaseCasalMensal: arredondar2(vaBasePequenoMensal + vaBasePequenaMensal),
      vaSaldoCasal: arredondar2(atual.vaSaldoPequeno + atual.vaSaldoPequena),
      totalAportesPeriodo: atual.totalAportes,
      total5050Periodo: atual.total5050,
      totalIndividualPeriodo: atual.totalIndividual,
      totalReembolsoPeriodo: atual.totalReembolso,
      rankingCategorias
    };
  }, [transacoes, mesFiltro, filtroPessoa, perfis]);

  const previsoesExibidasDashboard = useMemo(() => {
    const prevPequeno = modoVisualizacaoDashboard === 'mes'
      ? obterPrevisoesEfetivasMes(mesFiltro, 'pequeno')
      : sanitizarMapaLimites(limitesOrcamento?.pequeno);
    const prevPequena = modoVisualizacaoDashboard === 'mes'
      ? obterPrevisoesEfetivasMes(mesFiltro, 'pequena')
      : sanitizarMapaLimites(limitesOrcamento?.pequena);

    const overridePequenoMes = modoVisualizacaoDashboard === 'mes'
      ? sanitizarMapaLimites(previsoesPorMes?.[mesFiltro]?.pequeno)
      : {};
    const overridePequenaMes = modoVisualizacaoDashboard === 'mes'
      ? sanitizarMapaLimites(previsoesPorMes?.[mesFiltro]?.pequena)
      : {};

    const libPequeno = sobrasLiberadas?.[mesFiltro]?.pequeno || {};
    const libPequena = sobrasLiberadas?.[mesFiltro]?.pequena || {};
    const fator = modoVisualizacaoDashboard === 'ano' ? 12 : 1;

    if (filtroPessoa === 'pequeno') {
      return Object.entries(prevPequeno)
        .filter(([cat, val]) => !eCategoriaPrevisaoOculta(cat) && Number(val) > 0)
        .sort(([catA], [catB]) => ordenarAlfabeticoPt(catA, catB))
        .map(([cat, val]) => {
          const limiteMensal = arredondar2(Number(val));
          const limite = arredondar2(limiteMensal * fator);
          const gastoAtual = arredondar2(calculos.gastosPrevisaoPorCategoriaPequeno[cat] || 0);
          const sobraDisponivel = arredondar2(Math.max(0, limiteMensal - gastoAtual));
          const liberada = Boolean(libPequeno[cat]);
          const temOverrideMes = overridePequenoMes[cat] !== undefined;

          return {
            cat,
            limiteMensal,
            limite,
            gastoAtual,
            sobraDisponivel,
            liberada,
            temOverrideMes,
            perfilKey: 'pequeno',
            detalhePessoa: 'Pequeno'
          };
        });
    }

    if (filtroPessoa === 'pequena') {
      return Object.entries(prevPequena)
        .filter(([cat, val]) => !eCategoriaPrevisaoOculta(cat) && Number(val) > 0)
        .sort(([catA], [catB]) => ordenarAlfabeticoPt(catA, catB))
        .map(([cat, val]) => {
          const limiteMensal = arredondar2(Number(val));
          const limite = arredondar2(limiteMensal * fator);
          const gastoAtual = arredondar2(calculos.gastosPrevisaoPorCategoriaPequena[cat] || 0);
          const sobraDisponivel = arredondar2(Math.max(0, limiteMensal - gastoAtual));
          const liberada = Boolean(libPequena[cat]);
          const temOverrideMes = overridePequenaMes[cat] !== undefined;

          return {
            cat,
            limiteMensal,
            limite,
            gastoAtual,
            sobraDisponivel,
            liberada,
            temOverrideMes,
            perfilKey: 'pequena',
            detalhePessoa: 'Pequena'
          };
        });
    }

    const todasCats = Array.from(new Set([...Object.keys(prevPequeno), ...Object.keys(prevPequena)]))
      .filter((cat) => !eCategoriaPrevisaoOculta(cat))
      .sort(ordenarAlfabeticoPt);

    return todasCats
      .map((cat) => {
        const limPequenoMensal = arredondar2(Number(prevPequeno[cat]) || 0);
        const limPequenaMensal = arredondar2(Number(prevPequena[cat]) || 0);
        const limiteMensalSoma = arredondar2(limPequenoMensal + limPequenaMensal);
        const limiteSoma = arredondar2(limiteMensalSoma * fator);
        const gastoPequenoCat = arredondar2(calculos.gastosPrevisaoPorCategoriaPequeno[cat] || 0);
        const gastoPequenaCat = arredondar2(calculos.gastosPrevisaoPorCategoriaPequena[cat] || 0);
        const gastoSoma = arredondar2(gastoPequenoCat + gastoPequenaCat);

        const sobraPequeno = libPequeno[cat] ? 0 : arredondar2(Math.max(0, limPequenoMensal - gastoPequenoCat));
        const sobraPequena = libPequena[cat] ? 0 : arredondar2(Math.max(0, limPequenaMensal - gastoPequenaCat));
        const sobraSoma = arredondar2(sobraPequeno + sobraPequena);

        const todosLiberaram =
          (limPequenoMensal <= 0 || Boolean(libPequeno[cat])) &&
          (limPequenaMensal <= 0 || Boolean(libPequena[cat]));

        const temOverrideMes =
          overridePequenoMes[cat] !== undefined || overridePequenaMes[cat] !== undefined;

        const quemTem = [];
        if (limPequenoMensal > 0) quemTem.push('Pequeno');
        if (limPequenaMensal > 0) quemTem.push('Pequena');

        return {
          cat,
          limiteMensal: limiteMensalSoma,
          limite: limiteSoma,
          gastoAtual: gastoSoma,
          sobraDisponivel: sobraSoma,
          liberada: todosLiberaram,
          temOverrideMes,
          perfilKey: null,
          detalhePessoa: quemTem.join(' + ')
        };
      })
      .filter((item) => item.limite > 0);
  }, [limitesOrcamento, previsoesPorMes, sobrasLiberadas, mesFiltro, filtroPessoa, calculos, modoVisualizacaoDashboard]);

  const resumoPrevisoesDashboard = useMemo(() => {
    const total = previsoesExibidasDashboard.length;
    const dentro = previsoesExibidasDashboard.filter((item) => item.limite > 0 && (item.gastoAtual / item.limite) < 1).length;
    const sobraTotal = arredondar2(
      previsoesExibidasDashboard.reduce((acc, item) => acc + (item.liberada ? 0 : item.sobraDisponivel), 0)
    );
    return { total, dentro, sobraTotal };
  }, [previsoesExibidasDashboard]);

  const ajustesMesSelecionadoLista = useMemo(() => {
    const mapaMes = previsoesPorMes?.[mesFiltro];
    if (!mapaMes || typeof mapaMes !== 'object') return [];

    const itens = [];
    ['pequeno', 'pequena'].forEach((pKey) => {
      const entries = Object.entries(sanitizarMapaLimites(mapaMes[pKey]))
        .sort(([catA], [catB]) => ordenarAlfabeticoPt(catA, catB));

      entries.forEach(([cat, valorMes]) => {
        const valorPadrao = arredondar2(Number(limitesOrcamento?.[pKey]?.[cat]) || 0);
        itens.push({
          perfilKey: pKey,
          nomePerfil: pKey === 'pequeno' ? 'Pequeno' : 'Pequena',
          cat,
          valorMes: arredondar2(valorMes),
          valorPadrao
        });
      });
    });

    return itens;
  }, [previsoesPorMes, mesFiltro, limitesOrcamento]);

  const handleSalvarTransacao = async (e) => {
    e.preventDefault();
    if (!form.pagador) {
      alert("Por favor, selecione quem pagou a despesa.");
      return;
    }
    if (!form.categoria) {
      alert("Por favor, selecione a categoria do gasto.");
      return;
    }

    const categoriaFinal = normalizarNomeCategoria(form.categoria);
    const valorNumerico = arredondar2(parseFloat(parseMoedaInput(form.valor)));
    if (!form.descricao || isNaN(valorNumerico)) return;

    const dataAnotacaoFinal = form.dataAnotacao || obterDataHojeISO();
    const observacaoLimpa = form.observacao ? form.observacao.trim() : '';
    const competenciaAlvo = form.mesCompetencia || mesFiltro;

    if (editandoTransacao) {
      let atualizarProximos = false;
      if (editandoTransacao.grupoId || editandoTransacao.parcelas > 1 || editandoTransacao.eFixoRecorrente) {
        atualizarProximos = window.confirm(
          "Deseja aplicar esta alteração a este lançamento e a TODOS os próximos meses futuros desta despesa?"
        );
      }

      const dadosAtualizados = {
        descricao: form.descricao,
        observacao: observacaoLimpa,
        data: dataAnotacaoFinal,
        valor: valorNumerico,
        categoria: categoriaFinal,
        pagador: form.pagador,
        tipoDivisao: form.tipoDivisao,
        meioPagamento: form.meioPagamento,
        diaVencimento: form.diaVencimento ? Number(form.diaVencimento) : null
      };

      if (atualizarProximos && editandoTransacao.grupoId) {
        const idGrupo = editandoTransacao.grupoId;
        const parcelaRef = editandoTransacao.parcelaAtual || 1;

        setTransacoes(prev => prev.map(t => {
          if (t.grupoId === idGrupo && (t.parcelaAtual >= parcelaRef || !t.parcelaAtual)) {
            if (db && usuario) {
              updateDoc(doc(db, "transacoes", t.id), {
                ...dadosAtualizados,
                descricao: t.eFixoRecorrente ? form.descricao : (t.parcelas > 1 ? `${form.descricao} (${t.parcelaAtual}/${t.parcelas})` : form.descricao)
              }).catch(err => console.error(err));
            }
            return {
              ...t,
              ...dadosAtualizados,
              descricao: t.eFixoRecorrente ? form.descricao : (t.parcelas > 1 ? `${form.descricao} (${t.parcelaAtual}/${t.parcelas})` : form.descricao)
            };
          }
          return t;
        }));
      } else {
        if (db && usuario) {
          try {
            await updateDoc(doc(db, "transacoes", editandoTransacao.id), {
              ...dadosAtualizados,
              mesCompetencia: competenciaAlvo
            });
          } catch (err) {
            console.error("Erro ao atualizar no Firestore", err);
            alert("Erro ao atualizar lançamento na nuvem: " + err.message);
          }
        }
        setTransacoes(prev => prev.map(t => t.id === editandoTransacao.id ? { ...t, ...dadosAtualizados, mesCompetencia: competenciaAlvo } : t));
      }

      setEditandoTransacao(null);
    } else {
      const isFixo = form.eFixoRecorrente;
      const isParcelado = form.eParcelado;

      const numRepeticoes = isFixo ? 12 : (isParcelado ? Math.max(1, parseInt(form.parcelas) || 1) : 1);

      const valorPorMes = form.modoValor === 'fixo' || isFixo || !isParcelado
        ? valorNumerico 
        : arredondar2(valorNumerico / numRepeticoes);

      const [anoBase, mesBase] = competenciaAlvo.split('-').map(Number);
      const novasTransacoes = [];
      const grupoId = `grupo-${Date.now()}`;

      for (let i = 0; i < numRepeticoes; i++) {
        let dataParcela = new Date(anoBase, mesBase - 1 + i, 5);
        let strAno = dataParcela.getFullYear();
        let strMes = String(dataParcela.getMonth() + 1).padStart(2, '0');
        let competenciaParcela = `${strAno}-${strMes}`;
        
        const isAutofin = categoriaFinal === 'Autofinanciamento (Devolução)';
        const descricaoFinal = isParcelado && numRepeticoes > 1
          ? `${form.descricao} (${i + 1}/${numRepeticoes})` 
          : form.descricao;

        const novaT = {
          data: dataAnotacaoFinal,
          mesCompetencia: competenciaParcela,
          descricao: descricaoFinal,
          observacao: observacaoLimpa,
          valor: valorPorMes,
          categoria: categoriaFinal,
          pagador: form.pagador,
          tipoDivisao: form.tipoDivisao,
          meioPagamento: form.meioPagamento,
          diaVencimento: form.diaVencimento ? Number(form.diaVencimento) : null,
          parcelas: isParcelado ? numRepeticoes : 1,
          parcelaAtual: isParcelado ? i + 1 : 1,
          eFixoRecorrente: isFixo,
          grupoId: numRepeticoes > 1 || isFixo || isAutofin ? grupoId : null,
          eAutofinanciamento: isAutofin,
          eReceita: form.eReceita
        };

        if (db && usuario) {
          try {
            const docRef = await addDoc(collection(db, "transacoes"), novaT);
            novasTransacoes.push({ id: docRef.id, ...novaT });
          } catch (err) {
            console.error("Erro ao salvar no Firestore", err);
            alert("Falha ao salvar na nuvem. O lançamento foi salvo localmente. Detalhe: " + err.message);
            novasTransacoes.push({ id: `${Date.now()}-${i}`, ...novaT });
          }
        } else {
          novasTransacoes.push({ id: `${Date.now()}-${i}`, ...novaT });
        }
      }

      setTransacoes(prev => [...novasTransacoes, ...prev]);
    }

    setMesFiltro(competenciaAlvo);
    if (filtroPessoaLancamentos === 'meus' && form.pagador !== perfilLogadoKey) {
      setFiltroPessoaLancamentos('todos');
    } else if (filtroPessoaLancamentos === 'outro' && form.pagador === perfilLogadoKey) {
      setFiltroPessoaLancamentos('todos');
    }

    setForm({
      descricao: '',
      observacao: '',
      dataAnotacao: obterDataHojeISO(),
      valor: '',
      modoValor: 'fixo',
      categoria: '',
      pagador: perfilLogadoKey,
      tipoDivisao: 'individual',
      meioPagamento: 'salario',
      eFixoRecorrente: false,
      eParcelado: false,
      parcelas: 2,
      diaVencimento: '',
      eAutofinanciamento: false,
      eReceita: false,
      mesCompetencia: competenciaAlvo
    });
  };

  const iniciarEdicaoTransacao = (t) => {
    setEditandoTransacao(t);
    const descLimpa = t.eFixoRecorrente ? t.descricao : t.descricao.replace(/\s*\(\d+\/\d+\)$/, '');
    const temOpcaoAvancada = Boolean(
      t.observacao || t.diaVencimento || t.eFixoRecorrente || (t.parcelas && t.parcelas > 1) || t.meioPagamento === 'va'
    );
    if (temOpcaoAvancada) {
      abrirSecao('lancOpcoesAvancadas');
    }
    
    setForm({
      descricao: descLimpa,
      observacao: t.observacao || '',
      dataAnotacao: t.data || obterDataHojeISO(),
      valor: formatarMoedaInput(String(Math.round(t.valor * 100))),
      modoValor: 'fixo',
      categoria: normalizarNomeCategoria(t.categoria || ''),
      pagador: t.pagador || perfilLogadoKey,
      tipoDivisao: t.tipoDivisao || 'individual',
      meioPagamento: t.meioPagamento || 'salario',
      eFixoRecorrente: t.eFixoRecorrente || false,
      eParcelado: (t.parcelas && t.parcelas > 1) || false,
      parcelas: t.parcelas || 2,
      diaVencimento: t.diaVencimento ? String(t.diaVencimento) : '',
      eAutofinanciamento: t.eAutofinanciamento || false,
      eReceita: t.eReceita || false,
      mesCompetencia: t.mesCompetencia || mesFiltro
    });
  };

  const cancelarEdicao = () => {
    setEditandoTransacao(null);
    setForm({
      descricao: '',
      observacao: '',
      dataAnotacao: obterDataHojeISO(),
      valor: '',
      modoValor: 'fixo',
      categoria: '',
      pagador: perfilLogadoKey,
      tipoDivisao: 'individual',
      meioPagamento: 'salario',
      eFixoRecorrente: false,
      eParcelado: false,
      parcelas: 2,
      diaVencimento: '',
      eAutofinanciamento: false,
      eReceita: false,
      mesCompetencia: mesFiltro
    });
  };

  const removerTransacao = async (tAlvo) => {
    let excluirProximos = false;
    if (tAlvo.grupoId || (tAlvo.parcelas && tAlvo.parcelas > 1) || tAlvo.eFixoRecorrente) {
      excluirProximos = window.confirm(
        "Deseja excluir apenas deste mês ou OK para excluir ESTE e TODOS os PRÓXIMOS meses futuros desta despesa?"
      );
    } else {
      if (!window.confirm("Deseja realmente excluir este lançamento?")) return;
    }

    if (excluirProximos && tAlvo.grupoId) {
      const idGrupo = tAlvo.grupoId;
      const parcelaRef = tAlvo.parcelaAtual || 1;

      const transacoesParaExcluir = transacoes.filter(t => t.grupoId === idGrupo && (t.parcelaAtual >= parcelaRef || !t.parcelaAtual));

      for (const tDel of transacoesParaExcluir) {
        if (db && usuario) {
          try {
            await deleteDoc(doc(db, "transacoes", tDel.id));
          } catch (err) {
            console.error("Erro ao deletar da nuvem", err);
          }
        }
      }

      setTransacoes(prev => prev.filter(t => !(t.grupoId === idGrupo && (t.parcelaAtual >= parcelaRef || !t.parcelaAtual))));
    } else {
      if (db && usuario) {
        try {
          await deleteDoc(doc(db, "transacoes", tAlvo.id));
        } catch (err) {
          console.error("Erro ao deletar", err);
        }
      }
      setTransacoes(prev => prev.filter(t => t.id !== tAlvo.id));
    }

    if (editandoTransacao?.id === tAlvo.id) cancelarEdicao();
  };

  const adicionarCategoria = (e) => {
    e.preventDefault();
    if (!novaCategoriaInput.trim()) return;
    const nomeFormatado = normalizarNomeCategoria(novaCategoriaInput.trim());
    if (nomeFormatado && !categorias.includes(nomeFormatado)) {
      const novas = [...categorias, nomeFormatado].sort(ordenarAlfabeticoPt);
      setCategorias(novas);
      salvarConfiguracoesNaNuvem(perfis, novas);
    }
    setNovaCategoriaInput('');
  };

  const removerCategoria = (catRemover) => {
    if (catRemover === 'Moradia') {
      alert("A categoria 'Moradia' é base do sistema e não pode ser removida.");
      return;
    }
    const novas = categorias.filter(c => c !== catRemover).sort(ordenarAlfabeticoPt);
    setCategorias(novas);
    salvarConfiguracoesNaNuvem(perfis, novas);
  };

  const iniciarReconhecimentoVoz = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("Seu navegador não suporta voz.");
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = 'pt-BR';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => setOuvindoVoz(true);
    recognition.onend = () => setOuvindoVoz(false);
    recognition.onerror = () => setOuvindoVoz(false);

    recognition.onresult = (event) => {
      const transcricao = event.results[0][0].transcript;
      const extraido = extrairDadosPorVoz(transcricao, categorias);

      setForm(prev => ({
        ...prev,
        descricao: transcricao,
        valor: extraido.valorFormatado || prev.valor,
        pagador: extraido.pagador || prev.pagador,
        tipoDivisao: extraido.tipoDivisao || prev.tipoDivisao,
        categoria: extraido.categoria ? normalizarNomeCategoria(extraido.categoria) : prev.categoria
      }));
    };

    recognition.start();
  };

  if (carregandoAuth) {
    return (
      <div className={`min-h-screen ${modoEscuro ? 'bg-slate-900 text-slate-100' : 'bg-slate-50 text-slate-800'} flex items-center justify-center font-sans`}>
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-cyan-500 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-xs text-slate-400">Carregando Nosso Bolso...</p>
        </div>
      </div>
    );
  }

  if (!usuario) {
    return (
      <div className="min-h-screen bg-slate-900 text-slate-100 flex items-center justify-center p-4 font-sans">
        <div className="max-w-md w-full bg-slate-800 p-6 sm:p-8 rounded-2xl border border-slate-700 shadow-xl space-y-6">
          <div className="text-center">
            <div className="w-14 h-14 bg-gradient-to-tr from-cyan-500 to-indigo-600 rounded-2xl mx-auto flex items-center justify-center mb-3 shadow-lg shadow-cyan-500/20">
              <Sparkles className="w-7 h-7 text-white"/>
            </div>
            <h1 className="text-2xl font-bold tracking-tight">Nosso Bolso</h1>
            <p className="text-xs text-slate-400 mt-1">Controle Financeiro Inteligente do Casal</p>
          </div>

          {erroAuth && <div className="p-3 bg-rose-500/20 border border-rose-500 text-rose-300 text-xs rounded-lg">{erroAuth}</div>}
          {mensagemSucessoAuth && <div className="p-3 bg-emerald-500/20 border border-emerald-500 text-emerald-300 text-xs rounded-lg">{mensagemSucessoAuth}</div>}

          {!modoEsqueciSenha ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-400 block mb-1">E-mail de Acesso</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-3"/>
                  <input 
                    type="email" required placeholder="casal@email.com"
                    value={emailLogin} onChange={(e) => setEmailLogin(e.target.value)}
                    className="w-full pl-10 pr-3 py-2.5 text-sm rounded-lg bg-slate-700 border border-slate-600 text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-xs font-semibold text-slate-400">Senha</label>
                  <button 
                    type="button" 
                    onClick={() => { setModoEsqueciSenha(true); setErroAuth(''); setMensagemSucessoAuth(''); }}
                    className="text-xs text-cyan-400 hover:underline"
                  >
                    Esqueci minha senha
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-3"/>
                  <input 
                    type="password" required placeholder="••••••••"
                    value={senhaLogin} onChange={(e) => setSenhaLogin(e.target.value)}
                    className="w-full pl-10 pr-3 py-2.5 text-sm rounded-lg bg-slate-700 border border-slate-600 text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <button type="submit" className="w-full bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-semibold py-3 rounded-lg text-sm transition-all shadow-lg shadow-blue-500/25">
                Entrar ou Cadastrar
              </button>

              <button 
                type="button" 
                onClick={handleLoginBiometria}
                className="w-full bg-slate-700 hover:bg-slate-600 text-slate-200 font-semibold py-2.5 rounded-lg text-sm border border-slate-600 flex items-center justify-center gap-2 transition-all"
              >
                <Fingerprint className="w-5 h-5 text-cyan-400"/>
                Entrar com Conta Salva no Aparelho
              </button>
            </form>
          ) : (
            <form onSubmit={handleEnviarRecuperacaoSenha} className="space-y-4">
              <p className="text-xs text-slate-300">Digite seu e-mail cadastrado:</p>
              <div>
                <label className="text-xs font-semibold text-slate-400 block mb-1">E-mail</label>
                <input 
                  type="email" required placeholder="seuemail@email.com"
                  value={emailLogin} onChange={(e) => setEmailLogin(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm rounded-lg bg-slate-700 border border-slate-600 text-white"
                />
              </div>
              <button type="submit" className="w-full bg-cyan-600 hover:bg-cyan-500 text-white font-semibold py-3 rounded-lg text-sm">
                Enviar Link
              </button>
              <button type="button" onClick={() => setModoEsqueciSenha(false)} className="w-full text-xs text-slate-400 hover:text-white py-1">
                Voltar para o Login
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const gradienteRoscaCasal = dadosRelatorio.totalCasal > 0
    ? `conic-gradient(#06b6d4 0% ${dadosRelatorio.percPequeno.toFixed(1)}%, #ec4899 ${dadosRelatorio.percPequeno.toFixed(1)}% 100%)`
    : 'conic-gradient(#475569 0% 100%)';

  const saldoVAExibido = filtroPessoa === 'pequeno'
    ? calculos.vaDisponivelPequeno
    : filtroPessoa === 'pequena'
      ? calculos.vaDisponivelPequena
      : calculos.vaDisponivelCasal;

  const resumoPixCurto = calculos.saldoLiquidoPequeno > 0
    ? `Pequena faz PIX de R$ ${calculos.saldoLiquidoPequeno.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} ao Pequeno`
    : calculos.saldoLiquidoPequeno < 0
      ? `Pequeno faz PIX de R$ ${Math.abs(calculos.saldoLiquidoPequeno).toLocaleString('pt-BR', { minimumFractionDigits: 2 })} à Pequena`
      : 'Contas acertadas • Sem PIX pendente';

  const categoriasOrdenadasDash = Object.entries(calculos.gastosPorCategoria).sort(([catA], [catB]) => ordenarAlfabeticoPt(catA, catB));

  return (
    <div className={`min-h-screen ${modoEscuro ? 'bg-slate-900 text-slate-100' : 'bg-slate-50 text-slate-800'} transition-colors duration-200 font-sans pb-12`}>
      <header className={`sticky top-0 z-50 ${modoEscuro ? 'bg-slate-800/90 border-slate-700' : 'bg-white/90 border-slate-200'} backdrop-blur-md border-b px-3 sm:px-4 py-3 flex items-center justify-between`}>
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="p-2 sm:p-2.5 bg-gradient-to-tr from-cyan-500 to-indigo-600 rounded-xl text-white shadow-md shadow-cyan-500/20 shrink-0">
            <Sparkles className="w-5 h-5"/>
          </div>
          <div>
            <h1 className="font-bold text-base sm:text-lg leading-tight tracking-tight">Nosso Bolso</h1>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          {abaAtiva === 'dashboard' && modoVisualizacaoDashboard === 'ano' ? (
            <select 
              value={anoFiltro} onChange={(e) => setAnoFiltro(e.target.value)}
              className={`text-xs sm:text-sm px-2 sm:px-3 py-1.5 rounded-lg border font-medium ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`}
            >
              <option value="2025">2025</option>
              <option value="2026">2026</option>
              <option value="2027">2027</option>
            </select>
          ) : (
            <input 
              type="month" value={mesFiltro} onChange={(e) => setMesFiltro(e.target.value)}
              className={`text-xs sm:text-sm px-2 sm:px-3 py-1.5 rounded-lg border font-medium ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`}
            />
          )}

          <button
            type="button"
            onClick={alternarOcultarSalariosDash}
            className={`px-2.5 py-2 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              ocultarSalariosDash
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-400 hover:bg-amber-500/25'
                : modoEscuro
                  ? 'bg-slate-700 border-slate-600 text-slate-200 hover:bg-slate-600'
                  : 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200'
            }`}
            title={ocultarSalariosDash ? "Mostrar valores ligados a salário" : "Ocultar valores ligados a salário"}
            aria-pressed={ocultarSalariosDash}
          >
            {ocultarSalariosDash ? <EyeOff className="w-4 h-4"/> : <Eye className="w-4 h-4"/>}
            <span className="hidden sm:inline">{ocultarSalariosDash ? 'Mostrar salários' : 'Ocultar salários'}</span>
          </button>

          <button onClick={alternarTema} className={`p-2 rounded-lg border ${modoEscuro ? 'bg-slate-700 border-slate-600 text-yellow-400' : 'bg-slate-100 border-slate-300 text-slate-600'}`} title={modoEscuro ? "Modo Claro" : "Modo Escuro"}>
            {modoEscuro ? <Sun className="w-4 h-4"/> : <Moon className="w-4 h-4"/>}
          </button>
          <button onClick={handleLogout} className="p-2 rounded-lg border bg-rose-500/10 text-rose-500 border-rose-500/30 hover:bg-rose-500/20" title="Sair">
            <LogOut className="w-4 h-4"/>
          </button>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-3 sm:px-4 mt-4 sm:mt-6">
        <div className={`p-3 rounded-xl border mb-4 sm:mb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 shadow-sm ${modoEscuro ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'}`}>
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-cyan-500 shrink-0"/>
            <span className="text-xs font-semibold text-slate-500">Visualizar por:</span>
          </div>
          <div className="flex gap-1.5 w-full sm:w-auto">
            {[
              { id: 'pequeno', label: 'Pequeno' },
              { id: 'pequena', label: 'Pequena' },
              { id: 'todos', label: 'Casal (Ambos)' }
            ].map(f => (
              <button
                key={f.id}
                onClick={() => setFiltroPessoa(f.id)}
                className={`flex-1 sm:flex-none px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  filtroPessoa === f.id 
                    ? 'bg-cyan-600 text-white shadow-sm' 
                    : modoEscuro ? 'bg-slate-700 text-slate-300 hover:bg-slate-600' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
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
          ].map(aba => {
            const Icon = aba.icon;
            const ativo = abaAtiva === aba.id;
            return (
              <button
                key={aba.id} onClick={() => setAbaAtiva(aba.id)}
                className={`flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
                  ativo ? 'bg-blue-600 text-white shadow-sm' : modoEscuro ? 'text-slate-400 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-4 h-4"/>
                {aba.label}
              </button>
            );
          })}
          
          <a 
            href="/investimentos/index.html" 
            className={`flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all whitespace-nowrap border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20`}
          >
            <TrendingUp className="w-4 h-4"/>
            📊 Investimentos
          </a>
        </nav>

        {abaAtiva === 'dashboard' && (
          <div className="space-y-4 sm:space-y-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between bg-slate-200 dark:bg-slate-800 p-2 sm:p-1.5 rounded-xl border border-slate-300 dark:border-slate-700 gap-2">
              <div className="flex items-center gap-2 px-1">
                <Calendar className="w-4 h-4 text-cyan-500 shrink-0"/>
                <span className="text-xs font-bold">Período de Análise:</span>
              </div>
              <div className="flex gap-1 w-full sm:w-auto">
                <button
                  onClick={() => setModoVisualizacaoDashboard('mes')}
                  className={`flex-1 sm:flex-none px-3 sm:px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    modoVisualizacaoDashboard === 'mes'
                      ? 'bg-cyan-600 text-white shadow-md'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Mensal ({mesFiltro})
                </button>
                <button
                  onClick={() => setModoVisualizacaoDashboard('ano')}
                  className={`flex-1 sm:flex-none px-3 sm:px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    modoVisualizacaoDashboard === 'ano'
                      ? 'bg-cyan-600 text-white shadow-md'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Anual ({anoFiltro})
                </button>
              </div>
            </div>

            {contasProximasVencimento.length > 0 && modoVisualizacaoDashboard === 'mes' && (
              <div className="p-4 rounded-2xl border border-amber-500/50 bg-amber-500/10 shadow-md space-y-2">
                <div className="flex items-center gap-2 text-amber-400 font-bold text-xs sm:text-sm">
                  <BellRing className="w-4 h-4 animate-bounce"/>
                  <span>
                    Contas Próximas ao Vencimento {filtroPessoa !== 'todos' ? `(${filtroPessoa === 'pequeno' ? 'Pequeno' : 'Pequena'})` : '(Casal)'}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  {contasProximasVencimento.map(c => {
                    const hojeDia = new Date().getDate();
                    const diasRestantes = c.diaVencimento - hojeDia;
                    return (
                      <div key={c.id} className="p-2.5 rounded-xl border border-amber-500/30 bg-slate-800/40 flex justify-between items-center text-xs">
                        <div>
                          <div className="flex items-center gap-1">
                            <span className={`text-[9px] px-1 rounded uppercase font-bold ${c.pagador === 'pequeno' ? 'bg-cyan-900 text-cyan-300' : 'bg-pink-900 text-pink-300'}`}>{c.pagador}</span>
                            <span className="font-bold text-slate-200">{c.descricao}</span>
                          </div>
                          <span className="text-[10px] text-amber-300 block mt-0.5">Vence dia {c.diaVencimento} ({diasRestantes === 0 ? 'Vence hoje!' : `Faltam ${diasRestantes} dia(s)`})</span>
                        </div>
                        <span className="font-bold text-amber-400">R$ {Number(c.valor).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className={`p-4 rounded-2xl border ${modoEscuro ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'} shadow-md border-l-4 border-l-cyan-500`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2.5 bg-cyan-100 text-cyan-600 rounded-xl shrink-0">
                    <ArrowRightLeft className="w-5 h-5"/>
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase text-cyan-400 block">PIX de Acerto ({mesFiltro})</span>
                    <p className="font-bold text-xs sm:text-sm truncate">{resumoPixCurto}</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => alternarColapso('dashPixDetalhes')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 self-start sm:self-auto shrink-0 ${
                    modoEscuro ? 'bg-slate-700 hover:bg-slate-600 text-slate-200' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  {colapsos.dashPixDetalhes ? <ChevronDown className="w-3.5 h-3.5"/> : <ChevronRight className="w-3.5 h-3.5"/>}
                  {colapsos.dashPixDetalhes ? 'Ocultar composição' : 'Ver composição'}
                </button>
              </div>

              {colapsos.dashPixDetalhes && (
                <div className={`mt-3 pt-3 border-t ${modoEscuro ? 'border-slate-700' : 'border-slate-200'} flex flex-col md:flex-row items-start md:items-center justify-between gap-3 text-xs`}>
                  <div className="space-y-1">
                    <p>• Pago pelo Pequeno (50/50): <strong>R$ {calculos.totalPagoPeloPequenoEm50_50.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</strong></p>
                    <p>• Pago pela Pequena (50/50): <strong>R$ {calculos.totalPagoPelaPequenaEm50_50.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</strong></p>
                    <p>• Parte ideal de cada um no 50/50: <strong>R$ {(calculos.totalGasto5050Mes / 2).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</strong></p>
                    {(calculos.reembolsoIntegralPequenoRecebe > 0 || calculos.reembolsoIntegralPequenaRecebe > 0) && (
                      <div className="pt-1 text-[11px] text-cyan-300 space-y-0.5">
                        {calculos.reembolsoIntegralPequenoRecebe > 0 && (
                          <p>• Adiantado pelo Pequeno (reembolso integral): <strong>R$ {calculos.reembolsoIntegralPequenoRecebe.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</strong></p>
                        )}
                        {calculos.reembolsoIntegralPequenaRecebe > 0 && (
                          <p>• Adiantado pela Pequena (reembolso integral): <strong>R$ {calculos.reembolsoIntegralPequenaRecebe.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</strong></p>
                        )}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setFiltroPessoaLancamentos('todos');
                      setFiltroCategoriaLancamentos('todas');
                      setAbaAtiva('lancamentos');
                    }}
                    className="text-[11px] font-semibold text-cyan-400 hover:underline shrink-0"
                  >
                    Conferir lançamentos do mês ➔
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-3 sm:gap-4">
              <div className={`p-3.5 sm:p-4 rounded-xl border ${modoEscuro ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'} shadow-sm`}>
                <div className="flex items-center justify-between gap-1">
                  <p className="text-[11px] sm:text-xs text-slate-500 font-medium">Gastos (Salário)</p>
                  <button
                    type="button"
                    onClick={alternarOcultarSalariosDash}
                    className="text-slate-400 hover:text-cyan-400 p-0.5 rounded transition-colors"
                    title={ocultarSalariosDash ? "Mostrar valores ligados a salário" : "Ocultar valores ligados a salário"}
                  >
                    {ocultarSalariosDash ? <EyeOff className="w-3.5 h-3.5"/> : <Eye className="w-3.5 h-3.5"/>}
                  </button>
                </div>
                <p className="text-base sm:text-xl font-bold mt-1">{formatarMoedaBRL(calculos.gastosSalarioTotais, ocultarSalariosDash)}</p>
              </div>

              <div className={`p-3.5 sm:p-4 rounded-xl border ${modoEscuro ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'} shadow-sm border-l-4 border-l-amber-500`}>
                <div className="flex items-center justify-between gap-1">
                  <p className="text-[11px] sm:text-xs text-amber-500 font-semibold flex items-center gap-1"><Utensils className="w-3 h-3"/> Alimentação (Salário)</p>
                  <button
                    type="button"
                    onClick={alternarOcultarSalariosDash}
                    className="text-slate-400 hover:text-amber-400 p-0.5 rounded transition-colors"
                    title={ocultarSalariosDash ? "Mostrar valores ligados a salário" : "Ocultar valores ligados a salário"}
                  >
                    {ocultarSalariosDash ? <EyeOff className="w-3.5 h-3.5"/> : <Eye className="w-3.5 h-3.5"/>}
                  </button>
                </div>
                <p className="text-base sm:text-xl font-bold mt-1">{formatarMoedaBRL(calculos.totalAlimentacaoConsolidado, ocultarSalariosDash)}</p>
              </div>

              <div className={`p-3.5 sm:p-4 rounded-xl border ${modoEscuro ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'} shadow-sm border-l-4 border-l-emerald-500`}>
                <p className="text-[11px] sm:text-xs text-emerald-400 font-semibold flex items-center gap-1">
                  <Utensils className="w-3 h-3"/> Saldo VA
                </p>
                <p className={`text-base sm:text-xl font-bold mt-1 ${saldoVAExibido < 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                  R$ {saldoVAExibido.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
              </div>

              <div className={`p-3.5 sm:p-4 rounded-xl border ${modoEscuro ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'} shadow-sm border-l-4 border-l-cyan-500`}>
                <div className="flex items-center justify-between gap-1">
                  <p className="text-[11px] sm:text-xs text-cyan-500 font-semibold">Livre Pequeno</p>
                  <button
                    type="button"
                    onClick={alternarOcultarSalariosDash}
                    className="text-slate-400 hover:text-cyan-400 p-0.5 rounded transition-colors"
                    title={ocultarSalariosDash ? "Mostrar valores ligados a salário" : "Ocultar valores ligados a salário"}
                  >
                    {ocultarSalariosDash ? <EyeOff className="w-3.5 h-3.5"/> : <Eye className="w-3.5 h-3.5"/>}
                  </button>
                </div>
                <p className="text-sm sm:text-lg font-bold mt-1">{formatarMoedaBRL(calculos.orcamentoLivrePequeno, ocultarSalariosDash)}</p>
              </div>

              <div className={`p-3.5 sm:p-4 rounded-xl border ${modoEscuro ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'} shadow-sm border-l-4 border-l-pink-500`}>
                <div className="flex items-center justify-between gap-1">
                  <p className="text-[11px] sm:text-xs text-pink-500 font-semibold">Livre Pequena</p>
                  <button
                    type="button"
                    onClick={alternarOcultarSalariosDash}
                    className="text-slate-400 hover:text-pink-400 p-0.5 rounded transition-colors"
                    title={ocultarSalariosDash ? "Mostrar valores ligados a salário" : "Ocultar valores ligados a salário"}
                  >
                    {ocultarSalariosDash ? <EyeOff className="w-3.5 h-3.5"/> : <Eye className="w-3.5 h-3.5"/>}
                  </button>
                </div>
                <p className="text-sm sm:text-lg font-bold mt-1">{formatarMoedaBRL(calculos.orcamentoLivrePequena, ocultarSalariosDash)}</p>
              </div>
            </div>

            {previsoesExibidasDashboard.length > 0 && (
              <SecaoColapsavel
                id="dashPrevisoes"
                titulo={`Previsões ${modoVisualizacaoDashboard === 'mes' ? `(${mesFiltro})` : `(Projeção Anual 12x • ${anoFiltro})`}`}
                subtitulo={`${resumoPrevisoesDashboard.dentro}/${resumoPrevisoesDashboard.total} dentro da meta • Sobra livre: ${formatarMoedaBRL(resumoPrevisoesDashboard.sobraTotal, ocultarSalariosDash)}`}
                badge={filtroPessoa === 'todos' ? 'Casal' : filtroPessoa === 'pequeno' ? 'Pequeno' : 'Pequena'}
                icone={AlertTriangle}
                aberto={Boolean(colapsos.dashPrevisoes)}
                onToggle={alternarColapso}
                modoEscuro={modoEscuro}
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  {previsoesExibidasDashboard.map(({ cat, limite, gastoAtual, sobraDisponivel, liberada, temOverrideMes, perfilKey, detalhePessoa }) => {
                    const percentual = limite > 0 ? (gastoAtual / limite) * 100 : 0;
                    
                    let corBarra = 'bg-emerald-500';
                    let corTexto = 'text-emerald-400';
                    let statusTexto = liberada ? 'Sobra liberada no mês' : 'Dentro do previsto';

                    if (percentual >= 100) {
                      corBarra = 'bg-rose-500';
                      corTexto = 'text-rose-400';
                      statusTexto = '🚨 Acima do previsto!';
                    } else if (percentual >= 80) {
                      corBarra = 'bg-amber-500';
                      corTexto = 'text-amber-400';
                      statusTexto = '⚠️ Próximo ao previsto';
                    }

                    return (
                      <div key={cat} className={`p-3 rounded-xl border ${modoEscuro ? 'bg-slate-700/30 border-slate-700' : 'bg-slate-50 border-slate-200'} space-y-2`}>
                        <div className="flex justify-between items-center text-xs gap-2">
                          <div className="truncate pr-1 flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold">{cat}</span>
                            {filtroPessoa === 'todos' && detalhePessoa && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-500/20 text-slate-300 font-semibold">
                                {detalhePessoa}
                              </span>
                            )}
                            {modoVisualizacaoDashboard === 'mes' && temOverrideMes && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 font-semibold">
                                Ajuste {mesFiltro}
                              </span>
                            )}
                          </div>
                          <span className={`font-bold shrink-0 ${corTexto}`}>
                            {formatarMoedaBRL(gastoAtual, ocultarSalariosDash)} / {formatarMoedaBRL(limite, ocultarSalariosDash)}
                          </span>
                        </div>
                        <div className="w-full bg-slate-300 dark:bg-slate-700 h-2.5 rounded-full overflow-hidden">
                          <div className={`${corBarra} h-full transition-all duration-500`} style={{ width: `${Math.min(100, percentual)}%` }}></div>
                        </div>
                        <div className="flex justify-between items-center text-[10px] gap-2 flex-wrap">
                          <span className={corTexto}>{statusTexto}</span>
                          <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                            {modoVisualizacaoDashboard === 'mes' && perfilKey && !liberada && sobraDisponivel > 0 && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => alternarLiberacaoSobraMes(mesFiltro, perfilKey, cat, true)}
                                  className="px-2 py-0.5 rounded bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/30 font-semibold flex items-center gap-1 transition-colors"
                                  title={`Liberar ${formatarMoedaBRL(sobraDisponivel, ocultarSalariosDash)} não utilizados neste mês`}
                                >
                                  <Unlock className="w-2.5 h-2.5"/> Liberar {formatarMoedaBRL(sobraDisponivel, ocultarSalariosDash)}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => liberarEAportarSobraMes(mesFiltro, perfilKey, cat, sobraDisponivel)}
                                  className="px-2 py-0.5 rounded bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30 font-semibold flex items-center gap-1 transition-colors"
                                  title={`Liberar e preparar aporte de ${formatarMoedaBRL(sobraDisponivel, ocultarSalariosDash)} em Investimentos / Aportes`}
                                >
                                  <PiggyBank className="w-2.5 h-2.5"/> Aportar sobra
                                </button>
                              </>
                            )}
                            {modoVisualizacaoDashboard === 'mes' && perfilKey && liberada && (
                              <button
                                type="button"
                                onClick={() => alternarLiberacaoSobraMes(mesFiltro, perfilKey, cat, false)}
                                className="px-2 py-0.5 rounded bg-slate-500/15 hover:bg-slate-500/25 text-slate-300 border border-slate-500/30 font-semibold flex items-center gap-1 transition-colors"
                                title="Restaurar reserva da previsão neste mês"
                              >
                                <RotateCcw className="w-2.5 h-2.5"/> Restaurar
                              </button>
                            )}
                            <span className="text-slate-400 font-medium">{percentual.toFixed(0)}% usado</span>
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
                  <PieChart className="w-5 h-5 text-cyan-500"/>
                  <h3 className="font-bold text-sm sm:text-base">Distribuição por Categoria (Salário)</h3>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={alternarOcultarSalariosDash}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-400 hover:bg-slate-700/40 transition-colors"
                    title={ocultarSalariosDash ? "Mostrar valores ligados a salário" : "Ocultar valores ligados a salário"}
                  >
                    {ocultarSalariosDash ? <EyeOff className="w-4 h-4"/> : <Eye className="w-4 h-4"/>}
                  </button>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-500">
                    Total: {formatarMoedaBRL(calculos.gastosSalarioTotais, ocultarSalariosDash)}
                  </span>
                  {categoriasOrdenadasDash.length > 0 && (
                    <button
                      type="button"
                      onClick={() => alternarColapso('dashCategoriasLista')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 ${
                        modoEscuro ? 'bg-slate-700 hover:bg-slate-600 text-slate-200' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                      }`}
                    >
                      {colapsos.dashCategoriasLista ? <ChevronDown className="w-3.5 h-3.5"/> : <ChevronRight className="w-3.5 h-3.5"/>}
                      {colapsos.dashCategoriasLista ? 'Recolher lista' : 'Mostrar lista'}
                    </button>
                  )}
                </div>
              </div>

              {categoriasOrdenadasDash.length === 0 ? (
                <p className="text-xs text-slate-400 italic py-6 text-center">Nenhum gasto registrado para este período.</p>
              ) : (
                <div className="space-y-4">
                  <div className="w-full bg-slate-200 dark:bg-slate-700 h-3.5 rounded-full overflow-hidden flex shadow-inner">
                    {categoriasOrdenadasDash.map(([cat, val], idx) => {
                      const porcentagem = calculos.gastosSalarioTotais > 0 ? (val / calculos.gastosSalarioTotais) * 100 : 0;
                      if (porcentagem <= 0) return null;
                      const cores = [
                        'bg-cyan-500', 'bg-blue-500', 'bg-indigo-500', 'bg-purple-500', 
                        'bg-pink-500', 'bg-rose-500', 'bg-amber-500', 'bg-emerald-500', 
                        'bg-teal-500', 'bg-violet-500', 'bg-fuchsia-500'
                      ];
                      return (
                        <div 
                          key={cat}
                          className={`${cores[idx % cores.length]} h-full transition-all duration-500 cursor-pointer hover:opacity-80`}
                          onClick={() => {
                            setFiltroCategoriaLancamentos(cat);
                            setAbaAtiva('lancamentos');
                          }}
                          style={{ width: `${porcentagem}%` }}
                          title={`${cat}: ${formatarMoedaBRL(val, ocultarSalariosDash)} (${porcentagem.toFixed(1)}%)`}
                        ></div>
                      );
                    })}
                  </div>

                  {colapsos.dashCategoriasLista && (
                    <>
                      <p className="text-[11px] text-slate-400">💡 Dica: Clique em qualquer categoria abaixo para filtrar instantaneamente os lançamentos dela.</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                        {categoriasOrdenadasDash.map(([cat, val]) => {
                          const porcentagem = calculos.gastosSalarioTotais > 0 ? (val / calculos.gastosSalarioTotais) * 100 : 0;
                          return (
                            <div 
                              key={cat} 
                              onClick={() => {
                                setFiltroCategoriaLancamentos(cat);
                                setAbaAtiva('lancamentos');
                              }}
                              className={`p-3 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${modoEscuro ? 'bg-slate-700/30 border-slate-700 hover:bg-slate-700/60 hover:border-cyan-500/50' : 'bg-slate-50 border-slate-200 hover:bg-slate-100 hover:border-cyan-500'}`}
                            >
                              <span className="text-xs font-semibold text-ellipsis overflow-hidden pr-2">{cat}</span>
                              <div className="text-right shrink-0">
                                <span className="text-xs font-bold block">{formatarMoedaBRL(val, ocultarSalariosDash)}</span>
                                <span className="text-[10px] text-cyan-400 font-semibold">{porcentagem.toFixed(1)}% ➔</span>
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
                  <div className="p-3 bg-cyan-100 text-cyan-600 rounded-xl">
                    <Repeat className="w-6 h-6"/>
                  </div>
                  <div>
                    <h2 className="text-base sm:text-lg font-bold">Resumo de Contas Fixas e Recorrentes</h2>
                    <p className="text-xs text-slate-400">Competência: {mesFiltro} {filtroPessoa !== 'todos' && `(${filtroPessoa})`}</p>
                  </div>
                </div>
                <div className="text-left sm:text-right w-full sm:w-auto p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/20">
                  <span className="text-[10px] text-cyan-400 font-semibold block uppercase">Total Comprometido (Fixas)</span>
                  <span className="text-base sm:text-xl font-bold text-cyan-400">
                    {formatarMoedaBRL(totalContasFixasMes, ocultarSalariosDash)}
                  </span>
                </div>
              </div>

              <div className="space-y-2.5 pt-2">
                {contasFixasDoMes.length === 0 ? (
                  <p className="text-xs text-slate-400 italic py-8 text-center">Nenhuma conta fixa ou recorrente encontrada para este período e filtro.</p>
                ) : (
                  contasFixasDoMes.map(t => (
                    <div key={t.id} className={`p-3.5 rounded-xl border ${modoEscuro ? 'bg-slate-700/40 border-slate-600' : 'bg-slate-50 border-slate-200'} flex items-center justify-between shadow-sm`}>
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${t.pagador === 'pequeno' ? 'bg-cyan-100 text-cyan-800' : 'bg-pink-100 text-pink-800'}`}>
                            {t.pagador === 'pequeno' ? 'Pequeno' : 'Pequena'}
                          </span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">{t.categoria}</span>
                          {t.data && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-500/15 text-slate-300 font-semibold">
                              Anotado {formatarDataCurta(t.data)}
                            </span>
                          )}
                          {t.diaVencimento && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 font-semibold border border-amber-500/30">
                              Vence dia {t.diaVencimento}
                            </span>
                          )}
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-400 font-bold border border-cyan-500/30 flex items-center gap-0.5">
                            <Repeat className="w-2.5 h-2.5"/> Fixo Mensal
                          </span>
                        </div>
                        <span className="font-semibold text-xs sm:text-sm block mt-1.5">{t.descricao}</span>
                        {t.observacao && (
                          <span className="text-[11px] text-slate-400 block mt-0.5">{t.observacao}</span>
                        )}
                      </div>
                      <div className="text-right">
                        <span className="font-bold text-xs sm:text-sm block">
                          {formatarMoedaBRL(t.valor, t.meioPagamento !== 'va' && !eCategoriaVA(t.categoria) && ocultarSalariosDash)}
                        </span>
                        <button 
                          onClick={() => {
                            iniciarEdicaoTransacao(t);
                            setAbaAtiva('lancamentos');
                          }}
                          className="text-[10px] text-cyan-400 hover:underline mt-1 block"
                        >
                          Editar / Ver
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <SecaoColapsavel
              id="fixasFiltros"
              titulo="Acesso Rápido por Perfil nas Contas Fixas"
              subtitulo="Altere o escopo ativo de visualização para conferir fixas individuais ou do casal"
              badge={filtroPessoa === 'todos' ? 'Casal' : filtroPessoa === 'pequeno' ? 'Pequeno' : 'Pequena'}
              icone={SlidersHorizontal}
              aberto={Boolean(colapsos.fixasFiltros)}
              onToggle={alternarColapso}
              modoEscuro={modoEscuro}
            >
              <div className="flex flex-wrap gap-2 pt-2">
                {[
                  { id: 'pequeno', label: 'Apenas Pequeno' },
                  { id: 'pequena', label: 'Apenas Pequena' },
                  { id: 'todos', label: 'Casal (Ambos)' }
                ].map(item => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setFiltroPessoa(item.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      filtroPessoa === item.id
                        ? 'bg-cyan-600 text-white'
                        : modoEscuro ? 'bg-slate-700 text-slate-300 hover:bg-slate-600' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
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
                  <div className="p-3 bg-indigo-100 text-indigo-600 rounded-xl">
                    <BarChart3 className="w-6 h-6"/>
                  </div>
                  <div>
                    <h2 className="text-base sm:text-lg font-bold">Relatórios Proporcionais e Indicadores</h2>
                    <p className="text-xs text-slate-400">
                      Competência {mesFiltro} • Escopo: {filtroPessoa === 'todos' ? 'Casal (Ambos)' : filtroPessoa === 'pequeno' ? 'Pequeno' : 'Pequena'}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-bold px-3 py-1.5 rounded-xl bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
                  Total do Escopo: {formatarMoedaBRL(dadosRelatorio.totalEscopoAtual, ocultarSalariosDash)}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className={`p-3 rounded-xl border ${modoEscuro ? 'bg-slate-700/40 border-slate-600' : 'bg-slate-50 border-slate-200'}`}>
                  <span className="text-[11px] text-slate-400 block">Mês Anterior ({dadosRelatorio.mesAnterior})</span>
                  <strong className="text-sm sm:text-base font-bold mt-0.5 block">
                    {formatarMoedaBRL(dadosRelatorio.totalEscopoAnterior, ocultarSalariosDash)}
                  </strong>
                </div>

                <div className={`p-3 rounded-xl border ${modoEscuro ? 'bg-slate-700/40 border-slate-600' : 'bg-slate-50 border-slate-200'}`}>
                  <span className="text-[11px] text-slate-400 block">Mês Selecionado ({mesFiltro})</span>
                  <strong className="text-sm sm:text-base font-bold mt-0.5 block">
                    {formatarMoedaBRL(dadosRelatorio.totalEscopoAtual, ocultarSalariosDash)}
                  </strong>
                </div>

                <div className={`p-3 rounded-xl border ${modoEscuro ? 'bg-slate-700/40 border-slate-600' : 'bg-slate-50 border-slate-200'}`}>
                  <span className="text-[11px] text-slate-400 block">Variação (R$ / %)</span>
                  {ocultarSalariosDash ? (
                    <strong className="text-sm sm:text-base font-bold mt-0.5 block">R$ •••••</strong>
                  ) : dadosRelatorio.totalEscopoAnterior === 0 && dadosRelatorio.totalEscopoAtual === 0 ? (
                    <strong className="text-sm font-bold text-slate-400 mt-0.5 block">R$ 0,00 (0,0%)</strong>
                  ) : (
                    <strong
                      className={`text-sm sm:text-base font-bold mt-0.5 block ${
                        dadosRelatorio.variacaoValor > 0
                          ? 'text-rose-400'
                          : dadosRelatorio.variacaoValor < 0
                            ? 'text-emerald-400'
                            : 'text-slate-300'
                      }`}
                    >
                      {dadosRelatorio.variacaoValor > 0 ? '+' : ''}
                      R$ {dadosRelatorio.variacaoValor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}{' '}
                      <span className="text-xs">
                        ({dadosRelatorio.variacaoPercentual === null
                          ? 'sem base anterior'
                          : `${dadosRelatorio.variacaoPercentual > 0 ? '+' : ''}${dadosRelatorio.variacaoPercentual.toFixed(1)}%`})
                      </span>
                    </strong>
                  )}
                </div>
              </div>
            </div>

            <SecaoColapsavel
              id="relVA"
              titulo="Apuração Completa do VA por Perfil"
              subtitulo={`Saldo Casal: R$ ${dadosRelatorio.vaSaldoCasal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} • Gasto no período: R$ ${dadosRelatorio.totalVAPeriodo.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`}
              badge={mesFiltro}
              icone={Utensils}
              aberto={Boolean(colapsos.relVA)}
              onToggle={alternarColapso}
              modoEscuro={modoEscuro}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <div className={`p-3.5 rounded-xl border ${filtroPessoa === 'pequeno' ? 'border-cyan-500/60 bg-cyan-500/10' : modoEscuro ? 'bg-slate-700/40 border-slate-600' : 'bg-slate-50 border-slate-200'} space-y-1`}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-cyan-400">Pequeno</span>
                    <span className={`font-bold ${dadosRelatorio.vaSaldoPequeno < 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                      Saldo: R$ {dadosRelatorio.vaSaldoPequeno.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-400">
                    <span>Base: R$ {dadosRelatorio.vaBasePequenoMensal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
                    <span>Gasto: R$ {dadosRelatorio.vaGastoPequeno.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
                  </div>
                </div>

                <div className={`p-3.5 rounded-xl border ${filtroPessoa === 'pequena' ? 'border-pink-500/60 bg-pink-500/10' : modoEscuro ? 'bg-slate-700/40 border-slate-600' : 'bg-slate-50 border-slate-200'} space-y-1`}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-pink-400">Pequena</span>
                    <span className={`font-bold ${dadosRelatorio.vaSaldoPequena < 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                      Saldo: R$ {dadosRelatorio.vaSaldoPequena.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-400">
                    <span>Base: R$ {dadosRelatorio.vaBasePequenaMensal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
                    <span>Gasto: R$ {dadosRelatorio.vaGastoPequena.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
                  </div>
                </div>
              </div>
            </SecaoColapsavel>

            <SecaoColapsavel
              id="relProporcao"
              titulo="Proporção do Casal e Composição"
              subtitulo={`Pequeno ${dadosRelatorio.percPequeno.toFixed(0)}% • Pequena ${dadosRelatorio.percPequena.toFixed(0)}% • Aportes: ${formatarMoedaBRL(dadosRelatorio.totalAportesPeriodo, ocultarSalariosDash)}`}
              badge={formatarMoedaBRL(dadosRelatorio.totalCasal, ocultarSalariosDash)}
              icone={Users}
              aberto={Boolean(colapsos.relProporcao)}
              onToggle={alternarColapso}
              modoEscuro={modoEscuro}
            >
              <div className="space-y-4 pt-2">
                <div className="flex flex-col sm:flex-row items-center gap-6">
                  <div className="relative w-32 h-32 rounded-full shrink-0 flex items-center justify-center shadow-inner" style={{ background: gradienteRoscaCasal }}>
                    <div className={`w-20 h-20 rounded-full flex flex-col items-center justify-center text-center ${modoEscuro ? 'bg-slate-800' : 'bg-white'}`}>
                      <span className="text-[10px] text-slate-400 font-semibold">Casal</span>
                      <span className="text-xs font-bold text-cyan-400">
                        {dadosRelatorio.percPequeno.toFixed(0)}% / {dadosRelatorio.percPequena.toFixed(0)}%
                      </span>
                    </div>
                  </div>

                  <div className="flex-1 w-full space-y-3">
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-bold text-cyan-400 flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-cyan-500 inline-block"></span>
                          Pequeno
                        </span>
                        <span className="font-bold">
                          {formatarMoedaBRL(dadosRelatorio.totalPequeno, ocultarSalariosDash)} ({dadosRelatorio.percPequeno.toFixed(1)}%)
                        </span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-slate-300 dark:bg-slate-700 overflow-hidden">
                        <div className="h-full bg-cyan-500 transition-all duration-500" style={{ width: `${Math.min(100, dadosRelatorio.percPequeno)}%` }}></div>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-bold text-pink-400 flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-pink-500 inline-block"></span>
                          Pequena
                        </span>
                        <span className="font-bold">
                          {formatarMoedaBRL(dadosRelatorio.totalPequena, ocultarSalariosDash)} ({dadosRelatorio.percPequena.toFixed(1)}%)
                        </span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-slate-300 dark:bg-slate-700 overflow-hidden">
                        <div className="h-full bg-pink-500 transition-all duration-500" style={{ width: `${Math.min(100, dadosRelatorio.percPequena)}%` }}></div>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-1 text-[11px]">
                      <div className={`p-2 rounded-lg border ${modoEscuro ? 'bg-slate-700/40 border-slate-600' : 'bg-slate-50 border-slate-200'}`}>
                        <span className="text-slate-400 block text-[10px]">Individual</span>
                        <strong className="text-xs">{formatarMoedaBRL(dadosRelatorio.totalIndividualPeriodo, ocultarSalariosDash)}</strong>
                      </div>
                      <div className={`p-2 rounded-lg border ${modoEscuro ? 'bg-slate-700/40 border-slate-600' : 'bg-slate-50 border-slate-200'}`}>
                        <span className="text-amber-400 block text-[10px]">Divisão 50/50</span>
                        <strong className="text-xs">{formatarMoedaBRL(dadosRelatorio.total5050Periodo, ocultarSalariosDash)}</strong>
                      </div>
                      <div className={`p-2 rounded-lg border ${modoEscuro ? 'bg-slate-700/40 border-slate-600' : 'bg-slate-50 border-slate-200'}`}>
                        <span className="text-cyan-400 block text-[10px]">Reembolso PIX</span>
                        <strong className="text-xs">{formatarMoedaBRL(dadosRelatorio.totalReembolsoPeriodo, ocultarSalariosDash)}</strong>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className={`p-3.5 rounded-xl border ${modoEscuro ? 'bg-slate-700/30 border-slate-600' : 'bg-slate-50 border-slate-200'}`}>
                    <span className="text-[11px] text-slate-400 font-semibold block">Lançamentos via Salário</span>
                    <span className="text-base font-bold mt-1 block">
                      {formatarMoedaBRL(dadosRelatorio.totalSalarioPeriodo, ocultarSalariosDash)}
                    </span>
                  </div>
                  <div className={`p-3.5 rounded-xl border ${modoEscuro ? 'bg-slate-700/30 border-slate-600' : 'bg-slate-50 border-slate-200'}`}>
                    <span className="text-[11px] text-amber-400 font-semibold block">Lançamentos via VA</span>
                    <span className="text-base font-bold mt-1 block">
                      R$ {dadosRelatorio.totalVAPeriodo.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className={`p-3.5 rounded-xl border ${modoEscuro ? 'bg-slate-700/30 border-slate-600' : 'bg-slate-50 border-slate-200'}`}>
                    <span className="text-[11px] text-emerald-400 font-semibold block">Aportes / Investimentos</span>
                    <span className="text-base font-bold text-emerald-400 mt-1 block">
                      {formatarMoedaBRL(dadosRelatorio.totalAportesPeriodo, ocultarSalariosDash)}
                    </span>
                  </div>
                </div>
              </div>
            </SecaoColapsavel>

            <SecaoColapsavel
              id="relCategorias"
              titulo="Ranking Proporcional por Categoria"
              subtitulo={`${dadosRelatorio.rankingCategorias.length} categoria(s) no escopo selecionado`}
              badge="% do escopo"
              icone={PieChart}
              aberto={Boolean(colapsos.relCategorias)}
              onToggle={alternarColapso}
              modoEscuro={modoEscuro}
            >
              <div className="space-y-3 pt-2">
                {dadosRelatorio.rankingCategorias.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">Nenhum dado para exibir neste mês e filtro.</p>
                ) : (
                  dadosRelatorio.rankingCategorias.map(({ cat, valor, perc }) => (
                    <div key={cat} className="space-y-1">
                      <div className="flex justify-between items-center text-xs gap-2">
                        <span className="font-semibold truncate">{cat}</span>
                        <span className="font-bold shrink-0">
                          {formatarMoedaBRL(valor, !eCategoriaVA(cat) && ocultarSalariosDash)} • <span className="text-cyan-400">{perc.toFixed(1)}%</span>
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-300 dark:bg-slate-700 overflow-hidden">
                        <div className="h-full bg-indigo-500 transition-all duration-500" style={{ width: `${Math.min(100, perc)}%` }}></div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </SecaoColapsavel>
          </div>
        )}

        {abaAtiva === 'viagens' && (
          <div className="space-y-4">
            <div className={`p-5 sm:p-6 rounded-2xl border ${modoEscuro ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'} shadow-md`}>
              <div className="flex items-center gap-3 mb-3">
                <div className="p-3 bg-emerald-100 text-emerald-600 rounded-xl">
                  <Plane className="w-6 h-6"/>
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-bold">Caixinha de Viagem / Férias</h2>
                  <p className="text-xs text-slate-400">Acúmulo de reservas para viagens e 13º/férias.</p>
                </div>
              </div>
              <p className="text-xl font-bold text-emerald-600 mt-4">Total Acumulado: {formatarMoedaBRL(calculos.caixinhaViagens, ocultarSalariosDash)}</p>
            </div>

            <SecaoColapsavel
              id="viagensHistorico"
              titulo="Lançamentos Vinculados à Caixinha"
              subtitulo={`${lancamentosCaixinhaViagem.length} registro(s) encontrado(s)`}
              badge="Férias / 13º"
              icone={Plane}
              aberto={Boolean(colapsos.viagensHistorico)}
              onToggle={alternarColapso}
              modoEscuro={modoEscuro}
            >
              <div className="space-y-2 pt-2">
                {lancamentosCaixinhaViagem.length === 0 ? (
                  <p className="text-xs text-slate-400 italic py-4 text-center">Nenhum lançamento registrado na categoria Férias / 13º / 1/3 (Viagens).</p>
                ) : (
                  lancamentosCaixinhaViagem.map(item => (
                    <div key={item.id} className={`p-3 rounded-xl border ${modoEscuro ? 'bg-slate-700/40 border-slate-600' : 'bg-slate-50 border-slate-200'} flex items-center justify-between text-xs`}>
                      <div>
                        <span className="font-bold block">{item.descricao}</span>
                        <span className="text-[11px] text-slate-400">
                          {item.mesCompetencia || formatarDataCurta(item.data)} • {item.pagador === 'pequeno' ? 'Pequeno' : 'Pequena'}
                        </span>
                      </div>
                      <span className={`font-bold ${item.eReceita ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {item.eReceita ? '+' : '-'} {formatarMoedaBRL(item.valor, ocultarSalariosDash)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </SecaoColapsavel>
          </div>
        )}

        {abaAtiva === 'config' && (
          <div className="space-y-4">
            <SecaoColapsavel
              id="configPrevisoes"
              titulo="Previsões Mensais por Perfil"
              subtitulo={`${ajustesMesSelecionadoLista.length} ajuste(s) ativo(s) em ${mesFiltro} • Padrão, 1 mês ou intervalo`}
              badge="1 mês / Intervalo"
              icone={AlertTriangle}
              aberto={Boolean(colapsos.configPrevisoes)}
              onToggle={alternarColapso}
              modoEscuro={modoEscuro}
            >
              <div className="space-y-4 pt-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <p className="text-xs text-slate-400">
                    Defina o valor padrão ou altere apenas para 1 mês específico ou intervalo de meses. Categorias de VA não entram em previsões.
                  </p>
                  <div className="flex gap-1.5 shrink-0">
                    {[
                      { id: 'pequeno', label: 'Pequeno' },
                      { id: 'pequena', label: 'Pequena' }
                    ].map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setPerfilLimiteSelecionado(item.id);
                          if (editandoPrevisaoChave && !editandoPrevisaoChave.startsWith(`${item.id}::`)) {
                            cancelarEdicaoPrevisao();
                          }
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                          perfilLimiteSelecionado === item.id
                            ? item.id === 'pequeno' ? 'bg-cyan-600 text-white shadow-sm' : 'bg-pink-600 text-white shadow-sm'
                            : modoEscuro ? 'bg-slate-700 text-slate-300 hover:bg-slate-600' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                <form onSubmit={handleSalvarLimiteOrcamento} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <select
                      value={categoriaSelecionadaLimite}
                      onChange={(e) => {
                        const novaCat = normalizarNomeCategoria(e.target.value);
                        setCategoriaSelecionadaLimite(novaCat);
                        const valorBase = limitesOrcamento?.[perfilLimiteSelecionado]?.[novaCat];
                        const valorMesAtual = previsoesPorMes?.[mesPrevisaoAlvo]?.[perfilLimiteSelecionado]?.[novaCat];
                        const existente = escopoPrevisao === 'padrao' ? valorBase : (valorMesAtual ?? valorBase);

                        if (existente !== undefined && Number(existente) > 0) {
                          const centavos = Math.round(arredondar2(Number(existente)) * 100);
                          setValorLimiteInput(formatarMoedaInput(String(centavos)));
                        } else {
                          setValorLimiteInput('');
                        }
                      }}
                      className={`text-xs px-3 py-2 rounded-lg border font-semibold ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`}
                    >
                      {categoriasPrevisaoDisponiveis.map(cat => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>

                    <select
                      value={escopoPrevisao}
                      onChange={(e) => {
                        const novoEscopo = e.target.value;
                        setEscopoPrevisao(novoEscopo);
                        if (novoEscopo !== 'padrao' && !mesPrevisaoAlvo) {
                          setMesPrevisaoAlvo(mesFiltro);
                        }
                        if (novoEscopo === 'intervalo' && (!mesPrevisaoFim || mesPrevisaoFim < (mesPrevisaoAlvo || mesFiltro))) {
                          setMesPrevisaoFim(mesPrevisaoAlvo || mesFiltro);
                        }
                      }}
                      className={`text-xs px-3 py-2 rounded-lg border font-semibold ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`}
                    >
                      <option value="padrao">Padrão (todos os meses)</option>
                      <option value="mes_unico">Apenas 1 mês específico</option>
                      <option value="intervalo">Vários meses (intervalo)</option>
                    </select>

                    <input 
                      type="text" placeholder={`Valor ${perfilLimiteSelecionado === 'pequeno' ? 'Pequeno' : 'Pequena'} (R$ 0,00)`}
                      value={valorLimiteInput}
                      onChange={(e) => setValorLimiteInput(formatarMoedaInput(e.target.value))}
                      className={`text-xs px-3 py-2 rounded-lg border font-semibold ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`}
                    />
                  </div>

                  {escopoPrevisao !== 'padrao' && (
                    <div className={`p-3 rounded-xl border grid grid-cols-1 ${escopoPrevisao === 'intervalo' ? 'sm:grid-cols-2' : 'sm:grid-cols-1'} gap-2.5 ${modoEscuro ? 'bg-slate-700/40 border-slate-600' : 'bg-slate-50 border-slate-200'}`}>
                      <div>
                        <label className="text-[11px] font-semibold text-slate-400 block mb-1">
                          {escopoPrevisao === 'mes_unico' ? 'Mês Específico' : 'Mês Inicial'}
                        </label>
                        <input
                          type="month"
                          value={mesPrevisaoAlvo}
                          onChange={(e) => {
                            setMesPrevisaoAlvo(e.target.value);
                            if (escopoPrevisao === 'intervalo' && mesPrevisaoFim < e.target.value) {
                              setMesPrevisaoFim(e.target.value);
                            }
                          }}
                          className={`w-full text-xs px-3 py-2 rounded-lg border font-semibold ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`}
                        />
                      </div>

                      {escopoPrevisao === 'intervalo' && (
                        <div>
                          <label className="text-[11px] font-semibold text-slate-400 block mb-1">
                            Mês Final
                          </label>
                          <input
                            type="month"
                            min={mesPrevisaoAlvo}
                            value={mesPrevisaoFim}
                            onChange={(e) => setMesPrevisaoFim(e.target.value)}
                            className={`w-full text-xs px-3 py-2 rounded-lg border font-semibold ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`}
                          />
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex gap-1.5">
                    <button type="submit" className="flex-1 bg-amber-600 hover:bg-amber-700 text-white px-4 py-2 rounded-lg text-xs font-semibold">
                      {editandoPrevisaoChave
                        ? 'Atualizar Previsão'
                        : escopoPrevisao === 'padrao'
                          ? 'Salvar Previsão Padrão'
                          : escopoPrevisao === 'mes_unico'
                            ? `Salvar Apenas para ${mesPrevisaoAlvo || mesFiltro}`
                            : `Salvar para ${listarMesesIntervalo(mesPrevisaoAlvo, mesPrevisaoFim).length} Mês(es)`}
                    </button>
                    {editandoPrevisaoChave && (
                      <button
                        type="button"
                        onClick={cancelarEdicaoPrevisao}
                        className="px-3 py-2 rounded-lg text-xs font-semibold bg-slate-500/15 hover:bg-slate-500/25 text-slate-300 border border-slate-500/30"
                        title="Cancelar edição"
                      >
                        <X className="w-3.5 h-3.5"/>
                      </button>
                    )}
                  </div>
                </form>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {['pequeno', 'pequena'].map((pKey) => {
                    const listaCat = Object.entries(limitesOrcamento?.[pKey] || {})
                      .filter(([cat, val]) => !eCategoriaPrevisaoOculta(cat) && Number(val) > 0)
                      .sort(([catA], [catB]) => ordenarAlfabeticoPt(catA, catB));
                    const somaPerfil = listaCat.reduce((acc, [, val]) => arredondar2(acc + Number(val)), 0);

                    return (
                      <div
                        key={pKey}
                        className={`p-3.5 rounded-xl border space-y-2.5 ${
                          pKey === 'pequeno'
                            ? 'border-cyan-500/30 bg-cyan-500/5'
                            : 'border-pink-500/30 bg-pink-500/5'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className={`text-xs font-bold ${pKey === 'pequeno' ? 'text-cyan-400' : 'text-pink-400'}`}>
                            {pKey === 'pequeno' ? 'Pequeno' : 'Pequena'} (Padrão)
                          </span>
                          <span className="text-[11px] font-bold text-amber-300">
                            Base Mensal: R$ {somaPerfil.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                          </span>
                        </div>

                        {listaCat.length === 0 ? (
                          <p className="text-[11px] text-slate-400 italic py-2">
                            Sem previsão padrão cadastrada (opcional).
                          </p>
                        ) : (
                          <div className="space-y-1.5 max-h-56 overflow-y-auto">
                            {listaCat.map(([cat, limite]) => {
                              const emEdicao = editandoPrevisaoChave === `${pKey}::${cat}::padrao`;
                              return (
                                <div
                                  key={cat}
                                  className={`flex justify-between items-center p-2 rounded-lg border ${emEdicao ? 'border-amber-500 bg-amber-500/10' : modoEscuro ? 'bg-slate-800/70 border-slate-700' : 'bg-white border-slate-200'}`}
                                >
                                  <div className="pr-2">
                                    <span className="text-xs font-medium block">{cat}</span>
                                    <span className="text-[11px] font-bold text-amber-400">
                                      R$ {Number(limite).toLocaleString('pt-BR', { minimumFractionDigits: 2 })} / mês
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => iniciarEdicaoPrevisao(pKey, cat, limite, null)}
                                      className="text-slate-400 hover:text-amber-400 p-1"
                                      title="Editar previsão padrão"
                                    >
                                      <Edit3 className="w-4 h-4"/>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => removerLimiteOrcamento(pKey, cat, null)}
                                      className="text-slate-400 hover:text-rose-500 p-1"
                                      title="Remover previsão padrão"
                                    >
                                      <Trash2 className="w-4 h-4"/>
                                    </button>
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
                    <span className="text-xs font-bold text-amber-300">
                      Ajustes Específicos no Mês Selecionado ({mesFiltro})
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {ajustesMesSelecionadoLista.length} ajuste(s) ativo(s)
                    </span>
                  </div>

                  {ajustesMesSelecionadoLista.length === 0 ? (
                    <p className="text-[11px] text-slate-400 italic">
                      Nenhum ajuste pontual para {mesFiltro}. Este mês está seguindo as previsões padrão.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {ajustesMesSelecionadoLista.map((item) => {
                        const emEdicaoMes = editandoPrevisaoChave === `${item.perfilKey}::${item.cat}::${mesFiltro}`;
                        return (
                          <div
                            key={`${item.perfilKey}-${item.cat}`}
                            className={`flex justify-between items-center p-2 rounded-lg border ${emEdicaoMes ? 'border-amber-500 bg-amber-500/10' : modoEscuro ? 'bg-slate-800/70 border-slate-700' : 'bg-white border-slate-200'}`}
                          >
                            <div className="pr-2">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${item.perfilKey === 'pequeno' ? 'bg-cyan-500/20 text-cyan-300' : 'bg-pink-500/20 text-pink-300'}`}>
                                  {item.nomePerfil}
                                </span>
                                <span className="text-xs font-medium">{item.cat}</span>
                              </div>
                              <span className="text-[11px] font-bold text-amber-400 block mt-0.5">
                                Em {mesFiltro}: R$ {item.valorMes.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                {item.valorPadrao > 0 && (
                                  <span className="text-slate-400 font-normal"> (Padrão: R$ {item.valorPadrao.toLocaleString('pt-BR', { minimumFractionDigits: 2 })})</span>
                                )}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => iniciarEdicaoPrevisao(item.perfilKey, item.cat, item.valorMes, mesFiltro)}
                                className="text-slate-400 hover:text-amber-400 p-1"
                                title={`Editar previsão apenas em ${mesFiltro}`}
                              >
                                <Edit3 className="w-4 h-4"/>
                              </button>
                              <button
                                type="button"
                                onClick={() => removerLimiteOrcamento(item.perfilKey, item.cat, mesFiltro)}
                                className="text-slate-400 hover:text-rose-500 p-1"
                                title={`Remover ajuste de ${mesFiltro} e voltar ao padrão`}
                              >
                                <Trash2 className="w-4 h-4"/>
                              </button>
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
                    R$ {(
                      Object.entries(limitesOrcamento?.pequeno || {}).filter(([c]) => !eCategoriaPrevisaoOculta(c)).reduce((a, [, b]) => arredondar2(a + Number(b || 0)), 0) +
                      Object.entries(limitesOrcamento?.pequena || {}).filter(([c]) => !eCategoriaPrevisaoOculta(c)).reduce((a, [, b]) => arredondar2(a + Number(b || 0)), 0)
                    ).toLocaleString('pt-BR', { minimumFractionDigits: 2 })} / mês
                  </span>
                </div>
              </div>
            </SecaoColapsavel>

            <SecaoColapsavel
              id="configParametros"
              titulo="Parâmetros de Salários e VA"
              subtitulo="Salários, valores mensais de VA, metas de reserva e e-mails vinculados"
              badge="Perfis"
              icone={Settings}
              aberto={Boolean(colapsos.configParametros)}
              onToggle={alternarColapso}
              modoEscuro={modoEscuro}
            >
              <div className="space-y-4 pt-2">
                <div className="flex justify-end">
                  <button 
                    type="button"
                    onClick={() => salvarConfiguracoesNaNuvem(perfis, categoriasOrdenadas)}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-4 py-2 rounded-lg text-xs shadow-md transition-all flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4"/> Salvar Parâmetros
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {['pequeno', 'pequena'].map((perfilKey) => {
                    const p = perfis[perfilKey];
                    return (
                      <div key={perfilKey} className={`p-4 rounded-xl border ${perfilKey === 'pequeno' ? 'border-cyan-200 bg-cyan-50/20' : 'border-pink-200 bg-pink-50/25'} space-y-3`}>
                        <h3 className={`font-bold text-sm capitalize ${perfilKey === 'pequeno' ? 'text-cyan-600' : 'text-pink-600'}`}>Perfil {p.nome}</h3>
                        <div>
                          <label className="text-xs text-slate-500 block">Salário (R$)</label>
                          <input 
                            type="text" value={p.salario}
                            onChange={(e) => {
                              const val = formatarMoedaInput(e.target.value);
                              setPerfis({ ...perfis, [perfilKey]: { ...p, salario: val } });
                            }}
                            className={`w-full px-3 py-1.5 text-sm rounded-lg border ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`}
                          />
                        </div>
                        <div>
                          <label className="text-xs text-slate-500 block">VA (R$)</label>
                          <input 
                            type="text" value={p.va}
                            onChange={(e) => {
                              const val = formatarMoedaInput(e.target.value);
                              setPerfis({ ...perfis, [perfilKey]: { ...p, va: val } });
                            }}
                            className={`w-full px-3 py-1.5 text-sm rounded-lg border ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`}
                          />
                        </div>
                        <div>
                          <label className="text-xs text-slate-500 block">Meta de Reserva (R$)</label>
                          <input 
                            type="text" value={p.metaInvestimento}
                            onChange={(e) => {
                              const val = formatarMoedaInput(e.target.value);
                              setPerfis({ ...perfis, [perfilKey]: { ...p, metaInvestimento: val } });
                            }}
                            className={`w-full px-3 py-1.5 text-sm rounded-lg border ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`}
                          />
                        </div>
                        <div>
                          <label className="text-xs text-slate-500 block">E-mail de Login Vinculado</label>
                          <input 
                            type="email" placeholder="email@exemplo.com" value={p.emailVinculado || ''}
                            onChange={(e) => {
                              setPerfis({ ...perfis, [perfilKey]: { ...p, emailVinculado: e.target.value } });
                            }}
                            className={`w-full px-3 py-1.5 text-sm rounded-lg border ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </SecaoColapsavel>

            <SecaoColapsavel
              id="configCategorias"
              titulo="Categorias de Gastos"
              subtitulo={`${categoriasOrdenadas.length} categoria(s) em ordem alfabética (Moradia Aluguel removido)`}
              badge="A-Z"
              icone={PieChart}
              aberto={Boolean(colapsos.configCategorias)}
              onToggle={alternarColapso}
              modoEscuro={modoEscuro}
            >
              <div className="space-y-4 pt-2">
                <form onSubmit={adicionarCategoria} className="flex gap-2">
                  <input 
                    type="text" placeholder="Nova categoria..."
                    value={novaCategoriaInput} onChange={(e) => setNovaCategoriaInput(e.target.value)}
                    className={`flex-1 px-3 py-2 text-sm rounded-lg border ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`}
                  />
                  <button type="submit" className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-xs font-semibold">
                    Adicionar
                  </button>
                </form>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto">
                  {categoriasOrdenadas.map(cat => (
                    <div key={cat} className={`flex justify-between items-center p-2.5 rounded-lg border ${modoEscuro ? 'bg-slate-700/50 border-slate-600' : 'bg-slate-50 border-slate-200'}`}>
                      <span className="text-xs font-medium">{cat}</span>
                      {cat !== 'Moradia' && (
                        <button onClick={() => removerCategoria(cat)} className="text-slate-400 hover:text-rose-500 p-1">
                          <Trash2 className="w-4 h-4"/>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </SecaoColapsavel>

            <SecaoColapsavel
              id="configSeguranca"
              titulo="Segurança e Senha da Conta"
              subtitulo={usuario?.email || 'Conta autenticada'}
              badge="Acesso"
              icone={KeyRound}
              aberto={Boolean(colapsos.configSeguranca)}
              onToggle={alternarColapso}
              modoEscuro={modoEscuro}
            >
              <form onSubmit={handleAlterarSenhaLogado} className="space-y-3 max-w-md pt-2">
                <div>
                  <label className="text-xs font-semibold text-slate-400 block mb-1">Nova Senha</label>
                  <input 
                    type="password" required placeholder="Mínimo 6 caracteres"
                    value={novaSenhaConfig} onChange={(e) => setNovaSenhaConfig(e.target.value)}
                    className={`w-full px-3 py-2 text-sm rounded-lg border ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`}
                  />
                </div>
                <button type="submit" className="bg-cyan-600 hover:bg-cyan-700 text-white px-4 py-2 rounded-lg text-xs font-semibold">
                  Atualizar Minha Senha
                </button>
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
                    {editandoTransacao ? <Edit3 className="w-4 h-4 text-amber-500"/> : <PlusCircle className="w-4 h-4 text-cyan-500"/>}
                    {editandoTransacao ? 'Editando Lançamento' : 'Novo Gasto'}
                  </h3>
                  {editandoTransacao ? (
                    <button 
                      type="button" 
                      onClick={cancelarEdicao}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-500/10 text-slate-400 hover:bg-slate-500/20"
                    >
                      <X className="w-3.5 h-3.5"/> Cancelar
                    </button>
                  ) : (
                    <button 
                      type="button" 
                      onClick={iniciarReconhecimentoVoz}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                        ouvindoVoz ? 'bg-rose-500 text-white animate-pulse' : 'bg-cyan-500/10 text-cyan-600 border border-cyan-500/30 hover:bg-cyan-500/20'
                      }`}
                      title="Falar gasto por voz"
                    >
                      {ouvindoVoz ? <MicOff className="w-3.5 h-3.5"/> : <Mic className="w-3.5 h-3.5"/>}
                      {ouvindoVoz ? 'Ouvindo...' : 'Falar Gasto'}
                    </button>
                  )}
                </div>

                <form onSubmit={handleSalvarTransacao} className="space-y-3">
                  <input 
                    type="text" required placeholder="Descrição (ex: Plano Celular ou Uber)"
                    value={form.descricao} onChange={(e) => setForm({...form, descricao: e.target.value})}
                    className={`w-full px-3 py-2.5 text-sm rounded-lg border ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`}
                  />

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] text-slate-400 block mb-1">Modo do Valor</label>
                      <select
                        value={form.modoValor}
                        onChange={(e) => setForm({...form, modoValor: e.target.value})}
                        className={`w-full px-2 py-2 text-xs sm:text-sm rounded-lg border font-semibold ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`}
                      >
                        <option value="fixo">Valor p/ Mês</option>
                        <option value="dividir">Valor Total</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-400 block mb-1">
                        {form.modoValor === 'fixo' ? 'Valor/Mês (R$)' : 'Valor Total (R$)'}
                      </label>
                      <input 
                        type="text" required placeholder="0,00"
                        value={form.valor} 
                        onChange={(e) => setForm({...form, valor: formatarMoedaInput(e.target.value)})}
                        className={`w-full px-3 py-2 text-sm rounded-lg border ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`}
                      />
                    </div>
                  </div>
                  
                  <div>
                    <label className="text-[11px] font-semibold text-slate-400 block mb-1">Categoria *</label>
                    <select
                      required
                      value={form.categoria} onChange={(e) => setForm({...form, categoria: e.target.value})}
                      className={`w-full px-3 py-2 text-sm rounded-lg border font-semibold ${!form.categoria ? 'border-amber-500 text-amber-500' : ''} ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`}
                    >
                      <option value="" disabled>Selecione a categoria...</option>
                      {categoriasOrdenadas.map(cat => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] text-slate-400 block mb-1">Quem Pagou? *</label>
                      <select
                        required
                        value={form.pagador} onChange={(e) => setForm({...form, pagador: e.target.value})}
                        className={`w-full px-2 py-2 text-xs sm:text-sm rounded-lg border font-semibold ${!form.pagador ? 'border-amber-500 text-amber-500' : ''} ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`}
                      >
                        <option value="" disabled>Selecione...</option>
                        <option value="pequeno">Pequeno</option>
                        <option value="pequena">Pequena</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-400 block mb-1">Tipo de Divisão</label>
                      <select
                        value={form.tipoDivisao} onChange={(e) => setForm({...form, tipoDivisao: e.target.value})}
                        className={`w-full px-2 py-2 text-xs sm:text-sm rounded-lg border font-semibold ${form.tipoDivisao === '50/50' ? 'border-amber-500 text-amber-500' : form.tipoDivisao === 'reembolso_integral' ? 'border-cyan-500 text-cyan-400' : ''} ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`}
                      >
                        <option value="individual">Individual (100%)</option>
                        <option value="50/50">Dividir 50/50 (Casal)</option>
                        <option value="reembolso_integral">Reembolso Integral (PIX)</option>
                      </select>
                    </div>
                  </div>

                  <div className={`rounded-xl border ${modoEscuro ? 'bg-slate-700/25 border-slate-700' : 'bg-slate-50 border-slate-200'} overflow-hidden`}>
                    <button
                      type="button"
                      onClick={() => alternarColapso('lancOpcoesAvancadas')}
                      className="w-full px-3 py-2 flex items-center justify-between text-xs font-semibold text-slate-400 hover:text-cyan-400"
                    >
                      <span className="flex items-center gap-1.5">
                        <SlidersHorizontal className="w-3.5 h-3.5"/> Data, VA, Fixo ou Parcelas
                      </span>
                      {colapsos.lancOpcoesAvancadas ? <ChevronDown className="w-3.5 h-3.5"/> : <ChevronRight className="w-3.5 h-3.5"/>}
                    </button>

                    {colapsos.lancOpcoesAvancadas && (
                      <div className="px-3 pb-3 pt-1 space-y-3 border-t border-slate-200/60 dark:border-slate-700/70">
                        <input 
                          type="text" placeholder="Contexto/Referência opcional (ex: Vivo / Posto Shell)"
                          value={form.observacao} onChange={(e) => setForm({...form, observacao: e.target.value})}
                          className={`w-full px-3 py-2 text-xs rounded-lg border ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`}
                        />

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[11px] font-semibold text-slate-400 block mb-1">Data da Anotação</label>
                            <input 
                              type="date"
                              value={form.dataAnotacao}
                              onChange={(e) => setForm({...form, dataAnotacao: e.target.value})}
                              className={`w-full px-2.5 py-1.5 text-xs rounded-lg border ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`}
                            />
                          </div>
                          <div>
                            <label className="text-[11px] font-semibold text-slate-400 block mb-1">Competência Inicial</label>
                            <input 
                              type="month"
                              value={form.mesCompetencia}
                              onChange={(e) => setForm({...form, mesCompetencia: e.target.value})}
                              className={`w-full px-2.5 py-1.5 text-xs rounded-lg border ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`}
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[11px] font-semibold text-slate-400 block mb-1">Meio de Pagamento</label>
                            <select
                              value={form.meioPagamento}
                              onChange={(e) => setForm({...form, meioPagamento: e.target.value})}
                              className={`w-full px-2 py-1.5 text-xs rounded-lg border font-semibold ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`}
                            >
                              <option value="salario">Salário / Conta</option>
                              <option value="va">VA (Vale Alimentação)</option>
                            </select>
                          </div>
                          <div>
                            <label className="text-[11px] font-semibold text-slate-400 block mb-1">Dia Vencimento</label>
                            <input 
                              type="number" min="1" max="31" placeholder="Ex: 10"
                              value={form.diaVencimento}
                              onChange={(e) => setForm({...form, diaVencimento: e.target.value})}
                              className={`w-full px-2.5 py-1.5 text-xs rounded-lg border ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`}
                            />
                          </div>
                        </div>

                        <div className="space-y-2 pt-1">
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input 
                              type="checkbox"
                              checked={form.eFixoRecorrente}
                              onChange={(e) => setForm({...form, eFixoRecorrente: e.target.checked, eParcelado: false})}
                              className="w-4 h-4 text-cyan-600 rounded border-slate-300 focus:ring-cyan-500"
                            />
                            <span className="text-xs font-bold flex items-center gap-1 text-cyan-400">
                              <Repeat className="w-3.5 h-3.5"/> Despesa Fixa / Recorrente Mensal
                            </span>
                          </label>

                          <label className="flex items-center gap-2 cursor-pointer">
                            <input 
                              type="checkbox"
                              checked={form.eParcelado}
                              onChange={(e) => setForm({...form, eParcelado: e.target.checked, eFixoRecorrente: false})}
                              className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500"
                            />
                            <span className="text-xs font-bold text-blue-400">
                              📦 Compra parcelada
                            </span>
                          </label>

                          {form.eParcelado && (
                            <div className="pt-1">
                              <label className="text-[10px] text-slate-400 block mb-1">Quantidade de Parcelas</label>
                              <input 
                                type="number" min="2" max="60" disabled={editandoTransacao !== null}
                                value={form.parcelas}
                                onChange={(e) => setForm({...form, parcelas: e.target.value})}
                                className={`w-full px-3 py-1.5 text-xs rounded-lg border ${editandoTransacao !== null ? 'opacity-50 cursor-not-allowed' : ''} ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`}
                              />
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
                <SecaoColapsavel
                  id="lancAtalhos"
                  titulo={`Atalhos Rápidos (${form.pagador === 'pequena' ? 'Pequena' : 'Pequeno'})`}
                  subtitulo={`${atalhosAtuais.length} atalho(s) salvo(s)`}
                  badge="1 clique"
                  icone={Zap}
                  aberto={Boolean(colapsos.lancAtalhos)}
                  onToggle={alternarColapso}
                  modoEscuro={modoEscuro}
                >
                  <div className="space-y-2 pt-2">
                    <div className="flex justify-end">
                      <button 
                        type="button" 
                        onClick={() => {
                          setMostrandoAddAtalho(prev => !prev);
                          setEditandoAtalhosIndex(null);
                          setNovoAtalhosLabel('');
                        }}
                        className="text-[11px] text-cyan-400 hover:underline flex items-center gap-0.5"
                      >
                        <Plus className="w-3 h-3"/> {mostrandoAddAtalho ? 'Fechar' : 'Novo Atalho'}
                      </button>
                    </div>

                    {mostrandoAddAtalho && (
                      <form onSubmit={salvarAtalhoPessoal} className="flex gap-1.5">
                        <input 
                          type="text" placeholder={editandoAtalhosIndex !== null ? "Editar atalho..." : "Ex: ☕ Café ou 🍔 Lanche"}
                          value={novoAtalhosLabel} onChange={(e) => setNovoAtalhosLabel(e.target.value)}
                          className={`flex-1 px-2.5 py-1.5 text-xs rounded-lg border ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300'}`}
                        />
                        <button type="submit" className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white ${editandoAtalhosIndex !== null ? 'bg-amber-600 hover:bg-amber-700' : 'bg-cyan-600 hover:bg-cyan-700'}`}>
                          {editandoAtalhosIndex !== null ? 'Atualizar' : 'Salvar'}
                        </button>
                      </form>
                    )}

                    <div className="flex flex-col gap-1.5">
                      {atalhosAtuais.map((atalho, index) => (
                        <div key={index} className={`flex items-center justify-between p-2 rounded-lg border ${modoEscuro ? 'bg-slate-700/40 border-slate-600' : 'bg-slate-100 border-slate-200'}`}>
                          <button
                            type="button"
                            onClick={() => {
                              setForm(prev => ({
                                ...prev,
                                descricao: atalho.descricao,
                                categoria: atalho.categoria ? normalizarNomeCategoria(atalho.categoria) : prev.categoria
                              }));
                            }}
                            className="text-xs font-medium text-left truncate flex-1 pr-2 hover:text-cyan-400 transition-colors"
                          >
                            {atalho.label} <span className="text-[10px] opacity-60">({normalizarNomeCategoria(atalho.categoria)})</span>
                          </button>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => iniciarEdicaoAtalho(index, atalho)}
                              className="text-slate-400 hover:text-amber-400 p-1"
                              title="Editar atalho"
                            >
                              <Edit3 className="w-3.5 h-3.5"/>
                            </button>
                            <button
                              type="button"
                              onClick={() => removerAtalhoPessoal(index)}
                              className="text-slate-400 hover:text-rose-400 p-1"
                              title="Excluir atalho"
                            >
                              <Trash2 className="w-3.5 h-3.5"/>
                            </button>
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
                    <Users className="w-4 h-4 text-cyan-500 shrink-0"/>
                    <span className="text-xs font-bold text-slate-500">Exibir Lançamentos de:</span>
                  </div>
                  <div className="flex gap-1">
                    {[
                      { id: 'meus', label: `Meus (${perfis[perfilLogadoKey].nome})` },
                      { id: 'outro', label: 'Outro' },
                      { id: 'todos', label: 'Todos do Casal' }
                    ].map(fp => (
                      <button
                        key={fp.id}
                        onClick={() => setFiltroPessoaLancamentos(fp.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all ${
                          filtroPessoaLancamentos === fp.id
                            ? 'bg-cyan-600 text-white shadow-sm'
                            : modoEscuro ? 'bg-slate-700 text-slate-300 hover:bg-slate-600' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {fp.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                  <div className="flex items-center gap-2">
                    <Filter className="w-4 h-4 text-cyan-500 shrink-0"/>
                    <span className="text-xs font-bold text-slate-500">Categoria:</span>
                  </div>
                  <div className="flex gap-2 w-full sm:w-auto">
                    <select
                      value={filtroCategoriaLancamentos}
                      onChange={(e) => setFiltroCategoriaLancamentos(e.target.value)}
                      className={`text-xs px-3 py-1.5 rounded-lg border font-semibold w-full sm:w-56 ${modoEscuro ? 'bg-slate-700 border-slate-600 text-white' : 'bg-slate-50 border-slate-300'}`}
                    >
                      <option value="todas">Todas as Categorias</option>
                      {categoriasOrdenadas.map(cat => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                    {filtroCategoriaLancamentos !== 'todas' && (
                      <button 
                        onClick={() => setFiltroCategoriaLancamentos('todas')}
                        className="px-2.5 py-1 text-xs rounded-lg bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 font-semibold"
                      >
                        Limpar
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <h3 className="font-bold text-xs sm:text-sm text-slate-500">
                  Lançamentos ({mesFiltro})
                </h3>
                <span className="text-[11px] font-semibold text-slate-400">{transacoesDoMesFiltradasPorPessoa.length} item(ns)</span>
              </div>

              {transacoesDoMesFiltradasPorPessoa.length === 0 ? (
                <p className="text-xs text-slate-400 italic py-6 text-center">Nenhum lançamento encontrado para este filtro e período.</p>
              ) : (
                transacoesDoMesFiltradasPorPessoa.map(t => {
                  const valorExibido = (t.tipoDivisao === '50/50' && filtroPessoa !== 'todos') 
                    ? arredondar2(t.valor / 2) 
                    : t.valor;
                  const ocorrencia = ocorrenciaPorId[t.id];
                  const eValorSalario = t.meioPagamento !== 'va' && !eCategoriaVA(t.categoria);

                  return (
                    <div key={t.id} className={`p-3 rounded-xl border ${editandoTransacao?.id === t.id ? 'border-amber-500 bg-amber-500/10' : t.tipoDivisao === 'reembolso_integral' ? 'border-cyan-400 bg-cyan-50/15' : modoEscuro ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'} flex items-center justify-between shadow-sm`}>
                      <div className="pr-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${t.pagador === 'pequeno' ? 'bg-cyan-100 text-cyan-800' : 'bg-pink-100 text-pink-800'}`}>
                            {t.pagador === 'pequeno' ? 'Pequeno' : 'Pequena'}
                          </span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">{normalizarNomeCategoria(t.categoria)}</span>
                          {t.meioPagamento === 'va' && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400 font-bold border border-amber-500/30">
                              VA
                            </span>
                          )}
                          {t.data && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-500/15 text-slate-300 font-semibold flex items-center gap-0.5">
                              <Calendar className="w-2.5 h-2.5 text-cyan-400"/> {formatarDataCurta(t.data)}
                            </span>
                          )}
                          {ocorrencia && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300 font-semibold border border-indigo-500/30">
                              {ocorrencia.ordem}º no mês
                            </span>
                          )}
                          {t.diaVencimento && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 font-semibold border border-amber-500/30">
                              Vence dia {t.diaVencimento}
                            </span>
                          )}
                          {t.eFixoRecorrente && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-400 font-bold border border-cyan-500/30 flex items-center gap-0.5">
                              <Repeat className="w-2.5 h-2.5"/> Fixo
                            </span>
                          )}
                          {t.tipoDivisao === '50/50' && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-500 font-bold border border-amber-500/30">
                              50/50
                            </span>
                          )}
                          {t.tipoDivisao === 'reembolso_integral' && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-400 font-bold border border-cyan-500/30">
                              Reembolso Integral (PIX)
                            </span>
                          )}
                        </div>
                        <span className="font-semibold text-xs sm:text-sm block mt-1">{t.descricao}</span>
                        {t.observacao && (
                          <span className="text-[11px] text-slate-400 block mt-0.5">{t.observacao}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <div className="text-right">
                          <span className="font-bold text-xs sm:text-sm block">{formatarMoedaBRL(valorExibido, eValorSalario && ocultarSalariosDash)}</span>
                        </div>
                        <div className="flex items-center gap-0.5">
                          <button onClick={() => iniciarEdicaoTransacao(t)} className="text-slate-400 hover:text-amber-500 p-1">
                            <Edit3 className="w-4 h-4"/>
                          </button>
                          <button onClick={() => removerTransacao(t)} className="text-slate-400 hover:text-rose-500 p-1">
                            <Trash2 className="w-4 h-4"/>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
```[cite: 5]
