export type JSONPatch = {
    op: 'add' | 'remove' | 'replace' | 'move' | 'copy' | 'test';
    path: string;
    value?: any;
    from?: string;
};

export type CompanionSummary = {
    id: string;
    name: string;
};

export type StateMessage = {
    type: 'full_sync' | 'patch';
    state?: any;
    patches?: JSONPatch[];
    version: number;
    // Which Companions the desktop runtime currently has loaded, and which
    // one this `state`/patches belong to — see
    // desktop-runtime/src-tauri/src/state_engine/mod.rs's `build_message`.
    companions?: CompanionSummary[];
    activeId?: string | null;
};

export class StateStore {
    private state: any = null;
    private version: number = 0;
    private companions: CompanionSummary[] = [];
    private activeId: string | null = null;
    private listeners: Set<() => void> = new Set();

    public getState() {
        return this.state;
    }

    public getCompanions() {
        return this.companions;
    }

    public getActiveId() {
        return this.activeId;
    }

    public subscribe(listener: () => void) {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }

    private notify() {
        this.listeners.forEach(listener => listener());
    }

    public applyMessage(msg: StateMessage) {
        if (msg.companions) {
            this.companions = msg.companions;
        }
        if (msg.activeId !== undefined) {
            this.activeId = msg.activeId;
        }

        if (msg.type === 'full_sync') {
            this.state = msg.state;
            this.version = msg.version;
            this.notify();
        } else if (msg.type === 'patch' && msg.patches) {
            // Apply patches
            let newState = JSON.parse(JSON.stringify(this.state)); // Deep clone for safety
            
            for (const patch of msg.patches) {
                this.applyPatch(newState, patch);
            }
            
            this.state = newState;
            this.version = msg.version;
            this.notify();
        }
    }

    private applyPatch(target: any, patch: JSONPatch) {
        const keys = patch.path.split('/').filter(k => k.length > 0);
        if (keys.length === 0) {
            if (patch.op === 'replace' || patch.op === 'add') {
                Object.assign(target, patch.value);
            }
            return;
        }

        let current = target;
        for (let i = 0; i < keys.length - 1; i++) {
            if (!current[keys[i]]) current[keys[i]] = {};
            current = current[keys[i]];
        }

        const lastKey = keys[keys.length - 1];

        switch (patch.op) {
            case 'add':
            case 'replace':
                current[lastKey] = patch.value;
                break;
            case 'remove':
                if (Array.isArray(current)) {
                    current.splice(parseInt(lastKey, 10), 1);
                } else {
                    delete current[lastKey];
                }
                break;
            // 'move', 'copy', 'test' omitted for MVP simplicity
        }
    }
}
