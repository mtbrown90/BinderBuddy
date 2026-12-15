"use client";

import { useState, useSyncExternalStore } from "react";
import { Smartphone } from "lucide-react";

type InstallPrompt = Event & { prompt: () => Promise<void> };

// Chrome and Edge offer this once, early — often before React has loaded the
// component, so it's caught as soon as this file runs. Safari never sends it.
let installPrompt: InstallPrompt | null = null;
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    installPrompt = e as InstallPrompt;
  });
}

// True when already running as the installed app.
function isInstalled() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function instructions() {
  const ua = navigator.userAgent;
  const iPad = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  if (/iphone|ipad|ipod/i.test(ua) || iPad) {
    return "In Safari, tap the Share button, then choose Add to Home Screen.";
  }
  if (/android/i.test(ua)) {
    return "Open your browser's ⋮ menu, then tap Install app or Add to Home screen.";
  }
  return "Open this page on your phone, or in Chrome or Edge use the install icon in the address bar.";
}

// Installs straight away where the browser allows it; otherwise says how.
export default function InstallAppButton({ className }: { className: string }) {
  const installed = useSyncExternalStore(() => () => {}, isInstalled, () => false);
  const [help, setHelp] = useState<string | null>(null);

  if (installed) return null;

  async function handleClick() {
    if (!installPrompt) {
      setHelp(instructions());
      return;
    }
    const prompt = installPrompt;
    installPrompt = null; // Each offer can only be shown once.
    await prompt.prompt();
  }

  return (
    <>
      <button type="button" onClick={handleClick} className={className}>
        Install The App <Smartphone size={16} />
      </button>
      {help && (
        <p role="status" className="basis-full text-sm text-ink bg-panel border border-border rounded-md px-4 py-3">
          {help}
        </p>
      )}
    </>
  );
}
