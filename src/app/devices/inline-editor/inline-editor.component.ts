import {isAndroid, failureMessage} from '../../android';
import {Component, EventEmitter, Input, Output, ChangeDetectionStrategy} from '@angular/core';
import {AppPrivKeyName, Device, NewDevice, NewDeviceAuthentication} from "../../types";
import {
    DeviceEditorComponent,
    OpenSshLocalKeyValue,
    SetupAuthInfoUnion
} from "../../add-device/device-editor/device-editor.component";

@Component({
    selector: 'app-device-inline-editor',
    templateUrl: './inline-editor.component.html',
    imports: [
        DeviceEditorComponent
    ],
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './inline-editor.component.scss'
})
export class InlineEditorComponent {
    readonly android = isAndroid();
    @Input() saving = false;
    busy = false;
    status = '';

    async run(editor: DeviceEditorComponent, test: boolean) {
        if (this.busy || this.saving) return;
        this.busy = true;
        this.status = test ? 'Connecting…' : 'Saving…';
        try {
            if (test) {
                await editor.testConnection();
                this.status = 'Connected successfully.';
            } else {
                this.save.emit(await editor.submit());
                this.status = '';
            }
        } catch (error) {
            this.status = failureMessage(error);
        } finally {
            this.busy = false;
        }
    }

    @Input()
    device!: Device;

    @Output()
    save: EventEmitter<NewDevice> = new EventEmitter();

    @Output()
    remove: EventEmitter<Device> = new EventEmitter();

    @Output()
    closed: EventEmitter<void> = new EventEmitter();

    get deviceAuth(): SetupAuthInfoUnion {
        if (this.device.password) {
            return {type: NewDeviceAuthentication.Password, value: this.device.password};
        } else if (this.device.username === 'prisoner' && this.device.privateKey) {
            return {
                type: NewDeviceAuthentication.DevKey,
                value: this.device.passphrase!
            };
        } else if (this.device.privateKey?.openSsh === AppPrivKeyName) {
            return {
                type: NewDeviceAuthentication.AppKey,
                value: null,
            };
        } else if (this.device.privateKey) {
            return {
                type: NewDeviceAuthentication.LocalKey,
                value: new OpenSshLocalKeyValue(this.device.privateKey.openSsh, this.device.passphrase),
            }
        } else {
            return {type: NewDeviceAuthentication.None, value: null};
        }
    }

    doSave(editor: DeviceEditorComponent) {
        editor.submit().then(dev => this.save.emit(dev));
    }
}
