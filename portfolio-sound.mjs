export const soundSlots = {
  intro: 'Intro', transition: 'Transition entre les onglets',
  home: 'Ambiance · Accueil', projects: 'Ambiance · Projets', astren: 'Ambiance · Astrën',
  reviews: 'Ambiance · Avis', contact: 'Ambiance · Contact',
};

export const soundVolumes = { intro: 42, transition: 23, home: 20, projects: 18, astren: 25, reviews: 17, contact: 17 };

const notes = {
  home: [55, 82.5, 110], projects: [65, 97.5, 130], astren: [73.5, 110, 146.5],
  reviews: [49, 73.5, 123.5], contact: [58.5, 87.5, 117],
};

export function synthSound(audio, slot) {
  const chord = notes[slot];
  const length = chord ? 8 : slot === 'intro' ? 2.35 : .22;
  const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * length), audio.sampleRate);
  const channel = buffer.getChannelData(0);
  const tau = Math.PI * 2;
  for (let i = 0; i < channel.length; i++) {
    const t = i / audio.sampleRate;
    if (chord) {
      const phase = t / length;
      const motion = .6 + .22 * Math.sin(tau * phase) + .1 * Math.cos(tau * phase * 2);
      channel[i] = motion * (Math.sin(tau * chord[0] * t) * .17 +
        Math.sin(tau * chord[1] * t + .35) * .11 + Math.sin(tau * chord[2] * t + .72) * .07 +
        Math.sin(tau * chord[2] * 2 * t) * .025);
    } else if (slot === 'intro') {
      const glide = Math.sin(tau * (52 * t + 26 * t * t)) * .17;
      const accents = [.12, .68, 1.12].reduce((sum, time, index) => {
        const age = t - time;
        return age > 0 ? sum + Math.sin(tau * (196 + index * 98) * age) * Math.min(1, age * 30) * Math.exp(-age * 4) * .1 : sum;
      }, 0);
      channel[i] = (glide + accents) * Math.min(1, t * 12) * Math.min(1, (length - t) * 2.5);
    } else {
      const envelope = Math.sin(Math.PI * t / length) ** 2;
      channel[i] = envelope * (Math.sin(tau * (260 * t - 340 * t * t)) * .21 +
        Math.sin(tau * (520 * t - 680 * t * t)) * .045);
    }
  }
  return buffer;
}
