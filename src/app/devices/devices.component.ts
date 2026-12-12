import {isAndroid, failureMessage} from '../android';
import {Component, HostListener, ViewChild, Inject, Optional, ChangeDetectionStrategy} from '@angular/core';
import {DeviceManagerService} from "../core/services";
import {Observable} from "rxjs";
import {Device, NewDevice} from "../types";
import {AsyncPipe} from "@angular/common";
import {NgbCollapse, NgbModal} from "@ng-bootstrap/ng-bootstrap";
import {AddDeviceModule} from "../add-device/add-device.module";
import {InlineEditorComponent} from "./inline-editor/inline-editor.component";
import {HomeComponent} from "../home/home.component";
import {RemoveConfirmation, RemoveDeviceComponent} from "../remove-device/remove-device.component";

@Component({
    selector: 'app-devices',
    imports: [
        AsyncPipe,
        AddDeviceModule,
        NgbCollapse,
        InlineEditorComponent
    ],
    templateUrl: './devices.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './devices.component.scss'
})
export class DevicesComponent {
    public devices$: Observable<Device[] | null>;

    readonly android = isAndroid();
    error = '';
    saving = false;

    editingDevice: Device | undefined;

    constructor(
        @Optional() @Inject(HomeComponent) public home: HomeComponent,
        public deviceManager: DeviceManagerService,
        private modals: NgbModal,
    ) {
        this.devices$ = deviceManager.devices$;
    }

    @HostListener('window:android-back', ['$event'])
    back(event: Event) {
        if (!this.editingDevice) return;
        event.preventDefault();
        if (!this.saving && !this.inline?.busy) this.editingDevice = undefined;
    }

    @ViewChild(InlineEditorComponent) inline?: InlineEditorComponent;

    async deleteDevice(device: Device) {
        let answer: RemoveConfirmation;
        try {
            let a = await RemoveDeviceComponent.confirm(this.modals, device);
            if (!a) {
                return;
            }
            answer = a;
        } catch (e) {
            return;
        }
        if (!this.android) {
            await this.deviceManager.removeDevice(device.name, answer.deleteSshKey);
            this.editingDevice = undefined;
            return;
        }
        await this.commit(() => this.deviceManager.removeDevice(device.name, answer.deleteSshKey));
    }

    async saveDevice(device: NewDevice) {
        if (this.android && this.editingDevice) {
            const original = this.editingDevice.name;
            return this.commit(() => this.deviceManager.updateDevice(original, device));
        }
        await this.deviceManager.addDevice(device);
        this.editingDevice = undefined;
    }

    private async commit(action: () => Promise<void>) {
        if (this.saving) return;
        this.saving = true;
        this.error = '';
        try {
            await action();
            this.editingDevice = undefined;
        } catch (error) {
            this.error = failureMessage(error);
        } finally {
            this.saving = false;
        }
    }

    addDevice() {
        this.home?.openSetupDevice(true);
    }
}
