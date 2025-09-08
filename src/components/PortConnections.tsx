import React from "react";
import { CanFrame } from "@/lib/parser";

interface PortConnectionsProps {
  portId: string;
  nodeName: string;
  isHybrid: boolean;
  logs: string[];
  canLogs: CanFrame[];
  serialInput: string;
  onSerialInputChange: (value: string) => void;
  onSendSerial: () => void;
  onDisconnect: () => void;
  onClearLogs: () => void;
}

export default function PortConnections({
  portId,
  nodeName,
  isHybrid,
  logs,
  canLogs,
  serialInput,
  onSerialInputChange,
  onSendSerial,
  onDisconnect,
  onClearLogs
}: PortConnectionsProps) {
  return (
    <div className="border border-[#263146] rounded-lg bg-[#0B1220] overflow-hidden">
      <div className="p-3 border-b border-[#263146]">
        <div className="flex justify-between items-start">
          <div>
            <h4 className="font-medium text-[#E6EEF8] flex items-center gap-2">
              <div className={`w-2 h-2 rounded-full ${nodeName !== "UNKNOWN" ? 'bg-[#22C55E]' : 'bg-[#EF4444]'}`} />
              {nodeName}
              {isHybrid && (
                <span className="text-xs bg-[#22C55E]/20 text-[#22C55E] px-2 py-0.5 rounded">
                  HYBRID
                </span>
              )}
            </h4>
            <p className="text-xs text-[#9CA7B5] mt-1">Port ID: {portId.substring(0, 16)}...</p>
          </div>
          <button
            onClick={onDisconnect}
            className="text-[#EF4444] hover:bg-[#EF4444]/20 p-1 rounded transition-colors"
            title="Disconnect"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18"/>
              <line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>
      </div>

      {/* Collapsible logs section */}
      <details className="group">
        <summary className="px-3 py-2 cursor-pointer hover:bg-[#15202A] transition-colors text-[#9CA7B5] text-xs">
          Logs ({logs.length} serial, {canLogs.length} CAN)
        </summary>
        
        <div className="border-t border-[#263146]">
          {/* Serial Input */}
          <div className="p-3 border-b border-[#263146]">
            <div className="flex gap-2">
              <input
                type="text"
                value={serialInput}
                onChange={(e) => onSerialInputChange(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && onSendSerial()}
                placeholder="Send command..."
                className="flex-1 px-3 py-1.5 bg-[#071123] border border-[#263146] rounded text-[#E6EEF8] text-sm placeholder-[#9CA7B5] focus:outline-none focus:border-[#06B6D4]"
              />
              <button
                onClick={onSendSerial}
                className="px-3 py-1.5 bg-[#06B6D4] text-[#002A30] rounded text-sm hover:bg-[#0891B2] transition-colors"
              >
                Send
              </button>
              <button
                onClick={onClearLogs}
                className="px-3 py-1.5 bg-[#263146] text-[#9CA7B5] rounded text-sm hover:bg-[#15202A] transition-colors"
              >
                Clear
              </button>
            </div>
          </div>

          {/* Logs */}
          <div className="grid grid-cols-2 divide-x divide-[#263146] max-h-60">
            {/* Serial Logs */}
            <div className="p-2">
              <h5 className="text-xs font-medium text-[#9CA7B5] mb-2">Serial Log</h5>
              <div className="space-y-1 max-h-48 overflow-y-auto text-xs font-mono">
                {logs.slice(-20).map((log, i) => (
                  <div key={i} className="text-[#C7D2E0] break-all">
                    {log}
                  </div>
                ))}
              </div>
            </div>

            {/* CAN Logs */}
            <div className="p-2">
              <h5 className="text-xs font-medium text-[#9CA7B5] mb-2">CAN Log</h5>
              <div className="space-y-1 max-h-48 overflow-y-auto text-xs font-mono">
                {canLogs.slice(-20).map((frame, i) => (
                  <div key={i} className="border-b border-[#263146] pb-1">
                    <div className={`font-semibold ${
                      frame.direction === 'TX' ? 'text-[#22C55E]' : 'text-[#06B6D4]'
                    }`}>
                      {frame.direction} - ID: 0x{frame.id.toString(16).toUpperCase()}
                    </div>
                    {frame.ascii && (
                      <div className="text-[#9CA7B5]">ASCII: {frame.ascii}</div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </details>
    </div>
  );
}