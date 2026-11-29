/**
 * What this plugin needs from CloudTAK's live state, which the Plugin API does
 * not expose. Bound while the plugin is installed.
 */
import type { PluginAPI } from '../../../../plugin.ts';
import { hostStore, std } from './host.ts';

export interface ActiveMission {
    guid: string;
    meta: { name: string };
    missiontoken?: string;
}

interface MapStore {
    mission?: ActiveMission;
    loadMission(guid: string, opts: { reload: boolean }): Promise<unknown>;
}

interface OverlayPage {
    total: number;
    items: Array<{ mode: string; mode_id?: string | null; token?: string | null }>;
}

const PAGE_SIZE = 100;

let api: PluginAPI | undefined;

export function bindApp(pluginApi: PluginAPI): void {
    api = pluginApi;
}

function mapStore(): MapStore {
    if (!api) throw new Error('Preplans is not bound to CloudTAK');
    return hostStore<MapStore>(api, 'cloudtak');
}

export function activeMission(): ActiveMission | undefined {
    return mapStore().mission;
}

/**
 * Password tokens CloudTAK saved for the missions the user subscribed to,
 * by mission GUID (needed for a password-protected library).
 */
export async function savedMissionTokens(): Promise<Map<string, string>> {
    const tokens = new Map<string, string>();
    try {
        for (let page = 0; ; page++) {
            const res = await std(`/api/profile/overlay?limit=${PAGE_SIZE}&page=${page}`) as OverlayPage;
            for (const item of res.items) {
                if (item.mode === 'mission' && item.mode_id && item.token) tokens.set(item.mode_id, item.token);
            }
            if (res.items.length < PAGE_SIZE) break;
        }
    } catch (err) {
        console.warn('[preplans] could not read saved mission passwords', err);
    }
    return tokens;
}

/** Redraw a mission this client has on its map; others update from TAK Server. */
export async function refreshMission(guid: string): Promise<void> {
    await mapStore().loadMission(guid, { reload: true });
}
