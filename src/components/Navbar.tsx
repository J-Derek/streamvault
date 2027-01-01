import { useState, useEffect } from "react";
import { Menu, X, Settings, Maximize2, Minimize2, Home, Bookmark, PlaySquare, LayoutGrid } from "lucide-react";
import { NavLink, Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import SearchOverlay from "@/components/layout/SearchOverlay";
import BrandLogo from "@/components/BrandLogo";
import { useDownloadStore } from "@/store/downloads";
import { isDesktopTauri } from "@/lib/platform";

const navLinks = [
  { label: "Home", href: "/" },
  { label: "Browse", href: "/browse" },
  { label: "Watchlist", href: "/watchlist" },
  ...(isDesktopTauri ? [{ label: "Downloads", href: "/downloads" }] : []),
  { label: "Preview", href: "/preview" },
];

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `px-4 py-2 text-sm font-medium transition-colors duration-150 relative ${isActive
    ? "text-white after:absolute after:bottom-0 after:left-4 after:right-4 after:h-0.5 after:bg-[#F59E0B] after:rounded-full"
    : "text-[#94A3B8] hover:text-white"
  }`;

const Navbar = () => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const tasks = useDownloadStore((state) => state.tasks);
  const activeTasks = Object.values(tasks).filter(
    (t) => t.status === "downloading" || t.status === "queued"
  );
  const activeCount = activeTasks.length;
  
  const activeDownload = activeTasks.find((t) => t.status === "downloading" && t.speed);
  const speed = activeDownload?.speed;

  useEffect(() => {
    let unlisten: (() => void) | null = null;

    const updateStates = async () => {
      if (isDesktopTauri) {
        try {
          const { getCurrentWindow } = await import("@tauri-apps/api/window");
          const appWindow = getCurrentWindow();
          const currentFS = await appWindow.isFullscreen();
          setIsFullscreen(currentFS);
          document.body.classList.toggle('is-fullscreen', currentFS);
        } catch (e) {
          console.error("Navbar failed to check fullscreen:", e);
        }
      }
    };

    const handleTauriFullscreen = (e: Event) => {
      const customEvent = e as CustomEvent<{ fullscreen: boolean }>;
      const isFS = !!customEvent.detail?.fullscreen;
      setIsFullscreen(isFS);
      document.body.classList.toggle('is-fullscreen', isFS);
    };

    const setupFullscreenSync = async () => {
      if (isDesktopTauri) {
        try {
          const { getCurrentWindow } = await import("@tauri-apps/api/window");
          const appWindow = getCurrentWindow();
          
          // Initial check
          await updateStates();

          // Listen to Tauri-native resize
          const unlistenFn = await appWindow.onResized(updateStates);
          unlisten = unlistenFn;
        } catch (e) {
          console.error("Failed to setup fullscreen sync in Navbar:", e);
        }
      } else {
        const handleFSChange = () => {
          setIsFullscreen(!!document.fullscreenElement);
        };
        document.addEventListener("fullscreenchange", handleFSChange);
        return () => {
          document.removeEventListener("fullscreenchange", handleFSChange);
        };
      }
    };
    
    setupFullscreenSync();

    // Bind standard webview resize, custom fullscreen, and direct tauri-fullscreen events
    window.addEventListener("resize", updateStates);
    window.addEventListener("fullscreenchange", updateStates);
    window.addEventListener("tauri-fullscreen", handleTauriFullscreen);

    return () => {
      if (unlisten) unlisten();
      window.removeEventListener("resize", updateStates);
      window.removeEventListener("fullscreenchange", updateStates);
      window.removeEventListener("tauri-fullscreen", handleTauriFullscreen);
    };
  }, []);

  const toggleGlobalFullscreen = async () => {
    if (isDesktopTauri) {
      try {
        const { getCurrentWindow } = await import("@tauri-apps/api/window");
        const appWindow = getCurrentWindow();
        const nextFS = !isFullscreen;
        
        // Bulletproof toggling decorations + fullscreen
        if (nextFS) {
          await appWindow.setDecorations(false);
          await appWindow.setFullscreen(true);
        } else {
          await appWindow.setFullscreen(false);
          await appWindow.setDecorations(true);
        }
        
        setIsFullscreen(nextFS);
        
        // Toggle body class and dispatch direct custom event instantly
        document.body.classList.toggle('is-fullscreen', nextFS);
        window.dispatchEvent(new CustomEvent("tauri-fullscreen", { detail: { fullscreen: nextFS } }));
        
        // Dispatch standard web events to immediately update React states
        setTimeout(() => {
          window.dispatchEvent(new Event("resize"));
          window.dispatchEvent(new Event("fullscreenchange"));
        }, 150);
      } catch (err) {
        console.error("Failed to toggle fullscreen in Navbar:", err);
      }
    } else {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(console.error);
        setIsFullscreen(true);
      } else {
        document.exitFullscreen().catch(console.error);
        setIsFullscreen(false);
      }
    }
  };

  // Global "/" key opens search overlay
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (e.key === "/" && tag !== "INPUT" && tag !== "TEXTAREA") {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  return (
    <>
      <SearchOverlay open={searchOpen} onClose={() => setSearchOpen(false)} />

      <nav className="fixed left-0 right-0 z-50 h-16 bg-[#08090C]/80 backdrop-blur-md border-b border-[#262A36]/50 transition-all duration-200 top-0">
        <div className="flex items-center justify-between h-full px-4 md:px-8 max-w-[1400px] mx-auto">
          {/* Logo lockup */}
          <Link to="/" aria-label="StreamVault Home" className="shrink-0 group">
            <BrandLogo size="md" />
          </Link>

          {/* Desktop Nav */}
          <div className="hidden md:flex items-center gap-1">
            {navLinks.map((link) => {
              const isDownloads = link.label === "Downloads";
              return (
                <NavLink
                  key={link.label}
                  to={link.href}
                  end={link.href === "/"}
                  className={navLinkClass}
                >
                  <span className="flex items-center gap-1.5 relative py-1">
                    {link.label}
                    {isDownloads && activeCount > 0 && (
                      <span className="flex items-center gap-1 ml-1">
                        <span className="relative flex h-2 w-2">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#F59E0B] opacity-75"></span>
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-[#F59E0B]"></span>
                        </span>
                        <span className="bg-[#F59E0B] text-[10px] text-[#08090C] font-black px-1.5 py-0.5 rounded-full leading-none min-w-[16px] text-center shadow-[0_0_10px_rgba(229,9,20,0.5)]">
                          {activeCount}
                        </span>
                        {speed && (
                          <span className="text-[9px] text-[#94A3B8] font-semibold absolute -bottom-4 left-0 whitespace-nowrap tracking-wide bg-[#08090C]/60 px-1 py-0.5 rounded">
                            {speed}
                          </span>
                        )}
                      </span>
                    )}
                  </span>
                </NavLink>
              );
            })}
          </div>

          {/* Right section */}
          <div className="flex items-center gap-2">
            <button
              onClick={toggleGlobalFullscreen}
              className="hidden md:flex items-center justify-center w-9 h-9 rounded-md text-[#94A3B8] hover:text-white hover:bg-[#191C24] transition-colors"
              title="Toggle Fullscreen"
              aria-label="Toggle Fullscreen"
            >
              {isFullscreen ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
            </button>

            <Link
              to="/settings"
              className="flex items-center justify-center w-9 h-9 rounded-md text-[#94A3B8] hover:text-white hover:bg-[#191C24] transition-colors"
              title="Settings"
              aria-label="Settings"
            >
              <Settings className="w-5 h-5" />
            </Link>

            {/* Search button — tooltip on hover */}
            <button
              onClick={() => setSearchOpen(true)}
              title="Press / to search"
              className="flex items-center justify-center w-9 h-9 rounded-md text-[#94A3B8] hover:text-white hover:bg-[#191C24] transition-colors"
              aria-label="Open search"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" />
              </svg>
            </button>

            {/* Mobile menu toggle */}
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden text-[#94A3B8] hover:text-white"
              onClick={() => setMobileOpen(!mobileOpen)}
              aria-label={mobileOpen ? "Close menu" : "Open menu"}
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </Button>
          </div>
        </div>

        {/* Mobile drawer */}
        {mobileOpen && (
          <div className="md:hidden absolute top-16 right-0 w-64 bg-[#111318] border-l border-[#262A36] shadow-2xl">
            <div className="flex flex-col p-4 gap-1">
              {navLinks.map((link) => {
                const isDownloads = link.label === "Downloads";
                return (
                  <NavLink
                    key={link.label}
                    to={link.href}
                    end={link.href === "/"}
                    className={({ isActive }) =>
                      `px-4 py-3 text-sm font-medium rounded-md transition-colors ${isActive
                        ? "text-white bg-[#F59E0B]/10 border-l-2 border-[#F59E0B]"
                        : "text-[#94A3B8] hover:text-white hover:bg-[#191C24]"
                      }`
                    }
                    onClick={() => setMobileOpen(false)}
                  >
                    <span className="flex items-center justify-between w-full">
                      <span>{link.label}</span>
                      {isDownloads && activeCount > 0 && (
                        <span className="relative flex h-2 w-2 mr-2">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#F59E0B] opacity-75"></span>
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-[#F59E0B]"></span>
                        </span>
                      )}
                    </span>
                  </NavLink>
                );
              })}
              <div className="border-t border-[#262A36] mt-2 pt-2 space-y-1">
                <Link
                  to="/settings"
                  onClick={() => setMobileOpen(false)}
                  className="block w-full text-left px-4 py-3 text-sm text-[#94A3B8] hover:text-white rounded-md hover:bg-[#191C24] transition-colors"
                >
                  Settings
                </Link>
                <button
                  onClick={() => { setMobileOpen(false); setSearchOpen(true); }}
                  className="w-full text-left px-4 py-3 text-sm text-[#94A3B8] hover:text-white block rounded-md hover:bg-[#191C24] transition-colors"
                >
                  Search <kbd className="ml-1 text-xs bg-[#191C24] px-1 rounded">/</kbd>
                </button>
              </div>
            </div>
          </div>
        )}
      </nav>

      {/* Mobile bottom tab bar (APK / touch ready) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-50 h-16 bg-[#08090C]/95 backdrop-blur-md border-t border-white/10 flex items-center justify-around px-1"
      >
        {[
          { label: "Home", href: "/", Icon: Home },
          { label: "Browse", href: "/browse", Icon: LayoutGrid },
          { label: "Watchlist", href: "/watchlist", Icon: Bookmark },
          { label: "Preview", href: "/preview", Icon: PlaySquare },
        ].map(({ label, href, Icon }) => (
          <NavLink
            key={label}
            to={href}
            end={href === "/"}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center min-w-[56px] min-h-[44px] gap-0.5 text-[10px] font-semibold transition-colors ${
                isActive ? "text-[#F59E0B]" : "text-[#64748B] hover:text-white"
              }`
            }
          >
            <Icon className="w-5 h-5" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </>
  );
};

export default Navbar;
