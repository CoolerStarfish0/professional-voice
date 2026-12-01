const $ = (id) => document.getElementById(id);
const slider = $("intensity");
const levelValue = $("levelValue");
const powerButton = $("power");
const powerText = $("powerText");
const stateLabel = $("state");
const outputSelect = $("output");
const hint = $("hint");

let micStream;
let audioContext;
let outputAudio;
let mediaDestination;
let micSource;
let shaper;
let compressor;
let lowpass;
let noiseSource;
let noiseGain;
let bitcrusher;
let highpass;
let bassShelf;
let running = false;
let activePreset = "deep";
const presets = {
  deep: { crunch: 0.82, bass: 0.62, crush: 0.72, compression: 0.78, noise: 0.45 },
  sixth: { crunch: 1, bass: 0.92, crush: 1, compression: 1, noise: 1 }
};

function makeDistortionCurve(amount) {
  const samples = 44100;
  const curve = new Float32Array(samples);
  const drive = 1 + amount * 95;
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = Math.tanh(x * drive) / Math.tanh(drive);
  }
  return curve;
}

function updateEffects() {
  const amount = Number(slider.value) / 100;
  levelValue.textContent = slider.value + "%";
  if (!audioContext) return;

  const profile = presets[activePreset];
  const drive = Math.min(1, amount * profile.crunch);
  const crush = Math.min(1, amount * profile.crush);
  shaper.curve = makeDistortionCurve(drive);
  shaper.oversample = drive > 0.55 ? "4x" : "2x";
  compressor.threshold.value = -8 - amount * profile.compression * 30;
  compressor.ratio.value = 3 + amount * profile.compression * 17;
  compressor.attack.value = 0.002;
  compressor.release.value = 0.07 + amount * 0.13;
  lowpass.frequency.setTargetAtTime(18000 - crush * (activePreset === "sixth" ? 15800 : 12500), audioContext.currentTime, 0.04);
  noiseGain.gain.setTargetAtTime(amount * profile.noise * (activePreset === "sixth" ? 0.075 : 0.025), audioContext.currentTime, 0.04);
  bitcrusher.parameters.get("bits").setValueAtTime(16 - crush * (activePreset === "sixth" ? 13.5 : 9.5), audioContext.currentTime);
  bitcrusher.parameters.get("normfreq").setValueAtTime(1 - crush * (activePreset === "sixth" ? 0.94 : 0.76), audioContext.currentTime);
  bassShelf.gain.setTargetAtTime(amount * profile.bass * (activePreset === "sixth" ? 15 : 9), audioContext.currentTime, 0.04);
}

function createBitcrusher(context) {
  const node = context.createScriptProcessor(2048, 1, 1);
  node.parameters = new Map([
    ["bits", { setValueAtTime: (v) => { node.bits = v; } }],
    ["normfreq", { setValueAtTime: (v) => { node.normfreq = v; } }]
  ]);
  node.bits = 16;
  node.normfreq = 1;
  let phase = 0;
  let held = 0;
  node.onaudioprocess = (event) => {
    const input = event.inputBuffer.getChannelData(0);
    const output = event.outputBuffer.getChannelData(0);
    const step = Math.pow(0.5, node.bits);
    for (let i = 0; i < input.length; i++) {
      phase += node.normfreq;
      if (phase >= 1) {
        phase -= 1;
        held = step * Math.floor(input[i] / step + 0.5);
      }
      output[i] = held;
    }
  };
  return node;
}

async function loadOutputs() {
  const devices = await navigator.mediaDevices.enumerateDevices();
  const previous = outputSelect.value;
  outputSelect.innerHTML = '<option value="">Choose virtual cable…</option>';
  const outputs = devices.filter((device) => device.kind === "audiooutput");
  outputs.forEach((device, index) => {
    const option = document.createElement("option");
    option.value = device.deviceId;
    option.textContent = device.label || "Audio output " + (index + 1);
    outputSelect.appendChild(option);
  });
  const virtual = outputs.find((device) => /cable input|vb-audio|virtual/i.test(device.label));
  outputSelect.value = outputs.some((d) => d.deviceId === previous) ? previous : (virtual?.deviceId || "");
}

async function start() {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("Microphone capture is unavailable.");
  micStream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    video: false
  });

  // Mic permission reveals friendly device names, including the VB-CABLE endpoint.
  await loadOutputs();
  if (!outputSelect.value) throw new Error("Choose CABLE Input (VB-Audio Virtual Cable) in Output, then press Start again. Install VB-CABLE if it is missing.");

  audioContext = new AudioContext();
  await audioContext.resume();
  micSource = audioContext.createMediaStreamSource(micStream);
  shaper = audioContext.createWaveShaper();
  compressor = audioContext.createDynamicsCompressor();
  lowpass = audioContext.createBiquadFilter();
  lowpass.type = "lowpass";
  highpass = audioContext.createBiquadFilter();
  highpass.type = "highpass";
  highpass.frequency.value = 65;
  bassShelf = audioContext.createBiquadFilter();
  bassShelf.type = "lowshelf";
  bassShelf.frequency.value = 145;
  bitcrusher = createBitcrusher(audioContext);
  mediaDestination = audioContext.createMediaStreamDestination();

  const buffer = audioContext.createBuffer(1, audioContext.sampleRate * 2, audioContext.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  noiseSource = audioContext.createBufferSource();
  noiseSource.buffer = buffer;
  noiseSource.loop = true;
  noiseGain = audioContext.createGain();
  noiseSource.connect(noiseGain);
  noiseGain.connect(shaper);
  noiseSource.start();

  micSource.connect(highpass);
  highpass.connect(bassShelf);
  bassShelf.connect(shaper);
  shaper.connect(bitcrusher);
  bitcrusher.connect(compressor);
  compressor.connect(lowpass);
  lowpass.connect(mediaDestination);

  outputAudio = new Audio();
  outputAudio.srcObject = mediaDestination.stream;
  outputAudio.autoplay = true;
  outputAudio.volume = 1;
  if (typeof outputAudio.setSinkId !== "function") {
    throw new Error("This app cannot select audio outputs on this system. Update the app's Electron version.");
  }
  await outputAudio.setSinkId(outputSelect.value);
  await outputAudio.play();

  running = true;
  updateEffects();
  powerButton.classList.add("active");
  powerText.textContent = "STOP FRYING";
  stateLabel.textContent = "LIVE";
  stateLabel.classList.add("live");
  hint.textContent = "Fried mic is going to your selected virtual cable.";
}

function stop() {
  running = false;
  if (outputAudio) {
    outputAudio.pause();
    outputAudio.srcObject = null;
    outputAudio = null;
  }
  if (noiseSource) { try { noiseSource.stop(); } catch {} }
  if (audioContext) { audioContext.close().catch(() => {}); }
  if (micStream) micStream.getTracks().forEach((track) => track.stop());
  micStream = audioContext = mediaDestination = micSource = shaper = compressor = lowpass = noiseSource = noiseGain = bitcrusher = highpass = bassShelf = null;
  powerButton.classList.remove("active");
  powerText.textContent = "START FRYING";
  stateLabel.textContent = "OFFLINE";
  stateLabel.classList.remove("live");
}

function choosePreset(name) {
  activePreset = name;
  document.querySelectorAll(".preset").forEach((button) => {
    const selected = button.dataset.preset === name;
    button.classList.toggle("selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
  const label = name === "sixth" ? "SIXTH SENSE MODE: speech may be almost impossible to understand." : "MAXIMUM DEEP-FRIED: heavy meme-mic distortion with more clarity.";
  hint.textContent = label;
  updateEffects();
}

document.querySelectorAll(".preset").forEach((button) => {
  button.addEventListener("click", () => choosePreset(button.dataset.preset));
});
slider.addEventListener("input", updateEffects);
powerButton.addEventListener("click", async () => {
  powerButton.disabled = true;
  try {
    if (running) stop();
    else await start();
  } catch (error) {
    stop();
    hint.textContent = error.message || "Could not start microphone processing.";
  } finally {
    powerButton.disabled = false;
  }
});
outputSelect.addEventListener("change", async () => {
  if (running && outputAudio && outputSelect.value) {
    try { await outputAudio.setSinkId(outputSelect.value); }
    catch (error) { hint.textContent = "Could not switch output: " + error.message; }
  }
});
$("minimize").addEventListener("click", () => window.appControls.minimize());
$("close").addEventListener("click", () => window.appControls.close());
window.addEventListener("beforeunload", stop);

navigator.mediaDevices?.addEventListener?.("devicechange", () => loadOutputs().catch(() => {}));
loadOutputs().catch(() => {
  hint.textContent = "Audio devices will appear after microphone permission is granted.";
});
