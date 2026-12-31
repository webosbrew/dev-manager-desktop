import {Component, Host, Input, OnDestroy, OnInit, ChangeDetectionStrategy} from '@angular/core';
import {catchError, Observable, of, shareReplay, Subscription} from 'rxjs';
import {AppsRepoService, RepositoryItem, RepositoryPage} from '../../core/services';
import {AppsComponent} from '../apps.component';
import {RawPackageInfo} from "../../types";

@Component({
    selector: 'app-channel',
    templateUrl: './channel.component.html',
    styleUrls: ['./channel.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class ChannelComponent implements OnInit, OnDestroy {

  page = 1;
  repoPage$?: Observable<RepositoryPage | null>;
  repoError?: Error;
  private loadGeneration = 0;

  searchQuery = '';
  allPackages: RepositoryItem[] | null = null;
  searchError?: Error;
  searchLoading = false;
  private searchGeneration = 0;
  private searchSubscription?: Subscription;

  @Input()
  installed?: Record<string, RawPackageInfo>;

  constructor(
    @Host() public parent: AppsComponent,
    private appsRepo: AppsRepoService) {
  }

  ngOnInit(): void {
    this.loadPage(1);
  }

  ngOnDestroy(): void {
    this.searchSubscription?.unsubscribe();
  }

  get searching(): boolean {
    return this.searchQuery.trim().length > 0;
  }

  get filteredPackages(): RepositoryItem[] {
    if (!this.allPackages) {
      return [];
    }
    const terms = this.searchQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) {
      return [];
    }
    return this.allPackages.filter(item => {
      if (!item.manifest) {
        return false;
      }
      const text = [item.title, item.manifest.appDescription, item.shortDescription, item.id]
          .filter((value): value is string => !!value)
          .join(' ')
          .toLowerCase();
      return terms.every(term => text.includes(term));
    });
  }

  loadPage(page: number): void {
    const generation = ++this.loadGeneration;
    this.page = page;
    this.repoError = undefined;
    this.repoPage$ = this.appsRepo.allApps$(page).pipe(catchError(error => {
      if (generation === this.loadGeneration) {
        this.repoError = error instanceof Error ? error : new Error(String(error));
      }
      return of(null);
    }), shareReplay(1));
  }

  onSearchInput(event: Event): void {
    this.searchQuery = (event.target as HTMLInputElement).value;
    if (!this.searching) {
      this.clearSearchState();
      return;
    }
    if (!this.allPackages && !this.searchLoading) {
      this.loadAllApps();
    }
  }

  clearSearch(): void {
    this.searchQuery = '';
    this.clearSearchState();
  }

  retrySearch(): void {
    this.loadAllApps();
  }

  private clearSearchState(): void {
    this.searchGeneration++;
    this.searchSubscription?.unsubscribe();
    this.searchSubscription = undefined;
    // Keep already-loaded packages cached: clearing and retyping a
    // search must not refetch every repository page again. Only an
    // in-flight load is cancelled above; retrySearch() forces a reload.
    this.searchError = undefined;
    this.searchLoading = false;
  }

  private loadAllApps(): void {
    const generation = ++this.searchGeneration;
    this.searchSubscription?.unsubscribe();
    this.searchError = undefined;
    this.searchLoading = true;
    this.searchSubscription = this.appsRepo.allAppsAcrossPages$().subscribe({
      next: packages => {
        if (generation !== this.searchGeneration) {
          return;
        }
        this.allPackages = packages;
        this.searchLoading = false;
      },
      error: error => {
        if (generation !== this.searchGeneration) {
          return;
        }
        this.searchError = error instanceof Error ? error : new Error(String(error));
        this.searchLoading = false;
      }
    });
  }
}
