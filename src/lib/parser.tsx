export interface CanFrame {
  node: string;
  direction: "TX" | "RX";
  id: number;
  dlc: number;
  data: number[];
  hexBytes: string;
  ascii?: string;
  timestamp: number;
  frameType?: "CAN" | "HEARTBEAT" | "MESSAGE" | "ERROR" | "STAT" | "CAN_PEER";
}

export function parseCanFrame(line: string): CanFrame | null {
  try {
    const parts = line.split('|');

    if (parts.length < 2) return null;

    const type = parts[0];

    switch (type) {
      case 'CAN': {
        if (parts.length < 5) return null;

        const direction = parts[1] as "TX" | "RX";
        const id = parseInt(parts[2], 16);
        const dlc = parseInt(parts[3]);
        const hexBytes = parts[4] || "";
        const ascii = parts[5] || "";
        const data = hexBytes ? hexBytes.split(' ').map(h => parseInt(h, 16)) : [];

        return {
          node: "HYBRID", // will be overridden by port info
          direction,
          id,
          dlc,
          data,
          hexBytes,
          ascii,
          timestamp: Date.now(),
          frameType: "CAN"
        };
      }

      case 'HB': {
        if (parts[1] === 'SENT' && parts.length >= 4) {
          return {
            node: parts[2],
            direction: "TX",
            id: parseInt(parts[3], 16),
            dlc: 1,
            data: [],
            hexBytes: "",
            ascii: "HEARTBEAT",
            timestamp: Date.now(),
            frameType: "HEARTBEAT"
          };
        }
        break;
      }

      case 'CAN_PEER': {
        // Example Arduino log: CAN_PEER|ID:321
        const idPart = parts[1]?.split(':')[1];
        const id = idPart ? parseInt(idPart, 16) : 0;
        return {
          node: "HYBRID", // actual node can be set in handleFrame if needed
          direction: "RX",
          id,
          dlc: 0,
          data: [],
          hexBytes: "",
          ascii: line,
          timestamp: Date.now(),
          frameType: "CAN_PEER"
        };
      }

      case 'ERROR': {
        return {
          node: "SYSTEM",
          direction: "TX",
          id: 0xFFF,
          dlc: 0,
          data: [],
          hexBytes: "",
          ascii: parts.slice(1).join(' '),
          timestamp: Date.now(),
          frameType: "ERROR"
        };
      }

      case 'MSG': {
        if (parts[1] === 'SEND') {
          return {
            node: "USER",
            direction: "TX",
            id: 0x321,
            dlc: 0,
            data: [],
            hexBytes: "",
            ascii: `Sending: ${parts[2]}`,
            timestamp: Date.now(),
            frameType: "MESSAGE"
          };
        }
        break;
      }

      case 'STAT': {
        return {
          node: "SYSTEM",
          direction: "RX",
          id: 0,
          dlc: 0,
          data: [],
          hexBytes: "",
          ascii: `${parts[1]}: ${parts[2]}`,
          timestamp: Date.now(),
          frameType: "STAT"
        };
      }
    }

    return null;
  } catch (err) {
    console.error("Parse error:", err);
    return null;
  }
}

export function parseNodeInfo(line: string): { name: string; isHybrid: boolean } | null {
  if (line.startsWith('NODE|')) {
    const parts = line.split('|');
    if (parts.length >= 3) {
      return {
        name: parts[1],
        isHybrid: parts[2] === 'HYBRID'
      };
    }
  }
  return null;
}
