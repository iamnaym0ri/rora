import { useState } from "react";
import { useAuth } from "../../useAuth.js";
import { useNavigate } from "react-router-dom";
import { useEffect } from "react";
import axios from "../../axios.jsx";
import toast from "react-hot-toast";
import { validateUsername } from "../../main/utils/usernamePolicy.js";

function mapRegisterErrorCodeToField(code) {
    const cleanCode = String(code || "").trim();
    if (!cleanCode) return "";
    if (cleanCode === "username_taken" || cleanCode.startsWith("invalid_username_")) return "username";
    if (cleanCode === "email_taken" || cleanCode === "invalid_email") return "email";
    if (cleanCode.startsWith("invalid_password")) return "password";
    return "";
}

export default function Form({route, setError, ...props }){
    const [formData, setFormData] = useState({
        identifier: '',
        password: ''
    });
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [registerFieldErrors, setRegisterFieldErrors] = useState({
        username: "",
        email: "",
        password: "",
        confirm: "",
    });

    const { login, user, setAuthedUser, refreshUser } = useAuth(); 

    const navigate = useNavigate();

    useEffect(() => {
    if (user) {
        console.log("✅ User is now set, navigating to /app");
        navigate("/app", {replace: true});
    }
    }, [user, navigate]);

    const handleChange = (e) => {
        setFormData({
            ...formData,
            [e.target.name]: e.target.value
        });
    }

    const clearRegisterFieldError = (fieldKey) => {
        setRegisterFieldErrors((prev) => {
            if (!prev[fieldKey]) return prev;
            return { ...prev, [fieldKey]: "" };
        });
    };

    const applyUsernameInlineValidation = (rawUsername) => {
        const value = String(rawUsername || "");
        if (!value) {
            setRegisterFieldErrors((prev) => ({ ...prev, username: "" }));
            return true;
        }
        const check = validateUsername(value);
        setRegisterFieldErrors((prev) => ({
            ...prev,
            username: check.ok ? "" : check.message,
        }));
        return check.ok;
    };

    const handleLogin = async (e) => {
        e.preventDefault()
        setError?.(null);

        try {
            const result = await login(formData.identifier, formData.password);
            const message = result.message;
            toast.success(message);
            console.log("User at time of navigation:", user);
            navigate("/app", { replace: true });
        } catch (err) {
            const status = err.response?.status;
            const message = err.response?.data?.message || "Login failed";

            if (status === 429) {
                toast.error(message || "Too many login attempts. Please wait and try again.");
            } else if (status === 401 || status === 404) {
                toast.error("Invalid email/username or password.");
            } else {
                setError?.(message);
                console.error("Login Failed:", err);
            }
        }
    }

    const handleRegestration = async (e) => {
        e.preventDefault();
        setError?.(null);
        setRegisterFieldErrors({
            username: "",
            email: "",
            password: "",
            confirm: "",
        });

        const rawUsername = String(username || "");
        const trimmedUsername = rawUsername.trim();
        const trimmedEmail = String(email || "").trim();
        const trimmedName = String(name || "").trim();

        const usernameCheck = validateUsername(rawUsername);
        if (!usernameCheck.ok) {
            setRegisterFieldErrors((prev) => ({ ...prev, username: usernameCheck.message }));
            return;
        }

        if (password !== confirm) {
            setRegisterFieldErrors((prev) => ({
                ...prev,
                confirm: "Passwords do not match.",
            }));
            return;
        }

        try {
            const result = await axios.post(route, {
                username: trimmedUsername,
                password,
                name: trimmedName || null,
                email: trimmedEmail,
            }, {
                withCredentials: true,
            });

            toast.success(result.data.message || "✅ Account created");
            const nextUser = result?.data?.user;
            if (nextUser && typeof nextUser === "object") {
                setAuthedUser(nextUser, "register");
            }
            await refreshUser({ clearOnError: false, source: "register" });
            navigate("/app", { replace: true });
        } catch (error) {
            const code = error.response?.data?.code;
            const message = error.response?.data?.message || "Something went wrong while creating your account.";
            const field = mapRegisterErrorCodeToField(code);

            if (field) {
                setRegisterFieldErrors((prev) => ({
                    ...prev,
                    [field]: message,
                }));
            } else {
                setError?.(message);
                toast.error(message);
            }
        }
    };

    if(props.mode === "register"){
        return(
          <div>
            <form onSubmit={handleRegestration}>
                <div className="home-auth-form-row">
                    <label htmlFor="name">Full Name</label>
                    <input
                        className="home-auth-input"
                        type="text"
                        id="name"
                        name="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Enter full name (optional)."
                    />
                </div>
                <div className="home-auth-form-row">
                    <label htmlFor="email">Email Address</label>
                    <input
                        className={`home-auth-input${registerFieldErrors.email ? " has-error" : ""}`}
                        type="email"
                        id="email"
                        name="email"
                        value={email}
                        onChange={(e) => {
                            setEmail(e.target.value);
                            clearRegisterFieldError("email");
                        }}
                        placeholder="Email."
                        required
                    />
                    {registerFieldErrors.email ? (
                        <p className="home-auth-field-error">{registerFieldErrors.email}</p>
                    ) : null}
                </div>
                <div className="home-auth-form-row">
                    <label htmlFor="username">Username</label>
                    <input
                        className={`home-auth-input${registerFieldErrors.username ? " has-error" : ""}`}
                        type="text"
                        id="username"
                        name="username"
                        value={username}
                        onChange={(e) => {
                            const nextValue = e.target.value;
                            setUsername(nextValue);
                            applyUsernameInlineValidation(nextValue);
                        }}
                        onBlur={(e) => {
                            applyUsernameInlineValidation(e.target.value);
                        }}
                        placeholder="Username."
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        required
                    />
                    {registerFieldErrors.username ? (
                        <p className="home-auth-field-error">{registerFieldErrors.username}</p>
                    ) : null}
                </div>
                <div className="home-auth-form-row">
                    <label htmlFor="password">Password</label>
                    <input
                        className={`home-auth-input${registerFieldErrors.password ? " has-error" : ""}`}
                        type="password"
                        id="pass"
                        name="password"
                        value={password}
                        onChange={(e) => {
                            setPassword(e.target.value);
                            clearRegisterFieldError("password");
                            clearRegisterFieldError("confirm");
                        }}
                        placeholder="Password."
                        required
                    />
                    {registerFieldErrors.password ? (
                        <p className="home-auth-field-error">{registerFieldErrors.password}</p>
                    ) : null}
                </div>
                <div className="home-auth-form-row">
                    <label htmlFor="confirm">Confirm Password</label>
                    <input
                        className={`home-auth-input${registerFieldErrors.confirm ? " has-error" : ""}`}
                        type="password"
                        id="cPass"
                        name="confirm"
                        value={confirm}
                        onChange={(e) => {
                            setConfirm(e.target.value);
                            clearRegisterFieldError("confirm");
                        }}
                        placeholder="Confirm Password."
                        required
                    />
                    {registerFieldErrors.confirm ? (
                        <p className="home-auth-field-error">{registerFieldErrors.confirm}</p>
                    ) : null}
                </div>
                <button type="submit">✨Create Account✨</button>
            </form>
          </div>
        );
    }

    return(
       <div>
          <form onSubmit={handleLogin}>
            <div className="home-auth-form-row">
              <label htmlFor="identifier">Email or Username</label>
              <input className="home-auth-input" type="text" id="identifier" value={formData.identifier} name="identifier" onChange={handleChange} required />
            </div>
            <div className="home-auth-form-row">
              <label htmlFor="password">Password</label>
              <input className="home-auth-input" type="password" id="password" value={formData.password} name="password" onChange={handleChange} required />
            </div>
            <button type="submit">Login</button>
            </form>
       </div>
    );
}
