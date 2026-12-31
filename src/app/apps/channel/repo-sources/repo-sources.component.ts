import {Component, Input, ChangeDetectionStrategy, Output, EventEmitter} from '@angular/core';
import {RepoSource} from '../../core/services/repo-source.service';
import {DEFAULT_REPO_URL, NONFREE_REPO_URL} from '../../../core/services';

@Component({
    selector: 'app-repo-sources',
    templateUrl: './repo-sources.component.html',
    styleUrls: ['./repo-sources.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    standalone: false
})
export class RepoSourcesComponent {

    @Input() sources: RepoSource[] = [];
    @Input() loading = false;
    @Input() selectedUrl: string = DEFAULT_REPO_URL;

    @Output() sourceSelected = new EventEmitter<string>();
    @Output() refreshRequested = new EventEmitter<void>();

    /** Called when user selects a source */
    onSelectSource(source: RepoSource): void {
        if (source.url !== DEFAULT_REPO_URL) {
            this.sourceSelected.emit(source.url);
        } else {
            // Reset to default
            this.sourceSelected.emit(DEFAULT_REPO_URL);
        }
    }

    /** Called to refresh the sources list */
    onRefresh(): void {
        this.refreshRequested.emit();
    }

    /** Check if a URL is the default source */
    isDefaultSource(url: string): boolean {
        return url === DEFAULT_REPO_URL;
    }

    /** Check if a URL is the non-free source */  
    isNonfreeSource(url: string): boolean {
        return url === NONFREE_REPO_URL;
    }

    /** Check if a source is currently selected */
    isSelected(url: string): boolean {
        return url === this.selectedUrl;
    }
}