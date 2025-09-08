import { CanFrame } from "./parser";

// lib/SerialTypes.ts
export interface SerialPortInfo {
  usbVendorId?: number;
  usbProductId?: number;
}

export interface SerialPort {
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
  getInfo(): SerialPortInfo;
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
}

export interface PortConnection {
  port: SerialPort;
  portId: string;
  nodeName: string;
  reader: ReadableStreamDefaultReader<Uint8Array> | null;
  writer: WritableStreamDefaultWriter<Uint8Array> | null;
  logs: string[];
  canLogs: CanFrame[];
  buffer: string;
  isHybrid: boolean;
}

export interface EdgeRecord {
  source: string;
  target: string;
  count: number;
}

export interface SerialSendEvent extends CustomEvent {
  detail: {
    portId: string;
    text: string;
  };
}

// Add Web Serial API types
declare global {
  interface Navigator {
    serial: {
      requestPort(): Promise<SerialPort>;
      getPorts(): Promise<SerialPort[]>;
    };
  }
}