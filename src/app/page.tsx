"use client";
import React, { useState, useEffect, useRef, useCallback } from "react";
import SerialManager from "@/components/SerialManager";
import CanGraph from "@/components/CanGraph";
import ChatView from "@/components/ChatView";
import NodeInfoPanel from "@/components/NodeInfoPanel";
import NodeDetails from "@/components/NodeDetails";
import Instructions from "@/components/Instructions";
import { CanFrame } from "@/lib/parser";
import { EdgeRecord } from "@/lib/SerialTypes";
import { PortConnection, NodeConnection } from "@/lib/types";
import Led from "@/components/Led";
import PortConnections from "@/components/PortConnections";

export default function Page() {
  const [framesByNode, setFramesByNode] = useState<Record<string, CanFrame[]>>({});
  const [nodes, setNodes] = useState<string[]>([]);
  const [edges, setEdges] = useState<EdgeRecord[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [portMap, setPortMap] = useState<Record<string, string>>({});
  const [edgeMap, setEdgeMap] = useState<Record<string, EdgeRecord>>({});
  const [connections, setConnections] = useState<Map<string, PortConnection>>(new Map());
  const [hybridNodes, setHybridNodes] = useState<Set<string>>(new Set());
  const [lastPeerSeen, setLastPeerSeen] = useState<Record<string, number>>({});

  const nodesRef = useRef<string[]>([]);
  const edgeMapRef = useRef<Record<string, EdgeRecord>>({});
  const connectionsRef = useRef<Map<string, PortConnection>>(new Map());


  
  useEffect(() => { 
    nodesRef.current = nodes; 
  }, [nodes]);
  
  useEffect(() => {
    edgeMapRef.current = edgeMap;
  }, [edgeMap]);

  useEffect(() => {
    connectionsRef.current = connections;
  }, [connections]);

  const handleFrame = useCallback((f: CanFrame, portId: string) => {
    // Save frames
    setFramesByNode((prev) => {
      const nodeKey = `${f.node}@${portId}`;
      const arr = prev[nodeKey] ? [...prev[nodeKey]] : [];
      arr.push(f);
      if (arr.length > 500) arr.shift();
      return { ...prev, [nodeKey]: arr };
    });

    // Map node to port
    setPortMap((pm) => ({ ...pm, [`${f.node}@${portId}`]: portId }));

     if (f.ascii?.startsWith("Mode:")) {
     console.log("Mode found");
    const mode = f.ascii.split(":")[1].trim(); // e.g. "HYBRID"
    setConnections((prev) => {
      const updated = new Map(prev);
      const conn = updated.get(portId);
      if (conn) {
        updated.set(portId, { ...conn, nodeName: mode, isHybrid: mode === "HYBRID" });
      }
      return updated;
    });
  }
    
    // Handle CAN PEER logs
    if (f.frameType === "CAN_PEER") {
      console.log("=== CAN_PEER FRAME DEBUG ===");
      console.log("Frame:", f);
      console.log("ASCII:", f.ascii);
      console.log("Current nodes:", nodesRef.current);
      
      const parts = f.ascii?.split(":");
      if (parts?.length === 2) {
        const peerId = parts[1].trim();
        console.log("Extracted peer ID:", peerId);
        
        // Since both nodes are named "HYBRID", we need to find the OTHER hybrid node
        // that is not on the same port
        setTimeout(() => {
          const currentNodes = nodesRef.current;
          const sourceNode = `${f.node}@${portId}`;
          console.log("Source node:", sourceNode);
          
          // Find the other HYBRID node (on different port)
          const peerNode = currentNodes.find(n => {
            return n !== sourceNode && n.startsWith('HYBRID@');
          });
          
          console.log("Found peer node:", peerNode);
          
          if (peerNode) {
            const key = `${sourceNode}->${peerNode}`;
            const reverseKey = `${peerNode}->${sourceNode}`;
            
            console.log("Creating/updating edge with key:", key);
            
            // Update edge and timestamp
            setEdgeMap(prev => {
              const updated = { 
                ...prev, 
                [key]: { source: sourceNode, target: peerNode, count: (prev[key]?.count || 0) + 1 } 
              };
              console.log("EdgeMap after update:", updated);
              return updated;
            });
            
            // Update last seen timestamp
            setLastPeerSeen(prev => {
              const now = Date.now();
              console.log(`Updating lastPeerSeen for ${key}: ${now}`);
              return { ...prev, [key]: now };
            });
            
            // Also update reverse edge and its timestamp
            setEdgeMap(prev => ({
              ...prev,
              [reverseKey]: { source: peerNode, target: sourceNode, count: (prev[reverseKey]?.count || 0) + 1 }
            }));
            
            setLastPeerSeen(prev => ({ ...prev, [reverseKey]: Date.now() }));
            
            console.log("Edge creation/update complete");
          } else {
            console.log("No peer node found!");
            console.log("Available nodes:", currentNodes);
          }
        }, 100);
      } else {
        console.log("Invalid CAN_PEER format, parts:", parts);
      }
      console.log("=== END CAN_PEER DEBUG ===");
    }
  }, []);

  // Remove stale edges - check every second
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      
      setEdgeMap((prev) => {
        const updated = { ...prev };
        let hasChanges = false;
        
        for (const key in prev) {
          const lastSeen = lastPeerSeen[key];
          const timeSinceLastSeen = lastSeen ? (now - lastSeen) / 1000 : Infinity;
          
          // Remove edge if no CAN_PEER received for 3 seconds
          if (!lastSeen || timeSinceLastSeen > 3) {
            console.log(`Removing stale edge: ${key} (last seen ${timeSinceLastSeen.toFixed(1)}s ago)`);
            delete updated[key];
            hasChanges = true;
          }
        }
        
        if (hasChanges) {
          console.log("EdgeMap after cleanup:", updated);
        }
        
        return hasChanges ? updated : prev;
      });
      
      // Also clean up lastPeerSeen to prevent memory leak
      setLastPeerSeen((prev) => {
        const updated = { ...prev };
        for (const key in prev) {
          if (!edgeMapRef.current[key]) {
            delete updated[key];
          }
        }
        return updated;
      });
    }, 1000); // Check every second
    
    return () => clearInterval(interval);
  }, [lastPeerSeen]);

  useEffect(() => {
    console.log("=== EDGE UPDATE DEBUG ===");
    console.log("EdgeMap:", edgeMap);
    console.log("Nodes:", nodes);
    
    const edgeArray = Object.values(edgeMap).filter(e => {
      const included = nodes.includes(e.source) && nodes.includes(e.target);
      return included;
    });
    
    console.log("Filtered edges:", edgeArray);
    console.log("=== END EDGE UPDATE DEBUG ===");
    
    setEdges(edgeArray);
  }, [edgeMap, nodes]);

  const handleNodesUpdate = useCallback((ns: string[], portId: string) => {
    setNodes((prev) => {
      const newNodes = ns
        .filter(n => n && n !== "unknown")
        .map(n => `${n}@${portId}`)
        .filter(n => !prev.includes(n));
      
      const updated = newNodes.length > 0 ? [...prev, ...newNodes] : prev;
      if (newNodes.length > 0) {
        console.log('Nodes updated:', updated);
      }
      return updated;
    });
  }, []);

  const handleEdgesUpdate = useCallback((es: EdgeRecord[]) => {
    console.log("handleEdgesUpdate called with:", es);
    es.forEach(e => {
      const key = `${e.source}->${e.target}`;
      setEdgeMap(prev => ({ ...prev, [key]: e }));
    });
  }, []);

  const handleConnectionsUpdate = useCallback((conns: Map<string, PortConnection>) => {
    setConnections(prev => {
      if (prev.size !== conns.size || 
          Array.from(conns.keys()).some(key => !prev.has(key))) {
        return conns;
      }
      return prev;
    });
    
    const hybrids = new Set<string>();
    conns.forEach((conn, portId) => {
      if (conn.isHybrid && conn.nodeName !== "UNKNOWN") {
        hybrids.add(`${conn.nodeName}@${portId}`);
      }
    });
    
    setHybridNodes(prev => {
      if (prev.size !== hybrids.size || 
          Array.from(hybrids).some(h => !prev.has(h))) {
        return hybrids;
      }
      return prev;
    });
  }, []);

  function onSelect(node: string) {
    setSelected((s) => {
      if (s.includes(node)) return s.filter((x) => x !== node);
      if (s.length >= 2) return [node];
      return [...s, node];
    });
  }

  // Get frames for selected nodes
  const leftFrames = selected[0] ? framesByNode[selected[0]] || [] : [];
  const rightFrames = selected[1] ? framesByNode[selected[1]] || [] : [];
  
  // Check if both selected nodes are hybrid
  const canChat = selected.length === 2 && 
                  hybridNodes.has(selected[0]) && 
                  hybridNodes.has(selected[1]);

  async function sendFromLeft(text: string) {
    if (!selected[0]) return;
    const portId = portMap[selected[0]];
    if (!portId) {
      alert(`No port mapped for node ${selected[0]}`);
      return;
    }
    window.dispatchEvent(new CustomEvent("serial-send", { detail: { portId, text } }));
  }

  // Group nodes by connection/port
  const nodesByConnection: NodeConnection[] = Array.from(connections.entries()).map(([portId, conn]) => ({
  portId,
  nodeName: `${conn.nodeName}@${portId}`,
  isHybrid: conn.isHybrid,
  frameCount: framesByNode[`${conn.nodeName}@${portId}`]?.length || 0
}));

  // Debug info for edge status
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      if (Object.keys(lastPeerSeen).length > 0) {
        console.log("=== EDGE STATUS ===");
        Object.entries(lastPeerSeen).forEach(([key, timestamp]) => {
          const age = ((now - timestamp) / 1000).toFixed(1);
          const isStale = (now - timestamp) > 3000;
          console.log(`${key}: ${age}s old ${isStale ? '(STALE)' : '(ACTIVE)'}`);
        });
        console.log("==================");
      }
    }, 2000);
    return () => clearInterval(interval);
  }, [lastPeerSeen]);

  return (
  <div className="flex h-screen bg-[#0F1724] text-[#E6EEF8] text-sm font-['Inter'] overflow-hidden">
    {/* Sidebar - 60% of viewport */}
    <div className="w-[60%] bg-[#071123] text-[#9FB4C8] flex flex-col h-full">
      <div className="p-4 flex items-center gap-2 font-semibold text-base border-b border-[#263146]">
        <img className="bg-white h-7 w-auto" src={"/primary_logo.png"} alt="logo"/>
        CAN Monitor
      </div>
      
      <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4">
        <div>
          <div className="font-medium text-[#9CA7B5] mt-2">Serial Ports</div>
          <div className="mt-2">
            <SerialManager 
              onFrame={handleFrame} 
              onNodesUpdate={handleNodesUpdate} 
              onEdgesUpdate={handleEdgesUpdate}
              onConnectionsUpdate={handleConnectionsUpdate}
            />
          </div>
        </div>

        <div>
          <div className="font-medium text-[#9CA7B5] mt-2">Active Connections ({connections.size})</div>
          <div className="flex flex-col gap-2 mt-2">
            {nodes.map((node,idx) => {
              return (
                <div 
                  key={idx}
                  className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                    selected.includes(node) 
                      ? 'border-[#06B6D4] bg-[#06B6D4]/10' 
                      : 'border-[#263146] bg-[#0B1220] hover:border-[#06B6D4]/50'
                  }`}
                  onClick={() => onSelect(node)}
                >
                  <div className="flex justify-between items-center">
                    <div>
                      <span className="font-medium text-sm text-[#E6EEF8]">
                        {node}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>

    {/* Main Content - 40% of viewport */}
    <div className="w-[40%] flex flex-col h-full">
      {/* Top Bar */}
      <div className="h-16 border-b border-[#263146] flex items-center justify-end px-5 bg-[#0B1220]">
        <div className="flex gap-3 items-center text-[#9CA7B5]">
          <div className="flex items-center gap-2">
            <Led color={"#16A34A"} isOn={nodes.length>0?true:false}/>
            <span className="text-sm">Connected</span> 
          </div>
          <div className="flex items-center gap-2">
            <Led color={"#EF4444"} isOn={nodes.length>0?false:true}/>
            <span className="text-sm">Disconnected</span> 
          </div>
        </div>
      </div>

      {/* Scrollable Main Content */}
      <div className="flex-1 overflow-y-auto p-4">
        <div className="grid grid-cols-[1fr] gap-4">
          {/* Canvas Area */}
          <div className="bg-[#0B1220] border border-[#263146] rounded-3xl relative overflow-hidden min-h-[520px] shadow-[0_8px_20px_rgba(0,0,0,0.05)]">
            <div className="absolute inset-0 opacity-50" style={{
              background: `repeating-linear-gradient(90deg, #0B1220, #0B1220 1px, transparent 1px, transparent 24px),
                           repeating-linear-gradient(0deg, #0B1220, #0B1220 1px, transparent 1px, transparent 24px)`
            }} />
            <CanGraph 
              nodes={nodes} 
              edges={edges} 
              selected={selected} 
              onSelect={onSelect} 
            />
          </div>

          {/* Details Panel */}
          <div className="bg-[#0B1220] border h-fit border-[#263146] rounded-3xl overflow-hidden shadow-[0_8px_20px_rgba(0,0,0,0.05)]">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#263146]">
              <h2 className="font-semibold">CAN Logger</h2>
              {edges.length > 0 && (
                <div className="flex gap-3 items-center text-[#9CA7B5] text-xs">
                  <span className="flex items-center gap-1">
                    <div className="w-2 h-2 rounded-full bg-[#16A34A]" />
                    {edges.length} active links
                  </span>
                </div>
              )}
            </div>

            {selected.length === 1 && (
              <div className="p-4">
                <NodeInfoPanel 
                  connections={nodesByConnection}
                  selected={selected}
                  hybridNodes={hybridNodes}
                  canChat={false}
                />
              </div>
            )}

            {selected.length === 2 && !canChat && (
              <NodeDetails 
                selected={selected}
                framesByNode={framesByNode}
                hybridNodes={hybridNodes}
              />
            )}

            <div className="mt-2 space-y-2"></div>

            {canChat && (
              <div className="p-4">
                <div className="mb-4 p-3 bg-[#22C55E]/10 border border-[#22C55E]/20 rounded-lg">
                  <div className="flex items-center gap-2 text-[#22C55E] text-sm">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>
                    </svg>
                    Chat enabled between hybrid nodes
                  </div>
                </div>
                <ChatView 
                  left={leftFrames} 
                  right={rightFrames} 
                  leftName={selected[0]} 
                  rightName={selected[1]} 
                  onSend={sendFromLeft} 
                />
              </div>
            )}
          </div>
        </div>

        {/* Edge Status Info */}
        <div className="mt-4">
          <div className="bg-[#06B6D4]/10 border border-[#06B6D4]/20 rounded-lg p-3">
            <h3 className="font-semibold text-[#06B6D4] mb-2 text-sm">Edge Status</h3>
            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <strong className="text-[#E6EEF8]">Active Edges:</strong> {edges.length}
                {edges.length > 0 && (
                  <ul className="mt-1 space-y-1">
                    {edges.map((e, i) => (
                      <li key={i} className="flex items-center gap-2">
                        <span className="text-[#9CA7B5]">•</span>
                        <span className="text-[#E6EEF8]">{e.source.split('@')[0]} → {e.target.split('@')[0]}</span>
                        <span className="text-[#16A34A]">●</span>
                        <span className="text-[#9CA7B5]">(count: {e.count})</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="text-[#9CA7B5]">
                <strong className="text-[#E6EEF8]">Edge Timeouts:</strong>
                <ul className="mt-1 space-y-1">
                  <li>• Edges are removed after 3s of inactivity</li>
                  <li>• CAN_PEER frames keep edges alive</li>
                  <li>• Bidirectional edges are maintained</li>
                </ul>
              </div>
            </div>
          </div>
        </div>

        {/* Instructions */}
        <Instructions/>
      </div>
    </div>
  </div>
);
}