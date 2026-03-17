import { useState } from "react";
import { submitWaitlistSignup } from "../lib/waitlistApi.js";

const INITIAL_FIELDS = {
  email: "",
  name: "",
  instagram_handle: "",
  reason: "",
};

const BASIC_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function useWaitlistForm() {
  const [fields, setFields] = useState(INITIAL_FIELDS);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [liveMessage, setLiveMessage] = useState("");

  const handleFieldChange = (event) => {
    const { name, value } = event.target;
    setFields((current) => ({
      ...current,
      [name]: value,
    }));

    if (errorMessage) {
      setErrorMessage("");
      setLiveMessage("");
    }
  };

  const validate = () => {
    const email = String(fields.email || "").trim();
    if (!email) {
      return "Email is required.";
    }

    if (!BASIC_EMAIL_REGEX.test(email)) {
      return "Please enter a valid email address.";
    }

    return "";
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSubmitting) return;

    const validationMessage = validate();
    if (validationMessage) {
      setErrorMessage(validationMessage);
      setLiveMessage(validationMessage);
      return;
    }

    setIsSubmitting(true);
    setErrorMessage("");
    setLiveMessage("Joining the waitlist...");

    const result = await submitWaitlistSignup(fields);

    if (result.ok) {
      setFields(INITIAL_FIELDS);
      setIsSuccess(true);
      setErrorMessage("");
      setLiveMessage("");
      setIsSubmitting(false);
      return;
    }

    setErrorMessage(result.message);
    setLiveMessage(result.message);
    setIsSubmitting(false);
  };

  return {
    fields,
    isSubmitting,
    isSuccess,
    errorMessage,
    liveMessage,
    handleFieldChange,
    handleSubmit,
  };
}
