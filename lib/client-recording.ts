export async function recordScreen() {
  if (!navigator.mediaDevices?.getDisplayMedia || !window.MediaRecorder) throw new Error('Screen recording requires a desktop browser with screen sharing support.');
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: { displaySurface: 'monitor', frameRate: 10 }, audio: false });
  const surface = stream.getVideoTracks()[0]?.getSettings().displaySurface;
  if (surface && surface !== 'monitor') {
    stream.getTracks().forEach(track => track.stop());
    throw new Error('Choose Entire Screen in the browser picker to record the full display.');
  }
  let recorder: MediaRecorder;
  let id: string;
  try {
    const mimeType = ['video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find(type => MediaRecorder.isTypeSupported(type));
    if (!mimeType) throw new Error('This browser does not support recording to a video file.');
    recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 1_500_000 });
    const response = await fetch('/api/recordings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mime: mimeType.startsWith('video/webm') ? 'video/webm' : 'video/mp4' }) });
    if (!response.ok) throw new Error('Could not create the local recording file.');
    id = (await response.json()).id;
  } catch (error) { stream.getTracks().forEach(track => track.stop()); throw error; }
  let queue = Promise.resolve();
  let recordingError: Error | undefined;
  let index = 0;
  let resolveStopped: () => void;
  const stopped = new Promise<void>(resolve => { resolveStopped = resolve; });
  recorder.ondataavailable = event => {
    if (!event.data.size) return;
    const chunk = index++;
    queue = queue.then(async () => {
      const response = await fetch(`/api/recordings/${id}?index=${chunk}`, { method: 'PUT', body: event.data });
      if (!response.ok) throw new Error('Could not save the screen recording.');
    }).catch(error => {
      recordingError = error;
      if (recorder.state !== 'inactive') recorder.stop();
      stream.getTracks().forEach(track => track.stop());
    });
  };
  recorder.onerror = () => { recordingError = new Error('Browser screen recording failed.'); if (recorder.state !== 'inactive') recorder.stop(); };
  recorder.onstop = () => resolveStopped();
  stream.getVideoTracks()[0].addEventListener('ended', () => { if (recorder.state !== 'inactive') recorder.stop(); });
  recorder.start(3000);
  let finishing: Promise<string> | undefined;
  return {
    id,
    finish: () => finishing ??= (async () => {
      if (recorder.state !== 'inactive') recorder.stop();
      await stopped;
      stream.getTracks().forEach(track => track.stop());
      await queue;
      await fetch(`/api/recordings/${id}`, { method: 'PATCH' });
      if (recordingError) throw recordingError;
      return `/api/recordings/${id}`;
    })(),
  };
}

// Declining the optional browser permission must not prevent the experiment.
export async function startOptionalRecording(enabled: boolean, start = recordScreen) {
  if (!enabled) return undefined;
  try { return await start(); }
  catch (error) {
    if (error instanceof Error && ['NotAllowedError', 'AbortError'].includes(error.name)) return undefined;
    throw error;
  }
}
