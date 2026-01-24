/**
 * LogosNote Core Types
 */

export interface Note {
    id: string;
    contentRaw: string;
    contentFormatted: string | null;
    title: string | null;
    createdAt: Date;
    updatedAt: Date;
    embedding: number[] | null;
    groupId: string | null;
}

export interface CreateNoteInput {
    contentRaw: string;
}

export interface UpdateNoteInput {
    id: string;
    contentRaw?: string;
    contentFormatted?: string;
    title?: string;
    embedding?: number[];
    groupId?: string;
}

export interface SmartCluster {
    id: string;
    name: string;
    summary: string | null;
    createdAt: Date;
}

/**
 * Storage Adapter Interface
 * All storage implementations must conform to this interface
 */
export interface StorageAdapter {
    // Notes CRUD
    createNote(input: CreateNoteInput): Promise<Note>;
    getNote(id: string): Promise<Note | null>;
    getAllNotes(): Promise<Note[]>;
    getNotesByDateRange(start: Date, end: Date): Promise<Note[]>;
    updateNote(input: UpdateNoteInput): Promise<Note>;
    deleteNote(id: string): Promise<void>;

    // Search
    searchNotes(query: string): Promise<Note[]>;
    findSimilarNotes(embedding: number[], limit?: number): Promise<Note[]>;

    // Clusters
    getClusters(): Promise<SmartCluster[]>;
    getNotesInCluster(clusterId: string): Promise<Note[]>;

    // Lifecycle
    initialize(): Promise<void>;
    close(): Promise<void>;
}

/**
 * AI Adapter Interface
 * Pluggable AI implementations (Ollama, OpenAI, etc.)
 */
export interface AIAdapter {
    generateTitle(content: string): Promise<string>;
    formatContent(content: string): Promise<string>;
    generateEmbedding(content: string): Promise<number[]>;
    chat(messages: ChatMessage[], context?: string): Promise<string>;
}

export interface ChatMessage {
    role: 'user' | 'assistant' | 'system';
    content: string;
}
