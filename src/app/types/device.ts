export declare interface Device {
    id?: string;
    name: string;
    host: string;
    port: number;
    username: 'prisoner' | 'root' | string;
    profile: 'ose';
    privateKey?: { openSsh: string };
    passphrase?: string;
    password?: string;
    description?: string;
    default?: boolean;
    indelible?: boolean;
    files?: string;
    // webOS version information for app compatibility filtering
    osVersion?: string; // webOS release version (e.g., "5.0.0")
    modelName?: string; // Device model name
    firmwareVersion?: string; // Device firmware version
}

export enum NewDeviceAuthentication {
    None = 'none',
    Password = 'password',
    LocalKey = 'localKey',
    AppKey = 'appKey',
    DevKey = 'devKey',
}

export const AppPrivKeyName = 'id_devman';

export declare interface NewDeviceBase extends Omit<Device, 'privateKey' | 'passphrase' | 'password'> {
    new: true;
    name: string;
    description?: string;
    host: string;
    port: number;
    username: string;
}

export declare interface NewDeviceWithPassword extends NewDeviceBase {
    password: string;
}

export declare interface NewDeviceWithLocalPrivateKey extends NewDeviceBase {
    privateKey: {
        openSsh: string;
    };
    passphrase?: string;
}

export declare interface NewDeviceWithAppPrivateKey extends NewDeviceBase {
    privateKey: {
        openSsh: typeof AppPrivKeyName;
    };
    passphrase?: string;
}

export declare interface NewDeviceWithDevicePrivateKey extends NewDeviceBase {
    privateKey: {
        openSshData: string;
    };
    passphrase: string;
}

export type NewDevice =
    NewDeviceBase
    | NewDeviceWithPassword
    | NewDeviceWithLocalPrivateKey
    | NewDeviceWithAppPrivateKey
    | NewDeviceWithDevicePrivateKey;

export type DeviceLike = Device | NewDevice;
