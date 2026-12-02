import { inputDirectory } from './input-directory';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { loadPreparedMemory } from './prepared-memory';
import { sampleSchema, type Sample } from './contracts';

function getSection(text: string, heading: string) {
  const marker = `## ${heading}`;
  const start = text.indexOf(marker);
  if (start < 0) throw new Error(`Missing ${heading}`);
  return text.slice(start + marker.length).split(/^## /m)[0].trim();
}
function contextParagraphs(text: string) {
  // Older exports appended dataset audit fields to the last preceding turn.
  // These describe the experiment, not anything a participant said.
  return text.replace(/^- (?:Sentence units|Corrupted sentences|Transcript):[^\n]*(?:\n|$)/gm, '').trim()
    .split(/\n\s*\n/).filter(Boolean);
}
export function parseSpeechDocument(text: string, filename: string, glossary: { source: string; target: string }[]): Sample {
  const speech = getSection(text, 'Speech text').replace(/^\*\*[^*]+:\*\*\s*/gm, '').trim();
  const reference = text.includes('## Clean speech / judge reference')
    ? getSection(text, 'Clean speech / judge reference').replace(/^\*\*[^*]+:\*\*\s*/gm, '').trim()
    : speech;
  const metadata = (name: string) => text.match(new RegExp(`^- ${name}: (.+)$`, 'm'))?.[1]?.trim();
  return sampleSchema.parse({
    id: filename.replace(/\.md$/, ''), datasetRevision: metadata('Dataset revision'), title: text.split('\n')[0].replace(/^# \S+\s*[—–-]\s*/, ''),
    sourceLanguage: metadata('Language') || 'English', targetLanguage: metadata('Intended translation') || 'Japanese',
    transcript: speech, reference,
    before: contextParagraphs(getSection(text, 'Before / real-time memory')),
    after: contextParagraphs(getSection(text, 'After / judge-only context')),
    applicableGlossary: glossary.filter(pair => new RegExp(`(?<![\\p{L}\\p{N}])${pair.source.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu').test(reference)),
    reviewed: metadata('Review')?.toLowerCase() === 'reviewed',
  });
}
export async function loadDataset() {
  const profileId = 'demo-listener' as const;
  const glossaryText = await readFile(path.join(inputDirectory(), 'profile', profileId, 'glossary.md'), 'utf8');
  const glossary = glossaryText.split('\n').filter(line => /^\|\s*[\w-]+\s*\|/.test(line)).map(line => {
    const cells = line.split('|').map(cell => cell.trim());
    return { source: cells[2], target: cells[3] };
  }).filter(pair => pair.source && pair.target && pair.source !== 'Source');
  const files = (await readdir(path.join(inputDirectory(), 'dataset', 'samples'))).filter(file => /^sample-\d+\.md$/.test(file)).sort();
  if (!files.length) throw new Error('No prepared speech samples');
  const samples = await Promise.all(files.map(async file => {
    const sample = parseSpeechDocument(await readFile(path.join(inputDirectory(), 'dataset', 'samples', file), 'utf8'), file, glossary);
    sample.preparedMemory = await loadPreparedMemory(sample);
    return sample;
  }));
  return { profileId, file: 'dataset/samples/', samples };
}
