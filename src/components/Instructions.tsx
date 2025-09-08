import React from 'react';

export default function Instructions() {
  return (
    <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-sm">
      <h3 className="font-semibold text-blue-900 mb-2">How to Use:</h3>
      <ul className="space-y-1 text-blue-800">
        <li>• Click "Add New Port" to connect multiple Arduino nodes</li>
        <li>• Each connection shows its own Serial and CAN logger</li>
        <li>• Click nodes in the graph to select them (max 2 at a time)</li>
        <li>• When two HYBRID nodes are selected, chat becomes available</li>
        <li>• Use the serial input in each connection to send raw commands</li>
      </ul>
      <div className="mt-3 pt-3 border-t border-blue-200">
        <p className="font-semibold text-blue-900">Arduino Output Format Expected:</p>
        <ul className="mt-1 space-y-0.5 text-blue-800">
          <li>• Mode: <code className="bg-blue-100 px-1">Mode: HYBRID</code></li>
          <li>• TX/RX: <code className="bg-blue-100 px-1">[TX] ID 0x321 DLC 8 Data: 48 65...</code></li>
          <li>• Heartbeat: <code className="bg-blue-100 px-1">[Heartbeat] from Node 0x101</code></li>
        </ul>
      </div>
    </div>
  );
}