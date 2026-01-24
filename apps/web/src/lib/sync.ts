// CRDT-based synchronization using Yjs
// Supports offline editing with automatic conflict resolution

import * as Y from "yjs";
import { IndexeddbPersistence } from "y-indexeddb";
import type { Note, Cluster } from "./notes";

const DOC_NAME = "logosnote-crdt";

// Singleton Yjs document
let ydoc: Y.Doc | null = null;
let persistence: IndexeddbPersistence | null = null;
let notesArray: Y.Array<Note> | null = null;
let clustersArray: Y.Array<Cluster> | null = null;

// Initialize CRDT document
export function initSync(): Y.Doc {
    if (ydoc) return ydoc;

    ydoc = new Y.Doc();

    // Shared types
    notesArray = ydoc.getArray<Note>("notes");
    clustersArray = ydoc.getArray<Cluster>("clusters");

    // Persist to IndexedDB for offline support
    if (typeof window !== "undefined") {
        persistence = new IndexeddbPersistence(DOC_NAME, ydoc);
        persistence.on("synced", () => {
            console.log("[CRDT] Synced with IndexedDB");
        });
    }

    return ydoc;
}

// Get notes from CRDT
export function getCRDTNotes(): Note[] {
    if (!notesArray) initSync();
    return notesArray?.toArray() || [];
}

// Add note to CRDT
export function addCRDTNote(note: Note): void {
    if (!notesArray) initSync();
    notesArray?.unshift([note]);
}

// Update note in CRDT
export function updateCRDTNote(id: string, updates: Partial<Note>): void {
    if (!notesArray) initSync();
    const notes = notesArray?.toArray() || [];
    const index = notes.findIndex((n) => n.id === id);
    if (index !== -1) {
        const updated = { ...notes[index], ...updates };
        notesArray?.delete(index, 1);
        notesArray?.insert(index, [updated]);
    }
}

// Delete note from CRDT
export function deleteCRDTNote(id: string): void {
    if (!notesArray) initSync();
    const notes = notesArray?.toArray() || [];
    const index = notes.findIndex((n) => n.id === id);
    if (index !== -1) {
        notesArray?.delete(index, 1);
    }
}

// Get clusters from CRDT
export function getCRDTClusters(): Cluster[] {
    if (!clustersArray) initSync();
    return clustersArray?.toArray() || [];
}

// Update clusters in CRDT
export function setCRDTClusters(clusters: Cluster[]): void {
    if (!clustersArray) initSync();
    if (clustersArray) {
        // Clear and replace
        while (clustersArray.length > 0) {
            clustersArray.delete(0, 1);
        }
        clustersArray.push(clusters);
    }
}

// Subscribe to changes
export function onCRDTChange(callback: () => void): () => void {
    if (!ydoc) initSync();
    const handler = () => callback();
    notesArray?.observe(handler);
    return () => notesArray?.unobserve(handler);
}

// Get sync status
export function getSyncStatus(): {
    synced: boolean;
    lastSync: Date | null;
} {
    return {
        synced: persistence?.synced ?? false,
        lastSync: persistence?.synced ? new Date() : null,
    };
}

// Export state for backup
export function exportState(): Uint8Array {
    if (!ydoc) initSync();
    return Y.encodeStateAsUpdate(ydoc!);
}

// Import state from backup
export function importState(update: Uint8Array): void {
    if (!ydoc) initSync();
    Y.applyUpdate(ydoc!, update);
}

// Generate sync ID for device
export function getDeviceId(): string {
    if (typeof window === "undefined") return "server";
    let deviceId = localStorage.getItem("logosnote_device_id");
    if (!deviceId) {
        deviceId = crypto.randomUUID();
        localStorage.setItem("logosnote_device_id", deviceId);
    }
    return deviceId;
}
