import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Clock,
  Dices,
  Download,
  FileText,
  Grid3X3,
  History,
  Info,
  Menu,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  Upload,
  X,
} from 'lucide-react';
import { api, readCachedApi, readCachedApiUpdatedAt } from './api';
import { Ball } from './components/Ball';
import { PlotChart } from './components/PlotChart';
import type {
  ClustersData,
  CooccurrenceData,
  FullStatsData,
  GameDescription,
  GeneratorResult,
  HistoryResponse,
  MonteCarloResult,
  OverviewData,
} from './types';

type TabKey =
  | 'overview'
  | 'user-games'
  | 'about'
  | 'frequencies'
  | 'distributions'
  | 'heatmap'
  | 'virada'
  | 'montecarlo'
  | 'generator'
  | 'history';

interface ImportedGame {
  id: number;
  numbers: number[];
  uploadDate: string;
  sourceLine: number;
}

const fmt = (v: number | null | undefined, d = 2) =>
  v === null || v === undefined
    ? '-'
    : v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });

const fmtInt = (v: number | null | undefined) =>
  v === null || v === undefined ? '-' : v.toLocaleString('pt-BR');

const fmtBRL = (v: number) =>
  v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

const NAV_ITEMS: Array<{ key: TabKey; label: string; icon: typeof BarChart3; virada?: boolean }> = [
  { key: 'overview', label: 'Visão Geral', icon: Activity },
  { key: 'user-games', label: 'Meus Jogos', icon: Upload },
  { key: 'frequencies', label: 'Frequências & Atrasos', icon: BarChart3 },
  { key: 'distributions', label: 'Padrões & Somas', icon: TrendingUp },
  { key: 'heatmap', label: 'Coocorrência & Clusters', icon: Grid3X3 },
  { key: 'virada', label: 'Mega da Virada', icon: Sparkles, virada: true },
  { key: 'montecarlo', label: 'Simulador Monte Carlo', icon: Dices },
  { key: 'generator', label: 'Gerador & Comparador', icon: CheckCircle2 },
  { key: 'history', label: 'Histórico & Relatórios', icon: History },
];

const PROJECT_VERSION = '1.0.0';
const PROJECT_COMMIT = '62f7a35';

export default function App() {
  const [tab, setTab] = useState<TabKey>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [overview, setOverview] = useState<OverviewData | null>(() => readCachedApi<OverviewData>('/api/overview'));
  const [stats, setStats] = useState<FullStatsData | null>(() => readCachedApi<FullStatsData>('/api/stats/full'));
  const [cooc, setCooc] = useState<CooccurrenceData | null>(null);
  const [clusters, setClusters] = useState<ClustersData | null>(null);
  const [history, setHistory] = useState<HistoryResponse | null>(null);
  const [loading, setLoading] = useState(() => {
    const cachedOverview = readCachedApi<OverviewData>('/api/overview');
    const cachedStats = readCachedApi<FullStatsData>('/api/stats/full');
    return !cachedOverview || !cachedStats;
  });
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string | null>(() =>
    readCachedApiUpdatedAt('/api/overview') ?? readCachedApiUpdatedAt('/api/stats/full'),
  );
  const [error, setError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [importedGames, setImportedGames] = useState<ImportedGame[]>(() => {
    try {
      const saved = localStorage.getItem('mega-analytics-imported-games');
      return saved ? (JSON.parse(saved) as ImportedGame[]) : [];
    } catch {
      return [];
    }
  });
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  // Frequencies window selector
  const [freqWindow, setFreqWindow] = useState<'all' | '500' | '200' | '100' | '50'>('all');

  // Monte Carlo state
  const [mcDraws, setMcDraws] = useState(100000);
  const [mcSeed, setMcSeed] = useState(42);
  const [mcLoading, setMcLoading] = useState(false);
  const [mcResult, setMcResult] = useState<MonteCarloResult | null>(null);

  // Generator state
  const [genMode, setGenMode] = useState<'random' | 'exploratory'>('exploratory');
  const [genQty, setGenQty] = useState(6);
  const [genSeed, setGenSeed] = useState('');
  const [sumMin, setSumMin] = useState(140);
  const [sumMax, setSumMax] = useState(225);
  const [maxConsec, setMaxConsec] = useState(1);
  const [maxPerDecade, setMaxPerDecade] = useState(2);
  const [allowedEvens, setAllowedEvens] = useState<number[]>([2, 3, 4]);
  const [avoidHist, setAvoidHist] = useState(false);
  const [genLoading, setGenLoading] = useState(false);
  const [genResult, setGenResult] = useState<GeneratorResult | null>(null);
  const [genError, setGenError] = useState<string | null>(null);

  // Comparator state
  const [picked, setPicked] = useState<number[]>([4, 5, 30, 33, 41, 52]);
  const [cmpResult, setCmpResult] = useState<GameDescription | null>(null);
  const [cmpLoading, setCmpLoading] = useState(false);

  async function loadAll() {
    const hasCachedData = overview !== null && stats !== null;
    setLoading(!hasCachedData);
    setRefreshing(true);
    setError(null);
    try {
      const [ov, st] = await Promise.all([api.overview(), api.fullStats()]);
      setOverview(ov);
      setStats(st);
      setLastUpdated(new Date().toLocaleString('pt-BR'));
    } catch (e) {
      if (!hasCachedData) {
        setError(e instanceof Error ? e.message : 'Erro ao conectar à API.');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [mobileMenuOpen]);

  useEffect(() => {
    if (tab === 'heatmap' && !cooc) {
      Promise.all([api.cooccurrence(), api.clusters()])
        .then(([c, cl]) => {
          setCooc(c);
          setClusters(cl);
        })
        .catch((e) => setError(e instanceof Error ? e.message : 'Erro ao carregar matriz.'));
    }
    if (tab === 'history') {
      api.history().then(setHistory).catch(() => { });
    }
  }, [tab, cooc]);

  async function handleSync() {
    setSyncing(true);
    setSyncMsg(null);
    try {
      const res = await api.sync();
      setSyncMsg(`Sincronização concluída! Base com ${fmtInt(res.validation.total_contests)} concursos (válida: ${res.validation.is_valid ? 'Sim' : 'Não'}).`);
      setCooc(null);
      setClusters(null);
      await loadAll();
    } catch (e) {
      setSyncMsg(`Erro na sincronização: ${e instanceof Error ? e.message : 'falha desconhecida'}`);
    } finally {
      setSyncing(false);
    }
  }

  async function handleRunMC() {
    setMcLoading(true);
    setError(null);
    try {
      const res = await api.runMonteCarlo(mcDraws, mcSeed);
      setMcResult(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro na simulação.');
    } finally {
      setMcLoading(false);
    }
  }

  async function handleGenerate() {
    setGenLoading(true);
    setGenError(null);
    try {
      const res = await api.generateGames({
        mode: genMode,
        quantity: genQty,
        seed: genSeed.trim() === '' ? null : Number(genSeed),
        sum_min: sumMin,
        sum_max: sumMax,
        max_consecutive_pairs: maxConsec,
        max_per_decade: maxPerDecade,
        allowed_evens: allowedEvens,
        avoid_historical_exact: avoidHist,
      });
      setGenResult(res);
    } catch (e) {
      setGenError(e instanceof Error ? e.message : 'Erro ao gerar jogos.');
    } finally {
      setGenLoading(false);
    }
  }

  async function handleCompare() {
    if (picked.length !== 6) return;
    setCmpLoading(true);
    try {
      const res = await api.compare(picked);
      setCmpResult(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao comparar.');
    } finally {
      setCmpLoading(false);
    }
  }

  function togglePick(num: number) {
    setPicked((prev) => {
      if (prev.includes(num)) return prev.filter((x) => x !== num);
      if (prev.length >= 6) return prev;
      return [...prev, num].sort((a, b) => a - b);
    });
  }

  function toggleEven(k: number) {
    setAllowedEvens((prev) => {
      if (prev.includes(k)) return prev.length > 1 ? prev.filter((x) => x !== k) : prev;
      return [...prev, k].sort((a, b) => a - b);
    });
  }

  function downloadGeneratedCsv() {
    if (!genResult) return;
    const rows = ['jogo;d1;d2;d3;d4;d5;d6;soma;pares;impares;perfil'];
    genResult.games.forEach((g, idx) => {
      rows.push([idx + 1, ...g.dezenas, g.soma, g.pares, g.impares, g.perfil_faixas].join(';'));
    });
    const blob = new Blob(['\ufeff' + rows.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mega_analytics_jogos_${genResult.mode}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function parseGamesCsv(text: string): ImportedGame[] {
    const uploadDate = new Date().toISOString();
    const lines = text.replace(/^\ufeff/, '').split(/\r?\n/);
    const games: ImportedGame[] = [];

    lines.forEach((rawLine, index) => {
      const line = rawLine
        .replace(/^\s*-\s*\[[^\]]*\]\s*[^\r\n]*?[?]\s*/u, '')
        .replace(/^\s*-\s*\[[^\]]*\]\s*/u, '')
        .trim();
      if (!line) return;

      const delimiter = line.includes(';') ? ';' : line.includes(',') ? ',' : '\t';
      const fields = line.split(delimiter).map((field) => field.trim());
      const first = fields[0].toLowerCase();
      if (['jogo', 'game', 'id', 'numero', 'números', 'numeros'].includes(first)) return;

      let numberFields = fields;
      if (/^\d{4}-\d{2}-\d{2}/.test(fields[0]) && fields.length > 1) {
        numberFields = fields.slice(1);
      } else if (/^\d{4}-\d{2}-\d{2}/.test(fields[1] ?? '') && fields.length > 2) {
        numberFields = fields.slice(2);
      } else if (fields.length > 6 && !/^\d+$/.test(fields[0])) {
        numberFields = fields.slice(1);
      }

      const numbers = numberFields
        .map((field) => field.replace(/[^\d]/g, ''))
        .filter((field) => field !== '')
        .map(Number);
      if (numbers.length === 0) return;

      games.push({
        id: games.length + 1,
        numbers,
        uploadDate,
        sourceLine: index + 1,
      });
    });

    return games;
  }

  function handleCsvUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setImportMessage(null);
    setImportError(null);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = parseGamesCsv(String(reader.result ?? ''));
        const invalid = parsed.filter(
          (game) => game.numbers.length !== 6 || game.numbers.some((number) => number < 1 || number > 60),
        );
        if (parsed.length === 0) {
          setImportError('Nenhum jogo válido foi encontrado no arquivo CSV.');
          return;
        }

        setImportedGames(parsed);
        localStorage.setItem('mega-analytics-imported-games', JSON.stringify(parsed));
        setImportMessage(
          `${parsed.length} jogo${parsed.length === 1 ? '' : 's'} importado${parsed.length === 1 ? '' : 's'}${invalid.length > 0 ? `; ${invalid.length} com quantidade/faixa de dezenas inválida` : ''
          }.`,
        );
      } catch {
        setImportError('Não foi possível ler o arquivo CSV.');
      }
    };
    reader.onerror = () => setImportError('Não foi possível ler o arquivo CSV.');
    reader.readAsText(file, 'UTF-8');
  }

  const latestOfficialContest = overview && overview.recent_contests.length > 0
    ? overview.recent_contests.reduce((latest, contest) => (contest.numero > latest.numero ? contest : latest))
    : null;
  const latestOfficialNumbers = latestOfficialContest?.dezenas ?? [];
  const validImportedGames = importedGames.filter(
    (game) => game.numbers.length === 6 && game.numbers.every((number) => number >= 1 && number <= 60),
  );
  const invalidImportedGames = importedGames.filter(
    (game) => game.numbers.length !== 6 || game.numbers.some((number) => number < 1 || number > 60),
  );
  const exactMatches = validImportedGames.filter(
    (game) => game.numbers.length === latestOfficialNumbers.length && game.numbers.every((number, index) => number === latestOfficialNumbers[index]),
  );

  const freqSeries = useMemo(() => {
    if (!stats) return null;
    const balls = stats.frequencies.all_balls;
    const x = balls.map((b) => String(b.dezena).padStart(2, '0'));
    let y: number[];
    let expected: number;
    if (freqWindow === 'all') {
      y = balls.map((b) => b.frequencia);
      expected = stats.frequencies.uniformity_test.expected_per_ball;
    } else {
      const key = `ultimos_${freqWindow}` as keyof typeof balls[0];
      y = balls.map((b) => Number(b[key] ?? 0));
      expected = Number(freqWindow) * 0.1;
    }
    return { x, y, expected };
  }, [stats, freqWindow]);

  return (
    <div className="app-shell">
      <button
        type="button"
        className="mobile-menu-trigger"
        aria-label="Abrir menu"
        aria-expanded={mobileMenuOpen}
        onClick={() => setMobileMenuOpen(true)}
      >
        <Menu size={20} />
        <span>Mega Analytics</span>
      </button>

      {mobileMenuOpen && (
        <button
          type="button"
          className="mobile-menu-overlay"
          aria-label="Fechar menu"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      <aside className={`sidebar ${mobileMenuOpen ? 'mobile-open' : ''}`}>
        <div className="brand">
          <div className="brand-mark">M</div>
          <div>
            <div className="brand-title">Mega Analytics</div>
            <div className="brand-sub">Inteligência Estatística</div>
          </div>
          <button
            type="button"
            className="mobile-menu-close"
            aria-label="Fechar menu"
            onClick={() => setMobileMenuOpen(false)}
          >
            <X size={20} />
          </button>
        </div>

        <nav className="nav-list">
          {NAV_ITEMS.map(({ key, label, icon: Icon, virada }) => (
            <button
              key={key}
              className={`nav-btn ${tab === key ? 'active' : ''} ${virada ? 'virada' : ''}`}
              onClick={() => {
                setTab(key);
                setMobileMenuOpen(false);
              }}
            >
              <Icon size={16} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <nav className="about-nav">
          <button
            type="button"
            className={`nav-btn ${tab === 'about' ? 'active' : ''}`}
            onClick={() => {
              setTab('about');
              setMobileMenuOpen(false);
            }}
          >
            <Info size={16} />
            <span>Sobre</span>
          </button>
        </nav>

        <div className="sidebar-footer">
          <strong>Rigor Probabilístico</strong>
          <br />
          C(60, 6) = <strong>50.063.860</strong>
          <br />
          Aposta simples: <strong>1 em 50.063.860</strong>
          <br />
          Dados oficiais Loterias Caixa.
        </div>
      </aside>

      <main className="main">
        {loading && (
          <div className="loading-skeleton" aria-label="Carregando dados">
            <div className="skeleton skeleton-title" />
            <div className="skeleton skeleton-subtitle" />
            <div className="kpi-grid">
              {[0, 1, 2, 3].map((item) => <div className="skeleton skeleton-card" key={item} />)}
            </div>
            <div className="skeleton skeleton-panel" />
          </div>
        )}
        {refreshing && (
          <div className="refresh-indicator" role="status">
            <RefreshCw size={14} className="spin" />
            Atualizando dados em segundo plano…
          </div>
        )}
        {lastUpdated && !loading && (
          <div className="last-updated">Última atualização desta sessão: {lastUpdated}</div>
        )}
        {!loading && error && (
          <div className="banner error">
            <ShieldAlert size={18} />
            <div>{error}</div>
          </div>
        )}

        {!loading && overview && stats && (
          <>
            {/* OVERVIEW */}
            {tab === 'overview' && (
              <>
                <div className="topbar">
                  <div>
                    <h1 className="page-title">Visão Geral do Histórico</h1>
                    <p className="page-sub">
                      Concurso #{overview.metadata.primeiro_concurso} ({overview.metadata.primeira_data}) até #{overview.metadata.ultimo_concurso} ({overview.metadata.ultima_data})
                    </p>
                  </div>
                  <div className="actions-row">
                    <button className="btn" onClick={handleSync} disabled={syncing}>
                      <RefreshCw size={15} className={syncing ? 'spin' : ''} />
                      {syncing ? 'Sincronizando Caixa...' : 'Atualizar via Caixa'}
                    </button>
                    <a className="btn primary" href="/api/export/pdf" target="_blank" rel="noreferrer">
                      <Download size={15} />
                      Exportar PDF
                    </a>
                  </div>
                </div>

                {syncMsg && (
                  <div className="banner info">
                    <Info size={16} />
                    <div>{syncMsg}</div>
                  </div>
                )}

                <div className="banner info">
                  <Info size={16} />
                  <div>
                    <strong>Transparência Estatística:</strong> {overview.disclaimer}
                  </div>
                </div>

                <div className="kpi-grid">
                  <div className="kpi-card">
                    <div className="kpi-label">Concursos Oficiais</div>
                    <div className="kpi-value">{fmtInt(overview.metadata.total_concursos)}</div>
                    <div className="kpi-foot">{fmtInt(overview.metadata.total_regulares)} regulares + {overview.metadata.total_mega_da_virada} Virada</div>
                  </div>
                  <div className="kpi-card">
                    <div className="kpi-label">Integridade da Base</div>
                    <div className="kpi-value" style={{ color: overview.validation.is_valid ? '#34d399' : '#fbbf24' }}>
                      {overview.validation.is_valid ? 'APROVADA' : 'ALERTA'}
                    </div>
                    <div className="kpi-foot">{overview.validation.missing_count} ausentes · {overview.validation.anomaly_count} anomalias</div>
                  </div>
                  <div className="kpi-card">
                    <div className="kpi-label">Uniformidade (χ² ajustado)</div>
                    <div className="kpi-value">{fmt(overview.uniformity.adjusted_chi2)}</div>
                    <div className="kpi-foot">df = {overview.uniformity.df} · p = {fmt(overview.uniformity.p_value, 4)}</div>
                  </div>
                  <div className="kpi-card">
                    <div className="kpi-label">Soma Média vs Teórica</div>
                    <div className="kpi-value">{fmt(overview.sum_summary.mean)}</div>
                    <div className="kpi-foot">Teórico: {fmt(overview.sum_summary.theoretical_mean)} (DP {fmt(overview.sum_summary.std)} vs {fmt(overview.sum_summary.theoretical_std)})</div>
                  </div>
                </div>

                <div className="card">
                  <div className="card-header">
                    <div>
                      <h2 className="card-title">Últimos 15 Concursos Oficiais</h2>
                      <p className="card-sub">Fonte primária: API oficial das Loterias Caixa (armazenamento local auditado em SQLite)</p>
                    </div>
                  </div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Concurso</th>
                          <th>Data</th>
                          <th>Dezenas</th>
                          <th>Soma</th>
                          <th>P/I</th>
                          <th>Ganhadores (6)</th>
                          <th>Arrecadação</th>
                          <th>Tipo</th>
                        </tr>
                      </thead>
                      <tbody>
                        {overview.recent_contests.map((c) => (
                          <tr key={c.numero}>
                            <td className="mono">#{c.numero}</td>
                            <td className="mono">{c.data_apuracao}</td>
                            <td>
                              <div className="balls-row">
                                {c.dezenas.map((d) => (
                                  <Ball key={d} n={d} size="sm" variant={c.is_mega_da_virada ? 'virada' : 'default'} />
                                ))}
                              </div>
                            </td>
                            <td className="mono">{c.soma}</td>
                            <td className="mono">{c.pares}/{c.impares}</td>
                            <td className="mono">{c.ganhadores_sena}</td>
                            <td className="mono">{c.valor_arrecadado > 0 ? fmtBRL(c.valor_arrecadado) : '-'}</td>
                            <td>
                              {c.is_mega_da_virada ? (
                                <span className="badge gold">Virada {c.virada_year}</span>
                              ) : (
                                <span className="badge muted">Regular</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}

            {/* ABOUT */}
            {tab === 'about' && (
              <>
                <div className="topbar">
                  <div>
                    <h1 className="page-title">Sobre o Mega Analytics</h1>
                    <p className="page-sub">Informações sobre a aplicação, tecnologias utilizadas e versão.</p>
                  </div>
                </div>

                <div className="grid-2 about-grid">
                  <div className="card about-card">
                    <div className="brand-mark about-brand-mark">M</div>
                    <h2 className="card-title">Mega Analytics</h2>
                    <p className="card-sub">
                        Projeto desenvolvido por
                        {' '}
                        <a
                          className="about-link"
                          href="https://github.com/paulosantosdevv"
                          target="_blank"
                          rel="noreferrer"
                        >
                          <strong>Paulo Santos</strong>
                        </a>
                        {' '}
                        com a colaboração de
                        {' '}
                        <a
                          className="about-link"
                          href="https://github.com/ManassesGoncalves"
                          target="_blank"
                          rel="noreferrer"
                        >
                          <strong>Manassés Gonçalves</strong>
                        </a>
                        .
                    </p>
                  </div>

                  <div className="card">
                    <h2 className="card-title">Versão do Projeto</h2>
                    <div className="about-version">
                      <span className="badge ok">v{PROJECT_VERSION}</span>
                      <span className="mono">Commit base: {PROJECT_COMMIT}</span>
                    </div>
                    <p className="card-sub">
                      Número do commit corresponde à versão-base utilizada nesta entrega.
                    </p>
                  </div>

                  <div className="card">
                    <h2 className="card-title">Frontend</h2>
                    <ul className="about-list">
                      <li>React 18 e TypeScript</li>
                      <li>Vite</li>
                      <li>Lucide React</li>
                      <li>Plotly</li>
                      <li>CSS responsivo</li>
                    </ul>
                  </div>

                  <div className="card">
                    <h2 className="card-title">Backend e Dados</h2>
                    <ul className="about-list">
                      <li>Python e FastAPI</li>
                      <li>SQLite</li>
                      <li>Pydantic</li>
                      <li>NumPy, SciPy e scikit-learn</li>
                      <li>Pandas e Statsmodels</li>
                      <li>API oficial das Loterias Caixa</li>
                    </ul>
                  </div>
                </div>

                <div className="banner info">
                  <Info size={16} />
                  <div>
                    Os dados históricos são apresentados para fins estatísticos e educacionais.
                    Resultados passados não aumentam as probabilidades futuras.
                  </div>
                </div>
              </>
            )}

            {/* USER GAMES */}
            {tab === 'user-games' && (
              <>
                <div className="topbar">
                  <div>
                    <h1 className="page-title">Meus Jogos</h1>
                    <p className="page-sub">Importe seus jogos em CSV e compare com o último concurso recebido pela API oficial.</p>
                  </div>
                  <label className="btn primary upload-btn">
                    <Upload size={15} />
                    Importar CSV
                    <input type="file" accept=".csv,text/csv" onChange={handleCsvUpload} />
                  </label>
                </div>

                {importError && (
                  <div className="banner error">
                    <ShieldAlert size={18} />
                    <div>{importError}</div>
                  </div>
                )}
                {importMessage && (
                  <div className="banner info">
                    <CheckCircle2 size={16} />
                    <div>{importMessage}</div>
                  </div>
                )}

                <div className="kpi-grid">
                  <div className="kpi-card">
                    <div className="kpi-label">Concurso Oficial</div>
                    <div className="kpi-value">#{latestOfficialContest ? fmtInt(latestOfficialContest.numero) : '-'}</div>
                    <div className="kpi-foot">
                      {latestOfficialContest?.data_apuracao ?? 'Último concurso disponível'}
                    </div>
                  </div>
                  <div className="kpi-card">
                    <div className="kpi-label">Quantidade de Jogos</div>
                    <div className="kpi-value">{fmtInt(importedGames.length)}</div>
                    <div className="kpi-foot">{validImportedGames.length} válidos · {invalidImportedGames.length} com divergência</div>
                  </div>
                  <div className={`kpi-card ${invalidImportedGames.length > 0 ? 'kpi-warning' : ''}`}>
                    <div className="kpi-label">Dezenas dos Jogos</div>
                    <div className="kpi-value">{invalidImportedGames.length === 0 ? 'Todas com 6' : `${invalidImportedGames.length} divergente${invalidImportedGames.length === 1 ? '' : 's'}`}</div>
                    <div className="kpi-foot">
                      {invalidImportedGames.length === 0
                        ? 'Nenhuma quantidade de dezenas diferente'
                        : invalidImportedGames.map((game) => `Jogo ${game.id} (${game.numbers.length})`).join(' · ')}
                    </div>
                  </div>
                </div>

                <div className="grid-2">
                  <div className="card user-result-card">
                    <div className="card-header">
                      <div>
                        <h2 className="card-title">Última Dezena Recebida pela API</h2>
                        <p className="card-sub">Resultado oficial do concurso #{latestOfficialContest ? fmtInt(latestOfficialContest.numero) : '-'}</p>
                      </div>
                      {latestOfficialContest && (
                        <span className="badge ok">{latestOfficialContest.data_apuracao}</span>
                      )}
                    </div>
                    {latestOfficialNumbers.length > 0 ? (
                      <div className="balls-row large-balls">
                        {latestOfficialNumbers.map((number) => <Ball key={number} n={number} />)}
                      </div>
                    ) : (
                      <div className="kpi-foot">Nenhum resultado recebido pela API.</div>
                    )}
                  </div>

                  <div className={`card user-result-card ${exactMatches.length > 0 ? 'exact-match-card' : ''}`}>
                    <div className="card-header">
                      <div>
                        <h2 className="card-title">Resultado Exato do CSV</h2>
                        <p className="card-sub">
                          Jogos que possuem exatamente a mesma sequência recebida pela API
                        </p>
                      </div>
                      <span className={`badge ${exactMatches.length > 0 ? 'ok' : 'muted'}`}>
                        {exactMatches.length} encontrado{exactMatches.length === 1 ? '' : 's'}
                      </span>
                    </div>
                    {exactMatches.length > 0 ? (
                      exactMatches.map((game) => (
                        <div className="exact-match-row" key={game.id}>
                          <strong>Jogo {game.id}</strong>
                          <div className="balls-row">
                            {game.numbers.map((number) => <Ball key={number} n={number} />)}
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="kpi-foot">Nenhuma sequência exata encontrada nos jogos importados.</div>
                    )}
                  </div>
                </div>

                <div className="card">
                  <div className="card-header">
                    <div>
                      <h2 className="card-title">Jogos Importados</h2>
                      <p className="card-sub">Lista dos jogos do CSV com a quantidade de acertos no último concurso oficial.</p>
                    </div>
                  </div>
                  {importedGames.length > 0 ? (
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>#</th>
                            <th>Data do Upload</th>
                            <th>Números do CSV</th>
                            <th>Acertos</th>
                          </tr>
                        </thead>
                        <tbody>
                          {[...importedGames]
                            .sort((a, b) => {
                              const hitsA = a.numbers.filter((number) => latestOfficialNumbers.includes(number)).length;
                              const hitsB = b.numbers.filter((number) => latestOfficialNumbers.includes(number)).length;
                              return hitsB - hitsA;
                            })
                            .map((game) => {
                              const hits = game.numbers.filter((number) => latestOfficialNumbers.includes(number)).length;
                              const invalid = game.numbers.length !== 6 || game.numbers.some((number) => number < 1 || number > 60);
                              return (
                                <tr key={game.id} className={invalid ? 'invalid-row' : ''}>
                                  <td className="mono">{game.id}</td>
                                  <td className="mono">{new Date(game.uploadDate).toLocaleString('pt-BR')}</td>
                                  <td>
                                    <div className="balls-row">
                                      {game.numbers.map((number, index) => (
                                        <Ball
                                          key={`${game.id}-${index}-${number}`}
                                          n={number}
                                          size="sm"
                                          variant={latestOfficialNumbers.includes(number) ? 'default' : 'neutral'}
                                        />
                                      ))}
                                    </div>
                                  </td>
                                  <td>
                                    <span className={`badge ${hits >= 4 ? 'ok' : hits > 0 ? 'gold' : 'muted'}`}>
                                      {hits} acerto{hits === 1 ? '' : 's'}
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="empty-state">
                      <Upload size={28} />
                      <strong>Nenhum CSV importado</strong>
                      <span>Selecione um arquivo CSV com seis dezenas por jogo.</span>
                    </div>
                  )}
                </div>
              </>
            )}

            {/* FREQUENCIES & DELAYS */}
            {tab === 'frequencies' && freqSeries && (
              <>
                <div className="topbar">
                  <div>
                    <h1 className="page-title">Frequências & Atrasos das Dezenas</h1>
                    <p className="page-sub">Frequência absoluta, janelas móveis e intervalos históricos (01 a 60)</p>
                  </div>
                  <div className="btn-group">
                    {(['all', '500', '200', '100', '50'] as const).map((w) => (
                      <button key={w} className={`seg-btn ${freqWindow === w ? 'active' : ''}`} onClick={() => setFreqWindow(w)}>
                        {w === 'all' ? 'Completo' : `Últ. ${w}`}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="card">
                  <div className="card-header">
                    <div>
                      <h2 className="card-title">
                        Frequência por Dezena ({freqWindow === 'all' ? 'Histórico Completo' : `Últimos ${freqWindow} concursos`})
                      </h2>
                      <p className="card-sub">
                        Linha tracejada: valor teórico esperado ({fmt(freqSeries.expected)} aparições) · χ² ajustado global = {fmt(stats.frequencies.uniformity_test.adjusted_chi2)} (p = {fmt(stats.frequencies.uniformity_test.p_value, 4)})
                      </p>
                    </div>
                  </div>
                  <PlotChart
                    height={360}
                    data={[
                      {
                        type: 'bar',
                        x: freqSeries.x,
                        y: freqSeries.y,
                        name: 'Aparições',
                        marker: { color: '#10b981' },
                      },
                      {
                        type: 'scatter',
                        mode: 'lines',
                        x: freqSeries.x,
                        y: freqSeries.x.map(() => freqSeries.expected),
                        name: 'Esperado teórico',
                        line: { color: '#f59e0b', dash: 'dash', width: 2 },
                      },
                    ]}
                    layout={{ yaxis: { title: 'Aparições' }, xaxis: { title: 'Dezena', type: 'category' } }}
                  />
                </div>

                <div className="grid-2">
                  <div className="card">
                    <h2 className="card-title" style={{ marginBottom: 12 }}>Top 10 Mais Sorteadas (Histórico)</h2>
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>Dezena</th>
                            <th>Freq.</th>
                            <th>%</th>
                            <th>Desvio</th>
                            <th>Z</th>
                            <th>IC 95%</th>
                          </tr>
                        </thead>
                        <tbody>
                          {stats.frequencies.top_10.map((b) => (
                            <tr key={b.dezena}>
                              <td><Ball n={b.dezena} size="sm" /></td>
                              <td className="mono">{b.frequencia}</td>
                              <td className="mono">{fmt(b.percentual_concursos)}%</td>
                              <td className="mono" style={{ color: '#34d399' }}>+{fmt(b.desvio)}</td>
                              <td className="mono">{fmt(b.z_score)}</td>
                              <td className="mono">[{fmt(b.ic95_inf_pct, 1)}–{fmt(b.ic95_sup_pct, 1)}]%</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="card">
                    <h2 className="card-title" style={{ marginBottom: 12 }}>Top 10 Menos Sorteadas (Histórico)</h2>
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>Dezena</th>
                            <th>Freq.</th>
                            <th>%</th>
                            <th>Desvio</th>
                            <th>Z</th>
                            <th>IC 95%</th>
                          </tr>
                        </thead>
                        <tbody>
                          {stats.frequencies.bottom_10.map((b) => (
                            <tr key={b.dezena}>
                              <td><Ball n={b.dezena} size="sm" variant="neutral" /></td>
                              <td className="mono">{b.frequencia}</td>
                              <td className="mono">{fmt(b.percentual_concursos)}%</td>
                              <td className="mono" style={{ color: '#f87171' }}>{fmt(b.desvio)}</td>
                              <td className="mono">{fmt(b.z_score)}</td>
                              <td className="mono">[{fmt(b.ic95_inf_pct, 1)}–{fmt(b.ic95_sup_pct, 1)}]%</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                <div className="banner warn">
                  <ShieldAlert size={17} />
                  <div><strong>Atenção à Falácia do Apostador:</strong> {stats.delays.warning}</div>
                </div>

                <div className="card">
                  <h2 className="card-title" style={{ marginBottom: 12 }}>Atraso Atual por Dezena (vs Intervalo Teórico = 9,00 concursos)</h2>
                  <PlotChart
                    height={300}
                    data={[
                      {
                        type: 'bar',
                        x: stats.delays.all_balls.map((b) => String(b.dezena).padStart(2, '0')),
                        y: stats.delays.all_balls.map((b) => b.atraso_atual),
                        name: 'Atraso atual',
                        marker: { color: '#38bdf8' },
                      },
                      {
                        type: 'scatter',
                        mode: 'lines',
                        x: stats.delays.all_balls.map((b) => String(b.dezena).padStart(2, '0')),
                        y: stats.delays.all_balls.map(() => 9),
                        name: 'Intervalo médio teórico (9)',
                        line: { color: '#f59e0b', dash: 'dash', width: 2 },
                      },
                    ]}
                    layout={{ xaxis: { type: 'category' }, yaxis: { title: 'Concursos sem sair' } }}
                  />
                </div>
              </>
            )}

            {/* DISTRIBUTIONS */}
            {tab === 'distributions' && (
              <>
                <div className="topbar">
                  <div>
                    <h1 className="page-title">Padrões, Paridade, Faixas & Somas</h1>
                    <p className="page-sub">Comparação direta entre frequências observadas e distribuições combinatórias exatas</p>
                  </div>
                </div>

                <div className="grid-2">
                  <div className="card">
                    <h2 className="card-title">Distribuição Pares vs Ímpares</h2>
                    <p className="card-sub" style={{ marginBottom: 10 }}>
                      χ² = {fmt(stats.parity.chi2_test.chi2)} · p = {fmt(stats.parity.chi2_test.p_value, 4)}
                    </p>
                    <PlotChart
                      height={300}
                      data={[
                        {
                          type: 'bar',
                          name: 'Observado (%)',
                          x: stats.parity.distribution.map((r) => `${r.pares}P / ${r.impares}I`),
                          y: stats.parity.distribution.map((r) => r.percentual_observado),
                          marker: { color: '#10b981' },
                        },
                        {
                          type: 'bar',
                          name: 'Teórico exato (%)',
                          x: stats.parity.distribution.map((r) => `${r.pares}P / ${r.impares}I`),
                          y: stats.parity.distribution.map((r) => r.probabilidade_teorica_pct),
                          marker: { color: '#475569' },
                        },
                      ]}
                      layout={{ barmode: 'group', yaxis: { title: '%' } }}
                    />
                  </div>

                  <div className="card">
                    <h2 className="card-title">Distribuição por Faixas (01–10 até 51–60)</h2>
                    <p className="card-sub" style={{ marginBottom: 10 }}>
                      Esperado: {fmt(stats.metadata.total_concursos, 0)} bolas por faixa (16,67%)
                    </p>
                    <PlotChart
                      height={300}
                      data={[
                        {
                          type: 'bar',
                          name: 'Observado',
                          x: stats.ranges.decade_bands.map((b) => b.faixa),
                          y: stats.ranges.decade_bands.map((b) => b.observado),
                          marker: { color: '#38bdf8' },
                        },
                        {
                          type: 'scatter',
                          mode: 'lines',
                          name: 'Esperado',
                          x: stats.ranges.decade_bands.map((b) => b.faixa),
                          y: stats.ranges.decade_bands.map((b) => b.esperado),
                          line: { color: '#f59e0b', dash: 'dash', width: 2 },
                        },
                      ]}
                      layout={{ yaxis: { title: 'Bolas sorteadas' } }}
                    />
                  </div>
                </div>

                <div className="card">
                  <div className="card-header">
                    <div>
                      <h2 className="card-title">Soma das 6 Dezenas — Observado vs Curva Combinatória Exata (DP)</h2>
                      <p className="card-sub">
                        Mín {stats.sums.min} · Q1 {fmt(stats.sums.q1, 1)} · Mediana {fmt(stats.sums.median, 1)} · Média {fmt(stats.sums.mean)} (teór. {fmt(stats.sums.theoretical_mean)}) · Q3 {fmt(stats.sums.q3, 1)} · Máx {stats.sums.max} · KS D = {fmt(stats.sums.ks_test_vs_exact_combinatorial.d_statistic, 4)} (p = {fmt(stats.sums.ks_test_vs_exact_combinatorial.p_value_asymptotic_conservative, 4)})
                      </p>
                    </div>
                  </div>
                  <PlotChart
                    height={330}
                    data={[
                      {
                        type: 'histogram',
                        x: stats.sum_observed_values,
                        histnorm: 'percent',
                        xbins: { start: 20, end: 350, size: 10 },
                        name: 'Histórico (% por faixa de 10)',
                        marker: { color: 'rgba(16, 185, 129, 0.55)', line: { color: '#10b981', width: 1 } },
                      },
                      {
                        type: 'scatter',
                        mode: 'lines',
                        x: stats.sum_theoretical_curve.sums,
                        y: stats.sum_theoretical_curve.probabilities_pct.map((p) => p * 10),
                        name: 'Teórico exato (escalado p/ bin 10)',
                        line: { color: '#f59e0b', width: 2.5 },
                      },
                    ]}
                    layout={{ xaxis: { title: 'Soma das 6 dezenas' }, yaxis: { title: '%' } }}
                  />
                </div>

                <div className="grid-2">
                  <div className="card">
                    <h2 className="card-title">Pares Consecutivos por Sorteio</h2>
                    <p className="card-sub" style={{ marginBottom: 10 }}>
                      Média obs.: {fmt(stats.sequences.mean_consecutive_pairs_observed, 4)} · Teórico: {fmt(stats.sequences.mean_consecutive_pairs_theoretical, 4)} · {fmt(stats.sequences.draws_with_at_least_one_consecutive_pair_pct)}% têm ≥ 1 par
                    </p>
                    <PlotChart
                      height={260}
                      data={[
                        {
                          type: 'bar',
                          name: 'Observado (%)',
                          x: stats.sequences.distribution.map((r) => `${r.pares_consecutivos} par(es)`),
                          y: stats.sequences.distribution.map((r) => r.percentual_observado),
                          marker: { color: '#10b981' },
                        },
                        {
                          type: 'bar',
                          name: 'Teórico (%)',
                          x: stats.sequences.distribution.map((r) => `${r.pares_consecutivos} par(es)`),
                          y: stats.sequences.distribution.map((r) => r.probabilidade_teorica_pct),
                          marker: { color: '#475569' },
                        },
                      ]}
                      layout={{ barmode: 'group', yaxis: { title: '%' } }}
                    />
                  </div>

                  <div className="card">
                    <h2 className="card-title">Repetições entre Concursos Consecutivos</h2>
                    <p className="card-sub" style={{ marginBottom: 10 }}>
                      Média obs.: {fmt(stats.repetitions.mean_overlap_consecutive, 4)} vs teórico 0,6000 · Combinações 6/6 idênticas: {stats.repetitions.combinacoes_identicas_na_historia.length}
                    </p>
                    <PlotChart
                      height={260}
                      data={[
                        {
                          type: 'bar',
                          name: 'Observado (%)',
                          x: stats.repetitions.distribution.map((r) => `${r.repetidas} rep.`),
                          y: stats.repetitions.distribution.map((r) => r.percentual_observado),
                          marker: { color: '#38bdf8' },
                        },
                        {
                          type: 'bar',
                          name: 'Teórico (%)',
                          x: stats.repetitions.distribution.map((r) => `${r.repetidas} rep.`),
                          y: stats.repetitions.distribution.map((r) => r.probabilidade_teorica_pct),
                          marker: { color: '#475569' },
                        },
                      ]}
                      layout={{ barmode: 'group', yaxis: { title: '%' } }}
                    />
                  </div>
                </div>

                <div className="grid-2">
                  <div className="card">
                    <h2 className="card-title" style={{ marginBottom: 10 }}>Dezenas por Posição Ordenada (d1..d6)</h2>
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>Posição</th>
                            <th>Média Obs.</th>
                            <th>Teórica</th>
                            <th>Mediana</th>
                            <th>DP</th>
                            <th>Mín–Máx</th>
                          </tr>
                        </thead>
                        <tbody>
                          {stats.positions.positions.map((p) => (
                            <tr key={p.posicao}>
                              <td className="mono">d{p.posicao}</td>
                              <td className="mono">{fmt(p.media_observada)}</td>
                              <td className="mono">{fmt(p.media_teorica)}</td>
                              <td className="mono">{fmt(p.mediana, 1)}</td>
                              <td className="mono">{fmt(p.desvio_padrao)}</td>
                              <td className="mono">{String(p.min).padStart(2, '0')}–{String(p.max).padStart(2, '0')}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="card">
                    <h2 className="card-title" style={{ marginBottom: 10 }}>Estabilidade por Períodos (500 concursos)</h2>
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>Período</th>
                            <th>N</th>
                            <th>Soma Média</th>
                            <th>Pares</th>
                            <th>χ² Unif.</th>
                            <th>p-valor</th>
                          </tr>
                        </thead>
                        <tbody>
                          {stats.periods.map((p) => (
                            <tr key={p.inicio_concurso}>
                              <td className="mono">{p.inicio_data.slice(0, 4)}–{p.fim_data.slice(0, 4)}</td>
                              <td className="mono">{p.n_concursos}</td>
                              <td className="mono">{fmt(p.soma_media)}</td>
                              <td className="mono">{fmt(p.pares_medio, 3)}</td>
                              <td className="mono">{fmt(p.chi2_ajustado_uniformidade)}</td>
                              <td className="mono" style={{ color: p.p_valor_uniformidade < 0.05 ? '#fbbf24' : '#34d399' }}>
                                {fmt(p.p_valor_uniformidade, 4)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* HEATMAP & CLUSTERS */}
            {tab === 'heatmap' && (
              <>
                <div className="topbar">
                  <div>
                    <h1 className="page-title">Mapa de Calor, Duplas/Trincas & Clusters</h1>
                    <p className="page-sub">Coocorrência 60×60, correção múltipla (FDR-BH e Bonferroni) e análise exploratória PCA/K-Means</p>
                  </div>
                </div>

                {!cooc || !clusters ? (
                  <div className="loader">Calculando matriz 60×60 e agrupamentos PCA...</div>
                ) : (
                  <>
                    <div className="card">
                      <h2 className="card-title">Heatmap de Desvio de Coocorrência (Observado − Esperado)</h2>
                      <p className="card-sub" style={{ marginBottom: 10 }}>
                        Esperado por dupla: {fmt(cooc.expected_pair)} ocorrências · Passe o mouse para inspecionar qualquer par.
                      </p>
                      <PlotChart
                        height={540}
                        data={[
                          (() => {
                            const maxAbs = Math.max(
                              1,
                              ...cooc.deviation_off_diagonal.flat().map((v) => Math.abs(v)),
                            );
                            return {
                              type: 'heatmap' as const,
                              x: cooc.labels,
                              y: cooc.labels,
                              z: cooc.deviation_off_diagonal,
                              colorscale: 'RdBu',
                              zmin: -maxAbs,
                              zmax: maxAbs,
                              colorbar: { title: { text: 'Desvio' } },
                            };
                          })(),
                        ]}
                        layout={{
                          xaxis: { title: 'Dezena', dtick: 2 },
                          yaxis: { title: 'Dezena', dtick: 2, autorange: 'reversed' },
                          margin: { l: 48, r: 20, t: 16, b: 48 },
                        }}
                      />
                    </div>

                    <div className="grid-2">
                      <div className="card">
                        <h2 className="card-title">Duplas (1.770 testadas)</h2>
                        <p className="card-sub" style={{ marginBottom: 10 }}>
                          p &lt; 0,05 bruto: <strong>{stats.pairs_and_triples.pairs.significativas_p_bruto_05}</strong> (esp. acaso: {stats.pairs_and_triples.pairs.esperado_falsos_positivos_bruto_05}) · FDR-BH: <strong>{stats.pairs_and_triples.pairs.significativas_fdr_bh_05}</strong> · Bonferroni: <strong>{stats.pairs_and_triples.pairs.significativas_bonferroni_05}</strong>
                        </p>
                        <div className="table-wrap">
                          <table>
                            <thead>
                              <tr><th>Dupla</th><th>Obs.</th><th>Esp.</th><th>p bruto</th><th>q FDR</th><th>Sig.?</th></tr>
                            </thead>
                            <tbody>
                              {stats.pairs_and_triples.pairs.top.slice(0, 10).map((r) => (
                                <tr key={r.combinacao.join('-')}>
                                  <td className="mono">{r.combinacao.map((x) => String(x).padStart(2, '0')).join('-')}</td>
                                  <td className="mono">{r.observado}</td>
                                  <td className="mono">{fmt(r.esperado)}</td>
                                  <td className="mono">{fmt(r.p_valor_bruto, 4)}</td>
                                  <td className="mono">{fmt(r.q_valor_fdr_bh, 4)}</td>
                                  <td><span className={`badge ${r.significativo_fdr_05 ? 'ok' : 'muted'}`}>{r.significativo_fdr_05 ? 'Sim' : 'Não'}</span></td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      <div className="card">
                        <h2 className="card-title">Trincas (34.220 testadas)</h2>
                        <p className="card-sub" style={{ marginBottom: 10 }}>
                          p &lt; 0,05 bruto: <strong>{stats.pairs_and_triples.triples.significativas_p_bruto_05}</strong> (esp. acaso: {stats.pairs_and_triples.triples.esperado_falsos_positivos_bruto_05}) · FDR-BH: <strong>{stats.pairs_and_triples.triples.significativas_fdr_bh_05}</strong> · Bonferroni: <strong>{stats.pairs_and_triples.triples.significativas_bonferroni_05}</strong>
                        </p>
                        <div className="table-wrap">
                          <table>
                            <thead>
                              <tr><th>Trinca</th><th>Obs.</th><th>Esp.</th><th>p bruto</th><th>q FDR</th><th>Sig.?</th></tr>
                            </thead>
                            <tbody>
                              {stats.pairs_and_triples.triples.top.slice(0, 10).map((r) => (
                                <tr key={r.combinacao.join('-')}>
                                  <td className="mono">{r.combinacao.map((x) => String(x).padStart(2, '0')).join('-')}</td>
                                  <td className="mono">{r.observado}</td>
                                  <td className="mono">{fmt(r.esperado)}</td>
                                  <td className="mono">{fmt(r.p_valor_bruto, 4)}</td>
                                  <td className="mono">{fmt(r.q_valor_fdr_bh, 4)}</td>
                                  <td><span className={`badge ${r.significativo_fdr_05 ? 'ok' : 'muted'}`}>{r.significativo_fdr_05 ? 'Sim' : 'Não'}</span></td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>

                    <div className="card">
                      <h2 className="card-title">Agrupamento Exploratório (PCA + K-Means)</h2>
                      <p className="card-sub" style={{ marginBottom: 10 }}>
                        {clusters.disclaimer} (Variância explicada: {clusters.explained_variance_ratio.map((x) => `${(x * 100).toFixed(1)}%`).join(' + ')})
                      </p>
                      <PlotChart
                        height={380}
                        data={[
                          ...[0, 1, 2, 3].map((k) => {
                            const pts = clusters.points.filter((p) => !p.is_virada && p.cluster === k);
                            return {
                              type: 'scatter' as const,
                              mode: 'markers' as const,
                              name: `Cluster ${k}`,
                              x: pts.map((p) => p.pc1),
                              y: pts.map((p) => p.pc2),
                              text: pts.map((p) => `#${p.numero} (${p.data}) soma=${p.soma} pares=${p.pares}`),
                              marker: { size: 6, opacity: 0.72 },
                            };
                          }),
                          {
                            type: 'scatter' as const,
                            mode: 'markers' as const,
                            name: 'Mega da Virada',
                            x: clusters.points.filter((p) => p.is_virada).map((p) => p.pc1),
                            y: clusters.points.filter((p) => p.is_virada).map((p) => p.pc2),
                            text: clusters.points.filter((p) => p.is_virada).map((p) => `VIRADA #${p.numero} (${p.data})`),
                            marker: { size: 11, color: '#f59e0b', symbol: 'star', line: { color: '#fff', width: 1 } },
                          },
                        ]}
                        layout={{ xaxis: { title: 'PC1' }, yaxis: { title: 'PC2' } }}
                      />
                    </div>
                  </>
                )}
              </>
            )}

            {/* MEGA DA VIRADA */}
            {tab === 'virada' && (
              <>
                <div className="topbar">
                  <div>
                    <h1 className="page-title" style={{ color: '#fcd34d' }}>Painel Exclusivo — Mega da Virada</h1>
                    <p className="page-sub">Análise isolada de todas as {stats.mega_da_virada.n_edicoes} edições especiais (2009–2025)</p>
                  </div>
                  <a className="btn gold" href="/api/export/csv?dataset=virada">
                    <Download size={15} />
                    Exportar CSV Virada
                  </a>
                </div>

                <div className="banner warn">
                  <ShieldAlert size={18} />
                  <div>{stats.mega_da_virada.small_sample_warning}</div>
                </div>

                <div className="kpi-grid">
                  <div className="kpi-card">
                    <div className="kpi-label">Edições Auditadas</div>
                    <div className="kpi-value" style={{ color: '#fcd34d' }}>{stats.mega_da_virada.n_edicoes}</div>
                    <div className="kpi-foot">2009 (#1140) até 2025 (#2955)</div>
                  </div>
                  <div className="kpi-card">
                    <div className="kpi-label">Uniformidade na Virada</div>
                    <div className="kpi-value">{fmt(stats.mega_da_virada.uniformity_test.adjusted_chi2)}</div>
                    <div className="kpi-foot">p = {fmt(stats.mega_da_virada.uniformity_test.p_value, 4)} (totalmente uniforme)</div>
                  </div>
                  <div className="kpi-card">
                    <div className="kpi-label">Nunca Sorteadas</div>
                    <div className="kpi-value">{stats.mega_da_virada.never_drawn_balls.length}</div>
                    <div className="kpi-foot">Esperado por acaso: ~{fmt(stats.mega_da_virada.expected_never_drawn_theoretical, 1)} dezenas</div>
                  </div>
                  <div className="kpi-card">
                    <div className="kpi-label">Virada vs Regular (FDR)</div>
                    <div className="kpi-value">{stats.mega_da_virada.comparison_vs_regular.dezenas_com_diferenca_fisher_fdr_05} / 60</div>
                    <div className="kpi-foot">Soma p={fmt(stats.mega_da_virada.comparison_vs_regular.soma_mannwhitney_p, 3)} · Pares p={fmt(stats.mega_da_virada.comparison_vs_regular.pares_mannwhitney_p, 3)}</div>
                  </div>
                </div>

                <div className="grid-2">
                  <div className="card">
                    <h2 className="card-title" style={{ marginBottom: 10 }}>Mais Frequentes na Mega da Virada (esp. = {fmt(stats.mega_da_virada.expected_frequency_per_ball)}x)</h2>
                    <div className="balls-row" style={{ gap: 10 }}>
                      {stats.mega_da_virada.most_frequent_balls.slice(0, 12).map((b) => (
                        <div key={b.dezena} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                          <Ball n={b.dezena} variant="virada" />
                          <span className="mono" style={{ fontSize: 11, color: '#cbd5e1' }}>{b.frequencia}x</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="card">
                    <h2 className="card-title" style={{ marginBottom: 10 }}>Nunca Sorteadas na Mega da Virada</h2>
                    <div className="balls-row" style={{ gap: 8 }}>
                      {stats.mega_da_virada.never_drawn_balls.map((n) => (
                        <Ball key={n} n={n} variant="neutral" />
                      ))}
                    </div>
                  </div>
                </div>

                <div className="card">
                  <h2 className="card-title" style={{ marginBottom: 12 }}>Todas as Edições da Mega da Virada (2009–2025)</h2>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Edição</th>
                          <th>Concurso</th>
                          <th>Data</th>
                          <th>Dezenas</th>
                          <th>Soma</th>
                          <th>P/I</th>
                          <th>Ganhadores</th>
                          <th>Arrecadação</th>
                        </tr>
                      </thead>
                      <tbody>
                        {stats.mega_da_virada.editions.map((e) => (
                          <tr key={e.concurso}>
                            <td className="mono" style={{ color: '#fcd34d', fontWeight: 600 }}>{e.ano}</td>
                            <td className="mono">#{e.concurso}</td>
                            <td className="mono">{e.data}</td>
                            <td>
                              <div className="balls-row">
                                {e.dezenas.map((d) => <Ball key={d} n={d} size="sm" variant="virada" />)}
                              </div>
                            </td>
                            <td className="mono">{e.soma}</td>
                            <td className="mono">{e.pares}/{e.impares}</td>
                            <td className="mono">{e.ganhadores_sena}</td>
                            <td className="mono">{fmtBRL(e.valor_arrecadado)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}

            {/* MONTE CARLO */}
            {tab === 'montecarlo' && (
              <>
                <div className="topbar">
                  <div>
                    <h1 className="page-title">Simulador Monte Carlo</h1>
                    <p className="page-sub">Sorteios sintéticos reproduzíveis (6 dezenas distintas em 01–60) comparados ao histórico real e à teoria</p>
                  </div>
                </div>

                <div className="card">
                  <div className="form-grid">
                    <div className="field">
                      <label>Quantidade de sorteios simulados</label>
                      <select value={mcDraws} onChange={(e) => setMcDraws(Number(e.target.value))}>
                        <option value={10000}>10.000 sorteios</option>
                        <option value={50000}>50.000 sorteios</option>
                        <option value={100000}>100.000 sorteios</option>
                        <option value={250000}>250.000 sorteios</option>
                        <option value={500000}>500.000 sorteios</option>
                        <option value={1000000}>1.000.000 sorteios</option>
                      </select>
                    </div>
                    <div className="field">
                      <label>Semente (reprodutível)</label>
                      <input type="number" value={mcSeed} onChange={(e) => setMcSeed(Number(e.target.value))} />
                    </div>
                    <div className="field" style={{ justifyContent: 'flex-end' }}>
                      <button className="btn primary" onClick={handleRunMC} disabled={mcLoading}>
                        <Dices size={16} />
                        {mcLoading ? 'Simulando...' : 'Executar Simulação'}
                      </button>
                    </div>
                  </div>
                </div>

                {mcResult && (
                  <>
                    <div className="banner warn">
                      <Info size={16} />
                      <div><strong>{mcResult.source_label}</strong> · Semente: {mcResult.seed} · Soma simulada: média {fmt(mcResult.sum_stats.mean)} (teór. {fmt(mcResult.sum_stats.theoretical_mean)}) · DP {fmt(mcResult.sum_stats.std)} (teór. {fmt(mcResult.sum_stats.theoretical_std)}).</div>
                    </div>

                    <div className="grid-2">
                      <div className="card">
                        <h2 className="card-title">Paridade: Simulado vs Real vs Teórico</h2>
                        <PlotChart
                          height={300}
                          data={[
                            { type: 'bar', name: 'Simulado (%)', x: mcResult.parity.map((r) => `${r.pares}P/${r.impares}I`), y: mcResult.parity.map((r) => r.pct_simulado), marker: { color: '#38bdf8' } },
                            { type: 'bar', name: 'Real (%)', x: mcResult.parity.map((r) => `${r.pares}P/${r.impares}I`), y: mcResult.parity.map((r) => r.pct_real ?? 0), marker: { color: '#10b981' } },
                            { type: 'scatter', mode: 'lines+markers', name: 'Teórico (%)', x: mcResult.parity.map((r) => `${r.pares}P/${r.impares}I`), y: mcResult.parity.map((r) => r.pct_teorico), line: { color: '#f59e0b', width: 2 } },
                          ]}
                          layout={{ barmode: 'group', yaxis: { title: '%' } }}
                        />
                      </div>

                      <div className="card">
                        <h2 className="card-title">Distribuição da Soma (Simulada)</h2>
                        <PlotChart
                          height={300}
                          data={[
                            { type: 'bar', name: 'Simulado (%)', x: mcResult.sum_histogram.map((b) => b.faixa), y: mcResult.sum_histogram.map((b) => b.pct), marker: { color: '#38bdf8' } },
                          ]}
                          layout={{ yaxis: { title: '%' }, xaxis: { title: 'Faixa da Soma', tickangle: -45 } }}
                        />
                      </div>
                    </div>

                    <div className="grid-2">
                      <div className="card">
                        <h2 className="card-title">Consecutivos: Simulado vs Real vs Teórico</h2>
                        <PlotChart
                          height={260}
                          data={[
                            { type: 'bar', name: 'Simulado (%)', x: mcResult.consecutive_pairs.map((r) => `${r.pares_consecutivos}`), y: mcResult.consecutive_pairs.map((r) => r.pct_simulado), marker: { color: '#38bdf8' } },
                            { type: 'bar', name: 'Real (%)', x: mcResult.consecutive_pairs.map((r) => `${r.pares_consecutivos}`), y: mcResult.consecutive_pairs.map((r) => r.pct_real ?? 0), marker: { color: '#10b981' } },
                            { type: 'scatter', mode: 'lines+markers', name: 'Teórico (%)', x: mcResult.consecutive_pairs.map((r) => `${r.pares_consecutivos}`), y: mcResult.consecutive_pairs.map((r) => r.pct_teorico), line: { color: '#f59e0b', width: 2 } },
                          ]}
                          layout={{ barmode: 'group', yaxis: { title: '%' } }}
                        />
                      </div>
                      <div className="card">
                        <h2 className="card-title">Repetições Consecutivas: Simulado vs Real vs Teórico</h2>
                        <PlotChart
                          height={260}
                          data={[
                            { type: 'bar', name: 'Simulado (%)', x: mcResult.repetitions.map((r) => `${r.repetidas}`), y: mcResult.repetitions.map((r) => r.pct_simulado), marker: { color: '#38bdf8' } },
                            { type: 'bar', name: 'Real (%)', x: mcResult.repetitions.map((r) => `${r.repetidas}`), y: mcResult.repetitions.map((r) => r.pct_real ?? 0), marker: { color: '#10b981' } },
                            { type: 'scatter', mode: 'lines+markers', name: 'Teórico (%)', x: mcResult.repetitions.map((r) => `${r.repetidas}`), y: mcResult.repetitions.map((r) => r.pct_teorico), line: { color: '#f59e0b', width: 2 } },
                          ]}
                          layout={{ barmode: 'group', yaxis: { title: '%' } }}
                        />
                      </div>
                    </div>
                  </>
                )}
              </>
            )}

            {/* GENERATOR & COMPARATOR */}
            {tab === 'generator' && (
              <>
                <div className="topbar">
                  <div>
                    <h1 className="page-title">Gerador de Jogos & Comparador</h1>
                    <p className="page-sub">Modo Aleatório ou Exploratório com cobertura exata + verificação histórica completa de qualquer aposta</p>
                  </div>
                </div>

                <div className="banner info">
                  <Info size={16} />
                  <div>
                    <strong>Transparência:</strong> Filtros exploratórios NÃO aumentam a probabilidade individual de uma combinação. Cada aposta simples distinta mantém exatamente <strong>1 em 50.063.860</strong>.
                  </div>
                </div>

                <div className="card">
                  <div className="card-header">
                    <h2 className="card-title">Gerador de Combinações</h2>
                    <div className="btn-group">
                      <button className={`seg-btn ${genMode === 'random' ? 'active' : ''}`} onClick={() => setGenMode('random')}>Modo A — Aleatório</button>
                      <button className={`seg-btn ${genMode === 'exploratory' ? 'active' : ''}`} onClick={() => setGenMode('exploratory')}>Modo B — Exploratório</button>
                    </div>
                  </div>

                  <div className="form-grid">
                    <div className="field">
                      <label>Quantidade de jogos</label>
                      <input type="number" min={1} max={100} value={genQty} onChange={(e) => setGenQty(Number(e.target.value))} />
                    </div>
                    <div className="field">
                      <label>Semente (opcional)</label>
                      <input type="number" placeholder="Aleatória" value={genSeed} onChange={(e) => setGenSeed(e.target.value)} />
                    </div>
                    {genMode === 'exploratory' && (
                      <>
                        <div className="field">
                          <label>Soma mínima</label>
                          <input type="number" value={sumMin} onChange={(e) => setSumMin(Number(e.target.value))} />
                        </div>
                        <div className="field">
                          <label>Soma máxima</label>
                          <input type="number" value={sumMax} onChange={(e) => setSumMax(Number(e.target.value))} />
                        </div>
                        <div className="field">
                          <label>Máx. pares consecutivos</label>
                          <input type="number" min={0} max={5} value={maxConsec} onChange={(e) => setMaxConsec(Number(e.target.value))} />
                        </div>
                        <div className="field">
                          <label>Máx. por faixa (01–10...)</label>
                          <input type="number" min={1} max={6} value={maxPerDecade} onChange={(e) => setMaxPerDecade(Number(e.target.value))} />
                        </div>
                      </>
                    )}
                  </div>

                  {genMode === 'exploratory' && (
                    <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14 }}>
                      <div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 6 }}>Qtd. de pares permitida:</div>
                        <div style={{ display: 'flex', gap: 6 }}>
                          {[0, 1, 2, 3, 4, 5, 6].map((k) => (
                            <button
                              key={k}
                              className={`picker-num ${allowedEvens.includes(k) ? 'selected' : ''}`}
                              style={{ width: 34 }}
                              onClick={() => toggleEven(k)}
                            >
                              {k}P
                            </button>
                          ))}
                        </div>
                      </div>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: 'var(--text-muted)', cursor: 'pointer' }}>
                        <input type="checkbox" checked={avoidHist} onChange={(e) => setAvoidHist(e.target.checked)} />
                        Excluir combinações 6/6 já sorteadas no passado
                      </label>
                    </div>
                  )}

                  <div className="actions-row">
                    <button className="btn primary" onClick={handleGenerate} disabled={genLoading}>
                      <Dices size={15} />
                      {genLoading ? 'Gerando...' : 'Gerar Combinações'}
                    </button>
                    {genResult && (
                      <button className="btn" onClick={downloadGeneratedCsv}>
                        <Download size={15} />
                        Baixar CSV
                      </button>
                    )}
                  </div>

                  {genError && <div className="banner error" style={{ marginTop: 12 }}>{genError}</div>}

                  {genResult && (
                    <div style={{ marginTop: 16 }}>
                      <div className="kpi-grid">
                        <div className="kpi-card">
                          <div className="kpi-label">Jogos Gerados</div>
                          <div className="kpi-value">{genResult.generated_quantity}</div>
                          <div className="kpi-foot">{genResult.attempts} tentativas</div>
                        </div>
                        <div className="kpi-card">
                          <div className="kpi-label">Cobertura Exata (Sena)</div>
                          <div className="kpi-value" style={{ fontSize: 20 }}>{genResult.coverage.odds_sena}</div>
                          <div className="kpi-foot">{genResult.coverage.prob_sena_pct}</div>
                        </div>
                      </div>

                      <div className="table-wrap">
                        <table>
                          <thead>
                            <tr><th>#</th><th>Dezenas</th><th>Soma</th><th>Percentil</th><th>P/I</th><th>Consec.</th><th>Perfil Faixas</th></tr>
                          </thead>
                          <tbody>
                            {genResult.games.map((g, i) => (
                              <tr key={i}>
                                <td className="mono">{i + 1}</td>
                                <td><div className="balls-row">{g.dezenas.map((d) => <Ball key={d} n={d} size="sm" />)}</div></td>
                                <td className="mono">{g.soma}</td>
                                <td className="mono">{fmt(g.soma_percentil_teorico, 1)}%</td>
                                <td className="mono">{g.pares}/{g.impares}</td>
                                <td className="mono">{g.pares_consecutivos}</td>
                                <td className="mono">{g.perfil_faixas}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>

                <div className="card">
                  <div className="card-header">
                    <div>
                      <h2 className="card-title">Comparador Histórico de Combinação</h2>
                      <p className="card-sub">Selecione exatamente 6 dezenas ({picked.length}/6 selecionadas) para testar contra todos os concursos e Mega da Virada</p>
                    </div>
                    <div className="actions-row">
                      <button className="btn" onClick={() => setPicked([])}>Limpar</button>
                      <button className="btn primary" disabled={picked.length !== 6 || cmpLoading} onClick={handleCompare}>
                        {cmpLoading ? 'Analisando...' : 'Comparar Combinação'}
                      </button>
                    </div>
                  </div>

                  <div className="picker-grid" style={{ marginBottom: 14 }}>
                    {Array.from({ length: 60 }, (_, i) => i + 1).map((n) => (
                      <button key={n} className={`picker-num ${picked.includes(n) ? 'selected' : ''}`} onClick={() => togglePick(n)}>
                        {String(n).padStart(2, '0')}
                      </button>
                    ))}
                  </div>

                  {cmpResult && cmpResult.historico && (
                    <div style={{ marginTop: 14 }}>
                      <div className="kpi-grid">
                        <div className="kpi-card">
                          <div className="kpi-label">Já saiu Sena (6/6)?</div>
                          <div className="kpi-value" style={{ color: cmpResult.historico.ja_saiu_sena ? '#fbbf24' : '#34d399' }}>
                            {cmpResult.historico.ja_saiu_sena ? 'SIM' : 'NÃO'}
                          </div>
                          <div className="kpi-foot">{cmpResult.historico.total_concursos_comparados} concursos comparados</div>
                        </div>
                        <div className="kpi-card">
                          <div className="kpi-label">Quinas / Quadras / Ternos</div>
                          <div className="kpi-value" style={{ fontSize: 20 }}>
                            {cmpResult.historico.quinas} / {cmpResult.historico.quadras} / {cmpResult.historico.ternos}
                          </div>
                          <div className="kpi-foot">Em todo o histórico oficial</div>
                        </div>
                        <div className="kpi-card">
                          <div className="kpi-label">Soma & Paridade</div>
                          <div className="kpi-value" style={{ fontSize: 20 }}>
                            {cmpResult.soma} · {cmpResult.pares}P/{cmpResult.impares}I
                          </div>
                          <div className="kpi-foot">Percentil soma: {fmt(cmpResult.soma_percentil_teorico, 1)}% · Perfil: {cmpResult.perfil_faixas}</div>
                        </div>
                      </div>
                      {cmpResult.historico.melhores_ocorrencias.length > 0 && (
                        <div className="table-wrap">
                          <table>
                            <thead>
                              <tr><th>Concurso</th><th>Data</th><th>Acertos</th><th>Dezenas Sorteadas</th><th>Comuns</th></tr>
                            </thead>
                            <tbody>
                              {cmpResult.historico.melhores_ocorrencias.map((m) => (
                                <tr key={m.concurso}>
                                  <td className="mono">#{m.concurso} {m.is_mega_da_virada && <span className="badge gold">Virada</span>}</td>
                                  <td className="mono">{m.data}</td>
                                  <td><span className="badge ok">{m.acertos} acertos</span></td>
                                  <td><div className="balls-row">{m.dezenas.map((d) => <Ball key={d} n={d} size="sm" variant={m.comuns.includes(d) ? 'virada' : 'neutral'} />)}</div></td>
                                  <td className="mono">{m.comuns.map((x) => String(x).padStart(2, '0')).join(', ')}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </>
            )}

            {/* HISTORY & EXPORTS */}
            {tab === 'history' && (
              <>
                <div className="topbar">
                  <div>
                    <h1 className="page-title">Histórico de Análises & Relatórios</h1>
                    <p className="page-sub">Registro auditável de sincronizações, simulações, gerações e exportação CSV/PDF</p>
                  </div>
                </div>

                <div className="card">
                  <h2 className="card-title" style={{ marginBottom: 12 }}>Exportação de Relatórios Reais</h2>
                  <div className="actions-row">
                    <a className="btn primary" href="/api/export/pdf" target="_blank" rel="noreferrer">
                      <FileText size={15} /> Relatório Completo (PDF)
                    </a>
                    <a className="btn" href="/api/export/csv?dataset=frequencies">
                      <Download size={15} /> Frequências das Dezenas (CSV)
                    </a>
                    <a className="btn" href="/api/export/csv?dataset=virada">
                      <Download size={15} /> Mega da Virada (CSV)
                    </a>
                    <a className="btn" href="/api/export/csv?dataset=contests">
                      <Download size={15} /> Todos os Concursos (CSV)
                    </a>
                  </div>
                </div>

                <div className="grid-2">
                  <div className="card">
                    <h2 className="card-title" style={{ marginBottom: 12 }}>Execuções de Análises e Simulações</h2>
                    {history && history.analyses.length > 0 ? (
                      <div className="table-wrap">
                        <table>
                          <thead><tr><th>Data (UTC)</th><th>Tipo</th><th>Resumo</th></tr></thead>
                          <tbody>
                            {history.analyses.map((a) => (
                              <tr key={a.id}>
                                <td className="mono">{a.created_at.slice(0, 19).replace('T', ' ')}</td>
                                <td>
                                  <span className={`badge ${a.is_simulated ? 'gold' : 'ok'}`}>
                                    {a.is_simulated ? 'Simulação' : a.kind === 'comparison' ? 'Comparação' : 'Geração'}
                                  </span>
                                </td>
                                <td style={{ whiteSpace: 'normal' }}>{a.summary}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="card-sub">Nenhuma simulação, geração ou comparação registrada ainda.</p>
                    )}
                  </div>

                  <div className="card">
                    <h2 className="card-title" style={{ marginBottom: 12 }}>Sincronizações com a API da Caixa</h2>
                    {history && history.sync_runs.length > 0 ? (
                      <div className="table-wrap">
                        <table>
                          <thead><tr><th>Run</th><th>Data</th><th>Baixados</th><th>Erros</th><th>Status</th></tr></thead>
                          <tbody>
                            {history.sync_runs.map((s) => (
                              <tr key={s.id}>
                                <td className="mono">#{s.id}</td>
                                <td className="mono">{s.started_at.slice(0, 19).replace('T', ' ')}</td>
                                <td className="mono">{s.total_fetched}</td>
                                <td className="mono">{s.total_errors}</td>
                                <td><span className={`badge ${s.status === 'completed' ? 'ok' : 'danger'}`}>{s.status}</span></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="card-sub">Sem histórico de sincronização.</p>
                    )}
                  </div>
                </div>
              </>
            )}
          </>
        )}
      </main>
    </div>
  );
}
