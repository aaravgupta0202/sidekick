// WebSocket implementation of the Transport interface (docs/API_SPEC.md §1).
// Satisfies the same connect/send/onMessage/disconnect shape any future
// Transport (USB/Bluetooth/WebRTC) would — the State Engine and Renderer
// never import this file directly, only app/index.tsx wires it in.

export interface WsTransportHandlers {
  onOpen?: () => void;
  onMessage?: (data: string) => void;
  onClose?: () => void;
  onError?: (message: string) => void;
}

export class WsTransport {
  private socket: WebSocket | null = null;

  connect(host: string, port: number, handlers: WsTransportHandlers): void {
    this.disconnect();

    const socket = new WebSocket(`ws://${host}:${port}`);
    this.socket = socket;

    socket.onopen = () => handlers.onOpen?.();
    socket.onmessage = (event) => handlers.onMessage?.(String(event.data));
    socket.onclose = () => handlers.onClose?.();
    socket.onerror = (event) => {
      const message = (event as unknown as { message?: string }).message ?? "WebSocket error";
      handlers.onError?.(message);
    };
  }

  send(payload: unknown): boolean {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.onopen = null;
      this.socket.onmessage = null;
      this.socket.onclose = null;
      this.socket.onerror = null;
      this.socket.close();
      this.socket = null;
    }
  }
}
