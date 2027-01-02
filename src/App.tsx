import { useEffect, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { exitAndroidApp, isAndroid, isDesktopTauri, isTauri } from "@/lib/platform";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel,
    AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
    AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import Index from "./pages/Index.tsx";
import NotFound from "./pages/NotFound.tsx";
import Browse from "./pages/Browse.tsx";
import Search from "./pages/Search.tsx";
import TitleDetail from "./pages/TitleDetail.tsx";
import Watchlist from "./pages/Watchlist.tsx";
import Preview from "./pages/Preview.tsx";
import Player from "./pages/Player.tsx";
import Downloads from "./pages/Downloads.tsx";
import Settings from "./pages/Settings.tsx";
import Onboarding from "./pages/Onboarding.tsx";
import { initDownloadManager } from "./lib/downloads/manager.ts";
import { useWatchlist } from "./store/watchlist";
import { useDownloadStore } from "./store/downloads";

import SplashScreen from "@/components/layout/SplashScreen";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { UpdateModal } from "@/components/UpdateModal";

const ROOT_TABS = new Set(["/", "/browse", "/watchlist", "/downloads", "/preview"]);

const AndroidBackHandler = () => {
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (!isAndroid) return;
    const onBack = () => {
      // 1. Close any open modal, sheet, or drawer first
      const openDialog = document.querySelector('[data-state="open"][role="dialog"]');
      if (openDialog) {
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        return;
      }
      // 2. On Home, exit cleanly to Android home screen
      if (location.pathname === "/") {
        exitAndroidApp();
        return;
      }
      // 3. On non-Home root tabs, return directly to Home
      if (ROOT_TABS.has(location.pathname)) {
        navigate("/", { replace: true });
        return;
      }
      // 4. On sub-screens, step back safely or fall back to Home
      if (window.history.length > 1) {
        navigate(-1);
      } else {
        navigate("/", { replace: true });
      }
    };
    window.addEventListener("android-back", onBack);
    return () => window.removeEventListener("android-back", onBack);
  }, [location.pathname, navigate]);

  return null;
};

const ResumeDownloadsDialog = ({
  open,
  onOpenChange,
  pendingTasks,
  onDismissAll,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pendingTasks: { key: string; title: string }[];
  onDismissAll: () => void;
}) => {
  const navigate = useNavigate();
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="bg-[#111318] border-[#262A36] text-white max-h-[80vh] overflow-y-auto">
        <AlertDialogHeader>
          <AlertDialogTitle>Unfinished Downloads</AlertDialogTitle>
          <AlertDialogDescription className="text-[#94A3B8]">
            You have {pendingTasks.length} download{pendingTasks.length > 1 ? "s" : ""} from your last session:
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-2 my-2">
          {pendingTasks.map((pt) => (
            <div key={pt.key} className="flex items-center gap-3 px-3 py-2 bg-white/5 rounded-lg">
              <div className="w-2 h-2 rounded-full bg-[#F59E0B] animate-pulse shrink-0" />
              <span className="text-sm text-white truncate">{pt.title}</span>
            </div>
          ))}
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel
            onClick={onDismissAll}
            className="bg-transparent border-[#262A36] text-[#94A3B8] hover:text-white hover:bg-white/5"
          >
            Dismiss All
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              onOpenChange(false);
              navigate("/downloads", { replace: true });
            }}
            className="bg-[#F59E0B] hover:bg-[#D97706] text-[#08090C] font-bold"
          >
            View Downloads
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      gcTime: 15 * 60 * 1000,
    },
  },
});

const MainLayout = ({ children }: { children: React.ReactNode }) => {
  const location = useLocation();
  const isPlayer = location.pathname.startsWith("/watch/");
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  useEffect(() => {
    if (!isDesktopTauri) return;

    let unlistenResize: (() => void) | null = null;

    const updateStates = async () => {
      try {
        const { getCurrentWindow } = await import("@tauri-apps/api/window");
        const appWindow = getCurrentWindow();
        const fsState = await appWindow.isFullscreen();
        setIsFullscreen(fsState);
        document.body.classList.toggle('is-fullscreen', fsState);
      } catch (err) {
        console.error("Failed to check fullscreen state:", err);
      }
    };

    const handleTauriFullscreen = (e: Event) => {
      const customEvent = e as CustomEvent<{ fullscreen: boolean }>;
      const isFS = !!customEvent.detail?.fullscreen;
      setIsFullscreen(isFS);
      document.body.classList.toggle('is-fullscreen', isFS);
    };

    const setupListeners = async () => {
      try {
        const { getCurrentWindow } = await import("@tauri-apps/api/window");
        const appWindow = getCurrentWindow();

        // Initial check
        await updateStates();

        // Listen for Tauri-native resizing events
        const unlisten = await appWindow.onResized(updateStates);
        unlistenResize = unlisten;
      } catch (err) {
        console.error("Failed to setup Tauri fullscreen listeners in MainLayout:", err);
      }
    };

    setupListeners();

    // Bind standard webview resize, custom fullscreen, and direct tauri-fullscreen events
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
    <div
      data-layout-padding
      className="min-h-screen flex flex-col transition-all duration-200"
    >
      {children}
    </div>
  );
};

const App = () => {
  const [showResumeDialog, setShowResumeDialog] = useState(false);
  const [pendingTasks, setPendingTasks] = useState<{ key: string; title: string }[]>([]);
  const [onboarded, setOnboarded] = useState<boolean>(() => {
    return localStorage.getItem("sv_onboarded") === "true";
  });

  useEffect(() => {
    initDownloadManager();

    // Native Torrent Engine is initialized automatically in Rust setup

    // Deterministic async disk hydration before checking unfinished downloads
    let cancelled = false;
    const hydrateAndCheck = async () => {
      try {
        await Promise.all([
          useWatchlist.getState().syncWithDisk(),
          useDownloadStore.getState().syncWithDisk(),
        ]);
      } catch (err) {
        console.error("Failed to hydrate stores from disk:", err);
      }
      if (cancelled) return;
      const state = useDownloadStore.getState();
      const unfinished = Object.entries(state.tasks).filter(
        ([_, t]) => t.status === 'downloading' || t.status === 'queued' || t.status === 'paused'
      );
      if (unfinished.length > 0) {
        setPendingTasks(
          unfinished.map(([key, t]) => ({
            key,
            title: t.media?.title ?? key,
          }))
        );
        setShowResumeDialog(true);
      }
    };
    hydrateAndCheck();

    const handleGlobalF11 = async (e: KeyboardEvent) => {
      if (e.key === "F11") {
        e.preventDefault();
        if (isDesktopTauri) {
          try {
            const { getCurrentWindow } = await import("@tauri-apps/api/window");
            const appWindow = getCurrentWindow();
            const currentlyFullscreen = await appWindow.isFullscreen();
            const nextFS = !currentlyFullscreen;
            
            // On custom titlebar, decorations are already off by default.
            // On Win10, toggling fullscreen + decorations ensures taskbar is hidden properly.
            if (nextFS) {
              await appWindow.setDecorations(false);
              await appWindow.setFullscreen(true);
            } else {
              await appWindow.setFullscreen(false);
              await appWindow.setDecorations(true);
            }
            
            // Toggle body class and dispatch custom event
            document.body.classList.toggle('is-fullscreen', nextFS);
            window.dispatchEvent(new CustomEvent("tauri-fullscreen", { detail: { fullscreen: nextFS } }));
            
            // Dispatch standard web events to immediately update React states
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
      }
    };

    window.addEventListener("keydown", handleGlobalF11);

    return () => {
      cancelled = true;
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
              <Onboarding onComplete={() => setOnboarded(true)} />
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
          <AndroidBackHandler />
          <UpdateModal />
          <MainLayout>
            <ErrorBoundary>
              <Routes>
                <Route path="/" element={<Index />} />
                <Route path="/browse" element={<Browse />} />
                <Route path="/search" element={<Search />} />
                <Route path="/title/:id" element={<TitleDetail />} />
                <Route path="/watchlist" element={<Watchlist />} />
                <Route path="/downloads" element={<Downloads />} />
                <Route path="/preview" element={<Preview />} />
                <Route path="/onboarding" element={<Onboarding onComplete={() => setOnboarded(true)} />} />
                <Route path="/settings" element={<Settings />} />
                <Route path="/watch/:id" element={<Player />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </ErrorBoundary>
          </MainLayout>

          <ResumeDownloadsDialog
            open={showResumeDialog}
            onOpenChange={setShowResumeDialog}
            pendingTasks={pendingTasks}
            onDismissAll={() => {
              const state = useDownloadStore.getState();
              for (const pt of pendingTasks) state.removeTask(pt.key);
              setShowResumeDialog(false);
            }}
          />
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  );
};

export default App;
