use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::Mutex;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DownloadRecord {
    pub id: i64, // TMDB ID
    pub title: String,
    pub year: Option<i32>,
    pub file_path: String, // Absolute path to the video file
    pub file_size: Option<i64>,
    pub info_hash: Option<String>,
    pub status: String, // "downloading", "complete", "removed"
    pub downloaded_at: String,
}

pub struct DownloadDb {
    conn: Mutex<Connection>,
}

impl DownloadDb {
    pub fn new(db_path: PathBuf) -> Result<Self, String> {
        let conn = Connection::open(&db_path).map_err(|e| e.to_string())?;
        Self::init(conn)
    }

    #[cfg(test)]
    pub fn new_in_memory() -> Result<Self, String> {
        let conn = Connection::open_in_memory().map_err(|e| e.to_string())?;
        Self::init(conn)
    }

    fn init(conn: Connection) -> Result<Self, String> {
        conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS downloads (
                id            INTEGER PRIMARY KEY,
                title         TEXT NOT NULL,
                year          INTEGER,
                file_path     TEXT NOT NULL,
                file_size     INTEGER,
                info_hash     TEXT,
                status        TEXT NOT NULL DEFAULT 'complete',
                downloaded_at TEXT NOT NULL
            );",
        )
        .map_err(|e| e.to_string())?;
        Ok(DownloadDb {
            conn: Mutex::new(conn),
        })
    }

    fn map_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<DownloadRecord> {
        Ok(DownloadRecord {
            id: row.get(0)?,
            title: row.get(1)?,
            year: row.get(2)?,
            file_path: row.get(3)?,
            file_size: row.get(4)?,
            info_hash: row.get(5)?,
            status: row.get(6)?,
            downloaded_at: row.get(7)?,
        })
    }

    pub fn upsert(&self, record: &DownloadRecord) -> Result<(), String> {
        let conn = self.conn.lock().unwrap_or_else(|e| e.into_inner());
        conn.execute(
            "INSERT INTO downloads (id, title, year, file_path, file_size, info_hash, status, downloaded_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
             ON CONFLICT(id) DO UPDATE SET
                title=excluded.title, year=excluded.year, file_path=excluded.file_path,
                file_size=excluded.file_size, info_hash=excluded.info_hash,
                status=excluded.status, downloaded_at=excluded.downloaded_at",
            params![
                record.id,
                record.title,
                record.year,
                record.file_path,
                record.file_size,
                record.info_hash,
                record.status,
                record.downloaded_at
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn get(&self, id: i64) -> Result<Option<DownloadRecord>, String> {
        let conn = self.conn.lock().unwrap_or_else(|e| e.into_inner());
        let mut stmt = conn
            .prepare(
                "SELECT id, title, year, file_path, file_size, info_hash, status, downloaded_at
                 FROM downloads WHERE id = ?1",
            )
            .map_err(|e| e.to_string())?;
        let mut rows = stmt
            .query_map(params![id], Self::map_row)
            .map_err(|e| e.to_string())?;
        match rows.next() {
            Some(Ok(record)) => Ok(Some(record)),
            Some(Err(e)) => Err(e.to_string()),
            None => Ok(None),
        }
    }

    #[allow(dead_code)]
    pub fn get_by_info_hash(&self, info_hash: &str) -> Result<Option<DownloadRecord>, String> {
        let conn = self.conn.lock().unwrap_or_else(|e| e.into_inner());
        let mut stmt = conn
            .prepare(
                "SELECT id, title, year, file_path, file_size, info_hash, status, downloaded_at
                 FROM downloads WHERE info_hash = ?1",
            )
            .map_err(|e| e.to_string())?;
        let mut rows = stmt
            .query_map(params![info_hash.to_lowercase()], Self::map_row)
            .map_err(|e| e.to_string())?;
        match rows.next() {
            Some(Ok(record)) => Ok(Some(record)),
            Some(Err(e)) => Err(e.to_string()),
            None => Ok(None),
        }
    }

    pub fn list_complete(&self) -> Result<Vec<DownloadRecord>, String> {
        let conn = self.conn.lock().unwrap_or_else(|e| e.into_inner());
        let mut stmt = conn
            .prepare(
                "SELECT id, title, year, file_path, file_size, info_hash, status, downloaded_at
                 FROM downloads WHERE status = 'complete' ORDER BY downloaded_at DESC",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], Self::map_row)
            .map_err(|e| e.to_string())?;
        let mut result = Vec::new();
        for row in rows {
            result.push(row.map_err(|e| e.to_string())?);
        }
        Ok(result)
    }

    pub fn remove(&self, id: i64) -> Result<(), String> {
        let conn = self.conn.lock().unwrap_or_else(|e| e.into_inner());
        conn.execute("DELETE FROM downloads WHERE id = ?1", params![id])
            .map_err(|e| e.to_string())?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_record(id: i64, title: &str, status: &str, downloaded_at: &str) -> DownloadRecord {
        DownloadRecord {
            id,
            title: title.to_string(),
            year: Some(2024),
            file_path: format!("/library/{}.mp4", id),
            file_size: Some(1_024),
            info_hash: None,
            status: status.to_string(),
            downloaded_at: downloaded_at.to_string(),
        }
    }

    #[test]
    fn upsert_and_get_record() {
        let db = DownloadDb::new_in_memory().expect("db init");
        let rec = sample_record(10, "Big Buck Bunny", "complete", "2026-01-01T00:00:00Z");
        db.upsert(&rec).expect("upsert");

        let loaded = db.get(10).expect("get").expect("record exists");
        assert_eq!(loaded, rec);
        assert!(db.get(999).expect("missing get").is_none());
    }

    #[test]
    fn upsert_updates_on_conflict() {
        let db = DownloadDb::new_in_memory().expect("db init");
        let initial = sample_record(10, "Old Title", "complete", "2026-01-01T00:00:00Z");
        db.upsert(&initial).expect("initial upsert");

        let updated = DownloadRecord {
            title: "New Title".to_string(),
            file_path: "/library/new.mp4".to_string(),
            ..initial
        };
        db.upsert(&updated).expect("conflict upsert");

        let loaded = db.get(10).expect("get").expect("record exists");
        assert_eq!(loaded.title, "New Title");
        assert_eq!(loaded.file_path, "/library/new.mp4");
    }

    #[test]
    fn list_complete_filters_and_orders() {
        let db = DownloadDb::new_in_memory().expect("db init");
        db.upsert(&sample_record(1, "Older", "complete", "2026-01-01T00:00:00Z"))
            .unwrap();
        db.upsert(&sample_record(2, "Pending", "downloading", "2026-01-02T00:00:00Z"))
            .unwrap();
        db.upsert(&sample_record(3, "Newer", "complete", "2026-01-03T00:00:00Z"))
            .unwrap();

        let list = db.list_complete().expect("list_complete");
        assert_eq!(list.len(), 2);
        assert_eq!(list[0].id, 3);
        assert_eq!(list[1].id, 1);
    }

    #[test]
    fn remove_deletes_record() {
        let db = DownloadDb::new_in_memory().expect("db init");
        db.upsert(&sample_record(42, "To Remove", "complete", "2026-01-01T00:00:00Z"))
            .unwrap();
        assert!(db.get(42).unwrap().is_some());

        db.remove(42).expect("remove");
        assert!(db.get(42).unwrap().is_none());
    }
}
