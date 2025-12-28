import axios from "axios";

const internalApi = axios.create({
  baseURL: process.env.INTERNAL_API_URL,
  timeout: 8000,
  headers: { "Content-Type": "application/json" }
});

export const createSubaccount = async ({ userId, verseType }) => {
  const response = await internalApi.post(
    "/shell/createSubaccount",
    { userId, verseType },
    {
      headers: {
        "x-internal-key": process.env.INTERNAL_API_KEY
      }
    }
  );

  return response.data;
};