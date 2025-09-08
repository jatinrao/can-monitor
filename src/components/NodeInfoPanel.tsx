import React from 'react';
import { NodeConnection } from '@/lib/types';

interface NodeInfoPanelProps {
  connections: NodeConnection[];
  selected: string[];
  hybridNodes: Set<string>;
  canChat: boolean;
}

export default function NodeInfoPanel({ 
  connections, 
  selected, 
  hybridNodes, 
  canChat 
}: NodeInfoPanelProps) {
  return (
    <div className="bg-[#0B1220] shadow rounded-lg p-6 border border-[#263146]">
      <h2 className="text-xl font-semibold mb-4 text-[#E6EEF8]">Node Information</h2>
      
      <div className="space-y-4">
        

        {/* Selection Info */}
        <div className="border border-[#263146] rounded-lg p-4 bg-[#071123]">
          <h3 className="font-medium mb-2 text-[#E6EEF8]">Selected Nodes</h3>
          {selected.length === 0 && (
            <p className="text-sm text-[#9CA7B5]">Click nodes in the graph to select</p>
          )}
          {selected.length === 1 && (
            <div>
              <p className="text-sm">
                <span className="font-semibold text-[#06B6D4]">{selected[0]}</span>
                {hybridNodes.has(selected[0]) ? " (Hybrid)" : ""}
              </p>
              <p className="text-xs text-[#9CA7B5] mt-1">Select one more node for comparison</p>
            </div>
          )}
          {selected.length === 2 && (
            <div>
              <div className="flex items-center justify-between text-sm">
                <span className="font-semibold text-[#06B6D4]">
                  {selected[0]} {hybridNodes.has(selected[0]) ? "📡" : ""}
                </span>
                <span className="text-[#9CA7B5]">↔️</span>
                <span className="font-semibold text-[#22C55E]">
                  {selected[1]} {hybridNodes.has(selected[1]) ? "📡" : ""}
                </span>
              </div>
              {canChat && (
                <p className="text-xs text-[#22C55E] mt-2">✅ Chat enabled (both nodes are hybrid)</p>
              )}
              {!canChat && selected.length === 2 && (
                <p className="text-xs text-[#F59E0B] mt-2">⚠️ Chat requires both nodes to be hybrid</p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}