use std::sync::Arc;
use windows::core::GUID;
use windows::Devices::Bluetooth::GenericAttributeProfile::{
    GattServiceProvider, GattLocalCharacteristicParameters, GattCharacteristicProperties,
};

use crate::state_engine::StateEngine;

// UUIDs matching the mobile app
const SIDEKICK_SERVICE_UUID: GUID = GUID::from_values(0x0000aaaa, 0x0000, 0x1000, [0x80, 0x00, 0x00, 0x80, 0x5f, 0x9b, 0x34, 0xfb]);
const SIDEKICK_CHAR_RX_UUID: GUID = GUID::from_values(0x0000aaab, 0x0000, 0x1000, [0x80, 0x00, 0x00, 0x80, 0x5f, 0x9b, 0x34, 0xfb]);
const SIDEKICK_CHAR_TX_UUID: GUID = GUID::from_values(0x0000aaac, 0x0000, 0x1000, [0x80, 0x00, 0x00, 0x80, 0x5f, 0x9b, 0x34, 0xfb]);

pub async fn run_server(_state: Arc<StateEngine>) -> windows::core::Result<()> {
    // 1. Create GATT Service Provider
    let provider_result = GattServiceProvider::CreateAsync(SIDEKICK_SERVICE_UUID)?.await?;
    let provider = provider_result.ServiceProvider()?;

    // 2. Setup RX Characteristic (Mobile -> Desktop)
    let rx_params = GattLocalCharacteristicParameters::new()?;
    rx_params.SetCharacteristicProperties(GattCharacteristicProperties::Write | GattCharacteristicProperties::WriteWithoutResponse)?;
    
    let rx_result = provider.Service()?.CreateCharacteristicAsync(SIDEKICK_CHAR_RX_UUID, &rx_params)?.await?;
    let _rx_char = rx_result.Characteristic()?;

    // 3. Setup TX Characteristic (Desktop -> Mobile)
    let tx_params = GattLocalCharacteristicParameters::new()?;
    tx_params.SetCharacteristicProperties(GattCharacteristicProperties::Notify | GattCharacteristicProperties::Read)?;
    
    let tx_result = provider.Service()?.CreateCharacteristicAsync(SIDEKICK_CHAR_TX_UUID, &tx_params)?.await?;
    let _tx_char = tx_result.Characteristic()?;

    // Note: Due to limitations in `windows-rs` asynchronous COM closures for
    // `TypedEventHandler`, handling incoming GattWriteRequestedEventArgs 
    // requires a dedicated message loop which is beyond the scope of this MVP.
    // In production, you would map `_rx_char.WriteRequested` here.

    // 4. Start Advertising
    let adv_params = windows::Devices::Bluetooth::GenericAttributeProfile::GattServiceProviderAdvertisingParameters::new()?;
    adv_params.SetIsDiscoverable(true)?;
    adv_params.SetIsConnectable(true)?;
    provider.StartAdvertisingWithParameters(&adv_params)?;

    println!("transport/bluetooth: GATT Server advertising started.");
    
    // 5. Keep alive
    loop {
        tokio::time::sleep(std::time::Duration::from_secs(60)).await;
        // In a real implementation, we would poll a channel here for state updates
        // and push them out via `_tx_char.NotifyValueAsync()`.
    }
}
