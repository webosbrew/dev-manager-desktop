import {isAndroid, failureMessage} from '../../android';
import {Component, Inject, OnInit, ChangeDetectionStrategy} from '@angular/core';
import {NgbActiveModal} from '@ng-bootstrap/ng-bootstrap';
import {Device} from '../../types';
import {DeviceManagerService, DevModeStatus} from '../../core/services';
import {noop} from 'rxjs';
import {save as showSaveDialog} from '@tauri-apps/plugin-dialog'
import {writeTextFile} from '@tauri-apps/plugin-fs';
import renewScriptTemplate from './renew-script.sh';
import Mustache from 'mustache';

@Component({
    selector: 'app-renew-script',
    templateUrl: './renew-script.component.html',
    styleUrls: ['./renew-script.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class RenewScriptComponent implements OnInit {

    saveError = '';
    public renewScriptContent?: string;

    constructor(
        public modal: NgbActiveModal,
        private deviceManager: DeviceManagerService,
        @Inject('device') public device: Device,
        @Inject('devMode') public devMode: DevModeStatus,
    ) {
    }

    // The exported script puts this identifier inside single quotes and uses
    // it as part of two filenames. Keep the actual device label untouched.
    get scriptName(): string {
        if (!isAndroid()) return this.device.name;
        return this.device.name.replace(/[%'/\\\x00-\x1f:*?"<>|]/g,
            char => '%' + char.charCodeAt(0).toString(16).padStart(2, '0'));
    }

    ngOnInit(): void {
        this.deviceManager.readPrivKey(this.device).then(key => {
            this.renewScriptContent = Mustache.render(renewScriptTemplate, {
                device: {...this.device, name: this.scriptName},
                keyContent: key.trim(),
            }, undefined, {
                escape: (v) => v,
            });
        });
    }

    async copyScript(content: string): Promise<void> {
        await navigator.clipboard.writeText(content);
    }

    saveScript(content: string): void {
        this.saveError = '';
        showSaveDialog({
            defaultPath: `renew-devmode-${this.scriptName}.sh`
        }).then(value => {
            if (!value) {
                return;
            }
            return writeTextFile(value, content);
        }).catch(error => {
            if (isAndroid()) this.saveError = failureMessage(error);
        });
    }
}
