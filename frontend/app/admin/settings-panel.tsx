"use client";

import { MonitorIcon, MoonIcon, SunIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAdminTheme } from "./workspace-tools";

export function SettingsPanel() {
  const { theme, toggleTheme } = useAdminTheme();
  return (
    <div className="settings-layout">
      <nav className="settings-nav" aria-label="Settings sections">
        <a href="#appearance">Appearance</a>
        <a href="#shortcuts">Keyboard shortcuts</a>
      </nav>
      <div className="settings-panels">
        <section id="appearance" className="settings-panel">
          <h2><MonitorIcon size={18} /> Appearance</h2>
          <p>Choose the theme for your admin workspace on this device.</p>
          <div className="settings-options">
            <Button variant={theme === "light" ? "primary" : "outline"} aria-pressed={theme === "light"}
              onClick={() => { if (theme !== "light") toggleTheme(); }}><SunIcon /> Light</Button>
            <Button variant={theme === "dark" ? "primary" : "outline"} aria-pressed={theme === "dark"}
              onClick={() => { if (theme !== "dark") toggleTheme(); }}><MoonIcon /> Dark</Button>
          </div>
        </section>
        <section id="shortcuts" className="settings-panel">
          <h2>Keyboard shortcuts</h2>
          <p>Open workspace search from any admin page.</p>
          <div className="settings-shortcut"><span>Search workspace</span><kbd>Ctrl / ⌘ + K</kbd></div>
        </section>
      </div>
    </div>
  );
}
