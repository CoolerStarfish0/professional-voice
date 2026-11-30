# Professional Voice 🔥

A tiny always-on-top Windows 11 microphone effect panel. Turn your mic into aggressively crunchy, deep-fried audio and route it to a virtual microphone.

## Requirements

- Windows 10/11
- Node.js (LTS recommended)
- A virtual audio cable. This app is designed to work with [VB-CABLE](https://vb-audio.com/Cable/).

## Run from source

```powershell
git clone https://github.com/CoolerStarfish0/professional-voice.git
cd professional-voice
npm install
npm start
```

## Use it

1. Install VB-CABLE and restart Windows if its installer asks you to.
2. Open Professional Voice.
3. Choose **CABLE Input (VB-Audio Virtual Cable)** in the Output selector.
4. Press **START FRYING** and allow microphone access.
5. In Discord, a game, or another voice app, choose **CABLE Output (VB-Audio Virtual Cable)** as that app's microphone.
6. Adjust FRY INTENSITY while speaking.

The app's output selector is the *playback side* of the virtual cable. Other apps listen to the cable's recording side. Do not select your normal speakers as the output unless you intentionally want to hear the processed mic yourself.

## Build a Windows installer

```powershell
npm run dist
```

The installer will be created in `dist\`.

## Notes

- Processing happens locally on the laptop. Microphone audio is not uploaded.
- The intensity slider changes distortion, compression, bit reduction, filtering, and a small amount of noise.
- Click the X to close the utility and stop microphone capture.
- This first version is a compact floating panel; a tray icon, startup option, and richer device diagnostics can come later.
