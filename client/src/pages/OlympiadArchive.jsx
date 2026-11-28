import { useEffect, useState } from 'react';
import { Search, ChevronLeft, ChevronRight, Globe2, BookOpen, ExternalLink, Eye, EyeOff } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import api from '../api/client';
import { Badge, EmptyState, PageHeading, Panel } from '../components/UI';

export default function OlympiadArchive() {
  const [source, setSource] = useState('MathNet');
  const [search, setSearch] = useState('');
  const [country, setCountry] = useState('');
  const [competition, setCompetition] = useState('');
  const [topic, setTopic] = useState('');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revealed, setRevealed] = useState({});
  const [imcYear, setImcYear] = useState(new Date().getFullYear() - 1);
  const [imcData, setImcData] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    if (source === 'IMC') {
      api.get('/olympiad/imc', { params: { year: imcYear } }).then(({ data }) => { if (active) { setImcData(data); setItems([]); setTotal(null); setHasMore(false); } }).catch((err) => { if (active) setError(err.message || 'The official IMC archive is temporarily unavailable.'); }).finally(() => { if (active) setLoading(false); });
    } else api.get(source === 'MathNet' ? '/olympiad' : '/olympiad/numina', { params: source === 'MathNet' ? { search, country, competition, topic, page } : { page } })
      .then(({ data }) => { if (active) { setItems(data.problems || []); setTotal(data.total); setHasMore(Boolean(data.hasMore)); } })
      .catch((err) => { if (active) setError(err.message || 'The external archive is temporarily unavailable.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [source, search, country, competition, topic, page, imcYear]);

  const resetFilters = () => { setSearch(''); setCountry(''); setCompetition(''); setTopic(''); setPage(1); };
  return <div className="page-stack olympiad-page">
    <PageHeading eyebrow="GLOBAL PROBLEM COLLECTION" title="Olympiad Archive" subtitle="Explore curated mathematics olympiad problems from competitions around the world. Practice first, reveal solutions when you're ready." action={<a className="button button-secondary" href={source === 'MathNet' ? 'https://mathnet.mit.edu/' : source === 'IMC' ? 'https://www.imc-math.org.uk/' : 'https://huggingface.co/datasets/project-numina/NuminaMath-CoT'} target="_blank" rel="noreferrer">Original archive <ExternalLink size={15}/></a>} />
    <div className="tabs-row archive-source-tabs"><button className={`tab-pill ${source === 'MathNet' ? 'active' : ''}`} onClick={() => { setSource('MathNet'); setPage(1); }}>MathNet</button><button className={`tab-pill ${source === 'NuminaMath' ? 'active' : ''}`} onClick={() => { setSource('NuminaMath'); setPage(1); }}>NuminaMath · Olympiad problems</button><button className={`tab-pill ${source === 'IMC' ? 'active' : ''}`} onClick={() => { setSource('IMC'); setPage(1); }}>IMC · University competition</button></div>
    <div className="olympiad-hero"><div className="olympiad-hero-icon"><Globe2 size={26}/></div><div><strong>Powered by {source === 'MathNet' ? 'MathNet' : source === 'IMC' ? 'Official IMC archive' : 'Project Numina'}</strong><p>{source === 'MathNet' ? 'More than 27,000 indexed problems across 47 countries. Statements and solutions are retrieved from the public dataset.' : source === 'IMC' ? 'Official year-by-year problems, solutions and results from the International Mathematics Competition for University Students, established in 1994.' : 'Olympiad-source problems from the public NuminaMath collection, with solutions hidden until you reveal them.'}</p></div><Badge tone="blue">{source === 'MathNet' ? 'CC BY 4.0' : source === 'IMC' ? 'Official PDF links' : 'Apache-2.0'}</Badge></div>
    {source === 'IMC' ? <Panel title="Browse IMC editions" subtitle="Choose a year to view the official question papers, published solutions and results."><div className="imc-filter-row"><label className="field"><span>Competition year</span><select value={imcYear} onChange={(e) => setImcYear(Number(e.target.value))}>{Array.from({ length: 2026 - 1994 + 1 }, (_, index) => 2026 - index).map((year) => <option key={year} value={year}>IMC {year}</option>)}</select></label><a className="button button-secondary" href={imcData?.resultsUrl || `https://www.imc-math.org.uk/?item=results&year=${imcYear}`} target="_blank" rel="noreferrer">Official results <ExternalLink size={14}/></a><a className="button button-ghost" href={imcData?.archiveUrl || `https://www.imc-math.org.uk/?item=problems&year=${imcYear}`} target="_blank" rel="noreferrer">Edition page <ExternalLink size={14}/></a></div></Panel> : <Panel title="Find a problem" subtitle="Search problem statements, countries, competitions, and mathematical ideas.">
      {source === 'MathNet' && <div className="olympiad-filters">
        <label className="olympiad-search"><Search size={17}/><input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search a theorem, phrase, or problem…" /></label>
        <input value={country} onChange={(e) => { setCountry(e.target.value); setPage(1); }} placeholder="Country (exact match)" aria-label="Filter by country" />
        <input value={competition} onChange={(e) => { setCompetition(e.target.value); setPage(1); }} placeholder="Competition (exact match)" aria-label="Filter by competition" />
        <input value={topic} onChange={(e) => { setTopic(e.target.value); setPage(1); }} placeholder="Topic (e.g. Geometry)" aria-label="Filter by topic" />
        <button className="button button-ghost" onClick={resetFilters}>Reset</button>
      </div>}
    </Panel>}
    <Panel title={source === 'IMC' ? `IMC ${imcYear} papers` : 'Problem collection'} subtitle={source === 'IMC' ? 'Official documents are opened directly from the IMC organisers’ website.' : total ? `${total.toLocaleString()} indexed problems · page ${page}` : `Page ${page} · live dataset results`}>
      {error && <div className="error-notice" role="alert">{error}</div>}
      {loading ? <div className="olympiad-loading">Loading problems from the public archive…</div> : source === 'IMC' ? <div className="imc-document-list">{imcData?.documents?.length ? imcData.documents.map((doc) => <a className="imc-document" href={doc.url} target="_blank" rel="noreferrer" key={doc.url}><div><strong>{doc.label}</strong><small>{doc.fileName}</small></div><span>Open PDF <ExternalLink size={14}/></span></a>) : <div className="imc-empty"><strong>{imcData?.upstreamAvailable === false ? 'Could not reach the official archive right now.' : 'No direct PDF links were detected for this edition.'}</strong><p>Use the official edition page to access its available papers and solutions.</p><a className="button button-secondary" href={imcData?.archiveUrl || `https://www.imc-math.org.uk/?item=problems&year=${imcYear}`} target="_blank" rel="noreferrer">Open official IMC archive <ExternalLink size={14}/></a></div>}<p className="olympiad-disclaimer">{imcData?.note || 'Official IMC PDFs are hosted by the organisers. Mathforces does not copy or rehost these documents.'}</p></div> : items.length ? <div className="olympiad-list">{items.map((item, index) => <article className="olympiad-problem" key={`${item.id}-${index}`}>
        <div className="olympiad-problem-top"><div><span className="olympiad-id">#{item.id || `P${index + 1}`}</span><h3>{item.competition}</h3><p>{item.country} · {item.language}</p></div><Badge tone="blue">{item.problemType || 'Olympiad'}</Badge></div>
        <div className="olympiad-tags">{(item.topics || []).slice(0, 5).map((tag) => <span key={tag}>{tag.split(' > ').slice(-1)[0]}</span>)}</div>
        <div className="olympiad-markdown"><ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]} components={{ img: () => <span className="missing-diagram-note">[Original problem diagram available in the source archive]</span> }}>{item.statement}</ReactMarkdown></div>
        {item.solutions?.length > 0 && <div className="olympiad-solution-wrap"><button className="button button-secondary" onClick={() => setRevealed((v) => ({ ...v, [item.id]: !v[item.id] }))}>{revealed[item.id] ? <EyeOff size={15}/> : <Eye size={15}/>} {revealed[item.id] ? 'Hide solution' : `Reveal solution${item.solutions.length > 1 ? ` (${item.solutions.length})` : ''}`}</button>{revealed[item.id] && <div className="olympiad-solution">{item.solutions.map((solution, solutionIndex) => <section key={solutionIndex}><strong>{item.solutions.length > 1 ? `Solution ${solutionIndex + 1}` : 'Solution'}</strong><ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>{solution}</ReactMarkdown></section>)}</div>}</div>}
        <div className="olympiad-credit">{source === 'MathNet' ? 'Source: MathNet · CC BY 4.0' : 'Source: Project Numina · NuminaMath CoT · Apache-2.0'}</div>
      </article>)}</div> : <EmptyState title="No matching problems" text="Try a broader search or reset your filters." />}
      {source !== 'IMC' && <div className="olympiad-pagination"><button className="button button-secondary" disabled={page <= 1 || loading} onClick={() => setPage((v) => Math.max(1, v - 1))}><ChevronLeft size={16}/> Previous</button><span>Page {page}</span><button className="button button-secondary" disabled={loading || items.length === 0 || !hasMore} onClick={() => setPage((v) => v + 1)}>Next <ChevronRight size={16}/></button></div>}
    </Panel>
    {source !== 'IMC' && <p className="olympiad-disclaimer">Mathforces displays attributed records from external research datasets. Each source’s licence and original record remain authoritative for corrections, diagrams, language variants, and full metadata.</p>}
  </div>;
}
