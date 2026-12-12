use std::path::Path;
use std::sync::{Arc, Condvar, Mutex};

use crate::conn_pool::{DeviceConnectionPool, ManagedDeviceConnection};
use crate::device_manager::Device;
use crate::error::Error;
use crate::session_manager::{Proc, SessionManager};

impl SessionManager {
    pub fn reset_android_connections(&self) {
        if cfg!(target_os = "android") {
            self.pools.lock().unwrap().clear();
        }
    }

    pub fn session(&self, device: Device) -> Result<ManagedDeviceConnection, Error> {
        self.pool(device).get()
    }

    pub fn with_session<T, F>(&self, device: Device, action: F) -> Result<T, Error>
    where
        F: Fn(&ManagedDeviceConnection) -> Result<T, Error>,
    {
        let pool = self.pool(device);
        loop {
            let session = pool.get()?;
            return match action(&session) {
                Ok(ret) => {
                    session.mark_last_ok();
                    Ok(ret)
                }
                Err(Error::Disconnected) if !cfg!(target_os = "android") => {
                    continue;
                }
                Err(e) => Err(e),
            };
        }
    }

    pub fn spawn(&self, device: Device, command: &str) -> Proc {
        Proc {
            device,
            command: String::from(command),
            callback: Mutex::default(),
            ready: Arc::new((Mutex::default(), Condvar::new())),
            sender: Mutex::default(),
            interrupted: Mutex::new(false),
        }
    }

    fn pool(&self, device: Device) -> DeviceConnectionPool {
        if device.new {
            return DeviceConnectionPool::new(device, self.ssh_dir.get().map(Path::to_path_buf));
        }
        if let Some(p) = self
            .pools
            .lock()
            .expect("Failed to lock SessionManager::pools")
            .get(&device.name)
        {
            return p.clone();
        }
        let key = device.name.clone();
        let pool = DeviceConnectionPool::new(device, self.ssh_dir.get().map(Path::to_path_buf));
        self.pools
            .lock()
            .expect("Failed to lock SessionManager::pools")
            .insert(key, pool.clone());
        pool
    }
}
