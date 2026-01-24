import Database from 'better-sqlite3';
import { v4 as uuidv4 } from 'uuid';
import type {
    StorageAdapter,
    Note,
    CreateNoteInput,
    UpdateNoteInput,
    SmartCluster,
} from './types';

/**
 * SQLite Storage Adapter
 * Local-first storage using better-sqlite3
 */
export class SQLiteStorage implements StorageAdapter {
    private db: Database.Database | null = null;
    private dbPath: string;

    constructor(dbPath: string = 'logosnote.db') {
        this.dbPath = dbPath;
    }

    async initialize(): Promise<void> {
        this.db = new Database(this.dbPath);

        // Enable WAL mode for better concurrent performance
        this.db.pragma('journal_mode = WAL');

        // Create tables
        this.db.exec(`
      CREATE TABLE IF NOT EXISTS notes (
        id TEXT PRIMARY KEY,
        content_raw TEXT NOT NULL,
        content_formatted TEXT,
        title TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        embedding TEXT,
        group_id TEXT,
        FOREIGN KEY (group_id) REFERENCES clusters(id)
      );

      CREATE TABLE IF NOT EXISTS clusters (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        summary TEXT,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_notes_created_at ON notes(created_at);
      CREATE INDEX IF NOT EXISTS idx_notes_group_id ON notes(group_id);
    `);
    }

    async close(): Promise<void> {
        if (this.db) {
            this.db.close();
            this.db = null;
        }
    }

    private ensureDb(): Database.Database {
        if (!this.db) {
            throw new Error('Database not initialized. Call initialize() first.');
        }
        return this.db;
    }

    private rowToNote(row: Record<string, unknown>): Note {
        return {
            id: row.id as string,
            contentRaw: row.content_raw as string,
            contentFormatted: row.content_formatted as string | null,
            title: row.title as string | null,
            createdAt: new Date(row.created_at as string),
            updatedAt: new Date(row.updated_at as string),
            embedding: row.embedding ? JSON.parse(row.embedding as string) : null,
            groupId: row.group_id as string | null,
        };
    }

    async createNote(input: CreateNoteInput): Promise<Note> {
        const db = this.ensureDb();
        const id = uuidv4();
        const now = new Date().toISOString();

        const stmt = db.prepare(`
      INSERT INTO notes (id, content_raw, created_at, updated_at)
      VALUES (?, ?, ?, ?)
    `);

        stmt.run(id, input.contentRaw, now, now);

        return {
            id,
            contentRaw: input.contentRaw,
            contentFormatted: null,
            title: null,
            createdAt: new Date(now),
            updatedAt: new Date(now),
            embedding: null,
            groupId: null,
        };
    }

    async getNote(id: string): Promise<Note | null> {
        const db = this.ensureDb();
        const stmt = db.prepare('SELECT * FROM notes WHERE id = ?');
        const row = stmt.get(id) as Record<string, unknown> | undefined;
        return row ? this.rowToNote(row) : null;
    }

    async getAllNotes(): Promise<Note[]> {
        const db = this.ensureDb();
        const stmt = db.prepare('SELECT * FROM notes ORDER BY created_at DESC');
        const rows = stmt.all() as Record<string, unknown>[];
        return rows.map((row) => this.rowToNote(row));
    }

    async getNotesByDateRange(start: Date, end: Date): Promise<Note[]> {
        const db = this.ensureDb();
        const stmt = db.prepare(`
      SELECT * FROM notes 
      WHERE created_at >= ? AND created_at <= ?
      ORDER BY created_at DESC
    `);
        const rows = stmt.all(start.toISOString(), end.toISOString()) as Record<string, unknown>[];
        return rows.map((row) => this.rowToNote(row));
    }

    async updateNote(input: UpdateNoteInput): Promise<Note> {
        const db = this.ensureDb();
        const existing = await this.getNote(input.id);
        if (!existing) {
            throw new Error(`Note not found: ${input.id}`);
        }

        const now = new Date().toISOString();
        const updates: string[] = ['updated_at = ?'];
        const values: (string | null)[] = [now];

        if (input.contentRaw !== undefined) {
            updates.push('content_raw = ?');
            values.push(input.contentRaw);
        }
        if (input.contentFormatted !== undefined) {
            updates.push('content_formatted = ?');
            values.push(input.contentFormatted);
        }
        if (input.title !== undefined) {
            updates.push('title = ?');
            values.push(input.title);
        }
        if (input.embedding !== undefined) {
            updates.push('embedding = ?');
            values.push(JSON.stringify(input.embedding));
        }
        if (input.groupId !== undefined) {
            updates.push('group_id = ?');
            values.push(input.groupId);
        }

        values.push(input.id);
        const stmt = db.prepare(`
      UPDATE notes SET ${updates.join(', ')} WHERE id = ?
    `);
        stmt.run(...values);

        return (await this.getNote(input.id))!;
    }

    async deleteNote(id: string): Promise<void> {
        const db = this.ensureDb();
        const stmt = db.prepare('DELETE FROM notes WHERE id = ?');
        stmt.run(id);
    }

    async searchNotes(query: string): Promise<Note[]> {
        const db = this.ensureDb();
        const stmt = db.prepare(`
      SELECT * FROM notes 
      WHERE content_raw LIKE ? OR title LIKE ?
      ORDER BY created_at DESC
    `);
        const pattern = `%${query}%`;
        const rows = stmt.all(pattern, pattern) as Record<string, unknown>[];
        return rows.map((row) => this.rowToNote(row));
    }

    async findSimilarNotes(_embedding: number[], _limit: number = 5): Promise<Note[]> {
        // TODO: Implement vector similarity search
        // For now, return empty array - will integrate sqlite-vec later
        return [];
    }

    async getClusters(): Promise<SmartCluster[]> {
        const db = this.ensureDb();
        const stmt = db.prepare('SELECT * FROM clusters ORDER BY created_at DESC');
        const rows = stmt.all() as Record<string, unknown>[];
        return rows.map((row) => ({
            id: row.id as string,
            name: row.name as string,
            summary: row.summary as string | null,
            createdAt: new Date(row.created_at as string),
        }));
    }

    async getNotesInCluster(clusterId: string): Promise<Note[]> {
        const db = this.ensureDb();
        const stmt = db.prepare('SELECT * FROM notes WHERE group_id = ? ORDER BY created_at DESC');
        const rows = stmt.all(clusterId) as Record<string, unknown>[];
        return rows.map((row) => this.rowToNote(row));
    }
}
