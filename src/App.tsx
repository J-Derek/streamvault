import { lazy, Suspense, useEffect, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import CinematicLoader from "@/components/ui/CinematicLoader";
import SplashScreen from "@/components/layout/SplashScreen";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { initDownloadManager } from "./lib/downloads/manager.ts";
import { isDesktopTauri } from "./lib/platform";
import { useWatchlist } from "./store/watchlist";
import { useDownloadStore } from "./store/downloads";

const Index = lazy(() => import("./pages/Index.tsx"));
const NotFound = lazy(() => import("./pages/NotFound.tsx"));
const Browse = lazy(() => import("./pages/Browse.tsx"));
const Discover = lazy(() => import("./pages/Discover.tsx"));
const Search = lazy(() => import("./pages/Search.tsx"));
const TitleDetail = lazy(() => import("./pages/TitleDetail.tsx"));
const Watchlist = lazy(() => import("./pages/Watchlist.tsx"));
const Preview = lazy(() => import("./pages/Preview.tsx"));
const Player = lazy(() => import("./pages/Player.tsx"));
const Downloads = lazy(() => import("./pages/Downloads.tsx"));
const Settings = lazy(() => import("./pages/Settings.tsx"));
const Onboarding = lazy(() => import("./pages/Onboarding.tsx"));
const PublicDomain = lazy(() => import("./pages/PublicDomain.tsx"));

const queryClient = new QueryClient();

const MainLayout = ({ children }: { children: React.ReactNode }) => {
  useEffect(() => {
    if (!isDesktopTauri) return;

    let unlistenResize: (() => void) | null = null;

    const updateStates = async () => {
      try {
        const { getCurrentWindow } = await import("@tauri-apps/api/window");
        const appWindow = getCurrentWindow();
        const fsState = await appWindow.isFullscreen();
        document.body.classList.toggle("is-fullscreen", fsState);
      } catch (err) {
        console.error("Failed to check fullscreen state:", err);
      }
    };

    const handleTauriFullscreen = (e: Event) => {
      const customEvent = e as CustomEvent<{ fullscreen: boolean }>;
      const isFS = !!customEvent.detail?.fullscreen;
      document.body.classList.toggle("is-fullscreen", isFS);
    };

    const setupListeners = async () => {
      try {
        const { getCurrentWindow } = await import("@tauri-apps/api/window");
        const appWindow = getCurrentWindow();
        await updateStates();
        unlistenResize = await appWindow.onResized(updateStates);
      } catch (err) {
        console.error("Failed to setup Tauri fullscreen listeners in MainLayout:", err);
      }
    };

    setupListeners();

    window.addEventListener("resize", updateStates);
    window.addEventListener("fullscreenchange", updateStates);
    window.addEventListener("tauri-fullscreen", handleTauriFullscreen);

    return () => {
      window.removeEventListener("resize", updateStates);
      window.removeEventListener("fullscreenchange", updateStates);
      window.removeEventListener("tauri-fullscreen", handleTauriFullscreen);
      if (unlistenResize) unlistenResize();
    };
  }, []);

  return (
    <div data-layout-padding className="min-h-screen flex flex-col transition-all duration-200">
      {children}
    </div>
  );
};

const App = () => {
  const [onboarded, setOnboarded] = useState<boolean>(() => {
    return localStorage.getItem("sv_onboarded") === "true";
  });

  useEffect(() => {
    initDownloadManager();

    const syncTimer = setTimeout(() => {
      useWatchlist.getState().syncWithDisk();
      useDownloadStore.getState().syncWithDisk();
    }, 300);

    const handleGlobalF11 = async (e: KeyboardEvent) => {
      if (e.key !== "F11") return;
      e.preventDefault();
      if (isDesktopTauri) {
        try {
          const { getCurrentWindow } = await import("@tauri-apps/api/window");
          const appWindow = getCurrentWindow();
          const currentlyFullscreen = await appWindow.isFullscreen();
          const nextFS = !currentlyFullscreen;

          if (nextFS) {
            await appWindow.setDecorations(false);
            await appWindow.setFullscreen(true);
          } else {
            await appWindow.setFullscreen(false);
            await appWindow.setDecorations(true);
          }

          document.body.classList.toggle("is-fullscreen", nextFS);
          window.dispatchEvent(new CustomEvent("tauri-fullscreen", { detail: { fullscreen: nextFS } }));

          setTimeout(() => {
            window.dispatchEvent(new Event("resize"));
            window.dispatchEvent(new Event("fullscreenchange"));
          }, 150);
        } catch (err) {
          console.error("Tauri global F11 failed:", err);
        }
      } else {
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen().catch(console.error);
        } else {
          document.exitFullscreen().catch(console.error);
        }
      }
    };

    window.addEventListener("keydown", handleGlobalF11);

    return () => {
      clearTimeout(syncTimer);
      window.removeEventListener("keydown", handleGlobalF11);
    };
  }, []);

  if (!onboarded) {
    return (
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <SplashScreen />
          <Toaster />
          <BrowserRouter>
            <MainLayout>
              <Suspense fallback={<CinematicLoader />}>
                <Onboarding onComplete={() => setOnboarded(true)} />
              </Suspense>
            </MainLayout>
          </BrowserRouter>
        </TooltipProvider>
      </QueryClientProvider>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <SplashScreen />
        <Toaster />
        <BrowserRouter>
          <MainLayout>
            <ErrorBoundary>
              <Suspense fallback={<CinematicLoader />}>
                <Routes>
                  <Route path="/" element={<Index />} />
                  <Route path="/browse" element={<Browse />} />
                  <Route path="/discover" element={<Discover />} />
                  <Route path="/archive" element={<PublicDomain />} />
                  <Route path="/search" element={<Search />} />
                  <Route path="/title/:id" element={<TitleDetail />} />
                  <Route path="/watchlist" element={<Watchlist />} />
                  <Route path="/downloads" element={<Downloads />} />
                  <Route path="/library" element={<Downloads />} />
                  <Route path="/preview" element={<Preview />} />
                  <Route path="/onboarding" element={<Onboarding onComplete={() => setOnboarded(true)} />} />
                  <Route path="/settings" element={<Settings />} />
                  <Route path="/watch/:id" element={<Player />} />
                  <Route path="*" element={<NotFound />} />
                </Routes>
              </Suspense>
            </ErrorBoundary>
          </MainLayout>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  );
};

export default App;
