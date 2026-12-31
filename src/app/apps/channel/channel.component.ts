import {Component, Host, Input, OnInit, OnChanges, SimpleChanges, ChangeDetectionStrategy, Output, EventEmitter, ChangeDetectorRef} from '@angular/core';
import {catchError, Observable, of} from 'rxjs';
import {AppsRepoService, RepositoryPage, RepoSource} from '../../core/services';
import {AppsComponent} from '../apps.component';
import {Device} from "../../types";
import {DEFAULT_REPO_URL} from '../../core/services/apps-repo.service';
import {RawPackageInfo} from "../../types";

@Component({
    selector: 'app-channel',
    templateUrl: './channel.component.html',
    styleUrls: ['./channel.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    standalone: false
})
export class ChannelComponent implements OnInit, OnChanges {

    page = 1;
    repoPage$?: Observable<RepositoryPage | null>;
    repoError?: Error;
    pendingPageLoad = 0;

    @Input()
    installed?: Record<string, RawPackageInfo>;

    @Input()
    device?: Device | null;

    @Input()
    repoSources: RepoSource[] = [];

    @Input()
    selectedSourceUrl: string = DEFAULT_REPO_URL;

    @Input()
    loadingSources = false;

    /** Selected source URL - controlled from outside */
    get currentSourceUrl(): string {
        return this.selectedSourceUrl || DEFAULT_REPO_URL;
    }

    @Output() sourceSelected = new EventEmitter<string>();
    @Output() refreshRequested = new EventEmitter<void>();

    constructor(
        @Host() public parent: AppsComponent,
        private appsRepo: AppsRepoService,
        private cd: ChangeDetectorRef) {
    }

    ngOnInit(): void {
        this.loadPageInternal(1);
    }

    ngOnChanges(changes: SimpleChanges): void {
        // Reload when selectedSourceUrl changes
        if (('selectedSourceUrl' in changes) && this.repoPage$) {
            // Schedule page load after view update
            setTimeout(() => {
                this.loadPageInternal(this.page);
            }, 0);
        }
    }

    loadPage(page: number): void {
        this.loadPageInternal(page);
    }

    private loadPageInternal(page: number): void {
        const generation = ++this.pendingPageLoad;
        this.page = page;
        this.repoError = undefined;

        // Determine which repo URL to use (selected source or default)
        const useUrl = this.currentSourceUrl;

        this.repoPage$ = this.appsRepo.allAppsFromSource$(useUrl, page).pipe(
            catchError(error => {
                if (generation === this.pendingPageLoad) {
                    this.repoError = error instanceof Error ? error : new Error(String(error));
                }
                return of(null);
            })
        );
    }

    /** Re-emit sourceSelected event from repo-sources to parent */
    emitSourceSelected(url: string): void {
        this.sourceSelected.emit(url);
    }

    /** Re-emit refreshRequested event from repo-sources to parent */
    emitRefreshRequested(): void {
        this.refreshRequested.emit();
    }
}