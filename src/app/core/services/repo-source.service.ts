import {Injectable} from '@angular/core';
import {BehaviorSubject, Observable} from 'rxjs';
import {Device} from '../../types';
import {DeviceManagerService} from './device-manager.service';
import {AppsRepoService, DEFAULT_REPO_URL, NONFREE_REPO_URL} from './apps-repo.service';
import {AppSource, BrewConfig} from '../../types/luna-apis';

export interface RepoSource {
    type: 'default' | 'nonfree' | 'custom';
    url: string;
    name: string;
    enabled: boolean;
    readonly: boolean; // True if it's a system source that shouldn't be removed
}

@Injectable({
    providedIn: 'root'
})
export class RepoSourceService {
    private approvedSources: Map<string, Set<string>> = new Map();
    private sourcesSubject = new BehaviorSubject<RepoSource[]>([]);
    private loadingSubject = new BehaviorSubject<boolean>(false);

    constructor(private deviceManager: DeviceManagerService) {}

    /**
     * Loads repository sources from the device's HBChannel configuration.
     */
    async loadSources(device: Device): Promise<RepoSource[]> {
        this.loadingSubject.next(true);
        try {
            const config = await this.deviceManager.getHbRepoConfig(device);
            const hbConf = await this.deviceManager.getHbChannelConfig(device);

            const sources = AppsRepoService.getAllRepoUrls(config, hbConf);
            const sourceList: RepoSource[] = [];

            for (const url of sources) {
                const isDefault = url === DEFAULT_REPO_URL;
                const isNonfree = url === NONFREE_REPO_URL;

                if (isDefault) {
                    sourceList.push({
                        type: 'default',
                        url,
                        name: 'Homebrew (default)',
                        enabled: true,
                        readonly: true
                    });
                } else if (isNonfree) {
                    sourceList.push({
                        type: 'nonfree',
                        url,
                        name: 'Homebrew (non-free)',
                        enabled: (config?.enableNonfree ?? false) || isDefault,
                        readonly: true
                    });
                } else {
                    sourceList.push({
                        type: 'custom',
                        url,
                        name: url,
                        enabled: true,
                        readonly: false
                    });
                }
            }

            // Always ensure default is included
            if (!sourceList.some(s => s.url === DEFAULT_REPO_URL)) {
                sourceList.unshift({
                    type: 'default',
                    url: DEFAULT_REPO_URL,
                    name: 'Homebrew (default)',
                    enabled: true,
                    readonly: true
                });
            }

            this.sourcesSubject.next(sourceList);
            return sourceList;
        } catch (error) {
            console.warn('Failed to load repo sources:', error);
            // Return default source only
            const defaultSources = [{
                type: 'default' as const,
                url: DEFAULT_REPO_URL,
                name: 'Homebrew (default)',
                enabled: true,
                readonly: true
            }];
            this.sourcesSubject.next(defaultSources);
            return defaultSources;
        } finally {
            this.loadingSubject.next(false);
        }
    }

    /**
     * Returns an observable that emits when sources are loaded or updated.
     */
    sources$(deviceId: string): Observable<RepoSource[]> {
        return this.sourcesSubject.asObservable();
    }

    /**
     * Returns whether the sources are currently loading.
     */
    loading$(): Observable<boolean> {
        return this.loadingSubject.asObservable();
    }

    /**
     * Gets all enabled repository URLs.
     */
    getEnabledUrls(): string[] {
        return this.sourcesSubject.value
            .filter(s => s.enabled)
            .map(s => s.url);
    }

    /**
     * Gets the default repository URL.
     */
    getDefaultUrl(): string {
        return DEFAULT_REPO_URL;
    }

    /**
     * Marks a source as approved for a specific device.
     */
    approveSource(deviceId: string, url: string): void {
        if (!this.approvedSources.has(deviceId)) {
            this.approvedSources.set(deviceId, new Set());
        }
        this.approvedSources.get(deviceId)!.add(url);
    }

    /**
     * Gets approved sources for a device.
     */
    getApprovedSources(deviceId: string): Set<string> {
        return this.approvedSources.get(deviceId) ?? new Set();
    }

    /**
     * Checks if a source has been approved for a device.
     */
    isSourceApproved(deviceId: string, url: string): boolean {
        return this.approvedSources.get(deviceId)?.has(url) ?? false;
    }

    /**
     * Filters sources to only include approved ones plus the default.
     */
    filterApprovedSources(deviceId: string, sources: RepoSource[]): RepoSource[] {
        const approved = this.getApprovedSources(deviceId);
        return sources.filter(s => 
            s.url === DEFAULT_REPO_URL || 
            approved.has(s.url) ||
            s.type === 'default'
        );
    }
}