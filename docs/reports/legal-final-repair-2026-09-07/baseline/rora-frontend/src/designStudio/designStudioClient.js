import axios from "../axios.jsx";
import { createDesignStudioClient } from "./designStudioClientCore.js";

export { createDesignStudioClient } from "./designStudioClientCore.js";
export const designStudioClient = createDesignStudioClient(axios);
