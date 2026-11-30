const button = document.getElementById("downloadButton");
const status = document.getElementById("downloadStatus");

async function findLatestInstaller() {
  try {
    const response = await fetch("https://api.github.com/repos/CoolerStarfish0/professional-voice/releases/latest", {
      headers: { Accept: "application/vnd.github+json" }
    });
    if (!response.ok) throw new Error("No published release yet");
    const release = await response.json();
    const installer = release.assets?.find((asset) => asset.name === "Professional-Voice-Setup.exe");
    if (!installer) throw new Error("Installer not attached to latest release");
    button.href = installer.browser_download_url;
    button.setAttribute("download", installer.name);
    status.textContent = `Version ${release.tag_name} · Windows installer · ${(installer.size / 1024 / 1024).toFixed(1)} MB`;
  } catch {
    button.href = "https://github.com/CoolerStarfish0/professional-voice/releases";
    status.textContent = "First installer is being prepared. Check GitHub Releases soon.";
    button.innerHTML = 'View releases <span>↗</span>';
  }
}

findLatestInstaller();
