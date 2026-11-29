/**
 * Preplan Library: DataSyncs named "Preplan Library…" whose attached .geojson
 * files are the preplans. Visibility follows the library mission's TAK groups,
 * so each user only sees the libraries their channels allow.
 */
import { std } from './host.ts';
import { savedMissionTokens } from './app.ts';
import { isPreplanFile, preplanTitle } from './convert.ts';

export const LIBRARY_PREFIX = 'Preplan Library';

export interface Preplan {
    /** Display name: the file name without its extension. */
    name: string;
    filename: string;
    /** TAK Server file hash, used to download it. */
    hash: string;
    size: number;
    submissionTime?: string;
    library: {
        guid: string;
        name: string;
    };
}

export interface PreplanListing {
    preplans: Preplan[];
    /** One message per library mission that was found but could not be read. */
    problems: string[];
}

function isLibrary(name: string): boolean {
    return name.trim().toLowerCase().startsWith(LIBRARY_PREFIX.toLowerCase());
}

interface MissionSummary {
    guid: string;
    name: string;
    passwordProtected?: boolean;
}

interface MissionDetail {
    contents?: Array<{
        timestamp?: string;
        data: { name?: string; hash?: string; size?: number; submissionTime?: string };
    }>;
}

/** All preplan files across every library mission the user can see, sorted by name. */
export async function listPreplans(): Promise<PreplanListing> {
    // Same flags as CloudTAK's own Data Sync list: without passwordProtected,
    // TAK Server leaves password-protected missions out entirely.
    let missions: MissionSummary[];
    try {
        missions = (await std('/api/marti/mission?passwordProtected=true&defaultRole=true') as {
            items: MissionSummary[];
        }).items;
    } catch (err) {
        throw new Error('Could not list missions', { cause: err });
    }

    const libraries = missions.filter((mission) => isLibrary(mission.name));
    const tokens = libraries.length ? await savedMissionTokens() : new Map<string, string>();

    const preplans: Preplan[] = [];
    const problems: string[] = [];
    await Promise.all(libraries.map(async (library) => {
        const token = tokens.get(library.guid);
        let mission: MissionDetail;
        try {
            mission = await std(
                `/api/marti/missions/${encodeURIComponent(library.guid)}?changes=false&logs=false`,
                { headers: token ? { MissionAuthorization: token } : {} },
            ) as MissionDetail;
        } catch (err) {
            const reason = err instanceof Error ? err.message : 'no response';
            problems.push(library.passwordProtected && !token
                ? `"${library.name}" is password protected - subscribe to it once (with its password) to read its preplans`
                : `Could not read "${library.name}": ${reason}`);
            return;
        }

        for (const content of mission.contents ?? []) {
            const filename = content.data.name ?? '';
            if (!content.data.hash || !isPreplanFile(filename)) continue;
            preplans.push({
                name: preplanTitle(filename),
                filename,
                hash: content.data.hash,
                size: content.data.size ?? 0,
                submissionTime: content.data.submissionTime ?? content.timestamp,
                library: { guid: library.guid, name: library.name },
            });
        }
    }));

    preplans.sort((a, b) => a.name.localeCompare(b.name) || a.library.name.localeCompare(b.library.name));
    return { preplans, problems };
}

/** Download a preplan file's GeoJSON. */
export async function fetchPreplan(preplan: Pick<Preplan, 'hash' | 'filename'>): Promise<unknown> {
    const res = await std(
        `/api/marti/api/files/${encodeURIComponent(preplan.hash)}?name=${encodeURIComponent(preplan.filename)}`,
    );

    // std() parses JSON responses itself and hands back the raw Response otherwise
    // (TAK serves uploads as application/octet-stream).
    if (res instanceof Response) {
        const body = await res.text();
        try {
            return JSON.parse(body);
        } catch {
            throw new Error(`"${preplan.filename}" is not valid JSON`);
        }
    }
    return res;
}
