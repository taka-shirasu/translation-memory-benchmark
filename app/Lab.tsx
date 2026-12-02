'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { configurations, labels, metrics, translationModels, translationModelLabels, type Run, type Sample } from '../lib/contracts';
import { recordScreen, startOptionalRecording } from '../lib/client-recording';
import { measuredTranslationTime } from '../lib/timing';
import { nextSamples } from '../lib/plan';
import type { ResultSet } from '../lib/results';
import { nextReplayId, replayDuration, replayPrefix, revealedRun, translationRevealAt } from '../lib/replay';

type Materials = {
  dataset: { profileId: 'demo-listener'; file: string; samples: Sample[] };
  profileName: string; credentials: { openai: boolean; google: boolean }; settings: Run['settings'];
  progress: { completedIds: string[]; blockedIds: string[]; counts: Counts; times: Times };
};
type Counts = { passes: number; valid: number }[][];
type Times = { milliseconds: number; count: number }[];
const emptyTimes = (): Times => configurations.map(() => ({ milliseconds: 0, count: 0 }));
function addTimes(times: Times, run?: Run): Times {
  return configurations.map((configuration, index) => {
    const duration = measuredTranslationTime(run?.variants.find(variant => variant.configuration === configuration)?.translation);
    return { milliseconds: times[index].milliseconds + (duration ?? 0), count: times[index].count + (duration === undefined ? 0 : 1) };
  });
}
const emptyCounts = (): Counts => metrics.map(() => configurations.map(() => ({ passes: 0, valid: 0 })));
function addRun(counts: Counts, run?: Run): Counts {
  const next = counts.map(row => row.map(cell => ({ ...cell })));
  run?.variants.forEach(variant => {
    const lane = configurations.indexOf(variant.configuration);
    metrics.forEach((metric, index) => {
      const judgment = variant.judges[metric]?.judgment;
      if (judgment) { next[index][lane].valid++; next[index][lane].passes += judgment.score; }
    });
  });
  return next;
}
async function api<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}
const details = ['Translate the current speech as received.', 'Correct likely misheard names and terms.', 'Apply approved source-to-target term pairs.', 'Use the listener’s context summary.', 'Use the listener’s full context.', 'Follow the requested tone and formatting.', 'Use a summary of the preceding conversation.', 'Combine memory layers with full context.', 'Combine memory layers with short context.'];
export default function Lab({ view = 'experiment' }: { view?: 'experiment' | 'results' }) {
  const isResults = view === 'results';
  const [modelChoice, setModelChoice] = useState('');
  const [materials, setMaterials] = useState<Materials>();
  const [run, setRun] = useState<Run>();
  const [pendingSample, setPendingSample] = useState<Sample>();
  const [busy, setBusy] = useState(false);
  const batchActive = useRef(false);
  const [batchProgress, setBatchProgress] = useState<{ processed: number; total: number }>();
  const stopFlag = useRef(false);
  const activeRun = useRef('');
  const activeCapture = useRef<Awaited<ReturnType<typeof recordScreen>> | undefined>(undefined);
  const [stopping, setStopping] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [finished, setFinished] = useState(false);
  const [processed, setProcessed] = useState(0);
  const [failed, setFailed] = useState(0);
  const [accumulated, setAccumulated] = useState({ counts: emptyCounts(), times: emptyTimes(), through: '' });
  const [now, setNow] = useState(0);
  const [error, setError] = useState('');
  const [keys, setKeys] = useState({ openai: '', google: '' });
  const [savingKeys, setSavingKeys] = useState(false);
  const [keyMessage, setKeyMessage] = useState('');
  const [video, setVideo] = useState('');
  const [recording, setRecording] = useState(false);
  const [recordScreenEnabled, setRecordScreenEnabled] = useState(false);
  const [sampleLimit, setSampleLimit] = useState(1);
  const [resultSets, setResultSets] = useState<ResultSet[]>([]);
  const [selectedRunId, setSelectedRunId] = useState('');
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [replayElapsed, setReplayElapsed] = useState(0);
  const resultSet = resultSets[0];
  useEffect(() => {
    let active = true;
    const query = modelChoice ? `?translationModel=${encodeURIComponent(modelChoice)}` : '';
    if (isResults) {
      const refresh = () => api<ResultSet[]>(`/api/results${query}`).then(sets => {
        if (active) setResultSets(sets);
      }).catch(error => { if (active) setError(error.message); });
      refresh();
      const timer = setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, 10000);
      return () => { active = false; clearInterval(timer); };
    }
    api<Materials>(`/api/materials${query}`).then(data => {
      if (!active) return;
      setMaterials(data);
      setProcessed(data.progress.completedIds.length + data.progress.blockedIds.length);
      setFailed(data.progress.blockedIds.length);
      setAccumulated({ counts: data.progress.counts, times: data.progress.times, through: '' });
      setFinished(data.progress.completedIds.length === data.dataset.samples.length);
    }).catch(error => { if (active) setError(error.message); });
    return () => { active = false; };
  }, [isResults, modelChoice]);
  function changeModel(model: string) {
    if (busy || batchActive.current) return;
    setModelChoice(model); setMaterials(undefined); setRun(undefined);
    setPendingSample(undefined); setSelectedRunId(''); setResultSets([]);
    setReplayElapsed(0); setBatchProgress(undefined); setError('');
    setProcessed(0); setFailed(0); setFinished(false); setStopped(false); setVideo('');
    setAccumulated({ counts: emptyCounts(), times: emptyTimes(), through: '' });
  }
  useEffect(() => {
    if (!isResults || !resultSet) return;
    setSelectedRunId(current => resultSet.samples.some(sample => sample.runId === current) ? current : resultSet.samples[0]?.runId || '');
  }, [isResults, resultSet]);
  useEffect(() => {
    if (!isResults || !selectedRunId) return;
    let active = true;
    setRun(undefined);
    setReplayElapsed(0);
    const refresh = () => api<Run>(`/api/runs/${selectedRunId}`).then(saved => { if (active) setRun(saved); }).catch(error => { if (active) setError(error.message); });
    refresh();
    const timer = setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, 3000);
    return () => { active = false; clearInterval(timer); };
  }, [isResults, selectedRunId]);
  useEffect(() => {
    if (!isResults || !playing || !run) return;
    let last = performance.now();
    const timer = setInterval(() => {
      const now = performance.now();
      setReplayElapsed(elapsed => elapsed + (now - last) * speed);
      last = now;
    }, 45);
    return () => clearInterval(timer);
  }, [isResults, playing, run?.id, speed]);
  useEffect(() => {
    if (!isResults || !playing || !run || !resultSet || replayElapsed < replayDuration(run)) return;
    const next = nextReplayId(resultSet.samples, run.id);
    setReplayElapsed(0);
    if (next && next !== run.id) setSelectedRunId(next);
  }, [isResults, playing, run, resultSet, replayElapsed]);
  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(timer);
  }, [busy]);
  useEffect(() => {
    if (!busy || !run) return;
    let active = true;
    const timer = setInterval(() => { api<Run>(`/api/runs/${run.id}`).then(incoming => {
      if (active) setRun(current => current?.id === incoming.id && incoming.updatedAt >= current.updatedAt ? incoming : current);
    }).catch(() => {}); }, 1200);
    return () => { active = false; clearInterval(timer); };
  }, [busy, run?.id]);
  async function start() {
    if (isResults || !materials || busy || batchActive.current || !Number.isInteger(sampleLimit) || sampleLimit < 1) return;
    const batch = nextSamples(materials.dataset.samples, materials.progress.completedIds, materials.progress.blockedIds, sampleLimit);
    if (!batch.length) return;
    batchActive.current = true;
    setBatchProgress({ processed: 0, total: batch.length });
    stopFlag.current = false; activeRun.current = ''; setStopping(false); setStopped(false);
    setError(''); setBusy(true); setFinished(false); setRun(undefined); setPendingSample(batch[0]);
    const done = new Set([...materials.progress.completedIds, ...materials.progress.blockedIds]);
    let total = materials.progress.counts;
    let times = materials.progress.times;
    setProcessed(done.size); setFailed(materials.progress.blockedIds.length);
    setAccumulated({ counts: total, times, through: '' });
    let capture: Awaited<ReturnType<typeof recordScreen>> | undefined;
    try {
      if (!materials.credentials.openai || (materials.settings.judgeModel.startsWith('gemini-') && !materials.credentials.google)) throw new Error('Add the missing provider key in the local credentials section below.');
      capture = await startOptionalRecording(recordScreenEnabled);
      activeCapture.current = capture;
      setRecording(Boolean(capture)); setVideo('');
      if (stopFlag.current) return;
      // Freeze available samples for this experiment; later exports join the next run.
      for (const [batchIndex, sample] of batch.entries()) {
        if (stopFlag.current) break;
        setPendingSample(sample);
        setRun(undefined);
        let current = await api<Run>('/api/runs', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ profileId: materials.dataset.profileId, sample, configurations, translationModel: materials.settings.translationModel, recordingId: capture?.id }),
        });
        activeRun.current = current.id;
        setRun(current);
        setPendingSample(undefined);
        if (stopFlag.current) break;
        while (!stopFlag.current && current.variants.some(variant => variant.status === 'queued')) {
          current = await api<Run>(`/api/runs/${current.id}/step`, { method: 'POST' });
          setRun(current);
        }
        total = addRun(total, current);
        times = addTimes(times, current);
        setAccumulated({ counts: total, times, through: current.id }); setProcessed(value => value + 1);
        setBatchProgress({ processed: batchIndex + 1, total: batch.length });
        if (stopFlag.current) break;
        if (current.status === 'partial') {
          setFailed(value => value + 1);
          throw new Error('A provider call failed. Completed results are saved; the remaining dataset has not been run.');
        }
      }
      setFinished(!stopFlag.current);
    } catch (error) { setError(error instanceof Error ? error.message : 'Experiment failed'); }
    finally {
      if (capture) {
        try { setVideo(await capture.finish()); } catch { setError(previous => `${previous ? previous + ' ' : ''}Video could not be finalized; received chunks remain in runs/recordings/.`); }
      }
      setRecording(false);
      await api<Materials>(`/api/materials?translationModel=${encodeURIComponent(materials.settings.translationModel)}`).then(setMaterials).catch(() => {});
      activeCapture.current = undefined; activeRun.current = '';
      setPendingSample(undefined);
      batchActive.current = false;
      setStopped(stopFlag.current); setStopping(false); setBusy(false);
    }
  }
  async function stop() {
    stopFlag.current = true;
    setStopping(true);
    // Stop uploads/capture now; keep polling the active sample until sent calls settle.
    const finish = activeCapture.current?.finish().then(url => { setVideo(url); setRecording(false); });
    try {
      await Promise.all([activeRun.current ? api(`/api/runs/${activeRun.current}/stop`, { method: 'POST' }) : undefined, finish]);
    } catch (error) { setError(error instanceof Error ? error.message : 'Could not stop the current sample. No further samples will start.'); }
  }
  async function saveKeys() {
    setSavingKeys(true); setKeyMessage('');
    try {
      const result = await api<{ credentials: Materials['credentials'] }>('/api/credentials', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(keys) });
      setKeys({ openai: '', google: '' });
      setMaterials(current => current ? { ...current, credentials: result.credentials } : current);
      setKeyMessage('Saved locally. Keys stay hidden.');
    } catch (error) { setKeyMessage(error instanceof Error ? error.message : 'Could not save credentials'); }
    finally { setSavingKeys(false); }
  }
  const excluded = new Set([...(materials?.progress.completedIds || []), ...(materials?.progress.blockedIds || [])]);
  const remaining = materials?.dataset.samples.filter(sample => !excluded.has(sample.id)).length || 0;
  const sample = pendingSample || run?.request.sample || materials?.dataset.samples.find(sample => !excluded.has(sample.id)) || materials?.dataset.samples.at(-1);
  const totalSamples = isResults ? resultSet?.samples.length || 0 : materials?.dataset.samples.length || 0;
  const selectedBatchTotal = batchProgress?.total ?? Math.min(remaining, Number.isInteger(sampleLimit) && sampleLimit > 0 ? sampleLimit : 0);
  const selectedBatchProcessed = batchProgress?.processed ?? 0;
  const selectedIndex = resultSet?.samples.findIndex(sample => sample.runId === selectedRunId) ?? -1;
  const prefix = useMemo(() => replayPrefix(resultSet?.samples.slice(0, Math.max(0, selectedIndex)) || []), [resultSet, selectedIndex]);
  const revealed = isResults ? revealedRun(run, replayElapsed) : undefined;
  const totals = isResults ? addRun(prefix.counts, revealed) : run?.id === accumulated.through ? accumulated.counts : addRun(accumulated.counts, run);
  const times = isResults ? addTimes(prefix.times, revealed) : run?.id === accumulated.through ? accumulated.times : addTimes(accumulated.times, run);
  const displayedProcessed = isResults ? Math.max(0, selectedIndex) + (run && replayElapsed >= replayDuration(run) - 800 ? 1 : 0) : processed;
  return <main className="shell">
    <div className="heading"><h1>AI Memory Benchmark</h1><span className="local">LOCAL {isResults ? 'RESULTS' : 'EXPERIMENT'}</span></div><nav className="page-tabs" aria-label="Benchmark pages"><a href="/experiment" aria-current={!isResults ? 'page' : undefined} onClick={event => { if (busy) event.preventDefault(); }}>Experiment</a><a href="/results" aria-current={isResults ? 'page' : undefined} target={busy ? '_blank' : undefined} rel={busy ? 'noopener noreferrer' : undefined}>AI judges</a></nav>
    <section className="workspace" aria-label={isResults ? 'Saved translation results' : 'Live translation experiment'}>
      <div className="toolbar"><div className="profile-label"><span>Listener profile</span><strong>{isResults ? resultSet?.profileName || 'Workshop coordinator' : materials?.profileName || 'Loading…'}</strong></div><div className="controls"><label className="model-choice">Translation model <select aria-label="Translation model" value={isResults ? modelChoice : modelChoice || materials?.settings.translationModel || 'gpt-4o-mini'} disabled={busy} onChange={event => changeModel(event.target.value)}>{isResults && <option value="">All translation models</option>}{translationModels.map(model => <option key={model} value={model}>{translationModelLabels[model]}</option>)}</select></label>{isResults ? <><span>{totalSamples} saved samples</span><span className="run-status"><i className={playing && totalSamples ? 'running' : ''} />{totalSamples ? playing ? 'Replaying saved results' : 'Paused' : 'No saved results yet'}</span><select aria-label="Replay speed" value={speed} onChange={event => setSpeed(Number(event.target.value))}>{[1, 5, 25].map(rate => <option key={rate} value={rate}>{rate}×</option>)}</select><button type="button" disabled={!totalSamples} aria-label={playing ? 'Pause saved replay' : 'Play saved replay'} onClick={() => setPlaying(value => !value)}>{playing ? 'Pause' : 'Play'}</button><button type="button" disabled={!totalSamples} onClick={() => { setReplayElapsed(0); setSelectedRunId(resultSet!.samples[0].runId); setPlaying(true); }}>Restart</button></> : <><label className="record-toggle"><input type="checkbox" checked={recordScreenEnabled} disabled={busy} onChange={event => setRecordScreenEnabled(event.target.checked)} />Record screen</label><label className="sample-count">Batch size<input aria-label="Number of unfinished samples in this batch" type="number" min={1} max={materials?.dataset.samples.length || 1000} step={1} value={Number.isFinite(sampleLimit) ? sampleLimit : ''} disabled={busy} onChange={event => { setSampleLimit(event.target.valueAsNumber); setBatchProgress(undefined); setFinished(false); }} /></label><span className="run-status" role="status"><i className={busy ? 'running' : ''} />{busy ? stopping ? 'Stopping…' : 'Running' : stopped ? 'Stopped' : finished ? remaining ? 'Batch complete' : 'Run complete' : !remaining && failed ? 'Needs review' : 'Ready'}</span><button type="button" disabled={busy || !materials || !remaining || !Number.isInteger(sampleLimit) || sampleLimit < 1 || sampleLimit > 10000} onClick={start}>{busy ? 'Running…' : 'Start'}</button>{busy && <button type="button" disabled={stopping} onClick={stop}>{stopping ? 'Stopping…' : 'Stop'}</button>}</>}</div></div>
      <div className="view-label">Translation scoring</div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="overview">
        <section className="source-panel"><div className="row-heading"><h2>Source conversation</h2><span>{sample?.id || (isResults ? 'No saved sample' : 'Loading')}</span></div><div className="transcript" key={sample?.id}>
          <div className="context-block"><span className="label">Before</span><div className="context-lines" role="region" aria-label="Before speech" tabIndex={0}>{sample?.before.map((line, index) => <p className="log-line" key={index}><span>{String(index + 1).padStart(2, '0')}</span><span>{line.replace(/\*\*/g, '')}</span></p>)}</div></div>
          <div className="current-source"><span className="label">Source{!isResults && !run ? ' to translate' : ''}</span><p className="target" tabIndex={0}>{sample?.transcript || (isResults ? 'Saved source conversations appear here after an experiment runs.' : 'Loading prepared speech samples…')}</p></div>
          <div className="context-block"><span className="label">After</span><div className="context-lines" role="region" aria-label="After speech" tabIndex={0}>{sample?.after.map((line, index) => <p className="log-line" key={index}><span>{String(index + 1).padStart(2, '0')}</span><span>{line.replace(/\*\*/g, '')}</span></p>)}</div></div>
        </div></section>
        <section className="totals"><div className="row-heading"><h2>Cumulative scores</h2><strong className="scored-count">{isResults ? `${displayedProcessed} of ${totalSamples} scored` : `This batch: ${selectedBatchProcessed} / ${selectedBatchTotal} processed`}</strong></div><div className="score-scroll"><table><thead><tr><th>Judge</th>{configurations.map(configuration => <th key={configuration}>{labels[configuration]}</th>)}</tr></thead><tbody>{metrics.map((metric, index) => <tr key={metric}><th>{labels[metric]}</th>{configurations.map((configuration, lane) => <td key={configuration}>{totals[index][lane].valid ? `${totals[index][lane].passes} / ${totals[index][lane].valid}` : '–'}</td>)}</tr>)}<tr className="overall"><th>Total score</th>{configurations.map((configuration, lane) => {
          const passes = totals.reduce((sum, row) => sum + row[lane].passes, 0); const valid = totals.reduce((sum, row) => sum + row[lane].valid, 0);
          return <td key={configuration}>{valid ? <>{`${passes} / ${valid}`}<span className="score-pct">{(passes / valid * 100).toFixed(1)}%</span></> : '–'}</td>;
        })}</tr><tr><th title="Full translation response time; excludes judges and reused calls">Average translation time</th>{configurations.map((configuration, lane) => <td key={configuration}>{times[lane].count ? `${(times[lane].milliseconds / times[lane].count / 1000).toFixed(2)} s` : '–'}</td>)}</tr></tbody></table></div><p className="score-note">{totalSamples.toLocaleString()} {isResults ? 'saved' : 'prepared'} samples{!isResults && ` · ${processed} processed overall · ${Math.min(remaining, Number.isInteger(sampleLimit) && sampleLimit > 0 ? sampleLimit : 0)} unfinished samples selected`} · {sample?.sourceLanguage || 'English'} → {sample?.targetLanguage || 'Japanese'}</p></section>
      </div>
      {isResults ? <div className="saved-seek"><span>{totalSamples ? `Sample ${Math.max(0, selectedIndex) + 1} of ${totalSamples}` : 'No saved samples'}</span><input type="range" aria-label="Browse saved sample" min={0} max={Math.max(0, totalSamples - 1)} value={Math.max(0, selectedIndex)} disabled={!totalSamples} onChange={event => { setPlaying(false); setReplayElapsed(0); setSelectedRunId(resultSet!.samples[event.target.valueAsNumber].runId); }} /><select aria-label="Saved sample" value={selectedRunId} disabled={!totalSamples} onChange={event => { setPlaying(false); setReplayElapsed(0); setSelectedRunId(event.target.value); }}>{resultSet?.samples.map(sample => <option key={sample.runId} value={sample.runId}>{sample.sampleId} · {sample.translationModel} · {sample.status}</option>)}</select></div> : <div className="progress" role="progressbar" aria-label="Experiment progress" aria-valuenow={selectedBatchProcessed} aria-valuemin={0} aria-valuemax={selectedBatchTotal || 1}><span style={{ width: `${selectedBatchTotal ? selectedBatchProcessed / selectedBatchTotal * 100 : 0}%` }} /></div>}
      <section className="translation-panel"><div className="row-heading"><h2>Parallel translations <span className="language-pair">{sample?.sourceLanguage || 'English'} → {sample?.targetLanguage || 'Japanese'}</span></h2><span>1 pass / 0 fail</span></div><div className="lanes">{configurations.map((configuration, index) => {
        const variant = run?.variants.find(variant => variant.configuration === configuration);
        const shownVariant = isResults ? revealed?.variants.find(variant => variant.configuration === configuration) : variant;
        const output = variant?.translation?.output;
        const visibleOutput = output && isResults && variant ? output.slice(0, Math.ceil(output.length * Math.min(1, replayElapsed / translationRevealAt(variant)))) : output;
        return <article className="lane" key={configuration}><div className="lane-header"><h3>{labels[configuration]}</h3><span className="lane-status">{variant?.translation?.reused ? 'Saved output' : variant?.translation?.milliseconds !== undefined ? `${(variant.translation.milliseconds / 1000).toFixed(2)} s` : !isResults && variant?.translationStartedAt && !variant.translation && variant.status === 'running' ? `${(Math.max(0, now - Date.parse(variant.translationStartedAt)) / 1000).toFixed(2)} s` : variant?.status || (busy ? 'Queued' : isResults ? 'No saved output' : 'Not started')}</span></div><p className="lane-detail">{details[index]}{variant?.translation?.usage && <><br />{variant.translation.usage.inputTokens ?? '–'} input · {variant.translation.usage.outputTokens ?? '–'} output tokens</>}</p><p className="output" lang={sample?.targetLanguage === 'Japanese' ? 'ja' : undefined}>{output ? <>{visibleOutput}{isResults && variant && replayElapsed < translationRevealAt(variant) && <span className="cursor" />}</> : variant?.translation?.error ? 'Translation failed' : '–'}</p><div className="card-judgments">{metrics.map(metric => {
          const call = shownVariant?.judges[metric]; const score = call?.judgment?.score;
          return <details key={metric}><summary><span>{metric === 'contextual-awareness' ? 'Context' : metric === 'terminology-accuracy' ? 'Terms' : 'Profile'}</span><strong className={score === 1 ? 'pass' : score === 0 ? 'fail' : ''}>{score ?? (call?.error ? '!' : '–')}</strong></summary><p>{call?.judgment?.reason || call?.error || 'Awaiting judgment'}</p></details>;
        })}</div></article>;
      })}</div></section>
    </section>
    <footer><span>{isResults ? 'Looping saved results · no model calls' : materials?.dataset.file} · {isResults ? resultSet?.profileName || 'Workshop coordinator' : materials?.profileName || 'Workshop coordinator'} · All nine configurations</span><span>{recording ? 'Recording entire screen' : video ? <a href={video}>Download recording</a> : 'Saved locally in runs/'} · {failed ? `${failed} sample with errors` : 'Synthetic, unreviewed data · exploratory results'}</span></footer>
    {isResults && run && <div className="saved-downloads"><a href={`/api/runs/${run.id}`} download={`eval-${run.id}.json`}>Download sample JSON</a>{run.request.recordingId && <a href={`/api/recordings/${run.request.recordingId}`}>Download screen recording</a>}</div>}{!isResults && <section className="credentials" aria-label="Local API credentials"><div className="row-heading"><h2>API keys</h2><span>Local only · stored in .env.local</span></div><form onSubmit={event => { event.preventDefault(); saveKeys(); }}><label>OpenAI API key <span>{materials?.credentials.openai ? 'Configured' : 'Not configured'}</span><input type="password" autoComplete="off" spellCheck={false} value={keys.openai} placeholder={materials?.credentials.openai ? '••••••••••••••••' : 'Enter API key'} disabled={busy || savingKeys} onChange={event => setKeys(current => ({ ...current, openai: event.target.value }))} /></label>{materials?.settings.judgeModel.startsWith('gemini-') && <label>Google / Gemini API key <span>{materials?.credentials.google ? 'Configured' : 'Not configured'}</span><input type="password" autoComplete="off" spellCheck={false} value={keys.google} placeholder={materials?.credentials.google ? '••••••••••••••••' : 'Enter API key'} disabled={busy || savingKeys} onChange={event => setKeys(current => ({ ...current, google: event.target.value }))} /></label>}<button type="submit" disabled={busy || savingKeys || (!keys.openai.trim() && !keys.google.trim())}>{savingKeys ? 'Saving…' : 'Save locally'}</button></form>{keyMessage && <p role="status">{keyMessage}</p>}</section>}
  </main>;
}
