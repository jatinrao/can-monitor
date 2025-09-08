import React, { useState } from "react";
import { CanFrame } from "@/lib/parser";

interface ChatViewProps {
  left: CanFrame[];
  right: CanFrame[];
  leftName: string;
  rightName: string;
  onSend: (text: string) => void;
}

interface ChatMessage {
  frame: CanFrame;
  side: 'left' | 'right';
  text: string;
}

export default function ChatView({ left, right, leftName, rightName, onSend }: ChatViewProps) {
  const [input, setInput] = useState("");
  
  // Process messages to extract complete strings
  const processMessages = (frames: CanFrame[], side: 'left' | 'right'): ChatMessage[] => {
    const messages: ChatMessage[] = [];
    let currentMessage = "";
    
    frames.forEach(frame => {
      if (frame.id === 0x321 && frame.ascii) {
        currentMessage += frame.ascii;
        if (frame.ascii.includes('\0') || currentMessage.length > 100) {
          messages.push({
            frame,
            side,
            text: currentMessage.replace(/\0/g, '')
          });
          currentMessage = "";
        }
      }
    });
    
    return messages;
  };

  const leftMessages = processMessages(left, 'left');
  const rightMessages = processMessages(right, 'right');
  
  // Combine and sort messages
  const allMessages = [...leftMessages, ...rightMessages]
    .sort((a, b) => a.frame.timestamp - b.frame.timestamp);

  const handleSend = () => {
    if (input.trim()) {
      onSend(input);
      setInput("");
    }
  };

  return (
    <div className="border border-[#263146] rounded-lg p-4 h-96 flex flex-col bg-[#0B1220]">
      <div className="flex justify-between mb-2 text-sm font-semibold">
        <span className="text-[#06B6D4]">{leftName}</span>
        <span className="text-[#22C55E]">{rightName}</span>
      </div>
      
      <div className="flex-1 overflow-y-auto mb-4 space-y-2 bg-[#071123] p-3 rounded">
        {allMessages.length === 0 ? (
          <div className="text-center text-[#9CA7B5] text-sm">No messages yet...</div>
        ) : (
          allMessages.map((msg, idx) => (
            <div
              key={idx}
              className={`flex ${msg.side === 'left' ? 'justify-start' : 'justify-end'}`}
            >
              <div
                className={`max-w-[70%] p-2 rounded-lg text-sm ${
                  msg.side === 'left'
                    ? 'bg-[#06B6D4]/20 text-[#06B6D4]'
                    : 'bg-[#22C55E]/20 text-[#22C55E]'
                }`}
              >
                <div className="font-semibold text-xs mb-1">
                  {msg.side === 'left' ? leftName : rightName}
                </div>
                <div className="break-words text-[#E6EEF8]">{msg.text}</div>
                <div className="text-xs opacity-60 mt-1 text-[#9CA7B5]">
                  {new Date(msg.frame.timestamp).toLocaleTimeString()}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
      
      <div className="flex gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSend()}
          placeholder={`Send as ${leftName}...`}
          className="flex-1 px-3 py-2 bg-[#071123] border border-[#263146] rounded text-[#E6EEF8] placeholder-[#9CA7B5] focus:outline-none focus:ring-2 focus:ring-[#06B6D4] focus:border-transparent"
        />
        <button
          onClick={handleSend}
          className="px-4 py-2 bg-[#06B6D4] text-white rounded hover:bg-[#0891B2] transition-colors font-medium"
        >
          Send
        </button>
      </div>
    </div>
  );
}