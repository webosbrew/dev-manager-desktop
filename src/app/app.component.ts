import {isAndroid, failureMessage} from './android';
import {WizardComponent} from './add-device/wizard/wizard.component';
import {ProgressDialogComponent} from './shared/components/progress-dialog/progress-dialog.component';
import {exit, onBackButtonPress} from '@tauri-apps/api/app';
import {Router} from '@angular/router';
import {Component, inject, NgZone, ChangeDetectionStrategy} from '@angular/core';
import {DeviceManagerService, Release, UpdateService} from './core/services';
import PackageInfo from '../../package.json';
import {SemVer} from 'semver';
import {NgbModal, NgbModalRef} from '@ng-bootstrap/ng-bootstrap';
import {MessageDialogComponent} from './shared/components/message-dialog/message-dialog.component';
import {UpdateDetailsComponent} from './update-details/update-details.component';
import {open} from "@tauri-apps/plugin-shell";
import {noop} from "rxjs";

@Component({
    selector: 'app-root',
    templateUrl: './app.component.html',
    styleUrls: ['./app.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class AppComponent {

  constructor(
    private update: UpdateService,
    private modalService: NgbModal,
    private deviceManager: DeviceManagerService
  ) {
    if (!isAndroid()) update.getRecentRelease().then(async info => {
      let curVer = new SemVer(PackageInfo.version, true);
      const until = update.ignoreUntil;
      if (until && curVer.compare(until) < 0) {
        curVer = new SemVer(until, true);
      }
      const remoteVer = new SemVer(info.tag_name, true);
      if (remoteVer.compare(curVer) > 0) {
        await this.notifyUpdate(info, remoteVer);
      }
    }).catch(noop);
    if (isAndroid()) {
      this.setupAndroid(inject(Router), inject(NgZone));
    } else {
      deviceManager.load();
    }
  }

  private setupAndroid(router: Router, zone: NgZone) {
    document.body.classList.add('android');
    const resize = () => {
      const height = (window.visualViewport?.height ?? innerHeight) + 'px';
      document.body.style.height = height;
      document.body.style.setProperty('--android-height', height);
    };
    resize();
    window.visualViewport?.addEventListener('resize', resize);
    let dialogs: NgbModalRef[] = [];
    this.modalService.activeInstances.subscribe(refs => dialogs = refs);
    void onBackButtonPress(() => zone.run(() => {
      const dialog = dialogs.at(-1);
      if (dialog?.componentInstance instanceof ProgressDialogComponent) return;
      if (dialog?.componentInstance instanceof WizardComponent) {
        const wizard = dialog.componentInstance;
        if (wizard.activateId !== 'mode-select') return wizard.prevStep();
        if (!wizard.cancellable) return void exit(0);
      }
      if (dialog) return dialog.dismiss('Back');
      if (!window.dispatchEvent(new Event('android-back', {cancelable: true}))) return;
      if (router.url.startsWith('/home/apps')) {
        void exit(0);
      } else {
        const more = /^\/home\/(devices|debug)/.test(router.url);
        void router.navigateByUrl(more ? '/home/nav-more' : '/home/apps', {replaceUrl: true});
      }
    }));
    let timer: ReturnType<typeof setTimeout>;
    const refresh = async () => {
      try {
        await this.deviceManager.refresh(true);
      } catch (error) {
        const retry = MessageDialogComponent.open(this.modalService, {
          title: 'Unable to load devices', message: failureMessage(error), positive: 'Retry', negative: 'Cancel'
        });
        if (await retry.result.catch(() => false)) void refresh();
      }
    };
    const resume = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!document.hidden) void refresh();
      }, 500);
    };
    window.addEventListener('online', resume);
    document.addEventListener('visibilitychange', resume);
    (navigator as Navigator & {connection?: EventTarget}).connection?.addEventListener('change', resume);
    void refresh();
  }

  private async notifyUpdate(info: Release, version: SemVer): Promise<void> {
    return MessageDialogComponent.open(this.modalService, {
      title: `Update ${version.version} is available`,
      message: UpdateDetailsComponent,
      negative: 'Next time',
      positive: 'More info',
      alternative: 'Ignore this version',
      messageExtras: {release: info}
    }).result.then((result: boolean | null) => {
      switch (result) {
        case true: {
          open(info.html_url);
          break;
        }
        case false: {
          break;
        }
        case null: {
          this.update.ignoreUntil = version;
          break;
        }
      }
    }).catch(noop);
  }

}
