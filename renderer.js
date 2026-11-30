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
let running = false;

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

  shaper.curve = makeDistortionCurve(amount);
  shaper.oversample = amount > 0.65 ? "4x" : "2x";
  compressor.threshold.value = -8 - amount * 27;
  compressor.ratio.value = 3 + amount * 17;
  compressor.attack.value = 0.002;
  compressor.release.value = 0.08 + amount * 0.12;
  lowpass.frequency.setTargetAtTime(18000 - amount * 14500, audioContext.currentTime, 0.04);
  noiseGain.gain.setTargetAtTime(amount * 0.035, audioContext.currentTime, 0.04);
  bitcrusher.parameters.get("bits").setValueAtTime(16 - amount * 11, audioContext.currentTime);
  bitcrusher.parameters.get("normfreq").setValueAtTime(1 - amount * 0.82, audioContext.currentTime);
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

  micSource.connect(shaper);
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
  micStream = audioContext = mediaDestination = micSource = shaper = compressor = lowpass = noiseSource = noiseGain = bitcrusher = null;
  powerButton.classList.remove("active");
  powerText.textContent = "START FRYING";
  stateLabel.textContent = "OFFLINE";
  stateLabel.classList.remove("live");
}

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
