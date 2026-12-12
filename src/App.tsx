import { useState } from "react";
import { AppCard } from "./components/AppCard";
import { BackgroundGradient } from "./components/BackgroundGradient";
import { SettingsPanel } from "./components/SettingsPanel";
import { StatusBanner } from "./components/StatusBanner";
import { TitleBar } from "./components/TitleBar";
import { UpdateBanner } from "./components/UpdateBanner";
import { useCatalog } from "./hooks/useCatalog";
import { useLauncherUpdate } from "./hooks/useLauncherUpdate";
import { IDLE_RUNTIME } from "./types/launcher";

export default function App() {
  const {
    catalog,
    loading,
    banner,
    runtimes,
    refresh,
    dismissBanner,
    install,
    launch,
    openRepo,
  } = useCatalog();
  const launcherUpdate = useLauncherUpdate();
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <div className="relative flex h-full flex-col overflow-hidden font-sans text-strong">
      {/* Le fond animé remplace le fond opaque : la couleur --bg reste fournie
          par `body`, ce qui évite de masquer le dégradé. */}
      <BackgroundGradient />

      <TitleBar onOpenSettings={() => setSettingsOpen(true)} />

      <main className="flex-1 overflow-y-auto px-10 pt-10">
        {launcherUpdate.update && !launcherUpdate.dismissed ? (
          <UpdateBanner
            error={launcherUpdate.installError}
            onDismiss={launcherUpdate.dismiss}
            onInstall={() => void launcherUpdate.install()}
            percent={launcherUpdate.percent}
            phase={launcherUpdate.phase}
            update={launcherUpdate.update}
          />
        ) : null}

        {banner ? (
          <StatusBanner
            message={banner}
            onDismiss={dismissBanner}
            onRetry={() => void refresh()}
          />
        ) : null}

        <div className="grid grid-cols-1 gap-6 min-[760px]:grid-cols-2 min-[1100px]:grid-cols-4">
          {(catalog?.apps ?? []).map((app) => (
            <AppCard
              app={app}
              key={app.slug}
              loading={loading && catalog === null}
              onInstall={() => void install(app.slug)}
              onLaunch={() => void launch(app.slug)}
              onOpenRepo={() => void openRepo(app.slug)}
              runtime={runtimes[app.slug] ?? IDLE_RUNTIME}
            />
          ))}
        </div>
      </main>

      <SettingsPanel
        onCheckLauncherUpdate={launcherUpdate.check}
        onClose={() => setSettingsOpen(false)}
        onRefresh={refresh}
        open={settingsOpen}
      />
    </div>
  );
}
