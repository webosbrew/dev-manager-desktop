import {Injectable} from '@angular/core';
import {RepositoryItem} from './apps-repo.service';
import {DeviceInfo} from "./device-manager.service";
import {satisfies} from "semver/preload";

export interface VersionRequirement {
    /** Minimum webOS version (e.g., "5.0.0") */
    min?: string;
    /** Maximum webOS version (e.g., "5.1.0") */
    max?: string;
    /** Exact required version */
    exact?: string;
    /** Exclude specific versions */
    exclude?: string[];
}

@Injectable({
    providedIn: 'root'
})
export class AppVersionFilterService {
    /**
     * Check if an app is compatible with the device's webOS version
     */
    isCompatible(app: RepositoryItem, deviceInfo: DeviceInfo, requirement?: VersionRequirement): boolean {
        const osVersion = deviceInfo.osVersion;
        if (!osVersion) {
            return true; // Can't determine compatibility
        }

        // Check requirements from PackageRequirements first (on RepositoryItem, not PackageManifest)
        const requirements = app.requirements?.webosRelease;
        if (requirements) {
            if (!this.satisfies(osVersion, requirements)) {
                return false;
            }
        }

        // Apply custom version filtering if provided
        if (requirement) {
            if (requirement.exact && osVersion !== requirement.exact) {
                return false;
            }
            if (requirement.min && !this.gte(osVersion, requirement.min)) {
                return false;
            }
            if (requirement.max && !this.lte(osVersion, requirement.max)) {
                return false;
            }
            if (requirement.exclude?.some(excluded => this.eq(osVersion, excluded))) {
                return false;
            }
        }

        return true;
    }

    /**
     * Parse and validate webOS version string
     */
    private parseVersion(version: string): [major: string, minor: string, patch: string, prerelease: string] | null {
        // Handle webOS version format (e.g., "5.0.0-123")
        const match = version.match(/^(\d+)\.(\d+)\.(\d+)(?:-(.+))?$/);
        if (match) {
            return [match[1], match[2], match[3], match[4] || ''];
        }
        return null;
    }

    /**
     * Compare two webOS versions (supports prerelease/build metadata)
     */
    private compareVersions(v1: string, v2: string): -1 | 0 | 1 {
        const parsed1 = this.parseVersion(v1);
        const parsed2 = this.parseVersion(v2);
        if (!parsed1 || !parsed2) {
            return 0;
        }
        const [maj1, min1, pat1, pre1] = parsed1;
        const [maj2, min2, pat2, pre2] = parsed2;

        // Compare major, minor, patch
        for (const [a, b] of [[maj1, maj2], [min1, min2], [pat1, pat2]]) {
            if (a !== b) {
                return a.localeCompare(b, undefined, {numeric: true}) as -1 | 0 | 1;
            }
        }

        // Compare prerelease identifiers
        if (pre1 !== pre2) {
            if (!pre1) return 1; // v1 is stable, v2 is prerelease
            if (!pre2) return -1; // v2 is stable, v1 is prerelease
            return pre1.localeCompare(pre2, undefined, {numeric: true}) as -1 | 0 | 1;
        }

        return 0;
    }

    /**
     * Version comparison helpers */
    private eq(v1: string, v2: string): boolean {
        return this.compareVersions(v1, v2) === 0;
    }

    private gte(v1: string, v2: string): boolean {
        return this.compareVersions(v1, v2) >= 0;
    }

    private lte(v1: string, v2: string): boolean {
        return this.compareVersions(v1, v2) <= 0;
    }

    /**
     * Check if version satisfies a requirement string (e.g., ">=5.0.0", "5.0.x", ">5.0.0")
     */
    private satisfies(version: string, requirement: string): boolean {
        try {
            return satisfies(version, requirement, true);
        } catch {
            // Fallback to simple comparison if semver parsing fails
            return this.gte(version, requirement);
        }
    }
}