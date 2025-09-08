"use client";

import React, { useEffect, useRef, useState } from "react";
import * as d3 from "d3";
import { EdgeRecord } from "@/lib/SerialTypes";

interface CanGraphProps {
  nodes: string[];
  edges: EdgeRecord[];
  selected: string[];
  onSelect: (node: string) => void;
}

interface NodePosition {
  id: string;
  x: number;
  y: number;
  label: string;
  isHybrid: boolean;
}

interface EdgePosition {
  source: string;
  target: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  active: boolean;
  count: number;
}

export default function CanGraph({ nodes, edges, selected, onSelect }: CanGraphProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [nodePositions, setNodePositions] = useState<NodePosition[]>([]);
  const [edgePositions, setEdgePositions] = useState<EdgePosition[]>([]);
  const [stabilized, setStabilized] = useState(false);
  const simulationRef = useRef<any>(null);

  useEffect(() => {
    if (!nodes.length) return;

    const width = containerRef.current?.clientWidth || 600;
    const height = containerRef.current?.clientHeight || 400;

    // Convert nodes & edges into simulation objects
    const nodeObjects = nodes.map((n, idx) => ({
      id: n,
      label: n.split("@")[0],
      isHybrid: n.includes("HYBRID"),
      x: width / 2 + Math.cos(idx * 2 * Math.PI / nodes.length) * 150,
      y: height / 2 + Math.sin(idx * 2 * Math.PI / nodes.length) * 150,
    }));

    const linkObjects = edges.map((e) => ({
      source: e.source,
      target: e.target,
      active: true,
      count: e.count || 0,
    }));

    // Create simulation
    const simulation = d3
      .forceSimulation(nodeObjects)
      .force(
        "link",
        d3.forceLink(linkObjects)
          .id((d: any) => d.id)
          .distance(200)
          .strength(1)
      )
      .force("charge", d3.forceManyBody().strength(-500))
      .force("center", d3.forceCenter(width / 2, height / 2))
      .force("collision", d3.forceCollide().radius(80))
      .alphaDecay(0.02); // Slower cooling for better stabilization

    simulationRef.current = simulation;

    let tickCount = 0;
    simulation.on("tick", () => {
      tickCount++;
      
      setNodePositions(nodeObjects.map(n => ({
        id: n.id,
        x: n.x || 0,
        y: n.y || 0,
        label: n.label,
        isHybrid: n.isHybrid,
      })));

      const edgeData: EdgePosition[] = [];
      linkObjects.forEach((link: any) => {
        if (link.source.x && link.target.x) {
          const edge = edges.find(e => 
            (e.source === link.source.id && e.target === link.target.id) ||
            (e.source === link.target.id && e.target === link.source.id)
          );
          
          edgeData.push({
            source: link.source.id,
            target: link.target.id,
            x1: link.source.x,
            y1: link.source.y,
            x2: link.target.x,
            y2: link.target.y,
            active: link.active,
            count: edge?.count || 0,
          });
        }
      });
      setEdgePositions(edgeData);

      // Stop simulation after stabilization
      if (tickCount > 300 || simulation.alpha() < 0.001) {
        simulation.stop();
        setStabilized(true);
      }
    });

    return () => {
      simulation.stop();
    };
  }, [nodes, edges]);

  const handleNodeDrag = (nodeId: string, e: React.MouseEvent) => {
    e.preventDefault();
    const node = simulationRef.current?.nodes().find((n: any) => n.id === nodeId);
    if (!node) return;

    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;

    const startX = e.clientX - rect.left;
    const startY = e.clientY - rect.top;
    const startNodeX = node.x;
    const startNodeY = node.y;

    const handleMouseMove = (e: MouseEvent) => {
      const dx = e.clientX - rect.left - startX;
      const dy = e.clientY - rect.top - startY;
      
      if (simulationRef.current) {
        if (stabilized) {
          simulationRef.current.alpha(0.1).restart();
        }
        node.fx = startNodeX + dx;
        node.fy = startNodeY + dy;
      }
    };

    const handleMouseUp = () => {
      if (simulationRef.current && stabilized) {
        simulationRef.current.stop();
      }
      node.fx = null;
      node.fy = null;
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };

    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);
  };

  const getNodeIcon = (label: string) => {
    if (label.includes("HYBRID")) {
      return (
        <img className="bg-white h-5 w-auto" src={"/primary_logo.png"} alt="logo"/>
      );
    }
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
        <line x1="9" y1="9" x2="15" y2="15"/>
        <line x1="15" y1="9" x2="9" y2="15"/>
      </svg>
    );
  };

  return (
    <div 
      ref={containerRef}
      className="relative w-full h-full min-h-[400px]"
    >
      {/* Grid background */}
      <div 
        className="absolute inset-0 opacity-50"
        style={{
          background: `repeating-linear-gradient(90deg, #0B1220, #0B1220 1px, transparent 1px, transparent 24px),
                       repeating-linear-gradient(0deg, #0B1220, #0B1220 1px, transparent 1px, transparent 24px)`
        }}
      />

      {/* Edges/Links */}
      {edgePositions.map((edge, idx) => {
        const dx = edge.x2 - edge.x1;
        const dy = edge.y2 - edge.y1;
        const length = Math.sqrt(dx * dx + dy * dy);
        const angle = Math.atan2(dy, dx) * (180 / Math.PI);
        const isActive = edges.some(e => 
          (e.source === edge.source && e.target === edge.target) ||
          (e.source === edge.target && e.target === edge.source)
        );
        const isTransmitting = edge.count > 0;

        return (
          <div
            key={`${edge.source}-${edge.target}-${idx}`}
            className="absolute"
            style={{
              left: `${edge.x1}px`,
              top: `${edge.y1}px`,
              width: `${length}px`,
              height: '2px',
              transform: `rotate(${angle}deg)`,
              transformOrigin: 'left center',
            }}
          >
            {/* Base edge line */}
            <div 
              className={`absolute inset-0 ${
                isActive ? 'bg-[#16A34A]' : 'bg-[#EF4444]'
              }`}
              style={{ opacity: 0.6 }}
            />
            
            {/* Transmission animation */}
            {isTransmitting && isActive && (
              <div 
                className="absolute inset-0 overflow-hidden"
              >
                <div 
                  className="absolute h-full bg-gradient-to-r from-transparent via-[#22C55E] to-transparent"
                  style={{
                    width: '40px',
                    animation: 'wave 2s linear infinite',
                  }}
                />
              </div>
            )}
          </div>
        );
      })}

      {/* Nodes */}
      {nodePositions.map((node) => {
        const isSelected = selected.includes(node.id);
        const isConnected = edges.some(e => 
          e.source === node.id || e.target === node.id
        );
        const hasRecentActivity = edges.some(e => 
          (e.source === node.id || e.target === node.id) && e.count > 0
        );

        return (
          <div
            key={node.id}
            className={`
              absolute flex flex-col items-center gap-1.5 p-2 rounded-xl
              bg-[#15202A] text-[#C7D2E0] border border-[#263146]
              cursor-pointer transition-all duration-200
              ${isSelected ? 'shadow-[0_0_0_3px_#06B6D4]' : ''}
              ${hasRecentActivity && isConnected ? 'pulse' : ''}
              ${!isConnected ? 'pulse-red' : ''}
            `}
            style={{
              left: `${node.x - 40}px`,
              top: `${node.y - 40}px`,
            }}
            onMouseDown={(e) => handleNodeDrag(node.id, e)}
            onClick={() => onSelect(node.id)}
          >
            <div 
              className={`
                w-11 h-11 rounded-full bg-[#0B1220] 
                flex items-center justify-center border border-[#263146]
                ${isConnected ? 'outline outline-3 outline-[#16A34A]' : 'outline outline-3 outline-[#EF4444]'}
              `}
            >
              {getNodeIcon(node.label)}
            </div>
            <div className="text-xs font-medium">{node.label}</div>
            <div className="text-[10px] text-[#9CA7B5]">
              ID {node.id.split('@')[1]?.substring(0, 8) || '0x001'}
            </div>
          </div>
        );
      })}

      {/* Animation styles */}
      <style jsx>{`
        @keyframes wave {
          0% {
            transform: translateX(-40px);
          }
          100% {
            transform: translateX(100%);
          }
        }

        .pulse::after {
          content: "";
          position: absolute;
          inset: -6px;
          border-radius: 24px;
          border: 2px solid #16A34A;
          opacity: 0;
          animation: pulse 2s ease-out infinite;
        }
        
        .pulse-red::after {
          content: "";
          position: absolute;
          inset: -6px;
          border-radius: 24px;
          border: 2px solid #EF4444;
          opacity: 0;
          animation: pulse 2s ease-out infinite;
        }
        
        @keyframes pulse {
          0% {
            opacity: 0.6;
            transform: scale(0.9);
          }
          70% {
            opacity: 0;
            transform: scale(1.2);
          }
          100% {
            opacity: 0;
            transform: scale(1.3);
          }
        }
      `}</style>
    </div>
  );
}