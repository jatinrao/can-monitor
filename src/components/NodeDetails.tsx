import React from 'react';
import { CanFrame } from '@/lib/parser';

interface NodeDetailsProps {
  selected: string[];
  framesByNode: Record<string, CanFrame[]>;
  hybridNodes: Set<string>;
}

export default function NodeDetails({ selected, framesByNode, hybridNodes }: NodeDetailsProps) {
 return (
  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
    {selected.map((nodeName, idx) => (
      <div key={nodeName} className="bg-[#0B1220] border border-[#263146] rounded-lg p-6">
        <h3 className="text-lg font-semibold mb-3 flex items-center">
          <span className={idx === 0 ? "text-[#06B6D4]" : "text-[#22C55E]"}>
            {nodeName}
          </span>
          {hybridNodes.has(nodeName) && (
            <span className="ml-2 text-xs bg-[#22C55E]/20 text-[#22C55E] px-2 py-1 rounded">
              HYBRID
            </span>
          )}
        </h3>
        <div className="space-y-2">
          <div className="text-sm text-[#9CA7B5]">
            Total Frames: {framesByNode[nodeName]?.length || 0}
          </div>
          <div className="h-64 overflow-y-auto bg-[#071123] p-3 rounded text-xs font-mono">
            {(framesByNode[nodeName] || []).slice(-20).map((frame, i) => (
              <div key={i} className="border-b border-[#263146] pb-1 mb-1">
                <div className={`font-semibold ${
                  frame.direction === 'TX' ? 'text-[#22C55E]' : 'text-[#06B6D4]'
                }`}>
                  {frame.direction} - ID: 0x{frame.id.toString(16).toUpperCase()}
                </div>
                {frame.ascii && (
                  <div className="text-[#E6EEF8]">ASCII: {frame.ascii}</div>
                )}
                <div className="text-[#9CA7B5]">
                  {new Date(frame.timestamp).toLocaleTimeString()}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    ))}
  </div>
);
}