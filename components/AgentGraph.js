"use client";

import { useEffect, useState } from "react";
import ReactFlow, { Background, MarkerType } from "reactflow";
import "reactflow/dist/style.css";

const baseNodeStyle = {
  background: "#FFFFFF",
  color: "#0F172A",
  border: "1px solid #E5E7EB",
  borderRadius: "8px",
  padding: "10px 16px",
  fontSize: "13px",
  fontWeight: "600",
  boxShadow: "0 1px 2px 0 rgba(0, 0, 0, 0.05)",
  transition: "all 0.2s ease",
};

const activeNodeStyle = {
  ...baseNodeStyle,
  background: "#F8FAFC",
  color: "#2563EB",
  border: "2px solid #2563EB",
  padding: "9px 15px", // compensate for 2px border so it doesn't shift
  boxShadow: "none",
};

const initialNodes = [
  { id: "planner",   position: { x: 50,  y: 150 }, data: { label: "Planner" },   type: "default" },
  { id: "strategy",  position: { x: 250, y: 150 }, data: { label: "Strategy" },  type: "default" },
  { id: "selection", position: { x: 450, y: 150 }, data: { label: "Selection" }, type: "default" },
  { id: "execution", position: { x: 650, y: 150 }, data: { label: "Execution" }, type: "default" },
  { id: "critic",    position: { x: 650, y: 30 },  data: { label: "Critic" },    type: "default" },
  { id: "final",     position: { x: 850, y: 150 }, data: { label: "Final" },     type: "default" },
];

const edgeColor = "#94A3B8";

const initialEdges = [
  { id: "e-plan-strat", source: "planner",   target: "strategy",  animated: true, style: { stroke: edgeColor }, markerEnd: { type: MarkerType.ArrowClosed, color: edgeColor } },
  { id: "e-strat-sel",  source: "strategy",  target: "selection", animated: true, style: { stroke: edgeColor }, markerEnd: { type: MarkerType.ArrowClosed, color: edgeColor } },
  { id: "e-sel-exec",   source: "selection", target: "execution", animated: true, style: { stroke: edgeColor }, markerEnd: { type: MarkerType.ArrowClosed, color: edgeColor } },
  { id: "e-exec-crit",  source: "execution", target: "critic",    animated: true, style: { stroke: edgeColor }, markerEnd: { type: MarkerType.ArrowClosed, color: edgeColor }, label: "Evaluate", labelStyle: { fill: "#475569", fontSize: 11, fontWeight: 600 } },
  { id: "e-crit-exec",  source: "critic",    target: "execution", animated: true, style: { stroke: edgeColor }, markerEnd: { type: MarkerType.ArrowClosed, color: edgeColor }, label: "Refine", labelStyle: { fill: "#475569", fontSize: 11, fontWeight: 600 } },
  { id: "e-exec-fin",   source: "execution", target: "final",     animated: true, style: { stroke: edgeColor }, markerEnd: { type: MarkerType.ArrowClosed, color: edgeColor }, label: "Done", labelStyle: { fill: "#475569", fontSize: 11, fontWeight: 600 } },
];

export default function AgentGraph({ activeNode }) {
  const [nodes, setNodes] = useState(initialNodes);

  // Update node styles based on activeNode
  useEffect(() => {
    setNodes((nds) =>
      nds.map((n) => {
        if (n.id === activeNode) {
          return { ...n, style: activeNodeStyle };
        }
        return { ...n, style: baseNodeStyle };
      })
    );
  }, [activeNode]);

  return (
    <div style={{ height: "260px", width: "100%", background: "#FFFFFF", borderRadius: "8px", border: "1px solid #E5E7EB", overflow: "hidden" }}>
      <ReactFlow
        nodes={nodes}
        edges={initialEdges}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        proOptions={{ hideAttribution: true }}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
      >
        <Background color="#E5E7EB" gap={20} size={1} />
      </ReactFlow>
    </div>
  );
}
