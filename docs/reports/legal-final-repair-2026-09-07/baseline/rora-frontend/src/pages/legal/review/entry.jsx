import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { AuthContext } from "../../../authContext.js";
import Review from "./Review.jsx";
import "../../../index.css";

// This separate HTML entry is served by Vite development only. No auth provider,
// API client or acceptance controls are mounted, and it is not a build input.
if (import.meta.env.DEV) {
  createRoot(document.getElementById("root")).render(<BrowserRouter>
    <AuthContext.Provider value={{ user: null }}><Review /></AuthContext.Provider>
  </BrowserRouter>);
}
