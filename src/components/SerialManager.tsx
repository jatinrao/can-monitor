// components/SerialManager.tsx
"use client";
import React, { useState, useEffect, useRef, useCallback } from "react";
import { CanFrame, parseCanFrame, parseNodeInfo } from "@/lib/parser";
import PortConnections from "./PortConnections";
import { EdgeRecord, PortConnection, SerialPort, SerialSendEvent } from "@/lib/SerialTypes";

interface SerialManagerProps {
  onFrame: (frame: CanFrame, portId: string) => void;
  onNodesUpdate: (nodes: string[],portId:string) => void;
  onEdgesUpdate: (edges: EdgeRecord[]) => void;
  onConnectionsUpdate: (connections: Map<string, PortConnection>) => void;
  
}

export default function SerialManager({ 
  onFrame, 
  onNodesUpdate, 
  onEdgesUpdate,
  onConnectionsUpdate 
}: SerialManagerProps) {
  const [availablePorts, setAvailablePorts] = useState<SerialPort[]>([]);
  const [connections, setConnections] = useState<Map<string, PortConnection>>(new Map());
  const [serialInput, setSerialInput] = useState<Record<string, string>>({});
  
  const decoder = new TextDecoder();
  const connectionsRef = useRef<Map<string, PortConnection>>(new Map());

  // Update ref when connections change
    useEffect(() => {
    connectionsRef.current = connections;
    onConnectionsUpdate(connections);
  }, [connections, onConnectionsUpdate]);

  // Check for Web Serial API support
  useEffect(() => {
    if (!("serial" in navigator)) {
      console.error("Web Serial API not supported in this browser!");
    }
    refreshPorts();
  }, []);

  // Listen for custom send events
  useEffect(() => {
    const handleSend = async (event: Event) => {
      const customEvent = event as SerialSendEvent;
      const { portId, text } = customEvent.detail;
      
      const connection = connectionsRef.current.get(portId);
      if (connection?.writer) {
        try {
          const encoder = new TextEncoder();
          await connection.writer.write(encoder.encode(text + "\n"));
          addLog(portId, `Sent: ${text}`);
        } catch (err) {
          addLog(portId, `Send error: ${err}`);
        }
      }
    };

    window.addEventListener("serial-send", handleSend);
    return () => window.removeEventListener("serial-send", handleSend);
  }, []);

  const addLog = useCallback((portId: string, message: string) => {
    setConnections(prev => {
      const newMap = new Map(prev);
      const conn = newMap.get(portId);
      if (conn) {
        const timestamp = new Date().toLocaleTimeString();
        const newLog = `[${timestamp}] ${message}`;
        const updatedConn = {
          ...conn,
          logs: [...conn.logs, newLog].slice(-100)
        };
        newMap.set(portId, updatedConn);
      }
      return newMap;
    });
  }, []);

  const addCanLog = useCallback((portId: string, frame: CanFrame) => {
    setConnections(prev => {
      const newMap = new Map(prev);
      const conn = newMap.get(portId);
      if (conn) {
        const updatedConn = {
          ...conn,
          canLogs: [...conn.canLogs, frame].slice(-100)
        };
        newMap.set(portId, updatedConn);
      }
      return newMap;
    });
  }, []);

  const refreshPorts = async () => {
    try {
      const ports = await navigator.serial.getPorts();
      setAvailablePorts(ports);
    } catch (err) {
      console.error(`Error getting ports: ${err}`);
    }
  };

  const requestAndConnectPort = async () => {
    try {
      const port = await navigator.serial.requestPort();
      
      const isAlreadyConnected = Array.from(connections.values()).some(
        conn => conn.port === port
      );
      
      if (isAlreadyConnected) {
        alert('This port is already connected!');
        return;
      }
      
      await connectPort(port);
      await refreshPorts();
    } catch (err: any) {
      if (err.name === 'NotFoundError') {
        console.log('Port selection cancelled');
      } else {
        console.error(`Error requesting port: ${err}`);
      }
    }
  };

  const connectPort = async (port: SerialPort) => {
    const portId = `port_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    try {
      if (!port.readable || !port.writable) {
        await port.open({ baudRate: 115200 });
      }
      
      const writer = port.writable?.getWriter() || null;
      
      const connection: PortConnection = {
        port,
        portId,
        nodeName: "UNKNOWN",
        reader: null,
        writer,
        logs: [`Connected at 115200 baud`],
        canLogs: [],
        buffer: "",
        isHybrid: false
      };

      setConnections(prev => {
        const newMap = new Map(prev);
        newMap.set(portId, connection);
        return newMap;
      });
      
      // Notify parent after state update
      setTimeout(() => {
        onConnectionsUpdate(new Map(connections).set(portId, connection));
      }, 0);
      
      // Start reading
      readLoop(portId, port);
    } catch (err: any) {
      handleConnectionError(err);
    }
  };

  const handleConnectionError = (err: any) => {
    if (err.name === 'InvalidStateError') {
      alert('Port is already open in another application. Please close it first.');
    } else if (err.name === 'NetworkError') {
      alert('Failed to open serial port. Make sure the device is connected and not in use by another application.');
    } else {
      alert(`Connection error: ${err.message || err}`);
    }
    console.error(`Connection error:`, err);
  };


const processLine = useCallback((portId: string, line: string) => {
  // Add to serial log
  const timestamp = new Date().toLocaleTimeString();
  const logEntry = `[${timestamp}] ${line}`;
  
  setConnections(prev => {
    const newMap = new Map(prev);
    const conn = newMap.get(portId);
    if (conn) {
      newMap.set(portId, {
        ...conn,
        logs: [...conn.logs, logEntry].slice(-100)
      });
    }
    return newMap;
  });

  // Check for node info
  const nodeInfo = parseNodeInfo(line);
  if (nodeInfo) {
    setConnections(prev => {
      const newMap = new Map(prev);
      const conn = newMap.get(portId);
      if (conn) {
        newMap.set(portId, { 
          ...conn, 
          nodeName: nodeInfo.name, 
          isHybrid: nodeInfo.isHybrid 
        });
      }
      return newMap;
    });
    
    setTimeout(() => onNodesUpdate([nodeInfo.name],portId), 0);
    return;
  }

  // Parse CAN frame
  const frame = parseCanFrame(line);
  if (frame) {
    // Override node name
    const currentConn = connectionsRef.current.get(portId);
    if (currentConn && currentConn.nodeName !== "UNKNOWN") {
      frame.node = currentConn.nodeName;
    }
    
    // Add to CAN logs
    setConnections(prev => {
      const newMap = new Map(prev);
      const conn = newMap.get(portId);
      if (conn) {
        newMap.set(portId, {
          ...conn,
          canLogs: [...conn.canLogs, frame].slice(-100)
        });
      }
      return newMap;
    });
    
    // Notify parent
    setTimeout(() => {
      onFrame(frame, portId);
      if (frame.node && frame.node !== "UNKNOWN" && frame.node !== "SYSTEM" && frame.node !== "USER") {
        onNodesUpdate([frame.node],portId);
      }
    }, 0);
  }
}, [onFrame, onNodesUpdate]);

  const readLoop = async (portId: string, port: SerialPort) => {
    if (!port.readable) return;

    try {
      const reader = port.readable.getReader();
      
      // Update connection with reader
      setConnections(prev => {
        const newMap = new Map(prev);
        const conn = newMap.get(portId);
        if (conn) {
          newMap.set(portId, { ...conn, reader });
        }
        return newMap;
      });

      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        const text = decoder.decode(value, { stream: true });
        buffer += text;
        
        // Process complete lines
        let lines = buffer.split('\n');
        buffer = lines.pop() || "";
        
        for (const line of lines) {
          if (line.trim()) {
            processLine(portId, line.trim());
          }
        }
      }
    } catch (err: any) {
      if (err.name !== 'NetworkError' && err.name !== 'BreakError') {
        addLog(portId, `Read error: ${err}`);
      }
    }
  };

  const disconnectPort = async (portId: string) => {
    const connection = connections.get(portId);
    if (!connection) return;

    try {
      if (connection.reader) {
        await connection.reader.cancel();
      }
      if (connection.writer) {
        await connection.writer.close();
      }
      await connection.port.close();
      
      setConnections(prev => {
        const newMap = new Map(prev);
        newMap.delete(portId);
        return newMap;
      });
      
      // Notify parent after state update
      setTimeout(() => {
        const newConnections = new Map(connections);
        newConnections.delete(portId);
        onConnectionsUpdate(newConnections);
      }, 0);
      
    } catch (err) {
      console.error(`Disconnect error: ${err}`);
    }
  };

  const sendSerial = async (portId: string) => {
    const connection = connections.get(portId);
    const input = serialInput[portId] || "";
    
    if (!connection?.writer || !input.trim()) return;

    try {
      const encoder = new TextEncoder();
      await connection.writer.write(encoder.encode(input + "\n"));
      addLog(portId, `Sent: ${input}`);
      setSerialInput(prev => ({ ...prev, [portId]: "" }));
    } catch (err) {
      addLog(portId, `Send error: ${err}`);
    }
  };

  const clearLogs = (portId: string) => {
    setConnections(prev => {
      const newMap = new Map(prev);
      const conn = newMap.get(portId);
      if (conn) {
        newMap.set(portId, {
          ...conn,
          logs: [],
          canLogs: []
        });
      }
      return newMap;
    });
  };

  const handleSerialInputChange = (portId: string, value: string) => {
    setSerialInput(prev => ({ ...prev, [portId]: value }));
  };

  return (
    <div className="space-y-4">
      {/* Port Control */}
      <div className="border border-[#263146] rounded-lg p-4 bg-[#0B1220] shadow-lg">
        <h3 className="font-semibold mb-3 text-lg text-[#E6EEF8]">Serial Port Control</h3>
        <div className="flex gap-2 flex-wrap mb-4">
          <button 
            onClick={requestAndConnectPort} 
            className="px-4 py-2 bg-[#22C55E] text-[#04260B] rounded-lg hover:bg-[#16A34A] transition-colors font-medium"
          >
            Add New Port
          </button>
          <button 
            onClick={refreshPorts} 
            className="px-4 py-2 bg-[#263146] text-[#C7D2E0] rounded-lg hover:bg-[#15202A] transition-colors font-medium"
          >
            Refresh Ports
          </button>
        </div>
        
        <div className="text-sm text-[#9CA7B5]">
          Connected Ports: {connections.size} | Available Ports: {availablePorts.length}
        </div>
      </div>

     {/* Connected Ports */}
      {Array.from(connections.entries()).map(([portId, connection]) => (
        <PortConnections
          key={portId}
          portId={portId}
          nodeName={connection.nodeName}
          isHybrid={connection.isHybrid}
          logs={connection.logs}
          canLogs={connection.canLogs}
          serialInput={serialInput[portId] || ""}
          onSerialInputChange={(value) => handleSerialInputChange(portId, value)}
          onSendSerial={() => sendSerial(portId)}
          onDisconnect={() => disconnectPort(portId)}
          onClearLogs={() => clearLogs(portId)}
        />
      ))}

      {/* Instructions if no connections */}
      {connections.size === 0 && (
        <div className="border border-[#263146] rounded-lg p-8 bg-[#0B1220] text-center">
          <div className="text-[#9CA7B5]">
            <p className="text-lg mb-2 text-[#C7D2E0]">No serial ports connected</p>
            <p className="text-sm">Click "Add New Port" to connect to a CAN node</p>
          </div>
        </div>
      )}
    </div>
  );
}