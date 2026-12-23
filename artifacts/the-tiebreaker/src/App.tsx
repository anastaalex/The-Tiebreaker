import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import {
  ArrowRight, BadgeCheck, BookOpen, Check, CircleHelp, Clock3, Columns3,
  FileText, Lightbulb, ListChecks, LoaderCircle, LockKeyhole, Plus, RotateCcw,
  Scale, ShieldAlert, Sparkles, ThumbsDown, ThumbsUp, Trash2,
} from 'lucide-react';
import { useAnalyzeDecision } from '@workspace/api-client-react';
import type { DecisionAnalysisResponse, DecisionInput } from '@workspace/api-client-react';
import { Route, Switch, useLocation, Router as WouterRouter } from 'wouter';

const queryClient = new QueryClient();
const STORAGE_KEY = 'tiebreaker-draft-v1';
const priorityChoices = [
  { id: 'cost', label: 'Cost' },
  { id: 'time', label: 'Time' },
  { id: 'stability', label: 'Stability' },
  { id: 'growth', label: 'Growth' },
  { id: 'flexibility', label: 'Flexibility' },
  { id: 'well-being', label: 'Well-being' },
] as const;
type ViewMode = 'pros-cons' | 'comparison' | 'swot';
type ExportFormat = 'txt' | 'md';
const viewOrder: ViewMode[] = ['pros-cons', 'comparison', 'swot'];

const freshInput = (): DecisionInput => ({
  decision: '',
  options: ['', ''],
  context: { constraints: '', knownFacts: '', budget: '' },
  priorities: [],
});

function readDraft(): DecisionInput {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return freshInput();
    const parsed = JSON.parse(stored) as Partial<DecisionInput>;
    if (typeof parsed.decision !== 'string' || !Array.isArray(parsed.options)) return freshInput();
    return {
      decision: parsed.decision,
      options: parsed.options.slice(0, 6).map((option) => typeof option === 'string' ? option : ''),
      context: {
        constraints: parsed.context?.constraints || '',
        knownFacts: parsed.context?.knownFacts || '',
        budget: parsed.context?.budget || '',
      },
      priorities: Array.isArray(parsed.priorities)
        ? parsed.priorities.filter((item) => priorityChoices.some((choice) => choice.id === item))
        : [],
    };
  } catch {
    return freshInput();
  }
}

function makeDemoAnalysis(input: DecisionInput): DecisionAnalysisResponse {
  const priorities = input.priorities.map((key) => priorityChoices.find((choice) => choice.id === key)?.label).filter(Boolean);
  const focus = priorities.length ? priorities.join(', ').toLowerCase() : 'your stated priorities';
  const cleaned = input.options.map((option) => option.trim()).filter(Boolean);
  const chosen = cleaned[0] || 'Option one';
  const assessments = cleaned.map((option, index) => {
    const other = cleaned.find((name) => name !== option) || 'another path';
    const selected = index === 0;
    const contextLine = input.context.knownFacts.trim()
      ? `Your known facts include: ${input.context.knownFacts.trim().slice(0, 125)}${input.context.knownFacts.trim().length > 125 ? '…' : ''}`
      : 'More concrete information about this option would sharpen the comparison.';
    return {
      optionName: option,
      pros: selected
        ? [`Could be a direct fit for ${focus}.`, 'Keeps the decision focused on a clear next step.', contextLine]
        : [`Offers a meaningful alternative to ${other}.`, `May fit better if ${focus} becomes the deciding factor.`, contextLine],
      cons: [
        'The tradeoffs depend on details that are not yet fully established.',
        input.context.constraints.trim() ? `Needs to be tested against: ${input.context.constraints.trim().slice(0, 110)}${input.context.constraints.trim().length > 110 ? '…' : ''}` : 'Could require compromises in areas you have not prioritized.',
      ],
      risks: ['A key assumption may change once you learn more.', 'Consider what would make this choice difficult to reverse.'],
      opportunities: ['A small next step could reveal whether this option feels workable.', `You could revisit the choice if ${focus} shifts.`],
      threats: ['External timing or costs may differ from expectations.', 'Unspoken constraints could change the balance.'],
      tradeoffSummary: selected
        ? `${option} is a useful starting point for comparison, not an automatic winner. Its appeal depends on how closely it fits ${focus} and the facts you can verify.`
        : `${option} preserves a different set of possibilities. Its tradeoff becomes clearer when compared with ${other} against the same real-world constraints.`,
      conditionalFit: selected ? `Worth a closer look if ${focus} are central.` : `Worth considering if your priorities favor what ${option} makes possible.`,
      knownFacts: input.context.knownFacts.trim() ? [input.context.knownFacts.trim()] : [],
      assumptions: ['This local example is a thinking aid, not a factual assessment.', 'Details not supplied in the draft have not been verified.'],
    };
  });
  const first = assessments[0];
  return {
    source: 'demo',
    assessments,
    recommendation: {
      optionName: chosen,
      rationale: `This local example starts with ${chosen} so you can see a structured comparison. It does not determine the right choice; use the conditions below to decide what evidence would matter most.`,
      caveats: ['This is a local demo analysis, not AI-generated advice.', 'The options have not been independently researched or verified.'],
      conditions: [`Revisit whether ${focus} reflect what matters most now.`, 'Confirm key costs, timing, and constraints before committing.'],
    },
    followUpQuestions: [
      `What would need to be true for ${chosen} to feel like the right fit?`,
      'Which unknown could most change how you see these options?',
      first ? `What is one low-risk way to test an assumption about ${first.optionName}?` : 'What is one low-risk way to test an assumption?',
    ],
  };
}

function formatAnalysisForExport(input: DecisionInput, analysis: DecisionAnalysisResponse, format: ExportFormat) {
  const heading = (text: string, level = 2) => format === 'md' ? `${'#'.repeat(level)} ${text}` : `\n${text.toUpperCase()}\n${'='.repeat(Math.min(text.length, 72))}`;
  const bullets = (items: string[]) => items.length ? items.map((item) => `- ${item}`).join('\n') : '- None supplied.';
  const sections = [
    '# The Tiebreaker — Decision analysis',
    `**Decision:** ${input.decision}`,
    `**Analysis source:** ${analysis.source === 'ai' ? 'AI analysis' : 'Local illustrative demo'}`,
    `**Options:** ${input.options.join(' · ')}`,
    heading('Context', 2),
    `**Constraints:** ${input.context.constraints || 'None supplied.'}`,
    `**Known facts:** ${input.context.knownFacts || 'None supplied.'}`,
    `**Budget or resources:** ${input.context.budget || 'None supplied.'}`,
    `**Priorities:** ${input.priorities.length ? input.priorities.join(', ') : 'None selected.'}`,
    heading('Tentative recommendation', 2),
    `**${analysis.recommendation.optionName} — worth exploring, not a verdict**`,
    analysis.recommendation.rationale,
    heading('Caveats', 3),
    bullets(analysis.recommendation.caveats),
    heading('Conditions to revisit', 3),
    bullets(analysis.recommendation.conditions),
    ...analysis.assessments.flatMap((assessment) => [
      heading(assessment.optionName, 2),
      `**Tradeoff:** ${assessment.tradeoffSummary}`,
      `**Conditional fit:** ${assessment.conditionalFit}`,
      heading('Pros', 3), bullets(assessment.pros),
      heading('Cons', 3), bullets(assessment.cons),
      heading('Risks', 3), bullets(assessment.risks),
      heading('Opportunities', 3), bullets(assessment.opportunities),
      heading('Threats', 3), bullets(assessment.threats),
      heading('Known facts supplied', 3), bullets(assessment.knownFacts),
      heading('Assumptions', 3), bullets(assessment.assumptions),
    ]),
    heading('Suggested follow-up questions', 2),
    bullets(analysis.followUpQuestions),
    '',
  ];
  const content = sections.join('\n\n');
  return format === 'md' ? content : content.replace(/^#{1,6} /gm, '').replace(/\*\*/g, '');
}

function isSameInput(left: DecisionInput | null, right: DecisionInput) {
  return Boolean(left
    && left.decision === right.decision
    && JSON.stringify(left.options) === JSON.stringify(right.options)
    && JSON.stringify(left.context) === JSON.stringify(right.context)
    && JSON.stringify(left.priorities) === JSON.stringify(right.priorities));
}

function AppHome() {
  const [draft, setDraft] = useState<DecisionInput>(readDraft);
  const [analysis, setAnalysis] = useState<DecisionAnalysisResponse | null>(null);
  const [analyzedInput, setAnalyzedInput] = useState<DecisionInput | null>(null);
  const [activeView, setActiveView] = useState<ViewMode>('pros-cons');
  const [validation, setValidation] = useState('');
  const [apiNotice, setApiNotice] = useState('');
  const analysisRequestId = useRef(0);
  const analyzeMutation = useAnalyzeDecision();

  useEffect(() => {
    try {
      const isEmptyDraft =
        !draft.decision.trim() &&
        draft.options.every((option) => !option.trim()) &&
        Object.values(draft.context).every((value) => !value.trim()) &&
        draft.priorities.length === 0;
      if (isEmptyDraft) localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
    } catch { /* Storage can be disabled by the browser. */ }
  }, [draft]);

  const hasChanges = analysis ? !isSameInput(analyzedInput, draft) : false;
  const optionCount = draft.options.length;
  const validationMessage = useMemo(() => {
    if (!draft.decision.trim()) return 'Add the decision you are weighing.';
    if (draft.decision.trim().length > 500) return 'Keep the decision under 500 characters.';
    if (draft.options.length < 2) return 'Add at least two options to compare.';
    if (draft.options.some((option) => !option.trim())) return 'Give every option a name before analyzing.';
    if (draft.options.some((option) => option.trim().length > 120)) return 'Option names must be 120 characters or fewer.';
    if (new Set(draft.options.map((option) => option.trim().toLowerCase())).size !== draft.options.length) return 'Each option needs a distinct name.';
    return '';
  }, [draft]);

  const updateDraft = (updates: Partial<DecisionInput>) => setDraft((current) => ({ ...current, ...updates }));
  const updateContext = (field: keyof DecisionInput['context'], value: string) => {
    setDraft((current) => ({ ...current, context: { ...current.context, [field]: value } }));
  };
  const togglePriority = (value: DecisionInput['priorities'][number]) => {
    setDraft((current) => ({
      ...current,
      priorities: current.priorities.includes(value)
        ? current.priorities.filter((priority) => priority !== value)
        : [...current.priorities, value],
    }));
  };
  const setOption = (index: number, value: string) => {
    setDraft((current) => ({ ...current, options: current.options.map((option, at) => at === index ? value : option) }));
  };
  const runAnalysis = (payload: DecisionInput) => {
    const requestId = ++analysisRequestId.current;
    setValidation('');
    setApiNotice('');
    analyzeMutation.mutate({ data: payload }, {
      onSuccess: (result) => {
        if (requestId !== analysisRequestId.current) return;
        setAnalysis(result);
        setAnalyzedInput(payload);
        setActiveView('pros-cons');
        setApiNotice('');
        window.setTimeout(() => document.getElementById('analysis-results')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30);
      },
      onError: () => {
        if (requestId !== analysisRequestId.current) return;
        const fallback = makeDemoAnalysis(payload);
        setAnalysis(fallback);
        setAnalyzedInput(payload);
        setActiveView('pros-cons');
        setApiNotice('AI analysis is unavailable right now. A local demo analysis is shown instead.');
        window.setTimeout(() => document.getElementById('analysis-results')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30);
      },
    });
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (validationMessage) {
      setValidation(validationMessage);
      return;
    }
    runAnalysis({
      ...draft,
      decision: draft.decision.trim(),
      options: draft.options.map((option) => option.trim()),
      context: { constraints: draft.context.constraints.trim(), knownFacts: draft.context.knownFacts.trim(), budget: draft.context.budget.trim() },
    });
  };
  const retryAiAnalysis = () => {
    if (analyzedInput) runAnalysis(analyzedInput);
  };
  const loadJobExample = () => {
    const example: DecisionInput = {
      decision: 'Which job offer is the better fit for my next career step?',
      options: ['Product Designer at Northstar Health', 'Senior UX Designer at Cedar Labs'],
      context: {
        constraints: 'Keep health coverage, avoid regular travel, and make the commute manageable.',
        knownFacts: 'Illustrative sample offers: Northstar lists $142K base salary, four remote days each week, and 15 PTO days. Cedar lists $136K base salary, fully remote work, and 20 PTO days. Northstar describes a formal mentorship program; Cedar describes a smaller product team.',
        budget: 'Both sample salaries meet my $130K base minimum. I would like to understand total compensation and benefits before deciding.',
      },
      priorities: ['cost', 'growth', 'flexibility', 'well-being'],
    };
    setDraft(example);
    setAnalysis(null);
    setAnalyzedInput(null);
    setActiveView('pros-cons');
    setValidation('');
    setApiNotice('');
    runAnalysis(example);
  };
  const exportAnalysis = (format: ExportFormat) => {
    if (!analysis) return;
    const sourceInput = analyzedInput ?? draft;
    const content = formatAnalysisForExport(sourceInput, analysis, format);
    const blob = new Blob([content], { type: format === 'md' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const filename = sourceInput.decision.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'decision-analysis';
    link.href = url;
    link.download = `the-tiebreaker-${filename}.${format}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  };
  const handleViewKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const current = viewOrder.indexOf(activeView);
    const next = event.key === 'Home'
      ? viewOrder[0]
      : event.key === 'End'
        ? viewOrder[viewOrder.length - 1]
        : viewOrder[(current + (event.key === 'ArrowRight' ? 1 : viewOrder.length - 1)) % viewOrder.length];
    setActiveView(next);
    document.getElementById(`tab-${next}`)?.focus();
  };
  const startNew = () => {
    analysisRequestId.current += 1;
    analyzeMutation.reset();
    setDraft(freshInput());
    setAnalysis(null);
    setAnalyzedInput(null);
    setActiveView('pros-cons');
    setValidation('');
    setApiNotice('');
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* No action needed. */ }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="Decision studio navigation">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true"><Scale size={18} strokeWidth={2.2} /></div>
          <div className="brand-name">The Tiebreaker</div>
        </div>
        <div className="side-eyebrow">Your workspace</div>
        <button className="side-action" onClick={startNew} data-testid="button-new-decision" aria-label="Start a new decision">
          <Plus size={16} /><span>New decision</span>
        </button>
        <div className="sidebar-note">
          <strong>Space to think clearly.</strong>
          Drafts stay in this browser. AI analysis sends the submitted context to OpenAI; the local demo uses rules instead.
        </div>
      </aside>

      <main className="main-area">
        <div className="content-wrap">
          <div className="topline">
            <div className="crumb">DECISION STUDIO&nbsp; / &nbsp;WORKSPACE</div>
            <div className="privacy"><LockKeyhole size={13} aria-hidden="true" /> Draft saved locally</div>
          </div>

          <section className="hero-banner" aria-labelledby="hero-heading" data-testid="banner-perspective">
            <p className="hero-kicker">A little room to think</p>
            <h1 id="hero-heading" className="hero-title">Better decisions start with a clearer perspective.</h1>
            <p className="hero-copy">Lay out what matters, look at each path from more than one angle, and find the questions worth asking next.</p>
          </section>

          <div className="section-heading">
            <div>
              <h2>Start with the decision</h2>
              <p>A thoughtful comparison begins with what you know today.</p>
            </div>
              <div className="heading-actions">
                <div className="privacy"><BookOpen size={13} aria-hidden="true" /> Your inputs are saved as a local draft</div>
                <button type="button" className="secondary-button example-button" onClick={loadJobExample} disabled={analyzeMutation.isPending} data-testid="button-load-job-example">
                  <Sparkles size={13} /> Try a job-choice example
                </button>
              </div>
          </div>

          <div className="workspace-grid">
            <form className="panel form-panel" onSubmit={submit} noValidate data-testid="form-decision">
              <div className="panel-title">
                <div className="panel-icon"><FileText size={15} /></div>
                <div><h3>Decision details</h3><p>Change your draft freely; analysis updates only when you ask.</p></div>
              </div>

              <div className="field">
                <label htmlFor="decision-input">What are you deciding?</label>
                <textarea
                  id="decision-input" className="text-area" rows={2} maxLength={520}
                  placeholder="For example: Should I move closer to work or keep my current place?"
                  value={draft.decision} onChange={(event) => updateDraft({ decision: event.target.value })}
                  aria-describedby="decision-help" data-testid="input-decision"
                />
                <div id="decision-help" className="field-hint" style={{ margin: '5px 1px 0' }}>A sentence or two is enough. Up to 500 characters.</div>
              </div>

              <div className="field">
                <div className="field-label">Your options <span className="field-hint">Add 2–6 paths you are considering</span></div>
                <div className="options-list">
                  {draft.options.map((option, index) => (
                    <div className="option-row" key={`option-${index}`}>
                      <span className="option-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                      <label className="sr-only" htmlFor={`option-input-${index}`}>Option {index + 1}</label>
                      <input
                        id={`option-input-${index}`} className="text-input" maxLength={130}
                        placeholder={index === 0 ? 'Name an option' : 'Name another option'}
                        value={option} onChange={(event) => setOption(index, event.target.value)}
                        data-testid={`input-option-${index + 1}`}
                      />
                      {draft.options.length > 2 && (
                        <button type="button" className="icon-button" aria-label={`Remove option ${index + 1}`}
                          onClick={() => updateDraft({ options: draft.options.filter((_, at) => at !== index) })}
                          data-testid={`button-remove-option-${index + 1}`}><Trash2 size={14} /></button>
                      )}
                    </div>
                  ))}
                </div>
                {optionCount < 6 && <button type="button" className="add-option" onClick={() => updateDraft({ options: [...draft.options, ''] })} data-testid="button-add-option"><Plus size={14} /> Add an option</button>}
              </div>

              <div className="field">
                <label htmlFor="constraints-input">Constraints <span className="field-hint">What has to be true?</span></label>
                <textarea id="constraints-input" className="text-area" rows={2} maxLength={2000}
                  placeholder="Timing, responsibilities, non-negotiables…"
                  value={draft.context.constraints} onChange={(event) => updateContext('constraints', event.target.value)}
                  data-testid="input-constraints" />
              </div>

              <div className="context-grid">
                <div className="field">
                  <label htmlFor="facts-input">Known facts <span className="field-hint">Things you can verify</span></label>
                  <textarea id="facts-input" className="text-area" rows={3} maxLength={2000}
                    placeholder="What do you already know?"
                    value={draft.context.knownFacts} onChange={(event) => updateContext('knownFacts', event.target.value)}
                    data-testid="input-known-facts" />
                </div>
                <div className="field">
                  <label htmlFor="budget-input">Budget or resources <span className="field-hint">Optional</span></label>
                  <textarea id="budget-input" className="text-area" rows={3} maxLength={500}
                    placeholder="A range, limit, or time you can spend"
                    value={draft.context.budget} onChange={(event) => updateContext('budget', event.target.value)}
                    data-testid="input-budget" />
                </div>
              </div>

              <div className="field">
                <div className="field-label">What matters most? <span className="field-hint">Choose any that feel relevant</span></div>
                <div className="priority-wrap" role="group" aria-label="Priorities">
                  {priorityChoices.map((priority) => {
                    const selected = draft.priorities.includes(priority.id);
                    return <button key={priority.id} type="button" className={`priority-chip${selected ? ' selected' : ''}`}
                      aria-pressed={selected} onClick={() => togglePriority(priority.id)}
                      data-testid={`button-priority-${priority.id}`}>{priority.label}</button>;
                  })}
                </div>
              </div>

              <div className="form-footer">
                <div className="autosave"><Check size={12} /> Draft saved on this device</div>
                <button className="primary-button" type="submit" disabled={analyzeMutation.isPending} data-testid="button-analyze">
                  {analyzeMutation.isPending ? <><LoaderCircle size={15} className="spin" /> Looking at the tradeoffs…</> : <>Analyze my options <ArrowRight size={15} /></>}
                </button>
              </div>
              <p className="privacy-note" data-testid="text-privacy-note">Your draft stays in this browser. When AI is enabled, the submitted decision and context are sent to OpenAI; without a key, the app uses its clearly labeled local demo.</p>
              {validation && <div className="form-error" role="alert" data-testid="status-validation">{validation}</div>}
            </form>

            <aside className="side-stack" aria-label="How this workspace works">
              <section className="panel aside-card">
                <div className="aside-heading"><div className="panel-icon"><ListChecks size={14} /></div><h3>A calmer way to compare</h3></div>
                <div className="guide-list">
                  <div className="guide-step"><span className="guide-count">1</span><span>Name the paths you are genuinely considering.</span></div>
                  <div className="guide-step"><span className="guide-count">2</span><span>Give each option the same context and priorities.</span></div>
                  <div className="guide-step"><span className="guide-count">3</span><span>Notice what you still need to learn before deciding.</span></div>
                </div>
              </section>
              <section className="panel aside-card">
                <div className="aside-heading"><div className="panel-icon"><CircleHelp size={14} /></div><h3>Keep the decision yours</h3></div>
                <p className="aside-copy">The analysis is a structured second perspective. It cannot know what matters to you beyond what you share, and it will not make the choice on your behalf.</p>
              </section>
              <div className="quiet-card"><ShieldAlert size={14} /><span>For consequential choices, verify important facts with people and sources you trust.</span></div>
            </aside>
          </div>

          <section id="analysis-results" className="analysis-area" aria-live="polite" data-testid="section-analysis">
            {analyzeMutation.isPending && (
              <div className="panel empty-analysis" data-testid="status-loading">
                <div className="empty-art"><LoaderCircle size={20} /></div>
                <div style={{ flex: 1 }}>
                  <h3>Making room for perspective</h3><p>Looking at the tradeoffs in each path. Your draft stays editable while this runs.</p>
                  <div style={{ display: 'grid', gap: 7, marginTop: 13 }}><div className="skeleton-line" style={{ width: '74%' }} /><div className="skeleton-line" style={{ width: '48%' }} /></div>
                </div>
              </div>
            )}
            {!analysis && !analyzeMutation.isPending && (
              <div className="panel empty-analysis" data-testid="status-analysis-empty">
                <div className="empty-art"><Sparkles size={20} /></div>
                <div><h3>Your perspective, when you are ready</h3><p>Analysis will appear here. You can switch between a practical tradeoff view, a side-by-side comparison, and a SWOT lens.</p></div>
              </div>
            )}
            {analysis && !analyzeMutation.isPending && (
              <>
                <div className="analysis-top">
                  <div>
                    <h2>Perspective, not a verdict</h2>
                    <p>{hasChanges ? 'Your draft has changed. These views still reflect the last analysis until you analyze again.' : 'An even-handed look at the paths you are weighing.'}</p>
                  </div>
                  <div className="analysis-actions">
                    <button type="button" className="secondary-button" onClick={() => exportAnalysis('txt')} data-testid="button-export-txt"><FileText size={13} /> Save as TXT</button>
                    <button type="button" className="secondary-button" onClick={() => exportAnalysis('md')} data-testid="button-export-markdown"><FileText size={13} /> Save as Markdown</button>
                    <span className={`source-pill${analysis.source === 'demo' ? ' demo' : ''}`} data-testid="status-analysis-source">
                      {analysis.source === 'ai' ? <Sparkles size={12} /> : <BookOpen size={12} />}
                      {analysis.source === 'ai' ? 'AI analysis' : 'Local demo analysis'}
                    </span>
                  </div>
                </div>
                {apiNotice && <div className="form-error" role="status" data-testid="status-api-fallback">{apiNotice} Your inputs were not lost.</div>}
                {hasChanges && <div className="quiet-card" style={{ marginBottom: 13 }} data-testid="status-draft-changed"><Clock3 size={14} /><span>Draft updated since this analysis. <button type="button" className="add-option" style={{ margin: 0, padding: 0 }} onClick={() => document.getElementById('decision-input')?.focus()} data-testid="button-review-draft">Review draft</button> or analyze again to refresh these views.</span></div>}

                <div className="panel recommendation" data-testid="card-recommendation">
                  <div className="recommend-icon"><Lightbulb size={18} /></div>
                  <div>
                    <div className="rec-label">A tentative point of view</div>
                    <h3 className="rec-choice">{analysis.recommendation.optionName}</h3>
                    <p className="rec-rationale">{analysis.recommendation.rationale}</p>
                    <div className="rec-meta">
                      <div><div className="meta-label">Worth keeping in mind</div><div className="meta-items">{analysis.recommendation.caveats.map((item, index) => <span className="meta-tag" key={`caveat-${index}`}>{item}</span>)}</div></div>
                      <div><div className="meta-label">Conditions to revisit</div><div className="meta-items">{analysis.recommendation.conditions.map((item, index) => <span className="meta-tag" key={`condition-${index}`}>{item}</span>)}</div></div>
                    </div>
                  </div>
                </div>

                <div className="view-switch" role="tablist" aria-label="Analysis views" onKeyDown={handleViewKeyDown} data-testid="tabs-analysis-view">
                  <button id="tab-pros-cons" type="button" className={`view-button${activeView === 'pros-cons' ? ' active' : ''}`} role="tab" tabIndex={activeView === 'pros-cons' ? 0 : -1} aria-controls="view-pros-cons" aria-selected={activeView === 'pros-cons'} onClick={() => setActiveView('pros-cons')} data-testid="tab-pros-cons"><ListChecks size={13} /> Pros &amp; cons</button>
                  <button id="tab-comparison" type="button" className={`view-button${activeView === 'comparison' ? ' active' : ''}`} role="tab" tabIndex={activeView === 'comparison' ? 0 : -1} aria-controls="view-comparison" aria-selected={activeView === 'comparison'} onClick={() => setActiveView('comparison')} data-testid="tab-comparison"><Columns3 size={13} /> Side by side</button>
                  <button id="tab-swot" type="button" className={`view-button${activeView === 'swot' ? ' active' : ''}`} role="tab" tabIndex={activeView === 'swot' ? 0 : -1} aria-controls="view-swot" aria-selected={activeView === 'swot'} onClick={() => setActiveView('swot')} data-testid="tab-swot"><Scale size={13} /> SWOT</button>
                </div>

                {activeView === 'pros-cons' && <div id="view-pros-cons" className="results-grid" role="tabpanel" tabIndex={0} aria-labelledby="tab-pros-cons" data-testid="view-pros-cons">
                  {analysis.assessments.map((assessment, index) => <article className="panel result-card" key={`${assessment.optionName}-${index}`} data-testid={`card-assessment-${index + 1}`}>
                    <div className="result-title"><h3>{assessment.optionName}</h3><span className="fit-tag">{assessment.conditionalFit}</span></div>
                    <p className="assessment-summary">{assessment.tradeoffSummary}</p>
                    <div className="detail-columns">
                      <div>
                        <div className="detail-group"><h4><ThumbsUp size={12} className="pros-dot" />Pros</h4><ul>{assessment.pros.map((item, at) => <li key={`pro-${at}`}>{item}</li>)}</ul></div>
                        <div className="detail-group"><h4><ShieldAlert size={12} />Risks</h4><ul>{assessment.risks.map((item, at) => <li key={`risk-${at}`}>{item}</li>)}</ul></div>
                      </div>
                      <div>
                        <div className="detail-group"><h4><ThumbsDown size={12} className="cons-dot" />Cons</h4><ul>{assessment.cons.map((item, at) => <li key={`con-${at}`}>{item}</li>)}</ul></div>
                        <div className="detail-group"><h4><Lightbulb size={12} />Opportunities</h4><ul>{assessment.opportunities.map((item, at) => <li key={`opportunity-${at}`}>{item}</li>)}</ul></div>
                      </div>
                    </div>
                    {assessment.knownFacts.length > 0 && <details className="fact-strip"><summary>Known facts used in this view</summary><ul>{assessment.knownFacts.map((item, at) => <li key={`fact-${at}`}>{item}</li>)}</ul></details>}
                    {assessment.assumptions.length > 0 && <details className="fact-strip"><summary>Assumptions to keep visible</summary><ul>{assessment.assumptions.map((item, at) => <li key={`assumption-${at}`}>{item}</li>)}</ul></details>}
                  </article>)}
                </div>}

                {activeView === 'comparison' && <div id="view-comparison" className="panel comparison-wrap" role="tabpanel" tabIndex={0} aria-labelledby="tab-comparison" data-testid="view-comparison">
                  <table className="comparison-table">
                    <thead><tr><th scope="col">Lens</th>{analysis.assessments.map((item, index) => <th scope="col" key={`head-${index}`}>{item.optionName}</th>)}</tr></thead>
                    <tbody>
                      <tr><th scope="row">Tradeoff</th>{analysis.assessments.map((item, index) => <td key={`tradeoff-${index}`}>{item.tradeoffSummary}</td>)}</tr>
                      <tr><th scope="row">Potential upside</th>{analysis.assessments.map((item, index) => <td key={`pros-${index}`}>{item.pros.join(' ')}</td>)}</tr>
                      <tr><th scope="row">Costs &amp; concerns</th>{analysis.assessments.map((item, index) => <td key={`cons-${index}`}>{item.cons.join(' ')}</td>)}</tr>
                      <tr><th scope="row">Risks</th>{analysis.assessments.map((item, index) => <td key={`risks-${index}`}>{item.risks.join(' ')}</td>)}</tr>
                      <tr><th scope="row">Conditional fit</th>{analysis.assessments.map((item, index) => <td key={`fit-${index}`}>{item.conditionalFit}</td>)}</tr>
                    </tbody>
                  </table>
                </div>}

                {activeView === 'swot' && <div id="view-swot" className="results-grid" role="tabpanel" tabIndex={0} aria-labelledby="tab-swot" data-testid="view-swot">
                  {analysis.assessments.map((item, index) => <article className="panel result-card" key={`swot-${index}`} data-testid={`card-swot-${index + 1}`}>
                    <div className="result-title"><h3>{item.optionName}</h3><span className="fit-tag">SWOT perspective</span></div>
                    <div className="swot-grid">
                      <div className="swot-box swot-strength"><h4><BadgeCheck size={13} />Strengths</h4><ul>{item.pros.map((entry, at) => <li key={`strength-${at}`}>{entry}</li>)}</ul></div>
                      <div className="swot-box swot-weakness"><h4><ThumbsDown size={13} />Weaknesses</h4><ul>{item.cons.map((entry, at) => <li key={`weakness-${at}`}>{entry}</li>)}</ul></div>
                      <div className="swot-box swot-opportunity"><h4><Lightbulb size={13} />Opportunities</h4><ul>{item.opportunities.map((entry, at) => <li key={`chance-${at}`}>{entry}</li>)}</ul></div>
                      <div className="swot-box swot-threat"><h4><ShieldAlert size={13} />Threats</h4><ul>{item.threats.map((entry, at) => <li key={`threat-${at}`}>{entry}</li>)}</ul></div>
                    </div>
                  </article>)}
                </div>}

                <section className="panel questions-panel" data-testid="card-follow-up-questions">
                  <h3>Questions that could make this clearer</h3>
                  <div className="questions-list">{analysis.followUpQuestions.map((question, index) => <div className="question-chip" key={`question-${index}`} data-testid={`text-follow-up-${index + 1}`}>{question}</div>)}</div>
                </section>
                {analysis.source === 'demo' && <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
                  <button type="button" className="secondary-button" onClick={retryAiAnalysis} disabled={analyzeMutation.isPending} data-testid="button-retry-ai"><RotateCcw size={13} /> Try AI analysis again</button>
                </div>}
              </>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

function Router() {
  return <Switch><Route path="/" component={AppHome} /><Route component={NotFound} /></Switch>;
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  return <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
        <RoutedErrorBoundary><Router /></RoutedErrorBoundary>
      </WouterRouter>
      <Toaster />
    </TooltipProvider>
  </QueryClientProvider>;
}

export default App;
