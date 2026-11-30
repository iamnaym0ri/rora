import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  // Served at https://rorasocial.com/landing/ (the website proxies /landing/* to this project; owner, 30 Nov).
  base: "/landing/",
  plugins: [react()],
});
