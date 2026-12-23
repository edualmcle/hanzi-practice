// Pronunciation with the device's own Mandarin voice, if it has one.
import type { Script } from './data';

const synth = typeof speechSynthesis === 'undefined' ? null : speechSynthesis;
const lang = (v: SpeechSynthesisVoice) => v.lang.replace('_', '-').toLowerCase();

function voice(script: Script): SpeechSynthesisVoice | undefined {
  // zh-HK is Cantonese, so it is never used.
  const all = synth?.getVoices().filter((v) => /^(zh-(cn|tw|hans|hant)|cmn)/.test(lang(v)) && !/hk|yue/.test(lang(v))) ?? [];
  return all.find((v) => lang(v).includes(script === 's' ? 'cn' : 'tw')) ?? all[0];
}

export const canSpeak = (script: Script) => !!voice(script);
/** Safari loads its voices late and does not always announce them, so also look again shortly after. */
export function whenVoicesLoad(f: () => void): void {
  if (!synth) return;
  synth.getVoices();
  synth.addEventListener?.('voiceschanged', f, { once: true });
  for (const ms of [400, 1500, 4000]) setTimeout(f, ms);
}

export function speak(text: string, script: Script): void {
  const v = voice(script);
  if (!v || !synth) return;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.voice = v;
  u.lang = v.lang;
  u.rate = 0.8;
  synth.speak(u);
}
