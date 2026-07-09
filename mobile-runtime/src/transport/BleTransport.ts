import { BleManager, Device, Characteristic } from 'react-native-ble-plx';
import { WsTransportHandlers } from './ws/WsTransport';

// Base64 polyfills for React Native
const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=';
const btoa = (input: string) => {
  let str = input;
  let output = '';
  for (let block = 0, charCode, i = 0, map = chars;
  str.charAt(i | 0) || (map = '=', i % 1);
  output += map.charAt(63 & block >> 8 - i % 1 * 8)) {
    charCode = str.charCodeAt(i += 3/4);
    block = block << 8 | charCode;
  }
  return output;
};

const atob = (input: string) => {
  let str = input.replace(/=+$/, '');
  let output = '';
  if (str.length % 4 == 1) {
    throw new Error("'atob' failed: The string to be decoded is not correctly encoded.");
  }
  for (let bc = 0, bs = 0, buffer, i = 0;
    buffer = str.charAt(i++);
    ~buffer && (bs = bc % 4 ? bs * 64 + buffer : buffer,
      bc++ % 4) ? output += String.fromCharCode(255 & bs >> (-2 * bc & 6)) : 0
  ) {
    buffer = chars.indexOf(buffer);
  }
  return output;
};

export const SIDEKICK_SERVICE_UUID = '0000aaaa-0000-1000-8000-00805f9b34fb';
export const SIDEKICK_CHAR_RX_UUID = '0000aaab-0000-1000-8000-00805f9b34fb';
export const SIDEKICK_CHAR_TX_UUID = '0000aaac-0000-1000-8000-00805f9b34fb';

export class BleTransport {
  private manager: BleManager;
  private device: Device | null = null;
  private rxSub: any = null;
  private handlers: WsTransportHandlers | null = null;
  private isConnected = false;

  constructor() {
    this.manager = new BleManager();
  }

  // We ignore host/port for BLE, but keep the signature similar for easy swapping
  connect(host: string, port: number, handlers: WsTransportHandlers): void {
    this.disconnect();
    this.handlers = handlers;

    this.manager.startDeviceScan([SIDEKICK_SERVICE_UUID], null, (error, scannedDevice) => {
      if (error) {
        this.handlers?.onError?.(error.message);
        return;
      }
      
      if (scannedDevice) {
        this.manager.stopDeviceScan();
        
        scannedDevice.connect()
          .then(device => {
            return device.discoverAllServicesAndCharacteristics();
          })
          .then(device => {
            this.device = device;
            this.isConnected = true;
            this.handlers?.onOpen?.();

            this.rxSub = device.monitorCharacteristicForService(
              SIDEKICK_SERVICE_UUID,
              SIDEKICK_CHAR_TX_UUID, // Tx on server -> Rx on client
              (err, characteristic) => {
                if (err) {
                  this.handlers?.onError?.(err.message);
                  return;
                }
                if (characteristic?.value) {
                  const decoded = atob(characteristic.value);
                  this.handlers?.onMessage?.(decoded);
                }
              }
            );
          })
          .catch(err => {
            this.handlers?.onError?.(err.message);
          });
      }
    });
  }

  send(payload: unknown): boolean {
    if (!this.isConnected || !this.device) return false;
    try {
      const jsonStr = JSON.stringify(payload);
      const b64 = btoa(jsonStr);
      this.device.writeCharacteristicWithResponseForService(
        SIDEKICK_SERVICE_UUID,
        SIDEKICK_CHAR_RX_UUID, // Rx on server <- Tx on client
        b64
      );
      return true;
    } catch (e) {
      return false;
    }
  }

  disconnect(): void {
    this.manager.stopDeviceScan();
    if (this.rxSub) {
      this.rxSub.remove();
      this.rxSub = null;
    }
    if (this.device) {
      this.device.cancelConnection().catch(() => {});
      this.device = null;
    }
    this.isConnected = false;
    this.handlers?.onClose?.();
  }
}
