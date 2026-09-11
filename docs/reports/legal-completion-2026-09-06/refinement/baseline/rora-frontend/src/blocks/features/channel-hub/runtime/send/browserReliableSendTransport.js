import axios from "../../../../../axios.jsx";
import { createReliableSendTransport } from "./reliableSendTransport.js";

// Uses Rora's existing credentialed Axios/CSRF client. Kept separate from the
// pure transport contract so state-machine tests do not require a JSX loader.
export const reliableSendTransport = createReliableSendTransport({ client: axios });
