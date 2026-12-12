import {isAndroid, failureMessage} from '../../android';
import {Component, Input, OnDestroy, ChangeDetectionStrategy} from '@angular/core';
import {Device} from "../../types";
import {finalize, from, Observable, Subscription} from "rxjs";
import {ExecutionError, RemoteCommandService} from "../../core/services/remote-command.service";
import {map} from "rxjs/operators";
import {trimEnd} from "lodash-es";
import {readTextFileLines, writeTextFile} from '@tauri-apps/plugin-fs'
import {open as showOpenDialog, save} from '@tauri-apps/plugin-dialog'
import {TokenizedSearchParserResult} from "../../shared/directives";

export declare interface MonitorMessage {
    senderUniqueName: string;
    destinationUniqueName: string;
    type: 'call' | 'callCancel' | 'return' | 'signal' | 'error' | string;
    replyToken?: number;
    token?: number;
    transport: 'RX' | 'TX';
    sender: string;
    destination: string;
    methodCategory: string;
    method: string;
    payload?: Record<string, unknown>;
    rawPayload?: string;
}

export declare interface MonitorMessageItem extends MonitorMessage {
    information: string;
}

export declare interface CallEntry {
    name: string;
    sender: string;
    destination: string;
    information: string;
    messages: MonitorMessageItem[];
}

declare interface SearchQuery {
    text?: string[];
    sender?: string[];
    destination?: string[];
    exclude?: Omit<SearchQuery, 'exclude'>;
}

@Component({
    selector: 'app-ls-monitor',
    templateUrl: './ls-monitor.component.html',
    styleUrl: './ls-monitor.component.scss',
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class LsMonitorComponent implements OnDestroy {

    @Input()
    device: Device | null = null;

    messages?: Observable<MonitorMessage>;
    isCapture: boolean = false;
    isCapturing: boolean = false;
    rows: CallEntry[] = [];
    selectedRow?: CallEntry;
    private entriesMap: Record<string, CallEntry> = {};

    readonly android = isAndroid();
    private capture?: Subscription;
    private captured: MonitorMessage[] = [];
    private destroyed = false;
    private generation = 0;
    error = '';

    async toggleCapture() {
        if (!this.android) return this.beginCapture();
        if (this.isCapturing) {
            this.generation++;
            this.capture?.unsubscribe();
            this.isCapturing = false;
            return;
        }
        if (!this.device) return;
        const generation = ++this.generation;
        this.error = '';
        this.isCapturing = true;
        try {
            const proc = await this.cmd.popen(this.device, 'ls-monitor -j', 'utf-8');
            if (this.destroyed || generation !== this.generation) {
                await proc.write();
                return;
            }
            this.isCapture = true;
            this.captured = [];
            this.messages = from(this.captured);
            this.reload(this.messages);
            this.capture = proc.pipe(
                map(line => JSON.parse(line.data) as MonitorMessage),
                finalize(() => {
                    this.isCapturing = false;
                    void proc.write().catch(() => undefined);
                })
            ).subscribe({
                next: message => {
                    this.captured.push(message);
                    this.append(message);
                    if (this.captured.length >= 10000) {
                        this.capture?.unsubscribe();
                        this.error = 'Capture stopped at 10,000 messages. Save to keep them.';
                    }
                },
                error: error => this.error = failureMessage(error)
            });
        } catch (error) {
            if (generation !== this.generation) return;
            this.error = failureMessage(error);
            this.isCapturing = false;
        }
    }

    async exportCapture() {
        if (!this.android) return;
        try {
            const file = await save({defaultPath: 'ls-monitor.jsonl'});
            if (file) await writeTextFile(file, this.captured.map(message => JSON.stringify(message)).join('\n') + '\n');
        } catch (error) {
            this.error = failureMessage(error);
        }
    }

    private unsubscribe?: Subscription;
    private searchQuery: SearchQuery = {};

    constructor(private cmd: RemoteCommandService) {
    }

    ngOnDestroy() {
        this.destroyed = true;
        this.capture?.unsubscribe();
        this.unsubscribe?.unsubscribe();
    }

    queryUpdated(query: TokenizedSearchParserResult) {
        this.searchQuery = query;
        if (!this.android) console.log('ls-monitor search query', query);
        const messages = this.messages;
        if (!messages) {
            return;
        }
        this.reload(messages);
    }

    async beginCapture() {
        const device = this.device;
        if (!device) {
            return;
        }
        const proc = await this.cmd.popen(device, "ls-monitor -j", "utf-8");
        this.isCapture = true;
        this.isCapturing = true;
        this.messages = proc.pipe(
            map(line => JSON.parse(line.data) as MonitorMessage),
            finalize(() => {
                this.isCapturing = false;
                proc.write();
            })
        );
        this.reload(this.messages);
    }

    async openFromFile() {
        const selected = await showOpenDialog({filters: [{name: 'JSON', extensions: ['jsonl']}]})
            .catch(() => null);
        if (!selected) {
            return;
        }
        this.isCapture = false;
        this.messages = from(await readTextFileLines(selected)).pipe(
            map(line => JSON.parse(line) as MonitorMessage)
        );
        this.reload(this.messages);
    }

    private reload(messages: Observable<MonitorMessage>) {
        this.unsubscribe?.unsubscribe();
        this.rows = [];
        this.selectedRow = undefined;
        this.entriesMap = {};
        this.unsubscribe = messages.subscribe({
            next: message => this.append(message),
            error: error => {
                if (this.android) this.error = failureMessage(error);
                if (error instanceof ExecutionError) {
                    console.error('monitor err', error, error.details);
                } else {
                    console.error('monitor err', error);
                }
            },
        });
    }

    private append(message: MonitorMessage) {
        if (message.transport == 'TX') {
            switch (message.type) {
                case 'call': {
                    if (!LsMonitorComponent.messageMatches(message, this.searchQuery)) {
                        return;
                    }
                    const name = LsMonitorComponent.callName(message);
                    const item = {
                        name,
                        sender: message.sender,
                        destination: message.destination,
                        payload: message.payload,
                        information: LsMonitorComponent.messageInformation(message),
                        messages: [{...message, information: LsMonitorComponent.messageInformation(message)}],
                    };
                    this.rows.push(item);
                    this.entriesMap[LsMonitorComponent.messageKey(message)] = item;
                    break;
                }
                case 'return':
                case 'callCancel':
                    const entry = this.entriesMap[LsMonitorComponent.messageKey(message)];
                    if (entry) {
                        entry.messages.push({
                            ...message,
                            information: LsMonitorComponent.messageInformation(message)
                        });
                    }
                    break;
                default:
                    if (!this.android) console.log('monitor', message.type, message.transport, message.sender, '=>', message.destination, message.methodCategory, message.method, message.payload, message);
                    break;
            }
        }
    }

    private static callName(message: MonitorMessage): string {
        return `${message.destination}${trimEnd(message.methodCategory, '/')}/${message.method}`;
    }

    private static shortServiceName(service: string): string {
        return service.replace(/^com\.(webos|palm|lge)(\.service)?/, (_substring, ...args) => {
            return `c.${args[0][0]}${args[1] ? '.s' : ''}`
        });
    }

    private static messageInformation(message: MonitorMessage): string {
        return message.rawPayload || JSON.stringify(message.payload);
    }

    private static messageKey(message: MonitorMessage): string {
        switch (message.type) {
            case 'return':
                return `${message.destinationUniqueName}:${message.senderUniqueName}:${message.replyToken}`;
            case 'callCancel':
                return `${message.senderUniqueName}:${message.destinationUniqueName}:${message.payload!['token']}`;
            default:
                return `${message.senderUniqueName}:${message.destinationUniqueName}:${message.token}`;
        }
    }

    private static messageMatches(message: MonitorMessage, query: SearchQuery): boolean {
        if (query.exclude) {
            if (query.exclude.sender?.includes(message.sender)) {
                return false;
            }
            if (query.exclude.destination?.includes(message.destination)) {
                return false;
            }
        }
        if (query.sender && !query.sender.includes(message.sender)) {
            return false;
        }
        if (query.destination && !query.destination.includes(message.destination)) {
            return false;
        }
        return true;
    }

}
