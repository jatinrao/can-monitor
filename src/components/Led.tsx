"use client";
import React from "react";

interface LedProps {
  color?: string;   // color like "red", "green", "#00FF00"
  isOn: boolean;
}

const Led: React.FC<LedProps> = ({ color = "green", isOn }) => {
  return (
    <div
      className={`w-6 h-6 rounded-full transition-all duration-300`}
      style={{
        backgroundColor: isOn ? color : "#555", // dim gray when off
        boxShadow: isOn
          ? `0 0 10px ${color}, 0 0 20px ${color}`
          : "inset 0 0 4px #222",
      }}
    ></div>
  );
};

export default Led;
