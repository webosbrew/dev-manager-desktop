import {TestBed} from '@angular/core/testing';
import {By} from '@angular/platform-browser';
import {firstValueFrom, lastValueFrom, Subject} from 'rxjs';
import {vi} from 'vitest';
import {mockBackend, resetBackend} from '../testing/tauri-mock';
import {DeviceManagerService} from './core/services';
import {DeviceEditorComponent} from './add-device/device-editor/device-editor.component';
import {InlineEditorComponent} from './devices/inline-editor/inline-editor.component';
import {FileSessionImpl} from './core/services/file.session';
import {RenewScriptComponent} from './info/renew-script/renew-script.component';
import {DevicesComponent} from './devices/devices.component';
import {FilesComponent} from './files/files.component';
import {FilesTableComponent} from './files/files-table/files-table.component';
import {MessageDialogComponent} from './shared/components/message-dialog/message-dialog.component';
import {ProgressDialogComponent} from './shared/components/progress-dialog/progress-dialog.component';
import {LsMonitorComponent} from './debug/ls-monitor/ls-monitor.component';
import {Device, FileItem} from './types';
import {androidRead} from './android';

describe('Android', () => {
    const tv: Device = {
        name: 'tv', host: 'tv.local', port: 9922, profile: 'ose', username: 'prisoner',
        privateKey: {openSsh: 'id_tv'}, passphrase: 'ABCDEF', default: true,
    };

    beforeEach(() => {
        vi.stubGlobal('__TAURI_OS_PLUGIN_INTERNALS__', {os_type: 'android'});
        mockBackend({
            'device-manager/list': () => [tv],
            'device-manager/app_ssh_pubkey': () => 'ssh-ed25519 test',
        });
    });

    afterEach(() => {
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
        resetBackend();
    });

    it('renames through the visible edit form and returns to the updated list', async () => {
        let saved = tv;
        mockBackend({
            'device-manager/list': () => [saved],
            'device-manager/app_ssh_pubkey': () => 'ssh-ed25519 test',
            'device-manager/add': ({device, originalName}) => {
                expect(originalName).toBe(tv.name);
                saved = {...device, default: true};
                return saved;
            },
        });
        const fixture = TestBed.createComponent(DevicesComponent);
        const root: HTMLElement = fixture.nativeElement;
        await fixture.componentInstance.deviceManager.refresh();
        fixture.detectChanges();
        root.querySelector<HTMLButtonElement>('.list-group-item')!.click();
        fixture.detectChanges();
        const name = root.querySelector<HTMLInputElement>('#deviceName')!;
        name.value = "  55-inch LG / John's TV 📺  ";
        name.dispatchEvent(new Event('input'));
        const save = root.querySelector<HTMLButtonElement>('fieldset .btn-primary')!;
        await vi.waitFor(() => {
            fixture.detectChanges();
            expect(save.disabled).toBe(false);
        });
        save.click();
        await vi.waitFor(() => {
            fixture.detectChanges();
            expect(root.querySelector('.list-group-item')?.textContent).toContain("55-inch LG / John's TV 📺");
        });
        expect(root.querySelector('#deviceName')).toBeNull();
    });

    it('uses the display name for a document picker upload', async () => {
        mockBackend({'local-network/document_name': () => ({name: 'notes.txt'})});
        const put = vi.fn().mockResolvedValue(undefined);
        const session = new FileSessionImpl({} as never, {put} as never, tv);
        const source = 'content://documents/document/42';
        await session.uploadBatch([source], '/tmp', vi.fn(), vi.fn(), vi.fn());
        expect(put).toHaveBeenCalledWith(tv, '/tmp/notes.txt', source, expect.any(Function));
    });

    it('prefills a visible editable SSH password and preserves edits when switching methods', () => {
        const fixture = TestBed.createComponent(DeviceEditorComponent);
        fixture.componentRef.setInput('username', 'root');
        fixture.detectChanges();
        const root: HTMLElement = fixture.nativeElement;
        const password = root.querySelector<HTMLInputElement>('#authValue')!;
        const method = root.querySelector<HTMLSelectElement>('#authMethod')!;
        expect(method.value).toBe('password');
        expect(method.disabled).toBe(false);
        expect(password.type).toBe('text');
        expect(password.value).toBe('alpine');
        password.value = 'custom';
        password.dispatchEvent(new Event('input'));
        for (const type of ['none', 'password']) {
            method.value = type;
            method.dispatchEvent(new Event('change'));
            fixture.detectChanges();
        }
        expect(root.querySelector<HTMLInputElement>('#authValue')!.value).toBe('custom');
    });

    it('keeps the existing visible password when editing a saved TV', () => {
        const fixture = TestBed.createComponent(InlineEditorComponent);
        fixture.componentRef.setInput('device', {...tv, username: 'root', privateKey: undefined, password: 'saved'});
        fixture.detectChanges();
        const field: HTMLInputElement = fixture.nativeElement.querySelector('#authValue');
        expect(field.type).toBe('text');
        expect(field.value).toBe('saved');
    });

    it('saves an offline description edit without fetching a new key', async () => {
        const fixture = TestBed.createComponent(InlineEditorComponent);
        fixture.componentRef.setInput('device', tv);
        fixture.detectChanges();
        const editor: DeviceEditorComponent = fixture.debugElement.query(By.directive(DeviceEditorComponent)).componentInstance;
        await vi.waitFor(() => expect(editor.valid).toBe(true));
        editor.formGroup.controls.description.setValue('Kitchen');
        expect(await editor.submit()).toMatchObject({description: 'Kitchen', privateKey: tv.privateKey});
    });

    it('keeps punctuation in display names out of exported script paths', () => {
        const device = {...tv, name: "55 / John's TV"};
        const component = new RenewScriptComponent({} as never, {} as never, device, {});
        expect(component.scriptName).toBe('55 %2f John%27s TV');
        expect(device.name).toBe("55 / John's TV");
    });

    it('rejects a blank name and checks duplicates after trimming', async () => {
        const fixture = TestBed.createComponent(DeviceEditorComponent);
        fixture.detectChanges();
        const name = fixture.componentInstance.formGroup.controls.name;
        name.setValue('   ');
        expect(name.hasError('required')).toBe(true);
        name.setValue(' tv ');
        await vi.waitFor(() => expect(name.hasError('nameExists')).toBe(true));
    });

    it('rejects a second device with the wizard default name', async () => {
        const fixture = TestBed.createComponent(DeviceEditorComponent);
        fixture.componentRef.setInput('name', 'tv');
        fixture.detectChanges();
        const control = fixture.componentInstance.formGroup.controls.name;
        await vi.waitFor(() => expect(control.hasError('nameExists')).toBe(true));
    });

    it('passes the original name and reloads the renamed default device', async () => {
        const renamed = {...tv, name: 'lounge', host: 'updated.local', new: true as const};
        const save = vi.fn(() => renamed);
        mockBackend({'device-manager/add': save, 'device-manager/list': () => [renamed]});
        const service = TestBed.inject(DeviceManagerService);
        await service.updateDevice(tv.name, renamed);
        expect(save).toHaveBeenCalledWith({device: renamed, originalName: 'tv'});
        expect(await firstValueFrom(service.selected$)).toEqual(renamed);
    });

    it('opens folders on tap and toggles multiple selections', () => {
        const table = new FilesTableComponent();
        const folder = {filename: 'one', type: 'd'} as FileItem;
        const file = {filename: 'two', type: '-'} as FileItem;
        const opened = vi.fn();
        table.opened.subscribe(opened);
        table.tap(folder);
        table.select(folder, new Event('contextmenu'));
        table.tap(file);
        expect(opened).toHaveBeenCalledOnce();
        expect(table.selectedItems).toEqual([folder, file]);
    });

    it('shows a directory error instead of leaving the loading state active', async () => {
        const files = new FilesComponent({} as never, {} as never);
        const error = Error('Offline');
        files.session = {ls: () => Promise.reject(error)} as never;
        expect((await lastValueFrom(files.ls('/home'))).error).toBe(error);
    });

    it('stops retrying a failed deletion after the first success', async () => {
        const files = new FilesComponent({} as never, {} as never);
        const rm = vi.fn().mockRejectedValueOnce(Error()).mockResolvedValueOnce(undefined).mockRejectedValue(Error());
        files.device = tv;
        files.history = {current: '/tmp'} as never;
        files.session = {rm} as never;
        vi.spyOn(files, 'cd').mockResolvedValue();
        vi.spyOn(ProgressDialogComponent, 'open').mockReturnValue({dismiss: vi.fn()} as never);
        vi.spyOn(MessageDialogComponent, 'open')
            .mockReturnValueOnce({result: Promise.resolve(true)} as never)
            .mockReturnValueOnce({result: Promise.resolve(true)} as never)
            .mockReturnValue({result: Promise.resolve(false)} as never);
        await files.removeFiles([{filename: 'test'} as FileItem]);
        expect(rm).toHaveBeenCalledTimes(2);
    });

    it('stops the current monitor without starting a second process', async () => {
        const write = vi.fn().mockResolvedValue(undefined);
        const popen = vi.fn().mockResolvedValue(Object.assign(new Subject(), {write}));
        const component = new LsMonitorComponent({popen} as never);
        component.device = tv;
        await component.toggleCapture();
        await component.toggleCapture();
        expect(popen).toHaveBeenCalledOnce();
        expect(write).toHaveBeenCalledOnce();
        expect(component.isCapturing).toBe(false);
    });

    it('times out a stalled read', async () => {
        await expect(androidRead(new Promise(() => {}), 5)).rejects.toThrow('timed out');
    });
});
