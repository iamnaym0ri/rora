import axios from "axios";

const internalApi = axios.create({
  baseURL: process.env.INTERNAL_API_URL,
  timeout: 8000,
  headers: { "Content-Type": "application/json" }
});

export const createSubaccount = async ({ user, verseType }) => {
  const response = await internalApi.post(
    "/shell/createSubaccount",
    { user, verseType },
    {
      headers: {
        "x-internal-key": process.env.INTERNAL_API_KEY
      }
    }
  );

  return response.data;
};