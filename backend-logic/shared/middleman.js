import axios from "axios";

// Base config: where your internal API lives
const internalApi = axios.create({
  baseURL: process.env.INTERNAL_API_URL || "http://localhost:5000",
  timeout: 5000,
  headers: {
    "Content-Type": "application/json",
  },
});

export const createSubaccount = async ({ user, verseType }) => {
  const response = await internalApi.post("/shell/createSubaccount", {
    user,
    verseType,
  });
  return response.data;
};