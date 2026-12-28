"use client";

import { useEffect, useState } from "react";
import { Save } from "lucide-react";
import { apiFetch } from "@/lib/api";

interface SettingsData {
  restaurantName: string;
  tagline: string;
  taxRatePercent: number;
  openingHours: string;
  address: string;
  phone: string;
  aiConfig: {
    entryLineYRatio: number;
    personConfidenceThreshold: number;
    gestureConfidenceThreshold: number;
    gestureConfirmationFrames: number;
    gestureCooldownSeconds: number;
    faceRecognitionEnabled: boolean;
    requireExplicitConsent: boolean;
    demoModeEnabled: boolean;
  };
}

export default function SettingsPage() {
  const [settings, setSettings] = useState<SettingsData | null>(null);
  const [saved, setSaved] = useState("");

  useEffect(() => {
    apiFetch<{ data: SettingsData }>("/settings").then((r) => setSettings(r.data));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    await apiFetch("/settings", { method: "PUT", body: JSON.stringify(settings) });
    setSaved("✓ Settings saved successfully!");
    setTimeout(() => setSaved(""), 3000);
  };

  if (!settings) return null;

  return (
    <form onSubmit={handleSave} className="max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Restaurant & AI Settings
          </h1>
          <p className="text-sm text-slate-500">
            Configure operational parameters, gesture thresholds, and privacy safeguards
          </p>
        </div>
        <button
          type="submit"
          className="flex items-center gap-2 rounded-xl bg-[#1E88E5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D47A1]"
        >
          <Save className="h-4 w-4" /> Save Changes
        </button>
      </div>

      {saved && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-700">
          {saved}
        </div>
      )}

      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">Restaurant Profile</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500">Name</label>
            <input
              value={settings.restaurantName}
              onChange={(e) => setSettings({ ...settings, restaurantName: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500">Tax Rate (%)</label>
            <input
              type="number"
              step={0.1}
              value={settings.taxRatePercent}
              onChange={(e) => setSettings({ ...settings, taxRatePercent: Number(e.target.value) })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500">Opening Hours</label>
            <input
              value={settings.openingHours}
              onChange={(e) => setSettings({ ...settings, openingHours: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500">Phone</label>
            <input
              value={settings.phone}
              onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
        </div>
      </div>

      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
          AI Vision & Privacy Configuration
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500">
              Gesture Confidence Threshold
            </label>
            <input
              type="number"
              step={0.01}
              min={0.3}
              max={0.99}
              value={settings.aiConfig.gestureConfidenceThreshold}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  aiConfig: {
                    ...settings.aiConfig,
                    gestureConfidenceThreshold: Number(e.target.value),
                  },
                })
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500">
              Gesture Cooldown (seconds)
            </label>
            <input
              type="number"
              min={3}
              max={120}
              value={settings.aiConfig.gestureCooldownSeconds}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  aiConfig: {
                    ...settings.aiConfig,
                    gestureCooldownSeconds: Number(e.target.value),
                  },
                })
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
        </div>
        <div className="space-y-2 pt-2 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={settings.aiConfig.requireExplicitConsent}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  aiConfig: { ...settings.aiConfig, requireExplicitConsent: e.target.checked },
                })
              }
              className="rounded accent-[#1E88E5]"
            />
            Require explicit customer consent before facial recognition
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={settings.aiConfig.demoModeEnabled}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  aiConfig: { ...settings.aiConfig, demoModeEnabled: e.target.checked },
                })
              }
              className="rounded accent-[#1E88E5]"
            />
            Enable Demo Simulation Mode controls
          </label>
        </div>
      </div>
    </form>
  );
}
