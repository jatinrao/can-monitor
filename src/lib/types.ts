import { CanFrame } from "@/lib/parser";
import { EdgeRecord } from "@/lib/SerialTypes";

export interface PortConnection {
  port: any;
  portId: string;
  nodeName: string;
  reader: any;
  writer: any;
  logs: string[];
  canLogs: CanFrame[];
  buffer: string;
  isHybrid: boolean;
}

export interface NodeConnection {
  portId: string;
  nodeName: string;
  isHybrid: boolean;
  frameCount: number;
}