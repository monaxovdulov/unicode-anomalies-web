import { createRoot } from "react-dom/client";
import { GameShell } from "./app/GameShell.js";
import "./styles/global.css";
import "./styles/visual-lab.css";

const root = document.getElementById("root");
if (!root) {
  throw new Error("Missing #root mount point");
}

createRoot(root).render(<GameShell />);
