import {isAndroid} from '../../android';
import {
    CommandData,
    CommandSubject,
    escapeSingleQuoteString,
    ExecutionError,
    RemoteCommandService
} from "./remote-command.service";
import {Injectable} from "@angular/core";
import {DeviceLike} from "../../types";
import {ignoreElements, lastValueFrom, noop, Observable, ReplaySubject, Subject, Subscription} from "rxjs";
import {filter, map} from "rxjs/operators";
import {omit} from "lodash-es";
import {isNonNull} from "../../shared/operators";

export declare interface LunaResponse extends Record<string, any> {
    returnValue?: boolean,
    subscribed?: boolean,
}

@Injectable({
    providedIn: 'root'
})
export class RemoteLunaService {
    constructor(private commands: RemoteCommandService) {
    }

    async call<T extends LunaResponse>(device: DeviceLike, uri: string, param: Record<string, unknown> = {}, pub: boolean = true,
                                       falseAsError: boolean = true): Promise<T> {
        const sendCmd = pub ? 'luna-send-pub' : 'luna-send';
        const nonce = self.crypto.randomUUID();
        if (!isAndroid()) console.debug('remote-luna call', nonce, 'send', uri, param);
        return this.commands.exec(device, `${sendCmd} -n 1 ${uri} ${escapeSingleQuoteString(JSON.stringify(param))}`, 'utf-8')
            .catch(e => {
                if (ExecutionError.isCompatible(e) && e.status == 127) {
                    throw new LunaUnsupportedError(`Failed to find command ${sendCmd}. Is this really a webOS device?`);
                }
                throw e;
            })
            .then(out => {
                let typed: T;
                try {
                    typed = JSON.parse(out.trim());
                } catch (e) {
                    if (!isAndroid()) console.warn('remote-luna call', nonce, 'invalid response: ', out);
                    throw new Error(`Bad response ${out}`);
                }
                if (!isAndroid()) console.debug('remote-luna call', nonce, 'response', typed);
                if (typed.returnValue === false) {
                    const errorText: string | undefined = typed['errorText'];
                    if (errorText?.startsWith('Unknown method')) {
                        throw new LunaUnknownMethodError(typed);
                    }
                    if (errorText?.startsWith('Service does not exist')) {
                        throw new LunaServiceNotFoundError(typed);
                    }
                    if (falseAsError) {
                        throw new LunaResponseError(typed);
                    }
                }
                return typed;
            });
    }

    async subscribe<T extends LunaResponse>(device: DeviceLike, uri: string, param: Record<string, unknown> = {},
                                            pub: boolean = true): Promise<LunaSubscription<T>> {
        const sendCmd = pub ? 'luna-send-pub' : 'luna-send';
        const command = `${sendCmd} -i ${uri} ${escapeSingleQuoteString(JSON.stringify(param))}`;
        const nonce = self.crypto.randomUUID();
        try {
            if (!isAndroid()) console.debug('remote-luna subscribe', nonce, 'send', uri, param);
            const subject = await this.commands.popen(device, command, 'utf-8');
            return new LunaSubscription<T>(subject, nonce);
        } catch (e) {
            if (ExecutionError.isCompatible(e) && e.status == 127) {
                throw new LunaUnsupportedError(`Failed to find command ${sendCmd}. Is this really a webOS device?`);
            }
            throw e;
        }
    }
}

// Interrupt delivery and process exit share one best-effort cleanup budget.
const LUNA_CLEANUP_TIMEOUT_MS = 5_000;

export class LunaSubscription<T> {
    private subject: Subject<T>;
    private subscription?: Subscription;
    private stderr = '';
    private disposal?: Promise<void>;

    constructor(private proc: CommandSubject<string>, private nonce: string) {
        this.subject = new ReplaySubject<T>();
        this.subscription = proc.pipe(map((v: CommandData<string>) => {
            if (v.fd === 0) {
                return JSON.parse(v.data.trim());
            } else {
                this.stderr += v.data;
                return null;
            }
        }), filter(isNonNull)).subscribe({
            next: (value: T) => {
                if (!isAndroid()) console.debug('remote-luna subscribe', this.nonce, 'response', value);
                this.subject.next(value);
            },
            error: (err) => {
                if (ExecutionError.isCompatible(err) && err.status == 127) {
                    this.subject.error(new LunaUnsupportedError(`Failed to invoke luna-send command. Is this really a webOS device?`));
                } else {
                    this.subject.error(err);
                }
            },
            complete: () => this.subject.complete(),
        });
    }

    asObservable(): Observable<T> {
        return this.subject.asObservable();
    }

    /** Concurrent/repeated calls share one bounded, best-effort disposal. */
    unsubscribe(): Promise<void> {
        this.disposal ??= Promise.resolve().then(() => this.dispose());
        return this.disposal;
    }

    private async dispose(): Promise<void> {
        this.subscription?.unsubscribe();
        this.subscription = undefined;
        this.subject.complete();
        // Listen before interrupting: the process can close during write().
        const closed = lastValueFrom(this.proc.pipe(ignoreElements())).catch(noop);
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
            await Promise.race([
                closed,
                this.proc.isStopped ? closed : this.proc.write().then(() => closed),
                new Promise<void>(resolve => {
                    timer = setTimeout(resolve, LUNA_CLEANUP_TIMEOUT_MS);
                }),
            ]);
        } catch (error) {
            console.warn('Failed to interrupt Luna subscription', error);
        } finally {
            clearTimeout(timer);
            // CommandSubject.complete also unlistens the backend EventChannel.
            // Do this even if interrupt delivery or process exit never settles.
            if (!this.proc.isStopped) {
                this.proc.complete();
            }
        }
    }

}

export class LunaUnsupportedError extends Error {
    constructor(message: string) {
        super(message);
    }
}

export class LunaResponseError extends Error {
    declare returnValue: false;
    details: string;

    [values: string]: any;

    constructor(payload: Record<string, any>) {
        super(`Luna call returned negative response: ${payload['errorText']}`);
        this.details = payload['errorText'];
        Object.assign(this, omit(payload, 'message', 'reason', 'details'))
    }

    static isCompatible(e: any): e is LunaResponseError {
        return typeof (e.message) === 'string' && e.returnValue === false;
    }

}

export class LunaUnknownMethodError extends LunaResponseError {
    constructor(payload: Record<string, any>) {
        super(payload);
    }
}

export class LunaServiceNotFoundError extends LunaResponseError {
    constructor(payload: Record<string, any>) {
        super(payload);
    }
}
