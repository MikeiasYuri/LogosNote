// Plugin system for LogosNote
// Allows extending functionality with custom plugins

export interface Plugin {
    id: string;
    name: string;
    version: string;
    description: string;
    enabled: boolean;
    // Lifecycle hooks
    onInit?: () => void | Promise<void>;
    onDestroy?: () => void | Promise<void>;
    // Note hooks
    onNoteCreate?: (note: { content: string; title: string | null }) => { content: string; title: string | null } | Promise<{ content: string; title: string | null }>;
    onNoteDelete?: (noteId: string) => void | Promise<void>;
    // UI hooks
    renderNoteExtra?: (noteId: string) => React.ReactNode;
    renderSettingsPanel?: () => React.ReactNode;
    // AI hooks
    transformPrompt?: (prompt: string) => string | Promise<string>;
    processAIResponse?: (response: string) => string | Promise<string>;
}

// Built-in plugins
const builtInPlugins: Plugin[] = [
    {
        id: "markdown-preview",
        name: "Markdown 预览",
        version: "1.0.0",
        description: "实时预览 Markdown 格式",
        enabled: true,
    },
    {
        id: "auto-tag",
        name: "自动标签",
        version: "1.0.0",
        description: "自动从内容中提取标签",
        enabled: false,
        onNoteCreate: async (note) => {
            // Extract hashtags from content
            const tags = note.content.match(/#[\u4e00-\u9fa5\w]+/g) || [];
            return {
                ...note,
                content: note.content,
                title: note.title,
            };
        },
    },
    {
        id: "daily-summary",
        name: "每日总结",
        version: "1.0.0",
        description: "每天自动生成笔记总结",
        enabled: false,
    },
];

// Plugin registry
class PluginManager {
    private plugins: Map<string, Plugin> = new Map();
    private initialized = false;

    async init(): Promise<void> {
        if (this.initialized) return;

        // Load built-in plugins
        for (const plugin of builtInPlugins) {
            this.register(plugin);
        }

        // Load user plugins from localStorage
        this.loadUserPluginSettings();

        // Initialize enabled plugins
        for (const plugin of this.plugins.values()) {
            if (plugin.enabled && plugin.onInit) {
                await plugin.onInit();
            }
        }

        this.initialized = true;
    }

    register(plugin: Plugin): void {
        this.plugins.set(plugin.id, plugin);
    }

    unregister(id: string): void {
        const plugin = this.plugins.get(id);
        if (plugin?.onDestroy) {
            plugin.onDestroy();
        }
        this.plugins.delete(id);
    }

    getPlugin(id: string): Plugin | undefined {
        return this.plugins.get(id);
    }

    getAllPlugins(): Plugin[] {
        return Array.from(this.plugins.values());
    }

    getEnabledPlugins(): Plugin[] {
        return this.getAllPlugins().filter((p) => p.enabled);
    }

    async enablePlugin(id: string): Promise<void> {
        const plugin = this.plugins.get(id);
        if (plugin) {
            plugin.enabled = true;
            if (plugin.onInit) {
                await plugin.onInit();
            }
            this.saveUserPluginSettings();
        }
    }

    async disablePlugin(id: string): Promise<void> {
        const plugin = this.plugins.get(id);
        if (plugin) {
            if (plugin.onDestroy) {
                await plugin.onDestroy();
            }
            plugin.enabled = false;
            this.saveUserPluginSettings();
        }
    }

    // Hook runners
    async runNoteCreateHooks(note: { content: string; title: string | null }): Promise<{ content: string; title: string | null }> {
        let result = note;
        for (const plugin of this.getEnabledPlugins()) {
            if (plugin.onNoteCreate) {
                result = await plugin.onNoteCreate(result);
            }
        }
        return result;
    }

    async runNoteDeleteHooks(noteId: string): Promise<void> {
        for (const plugin of this.getEnabledPlugins()) {
            if (plugin.onNoteDelete) {
                await plugin.onNoteDelete(noteId);
            }
        }
    }

    async runTransformPromptHooks(prompt: string): Promise<string> {
        let result = prompt;
        for (const plugin of this.getEnabledPlugins()) {
            if (plugin.transformPrompt) {
                result = await plugin.transformPrompt(result);
            }
        }
        return result;
    }

    private loadUserPluginSettings(): void {
        if (typeof window === "undefined") return;
        const settings = localStorage.getItem("logosnote_plugin_settings");
        if (settings) {
            try {
                const parsed = JSON.parse(settings) as Record<string, boolean>;
                for (const [id, enabled] of Object.entries(parsed)) {
                    const plugin = this.plugins.get(id);
                    if (plugin) {
                        plugin.enabled = enabled;
                    }
                }
            } catch (e) {
                console.warn("Failed to load plugin settings:", e);
            }
        }
    }

    private saveUserPluginSettings(): void {
        if (typeof window === "undefined") return;
        const settings: Record<string, boolean> = {};
        for (const plugin of this.plugins.values()) {
            settings[plugin.id] = plugin.enabled;
        }
        localStorage.setItem("logosnote_plugin_settings", JSON.stringify(settings));
    }
}

// Global singleton
export const pluginManager = new PluginManager();
