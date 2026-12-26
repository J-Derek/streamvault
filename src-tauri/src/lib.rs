use base64::{engine::general_purpose, Engine as _};
use regex::Regex;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
#[cfg(any(target_os = "windows", target_os = "macos", target_os = "linux"))]
use std::process::{Command, Stdio};
use std::sync::{Arc, Mutex, MutexGuard};
use std::thread;
use tauri::{AppHandle, Manager};
use tiny_http::{Header, Method, Response as TinyResponse, Server, StatusCode};

mod db;
use db::DownloadDb;

const VIDEO_EXTENSIONS: &[&str] = &["mp4", "mkv", "avi", "webm", "m4v", "mov", "mpg", "mpeg", "ts"];
const SCAN_EXTENSIONS: &[&str] = &["mp4", "mkv", "avi", "webm", "m4v", "mov"];
const ALLOWED_MEDIA_EXTENSIONS: &[&str] = &[
    "mp4", "mkv", "avi", "webm", "m4v", "mov", "mpg", "mpeg", "ts", "srt", "vtt",
];
const ALLOWED_ORIGINS: &[&str] = &[
    "http://localhost:8082",
    "http://127.0.0.1:8082",
    "http://tauri.localhost",
    "https://tauri.localhost",
    "tauri://localhost",
];
const MEDIA_SERVER_WORKERS: usize = 4;

fn lock_or_recover<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(|e| e.into_inner())
}

fn generate_proxy_token() -> String {
    #[cfg(unix)]
    {
        let mut bytes = [0u8; 32];
        if let Ok(mut f) = File::open("/dev/urandom") {
            if f.read_exact(&mut bytes).is_ok() {
                return bytes_to_hex(&bytes);
            }
        }
    }

    // Cross-platform fallback with zero extra crates.
    use std::collections::hash_map::RandomState;
    use std::hash::BuildHasher;
    let pid = std::process::id() as u64;
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_nanos() as u64)
        .unwrap_or(0);

    let mut out = String::with_capacity(64);
    for i in 0u64..4 {
        let h = RandomState::new().hash_one((pid, nanos, i));
        out.push_str(&format!("{:016x}", h));
    }
    out
}

#[cfg(unix)]
fn bytes_to_hex(bytes: &[u8]) -> String {
    let mut out = String::with_capacity(bytes.len() * 2);
    for b in bytes {
        out.push_str(&format!("{:02x}", b));
    }
    out
}

fn constant_time_eq(a: &str, b: &str) -> bool {
    let ab = a.as_bytes();
    let bb = b.as_bytes();
    if ab.len() != bb.len() {
        return false;
    }
    let mut diff: u8 = 0;
    for (&x, &y) in ab.iter().zip(bb.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

fn get_streamvault_dir(app: &AppHandle) -> PathBuf {
    #[cfg(target_os = "android")]
    {
        app.path().app_data_dir().unwrap_or_default().join("StreamVault")
    }
    #[cfg(not(target_os = "android"))]
    {
        let base = app
            .path()
            .download_dir()
            .unwrap_or_else(|_| app.path().app_data_dir().unwrap_or_default());
        base.join("StreamVault")
    }
}

/// Ensures `target` exists and resolves inside `allowed_root` (component-wise).
#[cfg(test)]
fn canonicalize_within_dir(target: &Path, allowed_root: &Path) -> Result<PathBuf, String> {
    let canonical_root = allowed_root
        .canonicalize()
        .map_err(|e| format!("Library directory unavailable: {}", e))?;
    let canonical_target = target
        .canonicalize()
        .map_err(|e| format!("File unavailable: {}", e))?;
    if !canonical_target.starts_with(&canonical_root) {
        return Err("Access denied: path is outside the StreamVault library directory.".to_string());
    }
    Ok(canonical_target)
}

fn strip_windows_verbatim_prefix(path: &Path) -> String {
    let s = path.to_string_lossy();
    if let Some(rest) = s.strip_prefix(r"\\?\UNC\") {
        format!(r"\\{}", rest)
    } else if let Some(rest) = s.strip_prefix(r"\\?\") {
        rest.to_string()
    } else {
        s.into_owned()
    }
}

fn is_filesystem_root(path: &Path) -> bool {
    path.parent().is_none()
}

fn canonicalize_within_any_dir(target: &Path, allowed_roots: &[PathBuf]) -> Result<PathBuf, String> {
    let canonical_target = target
        .canonicalize()
        .map_err(|e| format!("File unavailable: {}", e))?;

    for root in allowed_roots {
        if let Ok(canonical_root) = root.canonicalize() {
            if canonical_target.starts_with(&canonical_root) {
                return Ok(canonical_target);
            }
        }
    }

    Err("Access denied: path is outside your StreamVault library folders.".to_string())
}

fn paths_equal(a: &Path, b: &Path) -> bool {
    let sa = strip_windows_verbatim_prefix(&a.canonicalize().unwrap_or_else(|_| a.to_path_buf()));
    let sb = strip_windows_verbatim_prefix(&b.canonicalize().unwrap_or_else(|_| b.to_path_buf()));
    #[cfg(target_os = "windows")]
    {
        sa.eq_ignore_ascii_case(&sb)
    }
    #[cfg(not(target_os = "windows"))]
    {
        sa == sb
    }
}

fn load_library_folders(app_data: &Path) -> Vec<PathBuf> {
    let config_path = app_data.join("library_folders.json");
    let raw = match std::fs::read_to_string(&config_path) {
        Ok(c) => c,
        Err(_) => return vec![],
    };
    let entries: Vec<String> = serde_json::from_str(&raw).unwrap_or_default();
    let mut valid = Vec::new();
    for entry in entries {
        let p = PathBuf::from(entry.trim());
        if p.is_dir() && !is_filesystem_root(&p) {
            if let Ok(canon) = p.canonicalize() {
                if !is_filesystem_root(&canon) && !valid.iter().any(|existing: &PathBuf| paths_equal(existing, &canon)) {
                    valid.push(canon);
                }
            }
        }
    }
    valid
}

fn save_library_folders(app: &AppHandle, folders: &[PathBuf]) -> Result<(), String> {
    let app_data = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Could not resolve app data dir: {}", e))?;
    std::fs::create_dir_all(&app_data)
        .map_err(|e| format!("Could not create app data dir: {}", e))?;
    let serialized: Vec<String> = folders.iter().map(|p| strip_windows_verbatim_prefix(p)).collect();
    let json = serde_json::to_string_pretty(&serialized).map_err(|e| e.to_string())?;
    std::fs::write(app_data.join("library_folders.json"), json).map_err(|e| e.to_string())
}

fn get_allowed_library_dirs(app: &AppHandle, state: &AppState) -> Vec<PathBuf> {
    let default_dir = get_streamvault_dir(app);
    let mut dirs = vec![default_dir];
    let extras = lock_or_recover(&state.library_folders);
    for folder in extras.iter() {
        if !dirs.iter().any(|d| paths_equal(d, folder)) {
            dirs.push(folder.clone());
        }
    }
    dirs
}

fn has_allowed_extension(path: &Path, allowed: &[&str]) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|ext| {
            let lower = ext.to_lowercase();
            allowed.contains(&lower.as_str())
        })
        .unwrap_or(false)
}

fn mime_type_for_path(path: &Path) -> &'static str {
    match path
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_lowercase())
        .as_deref()
    {
        Some("mp4") | Some("m4v") => "video/mp4",
        Some("webm") => "video/webm",
        Some("mkv") => "video/x-matroska",
        Some("avi") => "video/x-msvideo",
        Some("mov") => "video/quicktime",
        Some("mpg") | Some("mpeg") => "video/mpeg",
        Some("ts") => "video/mp2t",
        Some("vtt") => "text/vtt; charset=utf-8",
        Some("srt") => "text/plain; charset=utf-8",
        _ => "application/octet-stream",
    }
}

fn decode_media_path(s: &str) -> String {
    if let Ok(bytes) = general_purpose::STANDARD.decode(s) {
        if let Ok(utf8_str) = String::from_utf8(bytes) {
            if utf8_str.contains('/') || utf8_str.contains('\\') || utf8_str.contains(':') {
                return utf8_str;
            }
        }
    }
    s.to_string()
}

/// Parses an HTTP `Range` header against `file_size`.
/// Returns `Ok((start, end, is_partial))` or `Err(416)` for unsatisfiable/invalid ranges.
fn parse_byte_range(range_header: Option<&str>, file_size: u64) -> Result<(u64, u64, bool), u16> {
    let header = match range_header {
        Some(h) if !h.trim().is_empty() => h.trim(),
        _ => {
            return if file_size == 0 {
                Ok((0, 0, false))
            } else {
                Ok((0, file_size - 1, false))
            };
        }
    };

    if file_size == 0 {
        return Err(416);
    }

    let spec = header.strip_prefix("bytes=").ok_or(416u16)?.trim();
    if spec.contains(',') {
        return Err(416);
    }

    let (start_str, end_str) = spec.split_once('-').ok_or(416u16)?;
    let start_str = start_str.trim();
    let end_str = end_str.trim();

    if start_str.is_empty() {
        // Suffix byte range: bytes=-N
        if end_str.is_empty() {
            return Err(416);
        }
        let suffix: u64 = end_str.parse().map_err(|_| 416u16)?;
        if suffix == 0 {
            return Err(416);
        }
        let start = file_size.saturating_sub(suffix);
        return Ok((start, file_size - 1, true));
    }

    let start: u64 = start_str.parse().map_err(|_| 416u16)?;
    if start >= file_size {
        return Err(416);
    }

    if end_str.is_empty() {
        // Open-ended range: bytes=START-
        return Ok((start, file_size - 1, true));
    }

    let raw_end: u64 = end_str.parse().map_err(|_| 416u16)?;
    let end = raw_end.min(file_size - 1);
    if start > end {
        return Err(416);
    }

    Ok((start, end, true))
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct ParsedMediaInfo {
    parsed_title: String,
    parsed_year: Option<i32>,
    media_type: String,
    season: Option<u32>,
    episode: Option<u32>,
}

fn parse_media_filename(
    stem: &str,
    parent_name: &str,
    tag_regex: &Regex,
    year_regex: &Regex,
    tv_regex: &Regex,
) -> Option<ParsedMediaInfo> {
    let mut raw_name = if stem.len() < 5 || stem.chars().all(|c| c.is_alphanumeric()) {
        format!("{} {}", parent_name, stem)
    } else {
        stem.replace('.', " ").replace('_', " ")
    };

    let mut media_type = "movie".to_string();
    let mut season: Option<u32> = None;
    let mut episode: Option<u32> = None;

    let raw_snapshot = raw_name.clone();
    if let Some(captures) = tv_regex.captures(&raw_snapshot) {
        media_type = "tv".to_string();
        season = captures.get(1).and_then(|m| m.as_str().parse::<u32>().ok());
        episode = captures.get(2).and_then(|m| m.as_str().parse::<u32>().ok());

        if let Some(m) = captures.get(0) {
            let title_part = raw_snapshot[..m.start()].trim();
            if !title_part.is_empty() {
                raw_name = title_part.to_string();
            } else {
                raw_name = tv_regex.replace(&raw_snapshot, " ").to_string();
            }
        }
    }

    let parsed_year = year_regex
        .find(&raw_name)
        .and_then(|m| m.as_str().parse::<i32>().ok());

    let parsed_title = tag_regex
        .replace(&raw_name, "")
        .trim()
        .trim_matches(|c: char| !c.is_alphanumeric())
        .to_string();

    if parsed_title.is_empty() {
        return None;
    }

    Some(ParsedMediaInfo {
        parsed_title,
        parsed_year,
        media_type,
        season,
        episode,
    })
}

pub struct AppState {
    pub download_db: DownloadDb,
    pub proxy_port: Mutex<u16>,
    pub proxy_token: String,
    pub library_folders: Mutex<Vec<PathBuf>>,
}

impl AppState {
    fn new(db_path: PathBuf, initial_folders: Vec<PathBuf>) -> Result<Self, String> {
        let download_db =
            DownloadDb::new(db_path).map_err(|e| format!("Failed to initialize download database: {}", e))?;
        Ok(AppState {
            download_db,
            proxy_port: Mutex::new(8083),
            proxy_token: generate_proxy_token(),
            library_folders: Mutex::new(initial_folders),
        })
    }
}

#[derive(Serialize)]
struct ProxyConfig {
    port: u16,
    token: String,
}

#[derive(Serialize)]
struct LibraryFoldersResponse {
    default_folder: String,
    extra_folders: Vec<String>,
}

#[tauri::command]
fn get_proxy_port(state: tauri::State<'_, AppState>) -> u16 {
    *lock_or_recover(&state.proxy_port)
}

#[tauri::command]
fn get_proxy_config(state: tauri::State<'_, AppState>) -> ProxyConfig {
    ProxyConfig {
        port: *lock_or_recover(&state.proxy_port),
        token: state.proxy_token.clone(),
    }
}

#[tauri::command]
async fn browse_library_folder() -> Result<Option<String>, String> {
    #[cfg(target_os = "windows")]
    {
        let script = r#"
            Add-Type -AssemblyName System.Windows.Forms;
            $dialog = New-Object System.Windows.Forms.FolderBrowserDialog;
            $dialog.Description = "Select Media Library Folder";
            $dialog.ShowNewFolderButton = $false;
            if ($dialog.ShowDialog() -eq "OK") {
                Write-Output $dialog.SelectedPath
            }
        "#;

        let output = Command::new("powershell")
            .args(["-NoProfile", "-STA", "-Command", script])
            .output()
            .map_err(|e| format!("Failed to open folder dialog: {}", e))?;

        if output.status.success() {
            let path = String::from_utf8_lossy(&output.stdout).trim().to_string();
            if !path.is_empty() {
                return Ok(Some(path));
            }
        }
        Ok(None)
    }

    #[cfg(target_os = "macos")]
    {
        let script = r#"POSIX path of (choose folder with prompt "Select Media Library Folder")"#;
        let output = Command::new("osascript")
            .args(["-e", script])
            .output()
            .map_err(|e| format!("Failed to open folder dialog: {}", e))?;

        if output.status.success() {
            let path = String::from_utf8_lossy(&output.stdout).trim().to_string();
            if !path.is_empty() {
                return Ok(Some(path));
            }
        }
        Ok(None)
    }

    #[cfg(target_os = "linux")]
    {
        if let Ok(output) = Command::new("zenity")
            .args([
                "--file-selection",
                "--directory",
                "--title=Select Media Library Folder",
            ])
            .output()
        {
            if output.status.success() {
                let path = String::from_utf8_lossy(&output.stdout).trim().to_string();
                if !path.is_empty() {
                    return Ok(Some(path));
                }
            }
        }
        Ok(None)
    }

    #[cfg(not(any(target_os = "windows", target_os = "macos", target_os = "linux")))]
    {
        Err("Folder picker is not available on mobile devices.".to_string())
    }
}

#[tauri::command]
fn get_library_folders(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
) -> Result<LibraryFoldersResponse, String> {
    let default_folder = strip_windows_verbatim_prefix(&get_streamvault_dir(&app));
    let extra_folders = lock_or_recover(&state.library_folders)
        .iter()
        .map(|p| strip_windows_verbatim_prefix(p))
        .collect();
    Ok(LibraryFoldersResponse {
        default_folder,
        extra_folders,
    })
}

#[tauri::command]
fn add_library_folder(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    folder_path: String,
) -> Result<Vec<String>, String> {
    let trimmed = folder_path.trim();
    if trimmed.is_empty() {
        return Err("Folder path cannot be empty.".to_string());
    }
    let path = PathBuf::from(trimmed);
    if !path.is_dir() {
        return Err("Selected path is not a valid folder.".to_string());
    }
    let canonical = path
        .canonicalize()
        .map_err(|e| format!("Could not resolve folder path: {}", e))?;
    if is_filesystem_root(&canonical) {
        return Err("For safety, you cannot add an entire drive or filesystem root.".to_string());
    }

    let default_dir = get_streamvault_dir(&app);
    if paths_equal(&canonical, &default_dir) {
        return Err("This is already your default StreamVault folder.".to_string());
    }

    let snapshot = {
        let mut folders = lock_or_recover(&state.library_folders);
        if folders.iter().any(|existing| paths_equal(existing, &canonical)) {
            return Err("This folder is already in your library.".to_string());
        }
        folders.push(canonical);
        folders.clone()
    };

    save_library_folders(&app, &snapshot)?;
    Ok(snapshot
        .iter()
        .map(|p| strip_windows_verbatim_prefix(p))
        .collect())
}

#[tauri::command]
fn remove_library_folder(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    folder_path: String,
) -> Result<Vec<String>, String> {
    let target = PathBuf::from(folder_path.trim());
    let snapshot = {
        let mut folders = lock_or_recover(&state.library_folders);
        folders.retain(|existing| {
            !paths_equal(existing, &target)
                && strip_windows_verbatim_prefix(existing) != folder_path.trim()
        });
        folders.clone()
    };

    save_library_folders(&app, &snapshot)?;
    Ok(snapshot
        .iter()
        .map(|p| strip_windows_verbatim_prefix(p))
        .collect())
}

#[tauri::command]
async fn delete_file_by_path(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    path: String,
) -> Result<(), String> {
    let allowed_roots = get_allowed_library_dirs(&app, &state);
    let safe_path = canonicalize_within_any_dir(Path::new(&path), &allowed_roots)?;
    if !safe_path.is_file() {
        return Err("Target path is not a file.".to_string());
    }
    std::fs::remove_file(&safe_path).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
async fn delete_media_file(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    id: u32,
) -> Result<(), String> {
    let allowed_roots = get_allowed_library_dirs(&app, &state);

    if let Ok(Some(record)) = state.download_db.get(id as i64) {
        let path = Path::new(&record.file_path);
        if path.exists() {
            let safe_path = canonicalize_within_any_dir(path, &allowed_roots)?;
            if safe_path.is_file() {
                let _ = std::fs::remove_file(&safe_path);
            }
        }
        state.download_db.remove(id as i64)?;
    }

    Ok(())
}

#[tauri::command]
async fn browse_custom_player() -> Result<Option<String>, String> {
    #[cfg(target_os = "windows")]
    {
        let script = r#"
            Add-Type -AssemblyName System.Windows.Forms;
            $dialog = New-Object System.Windows.Forms.OpenFileDialog;
            $dialog.Filter = "Executable Files (*.exe)|*.exe|All Files (*.*)|*.*";
            $dialog.Title = "Select Custom Player Executable";
            if ($dialog.ShowDialog() -eq "OK") {
                Write-Output $dialog.FileName
            }
        "#;

        let output = Command::new("powershell")
            .args(["-NoProfile", "-STA", "-Command", script])
            .output()
            .map_err(|e| format!("Failed to open file dialog: {}", e))?;

        if output.status.success() {
            let path = String::from_utf8_lossy(&output.stdout).trim().to_string();
            if !path.is_empty() {
                return Ok(Some(path));
            }
        }
        Ok(None)
    }

    #[cfg(target_os = "macos")]
    {
        let script = r#"choose file of type {"app"} with prompt "Select Custom Player Application""#;
        let output = Command::new("osascript")
            .args(["-e", script])
            .output()
            .map_err(|e| format!("Failed to open file dialog: {}", e))?;

        if output.status.success() {
            let path = String::from_utf8_lossy(&output.stdout).trim().to_string();
            if !path.is_empty() {
                return Ok(Some(path));
            }
        }
        Ok(None)
    }

    #[cfg(target_os = "linux")]
    {
        if let Ok(output) = Command::new("zenity")
            .args(["--file-selection", "--title=Select Custom Player Executable"])
            .output()
        {
            if output.status.success() {
                let path = String::from_utf8_lossy(&output.stdout).trim().to_string();
                if !path.is_empty() {
                    return Ok(Some(path));
                }
            }
        }
        Ok(None)
    }

    #[cfg(not(any(target_os = "windows", target_os = "macos", target_os = "linux")))]
    {
        Err("Custom external players are only available on desktop.".to_string())
    }
}

#[cfg(any(target_os = "windows", target_os = "macos", target_os = "linux"))]
fn find_vlc() -> Option<String> {
    #[cfg(target_os = "windows")]
    {
        let mut paths = vec![
            r"C:\Program Files\VideoLAN\VLC\vlc.exe".to_string(),
            r"C:\Program Files (x86)\VideoLAN\VLC\vlc.exe".to_string(),
        ];
        if let Ok(local_appdata) = std::env::var("LOCALAPPDATA") {
            paths.push(format!(r"{}\Programs\VLC\vlc.exe", local_appdata));
        }
        if let Ok(appdata) = std::env::var("APPDATA") {
            paths.push(format!(r"{}\Local\Programs\VLC\vlc.exe", appdata));
        }
        if let Ok(userprofile) = std::env::var("USERPROFILE") {
            paths.push(format!(r"{}\AppData\Local\Programs\VLC\vlc.exe", userprofile));
        }
        for p in &paths {
            if Path::new(p).exists() {
                return Some(p.to_string());
            }
        }
        if Command::new("vlc")
            .arg("--version")
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .is_ok()
        {
            return Some("vlc".to_string());
        }
    }
    #[cfg(target_os = "macos")]
    {
        let paths = [
            "/Applications/VLC.app/Contents/MacOS/VLC",
            "/Applications/VLC.app/Contents/MacOS/vlc",
        ];
        for p in &paths {
            if Path::new(p).exists() {
                return Some(p.to_string());
            }
        }
    }
    #[cfg(target_os = "linux")]
    {
        if Command::new("vlc")
            .arg("--version")
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .is_ok()
        {
            return Some("vlc".to_string());
        }
    }
    None
}

#[cfg(any(target_os = "windows", target_os = "macos", target_os = "linux"))]
fn find_mpv() -> Option<String> {
    #[cfg(target_os = "windows")]
    {
        let mut paths = vec![
            r"C:\Program Files\mpv\mpv.exe".to_string(),
            r"C:\mpv\mpv.exe".to_string(),
        ];
        if let Ok(local_appdata) = std::env::var("LOCALAPPDATA") {
            paths.push(format!(r"{}\Programs\mpv\mpv.exe", local_appdata));
        }
        if let Ok(userprofile) = std::env::var("USERPROFILE") {
            paths.push(format!(r"{}\AppData\Local\Programs\mpv\mpv.exe", userprofile));
        }
        for p in &paths {
            if Path::new(p).exists() {
                return Some(p.to_string());
            }
        }
        if Command::new("mpv")
            .arg("--version")
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .is_ok()
        {
            return Some("mpv".to_string());
        }
    }
    #[cfg(target_os = "macos")]
    {
        let paths = ["/Applications/mpv.app/Contents/MacOS/mpv"];
        for p in &paths {
            if Path::new(p).exists() {
                return Some(p.to_string());
            }
        }
    }
    #[cfg(target_os = "linux")]
    {
        if Command::new("mpv")
            .arg("--version")
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .is_ok()
        {
            return Some("mpv".to_string());
        }
    }
    None
}

#[tauri::command]
async fn open_in_external_player(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    id: u32,
    file_path: Option<String>,
    player_path: Option<String>,
) -> Result<(), String> {
    let allowed_roots = get_allowed_library_dirs(&app, &state);

    let candidate_path = if let Some(fp) = file_path {
        if !fp.trim().is_empty() {
            Some(PathBuf::from(fp))
        } else {
            None
        }
    } else {
        None
    }
    .or_else(|| {
        if id == 0 {
            return None;
        }
        state
            .download_db
            .get(id as i64)
            .ok()
            .flatten()
            .map(|r| PathBuf::from(r.file_path))
    });

    let candidate =
        candidate_path.ok_or_else(|| "Could not find this media file on disk.".to_string())?;
    let safe_path = canonicalize_within_any_dir(&candidate, &allowed_roots)?;

    if !safe_path.is_file() || !has_allowed_extension(&safe_path, VIDEO_EXTENSIONS) {
        return Err("Target file is not a supported video inside your library.".to_string());
    }

    let path_to_open = strip_windows_verbatim_prefix(&safe_path);
    let player_str = player_path.unwrap_or_else(|| "default".to_string());

    #[cfg(target_os = "windows")]
    {
        match player_str.as_str() {
            "default" | "" | "System Default" => {
                let status = Command::new("explorer")
                    .arg(&path_to_open)
                    .stdout(Stdio::null())
                    .stderr(Stdio::null())
                    .status();

                match status {
                    Ok(s) if s.success() => {}
                    _ => {
                        Command::new("rundll32")
                            .args(["url.dll,FileProtocolHandler", &path_to_open])
                            .stdout(Stdio::null())
                            .stderr(Stdio::null())
                            .spawn()
                            .map_err(|e| format!("Failed to open default player: {}", e))?;
                    }
                }
            }
            "vlc" | "VLC" => {
                if let Some(vlc_bin) = find_vlc() {
                    Command::new(&vlc_bin)
                        .arg(&path_to_open)
                        .stdout(Stdio::null())
                        .stderr(Stdio::null())
                        .spawn()
                        .map_err(|e| format!("Failed to launch VLC: {}", e))?;
                } else {
                    return Err(
                        "VLC is not installed or could not be found. Please install VLC or select System Default."
                            .to_string(),
                    );
                }
            }
            "mpv" | "MPV" => {
                if let Some(mpv_bin) = find_mpv() {
                    Command::new(&mpv_bin)
                        .arg(&path_to_open)
                        .stdout(Stdio::null())
                        .stderr(Stdio::null())
                        .spawn()
                        .map_err(|e| format!("Failed to launch MPV: {}", e))?;
                } else {
                    return Err(
                        "MPV is not installed or could not be found. Please select VLC, System Default, or select a custom path."
                            .to_string(),
                    );
                }
            }
            custom_path => {
                let custom = Path::new(custom_path);
                if !custom.is_file() {
                    return Err(format!(
                        "The custom player executable path does not exist: {}",
                        custom_path
                    ));
                }
                let is_exe = custom
                    .extension()
                    .and_then(|e| e.to_str())
                    .map(|e| e.eq_ignore_ascii_case("exe"))
                    .unwrap_or(false);
                if !is_exe {
                    return Err("Custom player path must be an .exe file.".to_string());
                }
                Command::new(custom)
                    .arg(&path_to_open)
                    .stdout(Stdio::null())
                    .stderr(Stdio::null())
                    .spawn()
                    .map_err(|e| format!("Failed to launch custom player: {}", e))?;
            }
        }
    }

    #[cfg(target_os = "macos")]
    {
        let mut cmd = Command::new("open");
        match player_str.as_str() {
            "default" | "" | "System Default" => {
                cmd.arg(&path_to_open);
            }
            "vlc" | "VLC" => {
                cmd.args(["-a", "VLC", &path_to_open]);
            }
            "mpv" | "MPV" => {
                cmd.args(["-a", "mpv", &path_to_open]);
            }
            custom_path => {
                if !Path::new(custom_path).exists() {
                    return Err(format!(
                        "The custom player application does not exist: {}",
                        custom_path
                    ));
                }
                cmd.args(["-a", custom_path, &path_to_open]);
            }
        }
        cmd.stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|e| format!("Failed to open file on Mac: {}", e))?;
    }

    #[cfg(target_os = "linux")]
    {
        match player_str.as_str() {
            "default" | "" | "System Default" => {
                Command::new("xdg-open")
                    .arg(&path_to_open)
                    .stdout(Stdio::null())
                    .stderr(Stdio::null())
                    .spawn()
                    .map_err(|e| format!("Failed to xdg-open: {}", e))?;
            }
            "vlc" | "VLC" => {
                if let Some(vlc_bin) = find_vlc() {
                    Command::new(vlc_bin)
                        .arg(&path_to_open)
                        .stdout(Stdio::null())
                        .stderr(Stdio::null())
                        .spawn()
                        .map_err(|e| format!("Failed to spawn vlc: {}", e))?;
                } else {
                    return Err("VLC is not installed or could not be found.".to_string());
                }
            }
            "mpv" | "MPV" => {
                if let Some(mpv_bin) = find_mpv() {
                    Command::new(mpv_bin)
                        .arg(&path_to_open)
                        .stdout(Stdio::null())
                        .stderr(Stdio::null())
                        .spawn()
                        .map_err(|e| format!("Failed to spawn mpv: {}", e))?;
                } else {
                    return Err("MPV is not installed or could not be found.".to_string());
                }
            }
            custom_path => {
                let custom = Path::new(custom_path);
                if !custom.is_file() {
                    return Err(format!(
                        "The custom player executable path does not exist: {}",
                        custom_path
                    ));
                }
                Command::new(custom)
                    .arg(&path_to_open)
                    .stdout(Stdio::null())
                    .stderr(Stdio::null())
                    .spawn()
                    .map_err(|e| format!("Failed to spawn custom player: {}", e))?;
            }
        }
    }

    #[cfg(not(any(target_os = "windows", target_os = "macos", target_os = "linux")))]
    {
        let _ = (path_to_open, player_str);
        return Err("External media players are only available on desktop.".to_string());
    }

    #[cfg(any(target_os = "windows", target_os = "macos", target_os = "linux"))]
    Ok(())
}

#[tauri::command]
async fn get_playable_url(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    id: u32,
) -> Result<String, String> {
    let allowed_roots = get_allowed_library_dirs(&app, &state);
    if let Some(record) = state.download_db.get(id as i64)? {
        let safe_path = canonicalize_within_any_dir(Path::new(&record.file_path), &allowed_roots)?;
        if safe_path.is_file() && has_allowed_extension(&safe_path, VIDEO_EXTENSIONS) {
            let clean_path = strip_windows_verbatim_prefix(&safe_path);
            let encoded: String =
                url::form_urlencoded::byte_serialize(clean_path.as_bytes()).collect();
            let port = *lock_or_recover(&state.proxy_port);
            let token: String =
                url::form_urlencoded::byte_serialize(state.proxy_token.as_bytes()).collect();
            return Ok(format!(
                "http://127.0.0.1:{}/media?path={}&token={}",
                port, encoded, token
            ));
        }
    }
    Err("File not found on disk or in DB".into())
}

// ── Database-backed library records ─────────────────────────────

#[tauri::command]
async fn db_save_download(
    state: tauri::State<'_, AppState>,
    record: db::DownloadRecord,
) -> Result<(), String> {
    state.download_db.upsert(&record)
}

#[tauri::command]
async fn db_get_download(
    state: tauri::State<'_, AppState>,
    id: i64,
) -> Result<Option<db::DownloadRecord>, String> {
    state.download_db.get(id)
}

#[tauri::command]
async fn db_list_downloads(
    state: tauri::State<'_, AppState>,
) -> Result<Vec<db::DownloadRecord>, String> {
    state.download_db.list_complete()
}

#[tauri::command]
async fn db_remove_download(
    state: tauri::State<'_, AppState>,
    id: i64,
) -> Result<(), String> {
    state.download_db.remove(id)
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ScannedFile {
    pub file_path: String,
    pub parsed_title: String,
    pub parsed_year: Option<i32>,
    pub file_size: u64,
    pub media_type: String,
    pub season: Option<u32>,
    pub episode: Option<u32>,
}

fn walk_library_videos(
    dir: &Path,
    tag_regex: &Regex,
    year_regex: &Regex,
    tv_regex: &Regex,
    seen_paths: &mut HashSet<PathBuf>,
    results: &mut Vec<ScannedFile>,
) {
    let entries = match std::fs::read_dir(dir) {
        Ok(e) => e,
        Err(_) => return,
    };

    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            walk_library_videos(&path, tag_regex, year_regex, tv_regex, seen_paths, results);
            continue;
        }
        if !path.is_file() || !has_allowed_extension(&path, SCAN_EXTENSIONS) {
            continue;
        }

        let canonical_key = path.canonicalize().unwrap_or_else(|_| path.clone());
        if !seen_paths.insert(canonical_key) {
            continue;
        }

        let stem = path
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("");
        let parent_name = path
            .parent()
            .and_then(|p| p.file_name())
            .and_then(|n| n.to_str())
            .unwrap_or("");

        let parsed = match parse_media_filename(stem, parent_name, tag_regex, year_regex, tv_regex)
        {
            Some(p) => p,
            None => continue,
        };

        let file_size = entry.metadata().map(|m| m.len()).unwrap_or(0);
        // Skip small samples/extras (< 50 MB)
        if file_size < 50 * 1024 * 1024 {
            continue;
        }

        results.push(ScannedFile {
            file_path: strip_windows_verbatim_prefix(&path),
            parsed_title: parsed.parsed_title,
            parsed_year: parsed.parsed_year,
            file_size,
            media_type: parsed.media_type,
            season: parsed.season,
            episode: parsed.episode,
        });
    }
}

fn build_scan_regexes() -> Result<(Regex, Regex, Regex), String> {
    let tag_regex = Regex::new(
        r"(?i)[\(\[\{]?(19|20)\d{2}[\)\]\}]?.*$|\b(1080p|720p|480p|4k|2160p|bluray|webrip|hdtv|x264|x265|hevc|aac|web\-dl|dvdrip|brrip|xvid)\b.*$",
    )
    .map_err(|e| e.to_string())?;
    let year_regex = Regex::new(r"(19|20)\d{2}").map_err(|e| e.to_string())?;
    let tv_regex = Regex::new(r"(?i)[Ss](\d{1,2})[Ee](\d{1,2})").map_err(|e| e.to_string())?;
    Ok((tag_regex, year_regex, tv_regex))
}

#[tauri::command]
async fn scan_local_library(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
) -> Result<Vec<ScannedFile>, String> {
    let allowed_roots = get_allowed_library_dirs(&app, &state);
    let (tag_regex, year_regex, tv_regex) = build_scan_regexes()?;
    let mut seen_paths = HashSet::new();
    let mut results = Vec::new();
    for dir in &allowed_roots {
        if dir.is_dir() {
            walk_library_videos(
                dir,
                &tag_regex,
                &year_regex,
                &tv_regex,
                &mut seen_paths,
                &mut results,
            );
        }
    }
    Ok(results)
}

#[tauri::command]
fn find_subtitle_files(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    file_path: String,
) -> Result<Vec<String>, String> {
    let allowed_roots = get_allowed_library_dirs(&app, &state);
    let safe_path = canonicalize_within_any_dir(Path::new(&file_path), &allowed_roots)?;
    let mut subtitles = Vec::new();

    if let (Some(parent), Some(stem)) = (safe_path.parent(), safe_path.file_stem()) {
        let stem_str = stem.to_string_lossy().to_string();
        if let Ok(entries) = std::fs::read_dir(parent) {
            for entry in entries.flatten() {
                let entry_path = entry.path();
                if entry_path.is_file() && has_allowed_extension(&entry_path, &["srt", "vtt"]) {
                    if let Some(entry_stem) = entry_path.file_stem() {
                        if entry_stem.to_string_lossy().starts_with(&stem_str) {
                            subtitles.push(strip_windows_verbatim_prefix(&entry_path));
                        }
                    }
                }
            }
        }
    }

    Ok(subtitles)
}

fn allowed_cors_origin(request: &tiny_http::Request) -> Option<String> {
    for header in request.headers() {
        if header.field.equiv("Origin") {
            let origin = header.value.as_str();
            if ALLOWED_ORIGINS.contains(&origin) {
                return Some(origin.to_string());
            }
        }
    }
    None
}

fn add_header_if_valid(headers: &mut Vec<Header>, name: &[u8], value: &[u8]) {
    if let Ok(h) = Header::from_bytes(name, value) {
        headers.push(h);
    }
}

fn handle_media_request(
    request: tiny_http::Request,
    app_handle: &AppHandle,
    proxy_token: &str,
) {
    let url = request.url().to_string();
    let cors_origin = allowed_cors_origin(&request);

    let mut cors_headers: Vec<Header> = Vec::new();
    if let Some(ref origin) = cors_origin {
        add_header_if_valid(&mut cors_headers, b"Access-Control-Allow-Origin", origin.as_bytes());
        add_header_if_valid(&mut cors_headers, b"Vary", b"Origin");
    }

    if request.method() == &Method::Options {
        let mut res = TinyResponse::empty(204);
        for h in cors_headers {
            res.add_header(h);
        }
        if let Ok(h) = Header::from_bytes(&b"Access-Control-Allow-Methods"[..], &b"GET, HEAD, OPTIONS"[..]) {
            res.add_header(h);
        }
        if let Ok(h) = Header::from_bytes(&b"Access-Control-Allow-Headers"[..], &b"Content-Type, Range"[..]) {
            res.add_header(h);
        }
        if let Ok(h) = Header::from_bytes(&b"Access-Control-Max-Age"[..], &b"86400"[..]) {
            res.add_header(h);
        }
        let _ = request.respond(res);
        return;
    }

    let (route, query_str) = url.split_once('?').unwrap_or((&url, ""));
    let is_media_route = route == "/media" || route == "/p2p-stream/" || route == "/p2p-stream";
    if !is_media_route {
        let mut res = TinyResponse::from_string("StreamVault Local Media Server");
        for h in cors_headers {
            res.add_header(h);
        }
        let _ = request.respond(res);
        return;
    }

    if request.method() != &Method::Get && request.method() != &Method::Head {
        let mut res = TinyResponse::from_string("Method Not Allowed")
            .with_status_code(StatusCode(405));
        for h in cors_headers {
            res.add_header(h);
        }
        let _ = request.respond(res);
        return;
    }

    let mut path_param: Option<String> = None;
    let mut token_param: Option<String> = None;
    for (k, v) in url::form_urlencoded::parse(query_str.as_bytes()) {
        if k == "path" {
            path_param = Some(v.into_owned());
        } else if k == "token" {
            token_param = Some(v.into_owned());
        }
    }

    let authorized = token_param
        .as_deref()
        .map(|t| constant_time_eq(t, proxy_token))
        .unwrap_or(false);
    if !authorized {
        let mut res =
            TinyResponse::from_string("Unauthorized").with_status_code(StatusCode(401));
        for h in cors_headers {
            res.add_header(h);
        }
        let _ = request.respond(res);
        return;
    }

    let raw_path = match path_param {
        Some(p) if !p.is_empty() => p,
        _ => {
            let mut res = TinyResponse::from_string("Missing path parameter")
                .with_status_code(StatusCode(400));
            for h in cors_headers {
                res.add_header(h);
            }
            let _ = request.respond(res);
            return;
        }
    };

    let decoded_str = decode_media_path(&raw_path);
    let state = app_handle.state::<AppState>();
    let allowed_roots = get_allowed_library_dirs(app_handle, &state);
    let candidate = {
        let p = Path::new(&decoded_str);
        if p.is_absolute() || decoded_str.contains(':') || decoded_str.starts_with('/') || decoded_str.starts_with('\\') {
            PathBuf::from(&decoded_str)
        } else {
            allowed_roots
                .iter()
                .map(|root| root.join(&decoded_str))
                .find(|joined| joined.exists())
                .unwrap_or_else(|| allowed_roots[0].join(&decoded_str))
        }
    };

    if !candidate.exists() {
        let mut res = TinyResponse::from_string("File not found").with_status_code(StatusCode(404));
        for h in cors_headers {
            res.add_header(h);
        }
        let _ = request.respond(res);
        return;
    }

    let safe_path = match canonicalize_within_any_dir(&candidate, &allowed_roots) {
        Ok(p) => p,
        Err(_) => {
            let mut res = TinyResponse::from_string("Forbidden").with_status_code(StatusCode(403));
            for h in cors_headers {
                res.add_header(h);
            }
            let _ = request.respond(res);
            return;
        }
    };

    if !safe_path.is_file() || !has_allowed_extension(&safe_path, ALLOWED_MEDIA_EXTENSIONS) {
        let mut res = TinyResponse::from_string("Forbidden").with_status_code(StatusCode(403));
        for h in cors_headers {
            res.add_header(h);
        }
        let _ = request.respond(res);
        return;
    }

    let mut file = match File::open(&safe_path) {
        Ok(f) => f,
        Err(_) => {
            let mut res = TinyResponse::from_string("File not found").with_status_code(StatusCode(404));
            for h in cors_headers {
                res.add_header(h);
            }
            let _ = request.respond(res);
            return;
        }
    };

    let file_size = file.metadata().map(|m| m.len()).unwrap_or(0);
    let range_header = request
        .headers()
        .iter()
        .find(|h| h.field.equiv("Range"))
        .map(|h| h.value.as_str());

    let (start, end, is_partial) = match parse_byte_range(range_header, file_size) {
        Ok(r) => r,
        Err(status) => {
            let mut res = TinyResponse::from_string("Range Not Satisfiable")
                .with_status_code(StatusCode(status));
            for h in cors_headers {
                res.add_header(h);
            }
            if let Ok(h) = Header::from_bytes(
                &b"Content-Range"[..],
                format!("bytes */{}", file_size).as_bytes(),
            ) {
                res.add_header(h);
            }
            let _ = request.respond(res);
            return;
        }
    };

    let content_type = mime_type_for_path(&safe_path);
    let mut headers = cors_headers;
    add_header_if_valid(&mut headers, b"Content-Type", content_type.as_bytes());
    add_header_if_valid(&mut headers, b"Accept-Ranges", b"bytes");
    if is_partial {
        add_header_if_valid(
            &mut headers,
            b"Content-Range",
            format!("bytes {}-{}/{}", start, end, file_size).as_bytes(),
        );
    }

    let status_code = StatusCode(if is_partial { 206 } else { 200 });

    if request.method() == &Method::Head {
        let content_length = if file_size == 0 {
            0
        } else {
            end.saturating_sub(start) + 1
        };
        add_header_if_valid(
            &mut headers,
            b"Content-Length",
            content_length.to_string().as_bytes(),
        );
        let mut res = TinyResponse::empty(status_code);
        for h in headers {
            res.add_header(h);
        }
        let _ = request.respond(res);
        return;
    }

    if file_size == 0 {
        let res = TinyResponse::new(status_code, headers, std::io::empty(), Some(0), None);
        let _ = request.respond(res);
        return;
    }

    if file.seek(SeekFrom::Start(start)).is_err() {
        let _ = request.respond(
            TinyResponse::from_string("Failed to seek file").with_status_code(StatusCode(500)),
        );
        return;
    }

    let content_length = end.saturating_sub(start) + 1;
    let body = file.take(content_length);
    let response = TinyResponse::new(
        status_code,
        headers,
        body,
        Some(content_length as usize),
        None,
    );
    let _ = request.respond(response);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let nav_plugin = tauri::plugin::Builder::<tauri::Wry, ()>::new("navigation")
        .on_navigation(|_window, url| {
            let host = url.host_str().unwrap_or("");
            if host == "localhost" || host == "127.0.0.1" || host == "tauri.localhost" || url.scheme() == "tauri" {
                return true;
            }

            let allowed_domains = [
                "themoviedb.org",
                "tmdb.org",
                "youtube.com",
                "youtube-nocookie.com",
                "archive.org",
            ];

            for domain in allowed_domains.iter() {
                if host == *domain || host.ends_with(&format!(".{}", domain)) {
                    return true;
                }
            }

            log::warn!("Blocked navigation to disallowed URL: {}", url);
            false
        })
        .build();

    let app = tauri::Builder::default()
        .plugin(nav_plugin)
        .plugin(tauri_plugin_log::Builder::default().build())
        .plugin(tauri_plugin_fs::init())
        .setup(|app| {
            let app_handle = app.handle().clone();
            let app_data = app_handle
                .path()
                .app_data_dir()
                .map_err(|e| format!("Could not resolve app data dir: {}", e))?;
            std::fs::create_dir_all(&app_data)
                .map_err(|e| format!("Could not create app data dir: {}", e))?;

            let streamvault_dir = get_streamvault_dir(&app_handle);
            std::fs::create_dir_all(&streamvault_dir)
                .map_err(|e| format!("Could not create StreamVault dir: {}", e))?;

            let db_path = app_data.join("downloads.db");
            let initial_folders = load_library_folders(&app_data);
            let app_state = AppState::new(db_path, initial_folders)
                .map_err(|e| std::io::Error::new(std::io::ErrorKind::Other, e))?;
            let proxy_token = app_state.proxy_token.clone();
            app.manage(app_state);

            // Clean up orphaned DB records (file deleted outside the app)
            {
                let state = app.state::<AppState>();
                if let Ok(records) = state.download_db.list_complete() {
                    for r in &records {
                        if !Path::new(&r.file_path).exists() {
                            let _ = state.download_db.remove(r.id);
                            log::info!("Cleaned up orphaned DB record for {} (file missing)", r.id);
                        }
                    }
                }
            }

            // Start concurrent, token-protected local media server
            let mut proxy_port = 8083u16;
            let bound_server = loop {
                match Server::http(format!("127.0.0.1:{}", proxy_port)) {
                    Ok(s) => break Some(s),
                    Err(_) => {
                        proxy_port += 1;
                        if proxy_port > 8090 {
                            log::error!("Could not bind local media server on any port 8083-8090");
                            break None;
                        }
                    }
                }
            };

            if let Some(server) = bound_server {
                log::info!("Local media server bound to 127.0.0.1:{}", proxy_port);
                {
                    let state = app.state::<AppState>();
                    let mut port_lock = lock_or_recover(&state.proxy_port);
                    *port_lock = proxy_port;
                }

                let server = Arc::new(server);
                for worker_idx in 0..MEDIA_SERVER_WORKERS {
                    let server_clone = Arc::clone(&server);
                    let handle_clone = app_handle.clone();
                    let token_clone = proxy_token.clone();
                    let _ = thread::Builder::new()
                        .name(format!("sv-media-{}", worker_idx))
                        .spawn(move || {
                            while let Ok(request) = server_clone.recv() {
                                handle_media_request(request, &handle_clone, &token_clone);
                            }
                        });
                }
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            open_in_external_player,
            browse_custom_player,
            browse_library_folder,
            get_library_folders,
            add_library_folder,
            remove_library_folder,
            delete_media_file,
            delete_file_by_path,
            db_save_download,
            db_get_download,
            db_list_downloads,
            db_remove_download,
            get_playable_url,
            scan_local_library,
            find_subtitle_files,
            get_proxy_port,
            get_proxy_config
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    app.run(|_app_handle, _event| {});
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_byte_range_cases() {
        assert_eq!(parse_byte_range(None, 100), Ok((0, 99, false)));
        assert_eq!(parse_byte_range(None, 0), Ok((0, 0, false)));
        assert_eq!(parse_byte_range(Some("bytes=0-9"), 100), Ok((0, 9, true)));
        assert_eq!(parse_byte_range(Some("bytes=10-"), 100), Ok((10, 99, true)));
        assert_eq!(parse_byte_range(Some("bytes=-20"), 100), Ok((80, 99, true)));
        assert_eq!(parse_byte_range(Some("bytes=-500"), 100), Ok((0, 99, true)));
        assert_eq!(parse_byte_range(Some("bytes=50-999"), 100), Ok((50, 99, true)));

        assert_eq!(parse_byte_range(Some("bytes=0-0"), 0), Err(416));
        assert_eq!(parse_byte_range(Some("bytes=100-110"), 100), Err(416));
        assert_eq!(parse_byte_range(Some("bytes=50-20"), 100), Err(416));
        assert_eq!(parse_byte_range(Some("bytes=-0"), 100), Err(416));
        assert_eq!(parse_byte_range(Some("bytes=0-1,2-3"), 100), Err(416));
        assert_eq!(parse_byte_range(Some("items=0-5"), 100), Err(416));
    }

    #[test]
    fn parse_media_filename_cases() {
        let (tag_re, year_re, tv_re) = build_scan_regexes().expect("regex build");

        let movie = parse_media_filename(
            "The.Matrix.1999.1080p.BluRay.x264",
            "Movies",
            &tag_re,
            &year_re,
            &tv_re,
        )
        .expect("movie parsed");
        assert_eq!(movie.parsed_title, "The Matrix");
        assert_eq!(movie.parsed_year, Some(1999));
        assert_eq!(movie.media_type, "movie");
        assert_eq!(movie.season, None);
        assert_eq!(movie.episode, None);

        let tv = parse_media_filename(
            "Night.Court.S01E02.720p.WEBRip",
            "Night Court",
            &tag_re,
            &year_re,
            &tv_re,
        )
        .expect("tv parsed");
        assert_eq!(tv.parsed_title, "Night Court");
        assert_eq!(tv.media_type, "tv");
        assert_eq!(tv.season, Some(1));
        assert_eq!(tv.episode, Some(2));

        let short = parse_media_filename("S02E05", "Great Show", &tag_re, &year_re, &tv_re)
            .expect("short stem parsed");
        assert_eq!(short.parsed_title, "Great Show");
        assert_eq!(short.media_type, "tv");
        assert_eq!(short.season, Some(2));
        assert_eq!(short.episode, Some(5));
    }

    #[test]
    fn canonicalize_within_dir_prevents_escape_and_sibling_prefix() {
        let unique = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let base = std::env::temp_dir().join(format!("sv_test_{}_{}", std::process::id(), unique));
        let root = base.join("StreamVault");
        let sibling = base.join("StreamVault2");
        let nested = root.join("Movies");

        std::fs::create_dir_all(&nested).unwrap();
        std::fs::create_dir_all(&sibling).unwrap();

        let allowed_file = nested.join("film.mp4");
        let sibling_file = sibling.join("secret.mp4");
        let outside_file = base.join("outside.mp4");
        std::fs::write(&allowed_file, b"ok").unwrap();
        std::fs::write(&sibling_file, b"no").unwrap();
        std::fs::write(&outside_file, b"no").unwrap();

        assert!(canonicalize_within_dir(&allowed_file, &root).is_ok());
        assert!(canonicalize_within_dir(&root.join("..").join("outside.mp4"), &root).is_err());
        assert!(canonicalize_within_dir(&sibling_file, &root).is_err());

        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn constant_time_eq_cases() {
        assert!(constant_time_eq("abcdef123456", "abcdef123456"));
        assert!(!constant_time_eq("abcdef123456", "abcdef123457"));
        assert!(!constant_time_eq("short", "longer"));
        assert!(constant_time_eq("", ""));
    }

    #[test]
    fn strip_windows_verbatim_prefix_cases() {
        assert_eq!(
            strip_windows_verbatim_prefix(Path::new(r"\\?\C:\Users\Jiva\Downloads\film.mp4")),
            r"C:\Users\Jiva\Downloads\film.mp4"
        );
        assert_eq!(
            strip_windows_verbatim_prefix(Path::new(r"\\?\UNC\server\share\film.mp4")),
            r"\\server\share\film.mp4"
        );
        assert_eq!(
            strip_windows_verbatim_prefix(Path::new("/home/user/StreamVault/film.mp4")),
            "/home/user/StreamVault/film.mp4"
        );
    }

    #[test]
    fn canonicalize_within_any_dir_allows_multiple_roots_and_rejects_outside() {
        let unique = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let base = std::env::temp_dir().join(format!("sv_multi_test_{}_{}", std::process::id(), unique));
        let root_a = base.join("DefaultVault");
        let root_b = base.join("ExternalMovies");
        let missing_root = base.join("UnpluggedDrive");
        let outside = base.join("PrivateDocs");

        std::fs::create_dir_all(&root_a).unwrap();
        std::fs::create_dir_all(&root_b).unwrap();
        std::fs::create_dir_all(&outside).unwrap();

        let file_a = root_a.join("a.mp4");
        let file_b = root_b.join("b.mp4");
        let file_out = outside.join("secret.mp4");
        std::fs::write(&file_a, b"a").unwrap();
        std::fs::write(&file_b, b"b").unwrap();
        std::fs::write(&file_out, b"x").unwrap();

        let roots = vec![root_a.clone(), missing_root, root_b.clone()];
        assert!(canonicalize_within_any_dir(&file_a, &roots).is_ok());
        assert!(canonicalize_within_any_dir(&file_b, &roots).is_ok());
        assert!(canonicalize_within_any_dir(&file_out, &roots).is_err());
        assert!(canonicalize_within_any_dir(&root_b.join("..").join("PrivateDocs").join("secret.mp4"), &roots).is_err());

        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn is_filesystem_root_cases() {
        #[cfg(not(target_os = "windows"))]
        {
            assert!(is_filesystem_root(Path::new("/")));
            assert!(!is_filesystem_root(Path::new("/home")));
            assert!(!is_filesystem_root(Path::new("/home/user/Videos")));
        }
        #[cfg(target_os = "windows")]
        {
            assert!(is_filesystem_root(Path::new(r"C:\")));
            assert!(is_filesystem_root(Path::new(r"\\?\C:\")));
            assert!(!is_filesystem_root(Path::new(r"C:\Users\Jiva\Videos")));
        }
    }
}
