import path from 'node:path';

export function inputDirectory() {
  if (process.env.BENCHMARK_INPUT_DIR === 'local-inputs') {
    return path.join(process.cwd(), 'local-inputs');
  }
  if (process.env.BENCHMARK_INPUT_DIR && process.env.BENCHMARK_INPUT_DIR !== 'starter') {
    throw new Error('BENCHMARK_INPUT_DIR must be starter or local-inputs');
  }
  return path.join(process.cwd(), 'starter');
}
