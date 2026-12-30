import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { useState } from 'react';

/** Records up to `max` seconds. Low bit rate: fine for speech, and it keeps the files small. */
export function useVoice(max: number, say: (t: string) => void) {
  const recorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, bitRate: 32000, numberOfChannels: 1 }), state = useAudioRecorderState(recorder, 250), [on, setOn] = useState(false);
  const start = async () => {
    say('');
    try {
      if (!(await AudioModule.requestRecordingPermissionsAsync()).granted) return say('Allow the microphone for Hello Tiger in your phone settings.');
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record({ forDuration: max });
      setOn(true);
    } catch { say('Recording didn’t start.'); }
  };
  /** Gives back the file and how long it is, or null */
  const stop = async () => {
    const secs = Math.min(max, Math.max(1, Math.round(state.durationMillis / 1000)));
    setOn(false);
    try { if (recorder.isRecording) await recorder.stop(); await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }); } catch { /* it already stopped at the limit */ }
    return recorder.uri ? { uri: recorder.uri, secs } : null;
  };
  return { on, secs: Math.min(max, Math.floor(state.durationMillis / 1000)), full: on && state.durationMillis > 1000 && !state.isRecording, start, stop };
}
